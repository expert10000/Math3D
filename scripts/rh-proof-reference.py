"""Export an RH chapter locator from an authorized Git checkout at an exact commit."""
import argparse
import hashlib
import json
import re
import subprocess
import sys
from pathlib import PurePosixPath


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def source_path(path):
    if len(path) > 256 or not all(re.fullmatch(r"[A-Za-z0-9_-][A-Za-z0-9._-]{0,100}", part)
                                  for part in path.split("/")):
        raise ValueError(f"Invalid source path {path!r}")
    return path


def chapter_reference(repository, revision, chapter, read, declaration=None):
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,39}/[A-Za-z0-9_.-]{1,100}", repository) or repository.endswith(("/.", "/..")):
        raise ValueError("Expected owner/repository.")
    if not re.fullmatch(r"[a-f0-9]{40}", revision):
        raise ValueError("Expected a full Git commit hash.")
    entry = json.loads(read("docs/proof-explorer/base-registry.json"))[chapter]
    if entry["id"] != chapter or not re.fullmatch(r"(?:RH-)?[AFGDO]\d{2}(?:R\d*)?", chapter):
        raise ValueError("Invalid registry chapter.")
    if not re.fullmatch(r"[IVXLCDM0-9]{1,12}", entry["volume"]):
        raise ValueError("Invalid registry volume.")
    links = {item["label"]: item["url"] for item in entry["links"]}
    def linked(label, extension):
        prefix = f"https://github.com/{repository}/blob/main/"
        url = links[label]
        if not url.startswith(prefix) or not url.endswith(extension):
            raise ValueError(f"Unsupported {label} link.")
        return source_path(url[len(prefix):])

    lean_path = linked("Lean source", ".lean")
    cert_path = linked("Chapter certificate", ".json")
    cert_bytes = read(cert_path)
    cert = json.loads(cert_bytes)
    directory = PurePosixPath(cert_path).parent
    expected_source = str(directory / source_path(cert["source"]))
    source_hash = sha256(read(lean_path))
    if (cert["chapter"].removeprefix("RH-") != chapter.removeprefix("RH-") or
            expected_source != lean_path or cert["source_sha256"] != source_hash):
        raise ValueError("Chapter certificate and pinned Lean source disagree.")

    for label in ("A", "O"):
        track = cert["verification"][label]
        for kind, status_key, exit_key in (
                ("compile", "compile_status", "compile_exit"),
                ("kernel", "module_kernel_replay_status", "module_kernel_replay_exit")):
            data = read(str(directory / source_path(track[kind + "_log"])))
            if (sha256(data) != track[kind + "_log_sha256"] or
                    track[status_key] != "PASS" or track[exit_key] != 0):
                raise ValueError(f"Inconsistent archived {label} {kind} record.")
            if kind == "compile":
                declarations = {}
                for name, axioms in re.findall(r"^'([^']+)' depends on axioms: \[([^\]]*)\]\s*$",
                                                data.decode("utf-8"), flags=re.MULTILINE):
                    if name in declarations:
                        raise ValueError(f"Duplicate archived declaration in track {label}.")
                    declarations[name] = sorted(a.strip() for a in axioms.split(",") if a.strip())
                if (len(declarations) != cert["theorem_count"] or not declarations or
                        declarations != {key: sorted(value) for key, value in track["axioms"].items()}):
                    raise ValueError(f"Inconsistent archived axiom lists in track {label}.")

    body = {"format": "math3d.rh-proof-explorer-reference", "version": 1,
            "repository": repository, "revision": revision, "volume": entry["volume"], "chapterId": chapter,
            "leanSource": {"path": lean_path, "sha256": source_hash},
            "chapterCertificate": {"path": cert_path, "sha256": sha256(cert_bytes)}}
    if declaration:
        lean_name = r"[A-Za-z_][A-Za-z0-9_'.]{0,255}"
        if not re.fullmatch(lean_name, declaration):
            raise ValueError("Unsupported declaration identifier.")
        axiom_lists = [sorted(cert["verification"][track]["axioms"][declaration]) for track in ("A", "O")]
        if any(len(names) > 64 or len(set(names)) != len(names) or
               not all(re.fullmatch(lean_name, name) for name in names) for names in axiom_lists):
            raise ValueError("Unsupported archived axiom list.")
        body["declaration"] = {"name": declaration, "axiomsA": axiom_lists[0], "axiomsO": axiom_lists[1]}
    encoded = json.dumps(body, separators=(",", ":"), sort_keys=True).encode()
    return {**body, "checksum": "sha256:" + sha256(encoded)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checkout", required=True)
    parser.add_argument("--repository", required=True, help="GitHub owner/repository from the registry links")
    parser.add_argument("--revision", required=True)
    parser.add_argument("--chapter", required=True)
    parser.add_argument("--declaration", help="Bind an exact declaration found in both verified archive tracks")
    args = parser.parse_args()
    def read_blob(path):
        return subprocess.check_output(["git", "-C", args.checkout, "show", f"{args.revision}:{path}"])
    try:
        print(json.dumps(chapter_reference(args.repository, args.revision, args.chapter, read_blob, args.declaration), indent=2))
    except (ValueError, KeyError, TypeError, subprocess.CalledProcessError) as error:
        sys.exit(f"Could not verify the pinned archive: {error}")
