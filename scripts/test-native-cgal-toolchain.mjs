import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { recipeCommit, validateNativeCgalToolchain } = require("./native-cgal-toolchain.cjs");
const manifest = require("../native/cgal-worker/dependency-manifest.json");
const versions = { cgal: "6.2", "boost-core": "1.92.0", gmp: "6.3.0", mpfr: "4.2.2" };
const fixture = () => ({ manifest, triplet: "x64-windows", recipe: recipeCommit, dirty: "",
  status: Object.entries(versions).map(([name, version]) =>
    `Package: ${name}\nVersion: ${version}\nArchitecture: x64-windows\nStatus: install ok installed`).join("\n\n"),
  headers: { cgal: "#define CGAL_VERSION 6.2", "boost-core": "#define BOOST_VERSION 109200",
    gmp: "#define __GNU_MP_VERSION 6\n#define __GNU_MP_VERSION_MINOR 3\n#define __GNU_MP_VERSION_PATCHLEVEL 0",
    mpfr: '#define MPFR_VERSION_STRING "4.2.2"' },
});
assert.deepEqual(validateNativeCgalToolchain(fixture()).versions, versions);
const windows = fixture(); windows.status = windows.status.replace(/\n/g, "\r\n");
assert.deepEqual(validateNativeCgalToolchain(windows).versions, versions);
for (const update of [
  { recipe: "0".repeat(40) }, { dirty: " M ports/cgal/portfile.cmake" }, { triplet: "arm64-windows" },
  { manifest: { windowsReferenceBuild: { ...versions, triplet: "arm64-windows" } } },
]) assert.throws(() => validateNativeCgalToolchain({ ...fixture(), ...update }), /requires|modifications/);
for (const name of Object.keys(versions)) {
  const f = fixture();
  const block = f.status.split("\n\n").find(entry => entry.startsWith(`Package: ${name}\n`));
  for (const replacement of ["", block.replace(`Version: ${versions[name]}`, "Version: 0.0.0"),
    block.replace("install ok installed", "install ok half-installed"), block.replace("x64-windows", "arm64-windows"),
    block + "\nFeature: optional"]) {
    assert.throws(() => validateNativeCgalToolchain({ ...f, status: f.status.replace(block, replacement) }), /expected installed/);
  }
  assert.throws(() => validateNativeCgalToolchain({ ...f, status: f.status + "\n\n" + block }), /ambiguous/);
  assert.throws(() => validateNativeCgalToolchain({ ...f, headers: { ...f.headers, [name]: "" } }), /header version/);
}
const stale = fixture(); stale.headers.cgal = "#define CGAL_VERSION 6.2.1-I-900";
assert.throws(() => validateNativeCgalToolchain(stale), /header version 6\.2\.1/);
console.log("Native CGAL toolchain checks reject unpinned/modified recipes, missing or stale packages, and mismatched headers.");
