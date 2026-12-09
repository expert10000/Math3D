"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const recipeCommit = "52fd90f2b7798d9fe6fef18fc1787db44574d704";
const packages = ["cgal", "boost-core", "gmp", "mpfr"];
const macro = (source, name) => source.match(new RegExp(`^\\s*#\\s*define\\s+${name}\\s+([^\\r\\n]+)`, "m"))?.[1].trim();

/** Check both package metadata and the headers CMake will actually compile. */
function validateNativeCgalToolchain({ manifest, triplet, recipe, dirty, status, headers }) {
  if (recipe !== recipeCommit) throw new Error(`Native CGAL requires vcpkg recipe ${recipeCommit}; found ${recipe}.`);
  if (dirty.trim()) throw new Error("Native CGAL vcpkg recipes have tracked modifications; use a clean pinned checkout.");
  if (triplet !== "x64-windows" || manifest.windowsReferenceBuild?.triplet !== triplet)
    throw new Error("Native CGAL requires the manifest's x64-windows triplet.");
  const blocks = status.replace(/\r/g, "").split(/\n\s*\n/);
  const versions = {};
  for (const name of packages) {
    const matches = blocks.filter(block => new RegExp(`^Package: ${name}$`, "m").test(block) &&
      /^Architecture: x64-windows$/m.test(block) && !/^Feature:/m.test(block));
    const actual = matches.length === 1 && /^Status: install ok installed$/m.test(matches[0])
      ? matches[0].match(/^Version: (.+)$/m)?.[1] : null;
    if (actual !== manifest.windowsReferenceBuild[name])
      throw new Error(`Native CGAL ${name}: expected installed ${manifest.windowsReferenceBuild[name]}, found ${actual || "missing or ambiguous"}. Reinstall with the pinned recipes.`);
    versions[name] = actual;
  }
  const boost = Number(macro(headers["boost-core"], "BOOST_VERSION"));
  const gmp = ["__GNU_MP_VERSION", "__GNU_MP_VERSION_MINOR", "__GNU_MP_VERSION_PATCHLEVEL"]
    .map(name => macro(headers.gmp, name)?.match(/^\d+/)?.[0]);
  const headerVersions = {
    cgal: macro(headers.cgal, "CGAL_VERSION")?.match(/^\d+\.\d+(?:\.\d+)?/)?.[0],
    "boost-core": Number.isSafeInteger(boost) ? `${Math.floor(boost / 100000)}.${Math.floor(boost / 100) % 1000}.${boost % 100}` : null,
    gmp: gmp.every(Boolean) ? gmp.join(".") : null,
    mpfr: macro(headers.mpfr, "MPFR_VERSION_STRING")?.match(/^"(\d+\.\d+\.\d+)"/)?.[1],
  };
  for (const name of packages) if (headerVersions[name] !== versions[name])
    throw new Error(`Native CGAL ${name} header version ${headerVersions[name] || "missing"} differs from installed metadata ${versions[name]}.`);
  return { recipeCommit, triplet, versions };
}

function verifyNativeCgalToolchain({ repository = path.resolve(__dirname, ".."), triplet = "x64-windows" } = {}) {
  const vcpkg = path.join(repository, ".deps/vcpkg");
  const git = (...args) => execFileSync("git", ["-C", vcpkg, ...args], { encoding: "utf8", windowsHide: true }).trim();
  const include = path.join(vcpkg, "installed", triplet, "include");
  return validateNativeCgalToolchain({
    manifest: JSON.parse(fs.readFileSync(path.join(repository, "native/cgal-worker/dependency-manifest.json"), "utf8")),
    triplet, recipe: git("rev-parse", "HEAD"), dirty: git("status", "--porcelain", "--untracked-files=no"),
    status: fs.readFileSync(path.join(vcpkg, "installed/vcpkg/status"), "utf8"),
    headers: Object.fromEntries(Object.entries({ cgal: "CGAL/version.h", "boost-core": "boost/version.hpp", gmp: "gmp.h", mpfr: "mpfr.h" })
      .map(([name, file]) => [name, fs.readFileSync(path.join(include, file), "utf8")])),
  });
}

module.exports = { recipeCommit, validateNativeCgalToolchain, verifyNativeCgalToolchain };
