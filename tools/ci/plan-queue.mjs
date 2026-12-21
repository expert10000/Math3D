/** Read-only GitHub Actions queue audit. No cancellation or merge API calls. */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/i.test(value);
const sameRepo = (a, b) => typeof a === 'string' && a.toLowerCase() === b.toLowerCase();
const usableReplacement = new Set(['queued', 'in_progress', 'waiting', 'pending', 'requested', 'completed']);

/**
 * Input contains raw REST pull requests (open and closed if available) and raw
 * REST workflow runs for this repository. Missing evidence is never actionable.
 * Output is advisory; re-read the PR and run immediately before cancellation.
 */
export function planQueue({ repository, defaultBranch = 'main', pullRequests, runs }) {
  if (typeof repository !== 'string' || !repository.includes('/') ||
      !Array.isArray(pullRequests) || !Array.isArray(runs)) {
    throw new TypeError('Expected repository, pullRequests[], runs[]');
  }
  const open = pullRequests.filter(pr => pr.state === 'open' &&
    sameRepo(pr.head?.repo?.full_name, repository) &&
    sameRepo(pr.base?.repo?.full_name, repository) && sha(pr.head?.sha));
  const byNumber = new Map(open.map(pr => [pr.number, pr]));
  const byBranch = new Map(open.map(pr => [pr.head.ref, pr]));
  // Require an explicit, unambiguous PR association. Do not infer from a branch alone.
  const belongs = (run, pr) => run.event === 'pull_request' &&
    sameRepo(run.head_repository?.full_name, repository) &&
    run.head_branch === pr.head.ref && sha(run.head_sha) &&
    run.pull_requests?.length === 1 && run.pull_requests[0].number === pr.number &&
    Number.isSafeInteger(run.workflow_id) && Number.isSafeInteger(run.id);

  const obsoleteQueued = [];
  for (const run of runs) {
    if (run.status !== 'queued' || run.pull_requests?.length !== 1) continue;
    const pr = byNumber.get(run.pull_requests[0].number);
    if (!pr || !belongs(run, pr) || run.head_sha === pr.head.sha) continue;
    const replacement = runs.find(other => belongs(other, pr) &&
      other.id !== run.id && other.workflow_id === run.workflow_id &&
      other.head_sha === pr.head.sha && usableReplacement.has(other.status) &&
      (other.status !== 'completed' || other.conclusion === 'success'));
    if (!replacement) continue;
    obsoleteQueued.push({
      pr: pr.number, workflow: run.name, runId: run.id,
      obsoleteHead: run.head_sha, currentHead: pr.head.sha,
      replacementRunId: replacement.id,
    });
  }

  // Dependency roots are candidates for attention, NOT authorization to merge.
  // Stacked PRs must remain blocked until their actual base is retargeted to main.
  const priorities = open.map(pr => ({
    pr: pr.number,
    head: pr.head.sha,
    base: pr.base.ref,
    parent: byBranch.get(pr.base.ref)?.number ?? null,
    priority: pr.base.ref === defaultBranch && !pr.draft ? 'leading' : 'blocked',
  })).sort((a, b) => Number(b.priority === 'leading') - Number(a.priority === 'leading') || a.pr - b.pr);
  return { obsoleteQueued, priorities };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = JSON.parse(readFileSync(process.argv[2] ?? 0, 'utf8'));
  console.log(JSON.stringify(planQueue(data), null, 2));
}
