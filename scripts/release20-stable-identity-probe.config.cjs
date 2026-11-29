"use strict";

// Local acceptance artifact only. Production electron-builder.config.cjs still
// requires publisher signing for the stable 2.0 worker and release installer.
if (process.env.MATH3D_CHANNEL && process.env.MATH3D_CHANNEL !== "stable") {
  throw new Error("Stable-identity probe requires MATH3D_CHANNEL=stable");
}
const base = require("../electron-builder.config.cjs");
if (base.appId !== "com.example.math3d" || base.productName !== "Math3D" ||
    base.nsis.include !== "packaging/nsis-v16-upgrade.nsh" || !base.afterPack) {
  throw new Error("Stable 2.0 production identity or signing hook changed");
}

module.exports = {
  ...base,
  artifactName: "Math3D-Stable-Identity-UNSIGNED-PROBE-${version}.${ext}",
  directories: { ...base.directories, output: "output/stable-identity-probe" },
  afterPack: undefined,
};
