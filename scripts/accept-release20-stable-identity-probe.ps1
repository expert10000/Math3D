param(
  [Parameter(Mandatory = $true)][string]$OldInstaller,
  [Parameter(Mandatory = $true)][string]$ChecksumsPath,
  [Parameter(Mandatory = $true)][string]$ReleaseManifestPath,
  [Parameter(Mandatory = $true)][string]$ProbeInstaller,
  [Parameter(Mandatory = $true)][string]$ExpectedProbeSha256,
  [Parameter(Mandatory = $true)][string]$WorkRoot,
  [Parameter(Mandatory = $true)][string]$EvidencePath,
  [ValidatePattern('^2\.0\.\d+$')][string]$ExpectedVersion = '2.0.0',
  [ValidateRange(30, 900)][int]$InstallerTimeoutSeconds = 300
)

$ErrorActionPreference = 'Stop'
if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { throw 'Windows is required.' }
$repo = Split-Path -Parent $PSScriptRoot
$tempBase = if ($env:RUNNER_TEMP) { $env:RUNNER_TEMP } else { $env:TEMP }
$temp = [IO.Path]::GetFullPath($tempBase).TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
$root = [IO.Path]::GetFullPath($WorkRoot).TrimEnd('\', '/')
if (-not $root.StartsWith($temp, [StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $root)) {
  throw 'WorkRoot must be a fresh child of the temporary directory.'
}
$old = (Resolve-Path -LiteralPath $OldInstaller).Path
$probe = (Resolve-Path -LiteralPath $ProbeInstaller).Path
$oldHash = (Get-FileHash -LiteralPath $old -Algorithm SHA256).Hash.ToLowerInvariant()
$probeHash = (Get-FileHash -LiteralPath $probe -Algorithm SHA256).Hash.ToLowerInvariant()
$checksums = @(Get-Content -LiteralPath $ChecksumsPath | Where-Object {
  $_ -match '^[0-9a-fA-F]{64}\s+\*?Math3D-Setup-1\.7\.0\.exe\s*$'
})
$manifest = Get-Content -LiteralPath $ReleaseManifestPath -Raw | ConvertFrom-Json
if ([IO.Path]::GetFileName($old) -ne 'Math3D-Setup-1.7.0.exe' -or
    $oldHash -ne 'eacffc903e988a15636f556b36d12621b9918f4cec69e5c8b19e7daa512222db' -or
    $checksums.Count -ne 1 -or $oldHash -ne ($checksums[0] -split '\s+')[0].ToLowerInvariant() -or
    $manifest.math3d.installerSha256 -ne $oldHash -or $manifest.math3d.version -ne '1.7.0') {
  throw 'Published 1.7 installer does not match pinned release metadata.'
}
if ([IO.Path]::GetFileName($probe) -ne "Math3D-Stable-Identity-UNSIGNED-PROBE-$ExpectedVersion.exe" -or
    $ExpectedProbeSha256 -notmatch '^[0-9a-fA-F]{64}$' -or
    $probeHash -ne $ExpectedProbeSha256.ToLowerInvariant() -or
    (Get-AuthenticodeSignature -LiteralPath $probe).Status -ne 'NotSigned') {
  throw 'Expected the exact locally built unsigned stable-identity probe.'
}

$registryRoot = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall'
$install = Join-Path $root 'Math3D'
$profile = Join-Path $root 'profile'
$backup = Join-Path $root 'profile-before-upgrade'
$rollbackProfile = Join-Path $root 'profile-rollback'
$rollbackInstall = Join-Path $root 'published-1.7-install-copy'
$inventoryScript = Join-Path $repo 'scripts/release20-profile-inventory.mjs'
$seedFile = Join-Path $root 'seed.json'
$evidence = [ordered]@{
  schema = 'math3d/release20-stable-identity-probe/v1'; status = 'started'
  checkedAtUtc = (Get-Date).ToUniversalTime().ToString('o')
  sourceCommit = (& git -C $repo rev-parse HEAD).Trim()
  expectedVersion = $ExpectedVersion
  candidateKind = 'local-unsigned-probe'; releaseQualified = $false
  oldInstallerSha256 = $oldHash; probeInstallerSha256 = $probeHash
  oldExecutableSha256 = $null; probeExecutableSha256 = $null
  checkpointSha256 = $null; profileInventorySha256 = $null
  registryKeyBefore = $null; registryKeyAfter = $null
  checks = [ordered]@{ oldInstall = 'pending'; oldRegistration = 'pending'; seedAndBackup = 'pending'
    stableIdentityUpdate = 'pending'; projectAndSetting = 'pending'; uninstall = 'pending'
    rollback = 'pending'; originalHostStateRestored = 'pending' }
  failure = $null
}

function Get-ProductRegistrations {
  return @(Get-ChildItem $registryRoot | ForEach-Object { Get-ItemProperty -LiteralPath $_.PSPath } |
    Where-Object { $_.DisplayName -in @('Math3D', 'Math3D Dev') })
}
function Invoke-Installer([string]$file, [string]$phase) {
  $started = Get-Date
  $process = Start-Process -FilePath $file -ArgumentList @('/S', '/CURRENTUSER', "/D=$install") -WindowStyle Hidden -PassThru
  $timedOut = -not $process.WaitForExit($InstallerTimeoutSeconds * 1000)
  $evidence["${phase}ElapsedSeconds"] = [math]::Round(((Get-Date) - $started).TotalSeconds, 1)
  if ($timedOut) { Stop-Process -Id $process.Id -Force; throw "$phase installer timed out." }
  if ($process.ExitCode -ne 0) { throw "$phase installer exited $($process.ExitCode)." }
  if (-not (Test-Path -LiteralPath (Join-Path $install 'Math3D.exe') -PathType Leaf)) {
    throw "$phase installed executable missing."
  }
}
function Invoke-Phase([string]$phase, [string]$exe, [string]$profileRoot, [string]$resultFile) {
  $env:MATH3D_PACKAGED_APP_EXE = $exe
  $env:MATH3D_RELEASE20_UPGRADE_PHASE = $phase
  $env:MATH3D_RELEASE20_UPGRADE_EXPECTED_VERSION = $ExpectedVersion
  $env:MATH3D_RELEASE20_UPGRADE_PROFILE = $profileRoot
  $env:MATH3D_RELEASE20_UPGRADE_SEED = $seedFile
  $env:MATH3D_RELEASE20_UPGRADE_RESULT = $resultFile
  Push-Location $repo
  try {
    & (Join-Path $repo 'node_modules/.bin/playwright.cmd') test tests/e2e/release20-upgrade-project-settings.spec.ts --reporter=list |
      ForEach-Object { Write-Host $_ }
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $resultFile -PathType Leaf)) {
      throw "$phase UI check failed."
    }
    $record = Get-Content -LiteralPath $resultFile -Raw | ConvertFrom-Json
    $version = if ($phase -eq 'verify') { $ExpectedVersion } else { '1.7.0' }
    if ($record.schema -ne 'math3d/release20-upgrade-phase/v1' -or $record.phase -ne $phase -or
        $record.version -ne $version -or -not $record.settingOff -or
        $record.projectTitle -ne 'Upgrade Graph from v1.7.0') { throw "$phase UI evidence is incomplete." }
    return $record
  } finally {
    Pop-Location
    foreach ($name in @('MATH3D_PACKAGED_APP_EXE', 'MATH3D_RELEASE20_UPGRADE_PHASE',
        'MATH3D_RELEASE20_UPGRADE_PROFILE', 'MATH3D_RELEASE20_UPGRADE_SEED', 'MATH3D_RELEASE20_UPGRADE_RESULT',
        'MATH3D_RELEASE20_UPGRADE_EXPECTED_VERSION')) {
      Remove-Item "Env:$name" -ErrorAction SilentlyContinue
    }
  }
}

New-Item -ItemType Directory -Path $root | Out-Null
$registrationsBefore = @(Get-ProductRegistrations)
foreach ($item in $registrationsBefore) {
  $saved = Join-Path $root "registration-$($item.PSChildName).reg"
  & reg.exe export "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\$($item.PSChildName)" $saved /y | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not back up registration $($item.PSChildName)." }
}
$shortcutRoots = @([Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('Desktop'))
$shortcutBackup = Join-Path $root 'shortcut-backup'
New-Item -ItemType Directory -Path $shortcutBackup | Out-Null
$shortcutFiles = @(foreach ($directory in $shortcutRoots) {
  Get-ChildItem -LiteralPath $directory -Filter 'Math3D*.lnk' -Recurse -File -ErrorAction SilentlyContinue
})
$shortcutsBefore = @($shortcutFiles | ForEach-Object -Begin { $index = 0 } -Process {
  $saved = Join-Path $shortcutBackup "$index.lnk"; $index++
  Copy-Item -LiteralPath $_.FullName -Destination $saved
  [pscustomobject]@{ FullName = $_.FullName; Saved = $saved;
    Sha256 = (Get-FileHash -LiteralPath $saved).Hash.ToLowerInvariant() }
})

try {
  foreach ($item in $registrationsBefore) {
    Remove-Item -LiteralPath (Join-Path $registryRoot $item.PSChildName) -Recurse -Force
  }
  Invoke-Installer $old 'Published 1.7'
  $entry = @(Get-ProductRegistrations | Where-Object { $_.DisplayName -eq 'Math3D' })
  if ($entry.Count -ne 1 -or $entry[0].DisplayVersion -ne '1.7.0' -or
      $entry[0].UninstallString -notlike "*${install}*") { throw 'Disposable 1.7 registration is incomplete.' }
  $evidence.registryKeyBefore = $entry[0].PSChildName
  $evidence.checks.oldInstall = 'passed'; $evidence.checks.oldRegistration = 'passed'
  $oldExe = Join-Path $install 'Math3D.exe'
  $evidence.oldExecutableSha256 = (Get-FileHash -LiteralPath $oldExe).Hash.ToLowerInvariant()
  $seed = Invoke-Phase 'seed' $oldExe $profile $seedFile
  $evidence.checkpointSha256 = $seed.checkpointSha256
  $inventory = & node $inventoryScript $profile | ConvertFrom-Json
  if ($LASTEXITCODE -ne 0) { throw 'Could not inventory the seeded profile.' }
  Copy-Item -LiteralPath $profile -Destination $backup -Recurse
  $backupInventory = & node $inventoryScript $backup | ConvertFrom-Json
  if ($LASTEXITCODE -ne 0 -or $backupInventory.digest -ne $inventory.digest) { throw 'Profile backup differs.' }
  $evidence.profileInventorySha256 = $inventory.digest
  Copy-Item -LiteralPath $install -Destination $rollbackInstall -Recurse
  if ((Get-FileHash -LiteralPath (Join-Path $rollbackInstall 'Math3D.exe')).Hash.ToLowerInvariant() -ne
      $evidence.oldExecutableSha256) { throw 'Copied 1.7 executable differs.' }
  $evidence.checks.seedAndBackup = 'passed'

  # Keep the registered 1.7 product in place: this is the real same-identity update path.
  Invoke-Installer $probe 'Stable 2.0 probe'
  $entries = @(Get-ProductRegistrations)
  $stable = @($entries | Where-Object { $_.DisplayName -eq 'Math3D' })
  if ($entries.Count -ne 1 -or $stable.Count -ne 1 -or $stable[0].DisplayVersion -ne $ExpectedVersion -or
      $stable[0].PSChildName -ne $evidence.registryKeyBefore -or
      $stable[0].UninstallString -notlike "*${install}*" -or
      -not (Test-Path -LiteralPath (Join-Path $install 'Uninstall Math3D.exe') -PathType Leaf)) {
    throw '2.0 did not replace the registered 1.7 product in place.'
  }
  $evidence.registryKeyAfter = $stable[0].PSChildName
  $evidence.probeExecutableSha256 = (Get-FileHash -LiteralPath (Join-Path $install 'Math3D.exe')).Hash.ToLowerInvariant()
  if ($evidence.probeExecutableSha256 -eq $evidence.oldExecutableSha256) { throw '2.0 executable was not installed.' }
  $evidence.checks.stableIdentityUpdate = 'passed'
  $verify = Invoke-Phase 'verify' (Join-Path $install 'Math3D.exe') $profile (Join-Path $root 'verify.json')
  if ($verify.checkpointSha256 -ne $seed.checkpointSha256 -or
      $verify.checkpointBytes -cne $seed.checkpointBytes) { throw 'Graph Project changed after upgrade.' }
  $evidence.checks.projectAndSetting = 'passed'

  $uninstaller = Join-Path $install 'Uninstall Math3D.exe'
  $process = Start-Process -FilePath $uninstaller -ArgumentList @('/S', '/CURRENTUSER') -WindowStyle Hidden -PassThru
  if (-not $process.WaitForExit($InstallerTimeoutSeconds * 1000)) {
    Stop-Process -Id $process.Id -Force; throw '2.0 uninstaller launcher timed out.'
  }
  if ($process.ExitCode -ne 0) { throw "2.0 uninstaller exited $($process.ExitCode)." }
  $deadline = (Get-Date).AddSeconds($InstallerTimeoutSeconds)
  do {
    $registered = @(Get-ProductRegistrations).Count -gt 0
    $removers = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -like 'Uninstall Math3D*' })
    $settled = -not $registered -and $removers.Count -eq 0
    if (-not $settled) { Start-Sleep -Milliseconds 500 }
  } while (-not $settled -and (Get-Date) -lt $deadline)
  if (-not $settled -or (Test-Path -LiteralPath (Join-Path $install 'Math3D.exe'))) {
    throw '2.0 uninstall left product registration or executable behind.'
  }
  $afterUninstall = & node $inventoryScript $backup | ConvertFrom-Json
  if ($LASTEXITCODE -ne 0 -or $afterUninstall.digest -ne $inventory.digest) {
    throw '2.0 uninstall changed the pre-upgrade backup.'
  }
  $evidence.checks.uninstall = 'passed'
  Copy-Item -LiteralPath $backup -Destination $rollbackProfile -Recurse
  $rollback = Invoke-Phase 'rollback' (Join-Path $rollbackInstall 'Math3D.exe') $rollbackProfile (Join-Path $root 'rollback.json')
  if ($rollback.checkpointSha256 -ne $seed.checkpointSha256 -or
      $rollback.checkpointBytes -cne $seed.checkpointBytes) { throw '1.7 rollback did not reopen the exact Project.' }
  $evidence.checks.rollback = 'passed'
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
      if ($LASTEXITCODE -ne 0) { throw "Could not check registration $key." }
      if ((Get-FileHash $saved).Hash -ne (Get-FileHash $check).Hash) {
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
    $evidence.checks.originalHostStateRestored = 'passed'
  } catch {
    $restoreFailure = $_.Exception.Message
    $evidence.status = 'failed'; $evidence.checks.originalHostStateRestored = 'failed'
    $evidence.restoreFailure = $restoreFailure
  }
  New-Item -ItemType Directory -Path (Split-Path -Parent $EvidencePath) -Force | Out-Null
  $evidence | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $EvidencePath -Encoding UTF8
  Write-Host "Stable-identity probe evidence: $EvidencePath"
  if ($restoreFailure) { throw $restoreFailure }
}
