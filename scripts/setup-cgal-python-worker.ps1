param(
  [string]$Python = "",
  [string]$VcpkgRoot = "",
  [string]$Triplet = "x64-windows",
  [string]$PygalmeshVersion = "0.10.7",
  [string]$VcpkgCommit = "",
  [switch]$FrozenRequirements,
  [switch]$SkipVcpkgInstall,
  [switch]$SkipPythonDeps,
  [switch]$ForceReinstall,
  [switch]$SkipSmoke
)

$ErrorActionPreference = "Stop"

$repo = Resolve-Path (Join-Path $PSScriptRoot "..")
$depsRoot = Join-Path $repo ".deps"
if (!$VcpkgRoot) {
  $VcpkgRoot = Join-Path $depsRoot "vcpkg"
}
$venvDir = Join-Path $repo ".venv-worker"
$venvPython = Join-Path $venvDir "Scripts\python.exe"
$vcpkgExe = Join-Path $VcpkgRoot "vcpkg.exe"
$vcpkgInstalled = Join-Path $VcpkgRoot "installed\$Triplet"
$vcpkgInclude = Join-Path $vcpkgInstalled "include"
$eigenInclude = Join-Path $vcpkgInclude "eigen3"
$vcpkgLib = Join-Path $vcpkgInstalled "lib"
$vcpkgBin = Join-Path $vcpkgInstalled "bin"
$buildRoot = Join-Path $depsRoot "pygalmesh-build"
$geodesicSource = Join-Path $repo "native\cgal-geodesic"
$geodesicBuild = Join-Path $repo "build\native\cgal-geodesic"

function Write-Step([string]$Message) {
  Write-Host "[setup-cgal] $Message"
}

function Invoke-Checked {
  param(
    [Parameter(Mandatory = $true)][string]$FilePath,
    [string[]]$Arguments = @(),
    [string]$WorkingDirectory = $repo
  )
  Write-Step "$FilePath $($Arguments -join ' ')"
  & $FilePath @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "Command failed ($LASTEXITCODE): $FilePath $($Arguments -join ' ')"
  }
}

function Resolve-BasePython {
  if ($Python) {
    return $Python
  }
  if ($env:MATH3D_PYTHON) {
    return $env:MATH3D_PYTHON
  }
  if (Test-Path $venvPython) {
    return $venvPython
  }
  $pythonCommand = Get-Command python -ErrorAction SilentlyContinue
  if ($pythonCommand) {
    & $pythonCommand.Source -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 11) else 1)" 2>$null
    if ($LASTEXITCODE -eq 0) {
      return $pythonCommand.Source
    }
  }
  $pyLauncher = Get-Command py -ErrorAction SilentlyContinue
  if ($pyLauncher) {
    foreach ($selector in @("-3.14", "-3.13", "-3.12", "-3.11")) {
      & $pyLauncher.Source $selector -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 11) else 1)" 2>$null
      if ($LASTEXITCODE -eq 0) {
        $script:PyLauncherSelector = $selector
        return "py"
      }
    }
  }
  throw "No Python found. Install Python 3.11+ or pass -Python C:\Path\python.exe."
}

function Invoke-Python {
  param([string[]]$Arguments)
  if ($script:BasePython -eq "py") {
    Invoke-Checked -FilePath "py" -Arguments (@($script:PyLauncherSelector) + $Arguments)
  } else {
    Invoke-Checked -FilePath $script:BasePython -Arguments $Arguments
  }
}

function Find-VcVars64 {
  $vswhere = Join-Path ${env:ProgramFiles(x86)} "Microsoft Visual Studio\Installer\vswhere.exe"
  if (Test-Path $vswhere) {
    $installPath = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    if ($installPath) {
      $candidate = Join-Path $installPath "VC\Auxiliary\Build\vcvars64.bat"
      if (Test-Path $candidate) {
        return $candidate
      }
    }
  }
  $fallbacks = @(
    "${env:ProgramFiles}\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat",
    "${env:ProgramFiles}\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat",
    "${env:ProgramFiles}\Microsoft Visual Studio\2022\Professional\VC\Auxiliary\Build\vcvars64.bat",
    "${env:ProgramFiles}\Microsoft Visual Studio\2022\Enterprise\VC\Auxiliary\Build\vcvars64.bat"
  )
  foreach ($candidate in $fallbacks) {
    if (Test-Path $candidate) {
      return $candidate
    }
  }
  throw "Visual Studio C++ tools not found. Install VS 2022 Build Tools with the C++ workload."
}

function Resolve-CMake {
  $cmakeCommand = Get-Command cmake -ErrorAction SilentlyContinue
  if ($cmakeCommand) {
    return $cmakeCommand.Source
  }

  $vcpkgTools = Join-Path $VcpkgRoot "downloads\tools"
  if (Test-Path -LiteralPath $vcpkgTools) {
    $bundledCMake = Get-ChildItem -LiteralPath $vcpkgTools -Recurse -File -Filter "cmake.exe" -ErrorAction SilentlyContinue |
      Sort-Object LastWriteTime -Descending |
      Select-Object -First 1
    if ($bundledCMake) {
      Write-Step "using CMake downloaded by vcpkg: $($bundledCMake.FullName)"
      return $bundledCMake.FullName
    }
  }

  throw "CMake not found. Install CMake or run vcpkg installation first so it can provide a bundled copy."
}

function Replace-Text {
  param(
    [Parameter(Mandatory = $true)][string]$Path,
    [Parameter(Mandatory = $true)][string]$Old,
    [Parameter(Mandatory = $true)][string]$New
  )
  $text = Get-Content -LiteralPath $Path -Raw
  if ($text.Contains($New)) {
    return
  }
  if (!$text.Contains($Old)) {
    throw "Patch anchor not found in $Path"
  }
  Set-Content -LiteralPath $Path -Value $text.Replace($Old, $New) -NoNewline
}

function Ensure-TextAfter {
  param(
    [Parameter(Mandatory = $true)][string]$Path,
    [Parameter(Mandatory = $true)][string]$Anchor,
    [Parameter(Mandatory = $true)][string]$Insert
  )
  $text = Get-Content -LiteralPath $Path -Raw
  if ($text.Contains($Insert)) {
    return
  }
  if (!$text.Contains($Anchor)) {
    throw "Patch anchor not found in $Path"
  }
  Set-Content -LiteralPath $Path -Value $text.Replace($Anchor, "$Anchor`r`n$Insert") -NoNewline
}

function Apply-PygalmeshPatch {
  param([Parameter(Mandatory = $true)][string]$SourceDir)
  $generateCpp = Join-Path $SourceDir "src\generate.cpp"
  $generateInr = Join-Path $SourceDir "src\generate_from_inr.cpp"
  $domainHpp = Join-Path $SourceDir "src\domain.hpp"
  $generateOff = Join-Path $SourceDir "src\generate_from_off.cpp"

  Ensure-TextAfter -Path $generateCpp -Anchor '#include "generate.hpp"' -Insert "#include <cassert>"
  Replace-Text -Path $generateCpp `
    -Old "#include <CGAL/Implicit_mesh_domain_3.h>" `
    -New "#include <CGAL/Mesh_3/Labeled_mesh_domain_3_implicit_function.h>"

  Replace-Text -Path $generateInr `
    -Old "#include <CGAL/Implicit_mesh_domain_3.h>" `
    -New "#include <CGAL/Mesh_3/Labeled_mesh_domain_3_implicit_function.h>"
  Ensure-TextAfter -Path $generateInr `
    -Anchor "#include <CGAL/Mesh_3/Labeled_mesh_domain_3_implicit_function.h>" `
    -Insert "#include <CGAL/Mesh_3/Labeled_mesh_domain_3_image.h>"

  Ensure-TextAfter -Path $domainHpp -Anchor "#include <Eigen/Dense>" -Insert "#include <cassert>"
  Ensure-TextAfter -Path $generateOff -Anchor "#include <CGAL/IO/OFF_reader.h>" -Insert "#include <CGAL/IO/OFF.h>"
  Replace-Text -Path $generateOff `
    -Old "#if CGAL_VERSION_MAJOR >= 5 && CGAL_VERSION_MINOR < 3" `
    -New "#if CGAL_VERSION_MAJOR == 5 && CGAL_VERSION_MINOR < 3"
  Replace-Text -Path $generateOff `
    -Old "#if CGAL_VERSION_MAJOR >= 5 && CGAL_VERSION_MINOR >= 3" `
    -New "#if CGAL_VERSION_MAJOR > 5 || (CGAL_VERSION_MAJOR == 5 && CGAL_VERSION_MINOR >= 3)"
}

function Invoke-WithVcVars {
  param([Parameter(Mandatory = $true)][string]$Command)
  $vcvars = Find-VcVars64
  $cmd = "call `"$vcvars`" >nul && set EIGEN_INCLUDE_DIR=$eigenInclude && set INCLUDE=$vcpkgInclude;$eigenInclude;%INCLUDE% && set LIB=$vcpkgLib;%LIB% && set PATH=$vcpkgBin;%PATH% && $Command"
  Invoke-Checked -FilePath "cmd.exe" -Arguments @("/d", "/s", "/c", $cmd)
}

New-Item -ItemType Directory -Force -Path $depsRoot | Out-Null
Set-Location $repo

if (!(Test-Path (Join-Path $VcpkgRoot ".git"))) {
  Write-Step "vcpkg not found; cloning into $VcpkgRoot"
  Invoke-Checked -FilePath "git" -Arguments @("clone", "https://github.com/microsoft/vcpkg.git", $VcpkgRoot)
}
if ($VcpkgCommit) {
  if ($VcpkgCommit -notmatch '^[a-f0-9]{40}$') { throw "VcpkgCommit must be a full commit SHA." }
  Invoke-Checked -FilePath "git" -Arguments @("-C", $VcpkgRoot, "checkout", "--detach", $VcpkgCommit)
}
if (!(Test-Path $vcpkgExe)) {
  Invoke-Checked -FilePath (Join-Path $VcpkgRoot "bootstrap-vcpkg.bat")
}

if (!$SkipVcpkgInstall) {
  Invoke-Checked -FilePath $vcpkgExe -Arguments @("install", "cgal:$Triplet", "eigen3:$Triplet")
}

foreach ($requiredPath in @($vcpkgInclude, $eigenInclude, $vcpkgLib, $vcpkgBin)) {
  if (!(Test-Path $requiredPath)) {
    throw "Required vcpkg path missing: $requiredPath"
  }
}
$env:MATH3D_NATIVE_DLL_DIRS = $vcpkgBin

Write-Step "building CGAL triangulated-surface shortest-path helper"
$toolchain = Join-Path $VcpkgRoot "scripts\buildsystems\vcpkg.cmake"
$cmakeExe = Resolve-CMake
Invoke-Checked -FilePath $cmakeExe -Arguments @(
  "-S", $geodesicSource,
  "-B", $geodesicBuild,
  "-DCMAKE_TOOLCHAIN_FILE=$toolchain",
  "-DVCPKG_TARGET_TRIPLET=$Triplet"
)
Invoke-Checked -FilePath $cmakeExe -Arguments @("--build", $geodesicBuild, "--config", "Release")
$builtGeodesic = @(
  (Join-Path $geodesicBuild "Release\cgal-geodesic.exe"),
  (Join-Path $geodesicBuild "cgal-geodesic.exe")
) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (!$builtGeodesic) {
  throw "CGAL surface shortest-path helper was not produced in $geodesicBuild"
}
$canonicalGeodesic = Join-Path $geodesicBuild "cgal-geodesic.exe"
if ((Resolve-Path -LiteralPath $builtGeodesic).Path -ne [System.IO.Path]::GetFullPath($canonicalGeodesic)) {
  Copy-Item -LiteralPath $builtGeodesic -Destination $canonicalGeodesic -Force
}

$script:BasePython = Resolve-BasePython
if (!(Test-Path $venvPython)) {
  Write-Step "creating worker venv at $venvDir"
  Invoke-Python -Arguments @("-m", "venv", $venvDir)
}
$script:BasePython = $venvPython

Invoke-Checked -FilePath $venvPython -Arguments @("-m", "pip", "install", "--upgrade", "pip", "setuptools", "wheel")
Invoke-Checked -FilePath $venvPython -Arguments @("-m", "pip", "install", "pybind11")
if (!$SkipPythonDeps) {
  if ($FrozenRequirements) {
    $pinnedPackages = @(Get-Content (Join-Path $repo "python/worker/requirements.freeze.txt") | Where-Object { $_ -and $_ -notmatch '^pygalmesh==' })
    Invoke-Checked -FilePath $venvPython -Arguments (@("-m", "pip", "install") + $pinnedPackages)
  } else {
    Invoke-Checked -FilePath $venvPython -Arguments @("-m", "pip", "install", "numpy", "scipy", "sympy", "vtk", "CGAL")
  }
}

if (!$SkipPythonDeps) {
  $resolvedBuildRoot = [System.IO.Path]::GetFullPath($buildRoot)
  $expectedBuildRoot = [System.IO.Path]::GetFullPath((Join-Path $repo ".deps/pygalmesh-build"))
  if ($resolvedBuildRoot -ne $expectedBuildRoot) { throw "Unsafe pygalmesh build directory: $resolvedBuildRoot" }
  Remove-Item -LiteralPath $buildRoot -Recurse -Force -ErrorAction SilentlyContinue
  New-Item -ItemType Directory -Force -Path $buildRoot | Out-Null
  Invoke-Checked -FilePath $venvPython -Arguments @(
    "-m", "pip", "download",
    "pygalmesh==$PygalmeshVersion",
    "--no-binary", "pygalmesh",
    "--no-deps",
    "-d", $buildRoot
  )

  $sdist = Get-ChildItem -LiteralPath $buildRoot -Filter "pygalmesh-$PygalmeshVersion*.tar.gz" | Select-Object -First 1
  if (!$sdist) {
    throw "Downloaded pygalmesh source archive not found in $buildRoot"
  }
  if ($PygalmeshVersion -eq "0.10.7" -and (Get-FileHash -LiteralPath $sdist.FullName -Algorithm SHA256).Hash.ToLowerInvariant() -ne "2db842cfd43aed9beb2c3a2dae6276206d16587131b6f068f6c5ba049b6af2f9") {
    throw "pygalmesh source checksum mismatch."
  }
  Invoke-Checked -FilePath $venvPython -Arguments @(
    "-c",
    "import sys, tarfile; tarfile.open(sys.argv[1], 'r:gz').extractall(sys.argv[2])",
    $sdist.FullName,
    $buildRoot
  )

  $sourceDir = Get-ChildItem -LiteralPath $buildRoot -Directory |
    Where-Object { $_.Name -like "pygalmesh-$PygalmeshVersion*" } |
    Select-Object -First 1
  if (!$sourceDir) {
    throw "Extracted pygalmesh source directory not found."
  }
  Apply-PygalmeshPatch -SourceDir $sourceDir.FullName

  $installArgs = @("-m", "pip", "install", "--no-build-isolation")
  if ($ForceReinstall) {
    $installArgs += "--force-reinstall"
  }
  $installArgs += $sourceDir.FullName
  $quotedPython = "`"$venvPython`""
  $quotedArgs = ($installArgs | ForEach-Object { "`"$_`"" }) -join " "
  Invoke-WithVcVars -Command "$quotedPython $quotedArgs"
}

if (!$SkipSmoke) {
  Invoke-Checked -FilePath $venvPython -Arguments @(
    "-c",
    "from python.worker.runtime import dependency_probe; p=dependency_probe(); assert p['dependencies']['pygalmesh']['ok'], p; assert p['dependencies']['CGAL']['ok'], p; print('dependency_probe ok: pygalmesh + CGAL')"
  )
  $smokeJson = '{"type":"mesh.generate","jobId":"setup-cgal-smoke","expr":"x*x+y*y+z*z-1","iso":0,"bbox":{"min":[-1.5,-1.5,-1.5],"max":[1.5,1.5,1.5]},"quality":{"minFacetAngle":20,"radiusBound":0.5,"distanceBound":0.2},"verbose":false}'
  $smokeOutput = $smokeJson | & $venvPython -m python.worker.main
  if ($LASTEXITCODE -ne 0) {
    throw "worker mesh.generate smoke failed"
  }
  $resultLine = $smokeOutput | Where-Object { $_ -like '*"type": "result"*' } | Select-Object -Last 1
  if (!$resultLine) {
    throw "worker mesh.generate smoke did not emit a result"
  }
  $result = $resultLine | ConvertFrom-Json
  if (!$result.ok) {
    throw "worker mesh.generate smoke returned failure: $($result.error)"
  }
  Write-Host "mesh.generate smoke ok: $($result.vertexCount) vertices / $($result.triCount) triangles"

  $booleanSmoke = @'
import numpy as np
from python.worker.runtime import bootstrap_worker_paths
bootstrap_worker_paths()
from python.worker.worker_impl import run_native_cgal_boolean

positions_a = np.asarray([
    [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5],
    [-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5],
], dtype=np.float32)
positions_b = positions_a + np.asarray([0.35, 0.0, 0.0], dtype=np.float32)
indices = np.asarray([
    [0, 2, 1], [0, 3, 2],
    [4, 5, 6], [4, 6, 7],
    [0, 1, 5], [0, 5, 4],
    [1, 2, 6], [1, 6, 5],
    [2, 3, 7], [2, 7, 6],
    [3, 0, 4], [3, 4, 7],
], dtype=np.uint32)

counts = []
for op in ('union', 'difference', 'intersection'):
    result = run_native_cgal_boolean(
        op,
        positions_a.tobytes(order='C'),
        indices.tobytes(order='C'),
        positions_b.tobytes(order='C'),
        indices.tobytes(order='C'),
        True,
    )
    if result is None:
        raise RuntimeError('native CGAL boolean {} returned no result'.format(op))
    _pos, _idx, _normals, vertex_count, tri_count, diagnostics, _warnings = result
    if vertex_count <= 0 or tri_count <= 0:
        raise RuntimeError('native CGAL boolean {} returned empty mesh: {}/{}'.format(op, vertex_count, tri_count))
    if not any('corefine' in entry.lower() for entry in diagnostics):
        raise RuntimeError('native CGAL boolean {} did not report corefine diagnostics: {}'.format(op, diagnostics))
    counts.append('{} {}v/{}f'.format(op, vertex_count, tri_count))
print('native CGAL boolean smoke ok: ' + '; '.join(counts))
'@
  Invoke-Checked -FilePath $venvPython -Arguments @("-c", $booleanSmoke)

  $previousGeodesicHelper = $env:MATH3D_CGAL_GEODESIC_EXE
  try {
    $env:MATH3D_CGAL_GEODESIC_EXE = $canonicalGeodesic
    Invoke-Checked -FilePath $venvPython -Arguments @("scripts/cgal-geodesic-verification.py")
  } finally {
    $env:MATH3D_CGAL_GEODESIC_EXE = $previousGeodesicHelper
  }
}

Write-Step "complete"
Write-Host "Worker Python: $venvPython"
Write-Host "vcpkg DLL dir: $vcpkgBin"
