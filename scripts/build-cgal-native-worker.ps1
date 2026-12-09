param(
  [string]$BuildDirectory = "build/native/cgal-worker",
  [string]$Triplet = "x64-windows",
  [switch]$Qualify
)

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$node = (Get-Command node -ErrorAction Stop).Source
$target = [System.IO.Path]::GetFullPath((Join-Path $repoRoot $BuildDirectory))
if (-not $target.StartsWith($repoRoot + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "Native CGAL build directory must be below the repository root."
}
$bundledCmake = Join-Path $repoRoot ".deps/vcpkg/downloads/tools/cmake-4.4.2-windows/cmake-4.4.2-windows-x86_64/bin/cmake.exe"
$cmake = if (Test-Path -LiteralPath $bundledCmake) { $bundledCmake } else {
  $installed = Get-Command cmake -ErrorAction SilentlyContinue
  if (-not $installed) { throw "CMake is required to build the native CGAL worker." }
  $installed.Source
}
$toolchain = Join-Path $repoRoot ".deps/vcpkg/scripts/buildsystems/vcpkg.cmake"
if (-not (Test-Path -LiteralPath $toolchain)) {
  throw "CGAL vcpkg toolchain not found at $toolchain. Install the pinned native dependencies first."
}
$vcpkgRoot = Join-Path $repoRoot ".deps/vcpkg"
& $node (Join-Path $PSScriptRoot "verify-native-cgal-toolchain.mjs") $Triplet
if ($LASTEXITCODE -ne 0) { throw "Native CGAL dependency preflight failed; no build was started." }
$cmakeVersion = (& $cmake --version | Select-Object -First 1)
$cmakeMatch = [regex]::Match([string]$cmakeVersion, 'cmake version (\d+)\.(\d+)')
if (-not $cmakeMatch.Success -or
    ([int]$cmakeMatch.Groups[1].Value -lt 3) -or ([int]$cmakeMatch.Groups[1].Value -eq 3 -and [int]$cmakeMatch.Groups[2].Value -lt 24)) {
  throw "CMake 3.24 or newer is required for a fresh native CGAL configuration."
}
# Never reuse cached discovery of headers/libraries from a different checkout.
& $cmake --fresh -S (Join-Path $repoRoot "native/cgal-worker") -B $target "-DCMAKE_TOOLCHAIN_FILE=$toolchain" "-DVCPKG_TARGET_TRIPLET=$Triplet" "-DCGAL_DIR=$vcpkgRoot/installed/$Triplet/share/cgal" "-DVCPKG_MANIFEST_INSTALL=OFF"
if ($LASTEXITCODE -ne 0) { throw "Native CGAL configure failed." }
& $cmake --build $target --config Release --parallel 2
if ($LASTEXITCODE -ne 0) { throw "Native CGAL build failed." }
$manifest = Get-Content -LiteralPath (Join-Path $repoRoot "native/cgal-worker/dependency-manifest.json") -Raw | ConvertFrom-Json
if ($Triplet -ne $manifest.windowsReferenceBuild.triplet) { throw "Native CGAL release triplet differs from the pinned manifest." }
$releaseDir = Join-Path $target "Release"
foreach ($dll in $manifest.windowsReferenceBuild.runtimeDlls) {
  $source = Join-Path $repoRoot ".deps/vcpkg/installed/$Triplet/bin/$dll"
  if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { throw "Pinned native CGAL runtime dependency missing: $dll" }
  Copy-Item -LiteralPath $source -Destination (Join-Path $releaseDir $dll) -Force
}
if ($Qualify) {
  $tsc = Join-Path $repoRoot "node_modules/typescript/bin/tsc"
  if (-not (Test-Path -LiteralPath $tsc)) { throw "Install the repository's Node dependencies before native qualification." }
  & $node $tsc -p (Join-Path $repoRoot "tsconfig.node.json") --incremental false
  if ($LASTEXITCODE -ne 0) { throw "Native CGAL supervisor compilation failed." }
  $previousExecutable = [System.Environment]::GetEnvironmentVariable("MATH3D_CGAL_NATIVE_EXE", "Process")
  try {
    $env:MATH3D_CGAL_NATIVE_EXE = Join-Path $releaseDir "math3d-cgal-worker.exe"
    & $node (Join-Path $PSScriptRoot "test-cgal-native-worker.mjs")
    if ($LASTEXITCODE -ne 0) { throw "Native CGAL protocol/Boolean qualification failed." }
    & $node (Join-Path $PSScriptRoot "test-cgal-native-release.mjs")
    if ($LASTEXITCODE -ne 0) { throw "Native CGAL real-mesh/crash/cancellation qualification failed." }
  } finally {
    [System.Environment]::SetEnvironmentVariable("MATH3D_CGAL_NATIVE_EXE", $previousExecutable, "Process")
  }
  Write-Host "Native CGAL worker built and qualified: $(Join-Path $releaseDir 'math3d-cgal-worker.exe')"
} else {
  Write-Host "Native CGAL worker built. Use -Qualify to check this executable's protocol, Boolean fixtures, crash recovery, and cancellation."
}
