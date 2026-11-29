param([Parameter(Mandatory = $true)][string]$MakensisPath)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$compiler = (Resolve-Path -LiteralPath $MakensisPath).Path
$include = (Resolve-Path -LiteralPath (Join-Path $repo 'packaging/nsis-dev-install-isolation.nsh')).Path
$tempBase = [IO.Path]::GetFullPath($env:TEMP).TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
$scratch = [IO.Path]::GetFullPath((Join-Path $tempBase ('math3d-dev-isolation-' + [guid]::NewGuid().ToString('N'))))
if (-not $scratch.StartsWith($tempBase, [StringComparison]::OrdinalIgnoreCase)) {
  throw 'NSIS smoke path escaped the temporary directory.'
}
$savedChannel = $env:MATH3D_CHANNEL
New-Item -ItemType Directory -Path $scratch | Out-Null
function Invoke-Probe([string]$destination) {
  $start = [Diagnostics.ProcessStartInfo]::new($probe)
  $start.UseShellExecute = $false
  $start.CreateNoWindow = $true
  [void]$start.ArgumentList.Add('/S')
  [void]$start.ArgumentList.Add("/D=$destination")
  $process = [Diagnostics.Process]::Start($start)
  if (-not $process.WaitForExit(15000)) {
    $process.Kill()
    throw 'Dev installation probe exceeded 15 seconds.'
  }
  return $process.ExitCode
}

try {
  $env:MATH3D_CHANNEL = 'dev'
  $dev = & node -e 'const c=require("./electron-builder.config.cjs");console.log(JSON.stringify(c.nsis))' | ConvertFrom-Json
  $env:MATH3D_CHANNEL = 'stable'
  $stable = & node -e 'const c=require("./electron-builder.config.cjs");console.log(JSON.stringify(c.nsis))' | ConvertFrom-Json
  if ($dev.include -ne 'packaging/nsis-dev-install-isolation.nsh' -or
      $dev.allowToChangeInstallationDirectory -ne $false -or
      $stable.include -ne 'packaging/nsis-v16-upgrade.nsh' -or
      $stable.allowToChangeInstallationDirectory -ne $true) {
    throw 'Stable and Dev NSIS packaging policy differs from the isolation contract.'
  }

  $source = Join-Path $scratch 'probe.nsi'
  $probe = Join-Path $scratch 'probe.exe'
  @"
!include "LogicLib.nsh"
!include "$include"
Name "Math3D Dev isolation smoke"
OutFile "$probe"
RequestExecutionLevel user
InstallDir "$scratch\dev"
Function .onInit
  !insertmacro customInit
FunctionEnd
Section "install"
  SetOutPath `$INSTDIR
  FileOpen `$0 "`$INSTDIR\installed.marker" w
  FileClose `$0
SectionEnd
"@ | Set-Content -LiteralPath $source -Encoding utf8
  & $compiler /WX /V2 $source | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Dev NSIS isolation include failed to compile.' }

  $stableDir = Join-Path $scratch 'stable'
  New-Item -ItemType Directory -Path $stableDir | Out-Null
  Set-Content -LiteralPath (Join-Path $stableDir 'Math3D.exe') -Value 'stable placeholder'
  $blockedExit = Invoke-Probe $stableDir
  if ($blockedExit -eq 0 -or (Test-Path -LiteralPath (Join-Path $stableDir 'installed.marker'))) {
    throw 'Dev installer accepted a directory containing stable Math3D.'
  }

  $devDir = Join-Path $scratch 'separate-dev'
  $acceptedExit = Invoke-Probe $devDir
  if ($acceptedExit -ne 0 -or -not (Test-Path -LiteralPath (Join-Path $devDir 'installed.marker'))) {
    throw 'Dev installer rejected a separate directory.'
  }
  Write-Host "Dev isolation NSIS smoke passed; shared-directory exit code $blockedExit."
} finally {
  $env:MATH3D_CHANNEL = $savedChannel
  if ($scratch.StartsWith($tempBase, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $scratch)) {
    Remove-Item -LiteralPath $scratch -Recurse -Force
  }
}
