"use strict";

const { assertNativeCgalPackagingPolicy } = require("./scripts/cgal-native-distribution-gate.cjs");

const channel = String(process.env.MATH3D_CHANNEL || "stable").trim().toLowerCase();
const isDevChannel = channel === "dev";

const productName = isDevChannel ? "Math3D Dev" : "Math3D";
const appId = isDevChannel ? "com.example.math3d.dev" : "com.example.math3d";
const outputDir = isDevChannel ? "release-dev" : "release";

/** @type {import('electron-builder').Configuration} */
const config = {
  appId,
  productName,
  artifactName: "${productName} Setup ${version}.${ext}",
  directories: {
    output: outputDir,
  },
  files: [
    "dist/**/*",
    "package.json",
    "renderer/dist/**/*",
    "gallery-images/**/*",
    "python/**/*",
    "py/**/*",
  ],
  extraResources: [
    { from: "scripts", to: "scripts", filter: ["rh-precision-probe.py", "rh-rectangle-evidence.py"] },
    { from: "services/math-execution", to: "services/math-execution", filter: ["*.py", "!test*"] },
    {
      from: "LICENSE",
      to: "LICENSE",
    },
    {
      from: "LICENSES",
      to: "LICENSES",
    },
    {
      from: "THIRD_PARTY_NOTICES.md",
      to: "THIRD_PARTY_NOTICES.md",
    },
    {
      from: "SOURCE_OFFER.md",
      to: "SOURCE_OFFER.md",
    },
    {
      from: "build/python-worker-dist/worker",
      to: "python-worker",
    },
    {
      from: "apps/web/dist",
      to: "web-app",
    },
    {
      from: "tests/fixtures/quantum-scene",
      to: "quantum-scenes/quantum-scene",
    },
    {
      from: "tests/fixtures/quantum-scene-orbitals",
      to: "quantum-scenes/quantum-scene-orbitals",
    },
    {
      from: "tests/fixtures/scientific-scene/sincos.sscene",
      to: "scientific-scenes/sincos.sscene",
    },
    {
      from: "tests/fixtures/scientific-scene/thermal-gradient.sscene",
      to: "scientific-scenes/thermal-gradient.sscene",
    },
    {
      from: "tests/fixtures/scientific-scene/quadratic-potential.sscene",
      to: "scientific-scenes/quadratic-potential.sscene",
    },
    {
      from: "tests/fixtures/scientific-scene/saddle-potential.sscene",
      to: "scientific-scenes/saddle-potential.sscene",
    },
    {
      from: "tests/fixtures/scientific-scene/gaussian-bump.sscene",
      to: "scientific-scenes/gaussian-bump.sscene",
    },
    {
      from: "examples/scientific-scenes/quadratic-volume.sscene",
      to: "scientific-scenes/quadratic-volume.sscene",
    },
    {
      from: "tests/fixtures/scientific-scene/complex-wave.sscene",
      to: "scientific-scenes/complex-wave.sscene",
    },
    {
      from: "examples/scientific-scenes/complex-wave-volume.sscene",
      to: "scientific-scenes/complex-wave-volume.sscene",
    },
    {
      from: "tests/fixtures/scientific-scene/vortex-flow.sscene",
      to: "scientific-scenes/vortex-flow.sscene",
    },
    {
      from: "examples/scientific-scenes/vortex-volume.sscene",
      to: "scientific-scenes/vortex-volume.sscene",
    },
    {
      from: "output/scientific-vortex-80-overview.sscene",
      to: "scientific-scenes/scientific-vortex-80-overview.sscene",
    },
    {
      from: "output/scientific-burgers-horizontal-level1.sscene",
      to: "scientific-scenes/scientific-burgers-horizontal-level1.sscene",
    },
    {
      from: "integrations/python/scientific_scene_publisher.py",
      to: "scientific-publisher/scientific_scene_publisher.py",
    },
    {
      from: "integrations/python/examples/sincos-grid.json",
      to: "scientific-publisher/examples/sincos-grid.json",
    },
  ],
  win: {
    target: "nsis",
    icon: "assets/icon.ico",
  },
  linux: {
    artifactName: "${productName}-${version}-linux-${arch}.${ext}",
    target: [
      { target: "AppImage", arch: ["x64"] },
      { target: "deb", arch: ["x64"] },
      { target: "rpm", arch: ["x64"] },
    ],
    category: "Science",
    maintainer: "expert10000 <expert10000@users.noreply.github.com>",
    synopsis: "Interactive 3D mathematics workspace",
    description:
      "Math3D is an interactive 3D mathematics workspace for explicit, implicit, and parametric surfaces; topology; geometry; complex analysis; mesh inspection; and Python-backed computation.",
  },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: !isDevChannel,
    perMachine: false,
    uninstallDisplayName: productName,
    include: isDevChannel ? "packaging/nsis-dev-install-isolation.nsh" : "packaging/nsis-v16-upgrade.nsh",
  },
};

if (!isDevChannel && /^2\.0\.\d+$/.test(require("./package.json").version)) {
  config.afterPack = require("./scripts/release20-sign-worker.cjs");
}

if (process.env.MATH3D_BUNDLE_NATIVE_CGAL === "1") {
  config.extraResources.push({ from: "build/native/cgal-worker/Release", to: "native-cgal" });
}

assertNativeCgalPackagingPolicy(config);
module.exports = config;
