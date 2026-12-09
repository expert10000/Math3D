# Rebuild and qualify the Windows native CGAL worker

Use a fresh isolated Math3D checkout for native dependencies and build outputs.
The checked-in recipe pin is `52fd90f2b7798d9fe6fef18fc1787db44574d704` and
`native/cgal-worker/dependency-manifest.json` defines the required installed
versions: CGAL 6.2, Boost Core 1.92.0, GMP 6.3.0, and MPFR 4.2.2.

Prepare the dependency checkout without replacing an existing vcpkg installation:

```powershell
git clone https://github.com/microsoft/vcpkg.git .deps/vcpkg
git -C .deps/vcpkg checkout --detach 52fd90f2b7798d9fe6fef18fc1787db44574d704
& .deps/vcpkg/bootstrap-vcpkg.bat -disableMetrics
& .deps/vcpkg/vcpkg.exe install cgal:x64-windows
npm run verify:cgal-native-toolchain
npm run build:cgal-native-worker -- -Qualify
```

The build requires CMake 3.24 or newer and uses vcpkg's bundled CMake when
available. Dependency preflight verifies the clean pinned recipe checkout,
installed package status, triplet, and actual CGAL/Boost/GMP/MPFR header
versions. Merely checking out the right recipe commit does not upgrade old
installed headers. A fresh CMake configuration prevents reuse of another
dependency checkout's discovery cache. All build output must be below the
Math3D repository root.

`-Qualify` compiles the current desktop supervisor, then tests the exact newly
built executable. It checks protocol and input-validation capabilities, Boolean
volumes and bounds for overlapping/disjoint/contained/touching cubes, rejection
of open and reversed-winding operands, invalid-message recovery, restart, real
Fandisk/Spot Cow operations, forced crashes, and active/queued cancellation.
It temporarily selects the executable through `MATH3D_CGAL_NATIVE_EXE` and
restores the caller's setting afterward. A custom in-repository build directory
is supported with `-BuildDirectory`.

The worker advertises `input-checks=closed-outward-v1`. The desktop supervisor
refuses older executables without this capability before running Boolean work;
rebuild and qualify those workers. Protocol framing remains version 1.

Local executable/DLL outputs stay in `build/native/cgal-worker/Release`; they
are not Git source files or a packaged release. Local conformance does not
replace the existing corresponding-source, license, SBOM, build-receipt, or
installer qualification gates. See [the native distribution review](native-cgal-distribution-review.md)
for that separate release workflow.
