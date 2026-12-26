# Local native Codex continuation; no managed agent, no API key or automatic push.
[CmdletBinding()]
param(
    [string]$Repo = 'C:\Math3D-Astra',
    [string]$Hybrid = 'C:\Math3D-Hybrid',
    [switch]$CheckOnly,
    [switch]$Resume
)
$ErrorActionPreference = 'Stop'
$branch = 'astra/professional-modules-20261224'
$recovery = '41eb38551bb92e071ce1b57d5c3d28848057812b'
$roadmap = 'docs/HYBRID_CODEX_CONTINUATION.md'
function Invoke-CheckedGit {
    & git -C $Repo @args
    if ($LASTEXITCODE -ne 0) { throw "Git check failed: $args" }
}
$Repo = (Resolve-Path -LiteralPath $Repo).Path
$Hybrid = (Resolve-Path -LiteralPath $Hybrid).Path
$actualBranch = (Invoke-CheckedGit branch --show-current | Out-String).Trim()
if ($actualBranch -ne $branch) { throw "Expected branch $branch, found '$actualBranch'. Switch branches manually; no changes made." }
& git -C $Repo merge-base --is-ancestor $recovery HEAD
if ($LASTEXITCODE -ne 0) { throw 'Current HEAD is not descended from the recovered Astra commit. Fetch/reconcile manually.' }
$head = (Invoke-CheckedGit rev-parse HEAD | Out-String).Trim()
$dirty = @(Invoke-CheckedGit status --porcelain)
if ($dirty.Count -gt 0 -and -not $Resume) { throw 'Worktree is dirty. Review and preserve existing changes, then use -Resume to explicitly continue.' }
if (-not (Test-Path -LiteralPath (Join-Path $Repo $roadmap) -PathType Leaf)) { throw "Missing $roadmap. Fetch the continuation commit and fast-forward only." }
$server = Join-Path $Hybrid 'server.py'
$python = Join-Path $Hybrid '.venv\Scripts\python.exe'
$db = Join-Path $Hybrid 'data\repository.sqlite'
foreach ($file in @($server, $python, $db)) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing $file. Do not rebuild or overwrite the existing index." }
}
# Check the actual server's configured repository without reading the full repository.
Push-Location $Hybrid
try {
    $raw = & $python -c 'import json,server; print(json.dumps(server.repository_status()))'
    if ($LASTEXITCODE -ne 0) { throw 'Local MCP repository_status failed.' }
    $status = ($raw | Out-String).Trim() | ConvertFrom-Json
} finally { Pop-Location }
$indexedRepo = (Resolve-Path -LiteralPath $status.repository).Path
if ($indexedRepo -ine $Repo) { throw "MCP indexes '$indexedRepo', not '$Repo'. Correct isolation first." }
if ($status.indexed_files -le 0 -or $status.indexed_chunks -le 0 -or $status.dimensions -ne 768) { throw 'Repository index missing or incompatible.' }
# Fail rather than silently starting a paid or misconfigured run.
# Windows PowerShell 5.1 turns native stderr into ErrorRecords under Stop.
# Merge streams inside cmd.exe instead; Codex login status legitimately uses stderr.
$login = & cmd.exe /d /c 'codex login status 2>&1' | Out-String
$loginExit = $LASTEXITCODE
if ($loginExit -ne 0 -or $login -notmatch 'ChatGPT') { throw 'ChatGPT login is not confirmed. Sign in through ChatGPT manually; no agent launched.' }
$mcp = & cmd.exe /d /c 'codex mcp list 2>&1' | Out-String
$mcpExit = $LASTEXITCODE
if ($mcpExit -ne 0 -or $mcp -notmatch '(?im)^local-repo-intelligence\s+.*\benabled\b') { throw 'Local MCP is not enabled. Check codex mcp list manually.' }
try {
    $models = Invoke-RestMethod 'http://127.0.0.1:11434/api/tags' -TimeoutSec 5
} catch { throw 'Ollama not responding. Start ollama serve and retry.' }
$names = @($models.models | ForEach-Object { $_.name })
if (-not ($names -match '^nomic-embed-text(?::|$)') -or -not ($names -match '^qwen2\.5-coder:7b$')) { throw 'Required Nomic or Qwen 7B model is missing.' }
Write-Host "Branch: $actualBranch | HEAD: $head"
Write-Host "MCP: $($status.indexed_files) files, $($status.indexed_chunks) chunks | Ollama: ready | ChatGPT authentication: confirmed"
Write-Host 'No index rebuild; no managed API; no automatic push.'
if ($dirty.Count -gt 0) { Write-Host 'Resume mode: preserve and review existing uncommitted changes.' }
if ($CheckOnly) { return }
$prompt = @'
Read docs/HYBRID_CODEX_CONTINUATION.md and resume the existing Astra professional Mesh, Graph and Curves program from the current branch HEAD. Execute HC-01 through HC-06, reconciling existing AP obligations and completing the real remaining code, UI, mathematical and integrated workflow gaps. Use our local-repo-intelligence MCP first for discovery, bounded Qwen analysis where useful, and current source to verify. No full repo audit, no managed Agents API, no new branch or main merge, no automatic push. Commit each qualified slice locally and update docs/ASTRA_PROFESSIONAL_PROGRESS.md at each checkpoint. Continue autonomously until verified completion or a real blocker/session limit; preserve existing work and report missing evidence honestly. Start implementation now, not a new plan.
'@
Push-Location $Repo
try {
    & codex $prompt
    if ($LASTEXITCODE -ne 0) { throw "Codex exited with code $LASTEXITCODE. Check the last checkpoint before resuming." }
} finally { Pop-Location }
