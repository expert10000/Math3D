# CI queue operations

## Preserve coverage, eliminate superseded revisions

Gallery Quality, Kernel execution and Lab qualification, Architecture Explorer
Qualification, and Release 2.0 Flagship Source Evidence now group pull-request
runs by workflow and PR number and cancel earlier revisions of that same PR.
Each latest revision retains every existing trigger, job, platform, test,
timeout, artifact, and evidence step. Push and manually dispatched runs use
a unique run-and-attempt key; they are not coalesced with PR runs or each other.
Other workflow policies, release/installed qualification and branch protection
are unchanged.

Concurrency is local to a group, not a scheduler priority or a guarantee of
FIFO ordering. A workflow policy only takes effect when the new workflow
revision is used; existing outstanding runs can remain queued.

## Drain the existing queue

1. Take a read-only snapshot of open PRs and queued/current workflow runs.
   With authenticated GitHub CLI and jq, from the repository root:

   ```bash
   repo=expert10000/Math3D
   gh api --paginate "repos/$repo/pulls?state=open&per_page=100" | jq -s 'add' > /tmp/math3d-prs.json
   gh api --paginate "repos/$repo/actions/runs?event=pull_request&per_page=100" | jq -s '[.[].workflow_runs[]]' > /tmp/math3d-runs.json
   jq -n --arg repo "$repo" --slurpfile p /tmp/math3d-prs.json --slurpfile r /tmp/math3d-runs.json \
      '{repository:$repo,pullRequests:$p[0],runs:$r[0]}' | node tools/ci/plan-queue.mjs
   ```

   The planner fails closed for absent/ambiguous association, foreign forks,
   missing current-head replacement, non-PR evidence, running/completed old
   checks, and closed PRs. It does not mutate GitHub. Run its tests with
   `node --test tools/ci/plan-queue.test.mjs`.

2. For each reported obsolete run, re-read the exact PR head and exact workflow
   run and confirm the run is still queued and superseded, and the same-workflow
   replacement still exists. Only then cancel it in Actions or with
   `gh run cancel RUN_ID --repo expert10000/Math3D`. Never bulk-cancel by workflow
   name or branch prefix. Keep current-head, manual, push, installed and
   release evidence; preserve failed runs for diagnosis.
3. Check leading non-draft PRs targeting main before downstream PRs. Follow
   actual base branches, not numerical PR ordering. Do not repeatedly refresh
   an entire stack just to poll CI; unnecessary synchronize events create more
   queue pressure. Continue local acceptance while CI works.
4. Before merge, verify the expected head SHA, the actual current base, all
   required checks and other enabled protections; do not assume a missing
   workflow means success. Merge only qualified leading PRs. Retarget and
   refresh their direct dependants only as necessary, then require fresh
   relevant checks on a changed candidate. Never override protection or
   substitute a cancelled check for required qualification.

## Qualification

The policy change must be reviewed as a concurrency-only diff: removing
the new concurrency block from each of the four workflow files must produce
the original file byte for byte. Run the queue planner's tests, and allow all
normal checks on this policy PR to complete before merging.
