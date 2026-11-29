param(
  [Parameter(Mandatory = $true)][string]$CandidateInstaller,
  [Parameter(Mandatory = $true)][string]$WorkRoot,
  [Parameter(Mandatory = $true)][string]$EvidencePath,
  [ValidateRange(30, 900)][int]$InstallerTimeoutSeconds = 300
)

$ErrorActionPreference = 'Stop'
if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { throw 'Dev installer acceptance requires Windows.' }
$repo = Split-Path -Parent $PSScriptRoot
$tempBase = if ($env:RUNNER_TEMP) { $env:RUNNER_TEMP } else { $env:TEMP }
$temp = [IO.Path]::GetFullPath($tempBase).TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
$root = [IO.Path]::GetFullPath($WorkRoot).TrimEnd('\', '/')
if (-not $root.StartsWith($temp, [StringComparison]::OrdinalIgnoreCase) -or
    $root -eq $temp.TrimEnd('\', '/') -or (Test-Path -LiteralPath $root)) {
  throw 'WorkRoot must be a fresh child of the temporary directory.'
}
$candidate = (Resolve-Path -LiteralPath $CandidateInstaller).Path
if ([IO.Path]::GetFileName($candidate) -ne 'Math3D Dev Setup 2.0.0.exe' -or
    (Get-AuthenticodeSignature -LiteralPath $candidate).Status -ne 'NotSigned') {
  throw 'Expected a locally built unsigned Dev installer.'
}
$registryRoot = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall'
$stableDir = Join-Path $root 'stable-placeholder'
$devDir = Join-Path $root 'separate-dev'
$evidence = [ordered]@{
  schema = 'math3d/dev-install-isolation-acceptance/v1'; status = 'started'
  sourceCommit = (& git -C $repo rev-parse HEAD).Trim()
  localWorkingBuild = $true
  candidateInstallerSha256 = (Get-FileHash -LiteralPath $candidate).Hash.ToLowerInvariant()
  checkedAtUtc = (Get-Date).ToUniversalTime().ToString('o')
  blockedExitCode = $null; acceptedExitCode = $null; uninstallExitCode = $null
  installedExecutableSha256 = $null
  checks = [ordered]@{ sharedDirectoryRefused = 'pending'; separateDirectoryInstalled = 'pending'
    devUninstalledWithoutTouchingStablePlaceholder = 'pending'; originalUserStateRestored = 'pending' }
  failure = $null
}

New-Item -ItemType Directory -Path $root | Out-Null
$registrationsBefore = @(Get-ChildItem $registryRoot | ForEach-Object {
  Get-ItemProperty -LiteralPath $_.PSPath
} | Where-Object { $_.DisplayName -in @('Math3D', 'Math3D Dev') })
foreach ($item in $registrationsBefore) {
  $saved = Join-Path $root "registration-$($item.PSChildName).reg"
  & reg.exe export "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\$($item.PSChildName)" $saved /y | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not back up registration $($item.PSChildName)." }
}
$shortcutRoots = @([Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('Desktop'))
$shortcutFiles = @(foreach ($directory in $shortcutRoots) {
  Get-ChildItem -LiteralPath $directory -Filter 'Math3D*.lnk' -Recurse -File -ErrorAction SilentlyContinue
})
$shortcutBackup = Join-Path $root 'shortcut-backup'
New-Item -ItemType Directory -Path $shortcutBackup | Out-Null
$shortcutsBefore = @($shortcutFiles | ForEach-Object -Begin { $index = 0 } -Process {
  $saved = Join-Path $shortcutBackup "$index.lnk"; $index++
  Copy-Item -LiteralPath $_.FullName -Destination $saved
  [pscustomobject]@{ FullName = $_.FullName; Saved = $saved;
    Sha256 = (Get-FileHash -LiteralPath $saved).Hash.ToLowerInvariant() }
})

function Get-ProductRegistrations {
  return @(Get-ChildItem $registryRoot | ForEach-Object {
    Get-ItemProperty -LiteralPath $_.PSPath
  } | Where-Object { $_.DisplayName -in @('Math3D', 'Math3D Dev') })
}
function Invoke-Silent([string]$file, [string[]]$arguments, [string]$phase) {
  $process = Start-Process -FilePath $file -ArgumentList $arguments -WindowStyle Hidden -PassThru
  if (-not $process.WaitForExit($InstallerTimeoutSeconds * 1000)) {
    Stop-Process -Id $process.Id -Force
    throw "$phase exceeded $InstallerTimeoutSeconds seconds."
  }
  return $process.ExitCode
}

try {
  foreach ($item in $registrationsBefore) {
    Remove-Item -LiteralPath (Join-Path $registryRoot $item.PSChildName) -Recurse -Force
  }
  New-Item -ItemType Directory -Path $stableDir | Out-Null
  Set-Content -LiteralPath (Join-Path $stableDir 'Math3D.exe') -Value 'stable placeholder'
  $stableHash = (Get-FileHash -LiteralPath (Join-Path $stableDir 'Math3D.exe')).Hash

  $evidence.blockedExitCode = Invoke-Silent $candidate @('/S', '/CURRENTUSER', "/D=$stableDir") 'Shared-directory refusal'
  if ($evidence.blockedExitCode -ne 2 -or
      (Test-Path -LiteralPath (Join-Path $stableDir 'Math3D Dev.exe')) -or
      @(Get-ProductRegistrations).Count -ne 0) {
    throw 'Dev installer did not refuse the stable directory without side effects.'
  }
  $evidence.checks.sharedDirectoryRefused = 'passed'

  $evidence.acceptedExitCode = Invoke-Silent $candidate @('/S', '/CURRENTUSER', "/D=$devDir") 'Separate Dev installation'
  $devExe = Join-Path $devDir 'Math3D Dev.exe'
  $devUninstaller = Join-Path $devDir 'Uninstall Math3D Dev.exe'
  $devEntries = @(Get-ProductRegistrations | Where-Object { $_.DisplayName -eq 'Math3D Dev' })
  if ($evidence.acceptedExitCode -ne 0 -or -not (Test-Path -LiteralPath $devExe -PathType Leaf) -or
      -not (Test-Path -LiteralPath $devUninstaller -PathType Leaf) -or $devEntries.Count -ne 1 -or
      $devEntries[0].UninstallString -notlike "`"$devUninstaller`"*") {
    throw 'Separate Dev installation or its registration is incomplete.'
  }
  $evidence.installedExecutableSha256 = (Get-FileHash -LiteralPath $devExe).Hash.ToLowerInvariant()
  $evidence.checks.separateDirectoryInstalled = 'passed'

  $evidence.uninstallExitCode = Invoke-Silent $devUninstaller @('/S', '/CURRENTUSER') 'Separate Dev uninstall launcher'
  if ($evidence.uninstallExitCode -ne 0) { throw 'Separate Dev uninstall launcher failed.' }
  $deadline = (Get-Date).AddSeconds($InstallerTimeoutSeconds)
  do {
    $registered = @(Get-ProductRegistrations | Where-Object { $_.DisplayName -eq 'Math3D Dev' }).Count -gt 0
    $removers = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -like 'Uninstall Math3D*' })
    $settled = -not $registered -and $removers.Count -eq 0
    if (-not $settled) { Start-Sleep -Milliseconds 500 }
  } while (-not $settled -and (Get-Date) -lt $deadline)
  if (-not $settled -or (Test-Path -LiteralPath $devExe) -or
      (Test-Path -LiteralPath $devUninstaller) -or
      (Get-FileHash -LiteralPath (Join-Path $stableDir 'Math3D.exe')).Hash -ne $stableHash) {
    throw 'Dev uninstall did not leave the separate stable placeholder intact.'
  }
  $evidence.checks.devUninstalledWithoutTouchingStablePlaceholder = 'passed'
  $evidence.status = 'passed'
} catch {
  $evidence.status = 'failed'; $evidence.failure = $_.Exception.Message
  throw
} finally {
  $restoreFailure = $null
  try {
    $oldKeys = @($registrationsBefore | ForEach-Object { $_.PSChildName })
    foreach ($item in @(Get-ProductRegistrations)) {
      if ($item.PSChildName -notin $oldKeys) {
        Remove-Item -LiteralPath (Join-Path $registryRoot $item.PSChildName) -Recurse -Force
      }
    }
    foreach ($item in $registrationsBefore) {
      $key = $item.PSChildName
      $saved = Join-Path $root "registration-$key.reg"
      $check = Join-Path $root "registration-restored-$key.reg"
      $registryName = "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\$key"
      & reg.exe import $saved | Out-Null
      if ($LASTEXITCODE -ne 0) { throw "Could not restore registration $key." }
      & reg.exe export $registryName $check /y | Out-Null
      if ($LASTEXITCODE -ne 0 -or (Get-FileHash $saved).Hash -ne (Get-FileHash $check).Hash) {
        Remove-Item -LiteralPath (Join-Path $registryRoot $key) -Recurse -Force
        & reg.exe import $saved | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "Could not replace registration $key." }
        & reg.exe export $registryName $check /y | Out-Null
        if ($LASTEXITCODE -ne 0 -or (Get-FileHash $saved).Hash -ne (Get-FileHash $check).Hash) {
          throw "Registration differs after restore: $key"
        }
      }
    }
    $oldShortcutNames = @($shortcutsBefore | ForEach-Object { $_.FullName })
    foreach ($item in @(foreach ($directory in $shortcutRoots) {
      Get-ChildItem -LiteralPath $directory -Filter 'Math3D*.lnk' -Recurse -File -ErrorAction SilentlyContinue
    })) {
      if ($item.FullName -notin $oldShortcutNames) { Remove-Item -LiteralPath $item.FullName -Force }
    }
    foreach ($item in $shortcutsBefore) {
      New-Item -ItemType Directory -Path (Split-Path -Parent $item.FullName) -Force | Out-Null
      Copy-Item -LiteralPath $item.Saved -Destination $item.FullName -Force
      if ((Get-FileHash -LiteralPath $item.FullName).Hash.ToLowerInvariant() -ne $item.Sha256) {
        throw "Shortcut differs after restore: $($item.FullName)"
      }
    }
    $evidence.checks.originalUserStateRestored = 'passed'
  } catch {
    $restoreFailure = $_.Exception.Message
    $evidence.status = 'failed'; $evidence.checks.originalUserStateRestored = 'failed'
    $evidence.restoreFailure = $restoreFailure
  }
  New-Item -ItemType Directory -Path (Split-Path -Parent $EvidencePath) -Force | Out-Null
  $evidence | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $EvidencePath -Encoding UTF8
  Write-Host "Dev isolation acceptance evidence: $EvidencePath"
  if ($restoreFailure) { throw $restoreFailure }
}
