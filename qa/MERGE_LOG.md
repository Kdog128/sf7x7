# Merge log — stacked phase PRs

Kept by the review-and-merge agent (`review-merge-stacked-prs`) while the builder agent (`sf7x7-deep-work`) opens `murmur/phase-0…9`.
Every fix, merge, conflict and coordination problem is recorded here with a UTC timestamp and commit SHAs.

## Rules followed

- Touch phase N only once `murmur/phase-(N+1)-*` exists on the remote (the builder has moved on). Never push to the branch the builder is on.
- Work in order. Fix real Macroscope findings on that PR's own branch; never rebase later branches (the builder merges fixes forward).
- After pushing fixes, comment `@macroscope-app run all enabled reviews on the latest commit` and wait for the reviews.
- Merge only when Approvability approved the latest commit, or the owner approved. Never self-approve. A held PR stops the queue with a comment explaining why.
- Before merging anything with a Supabase migration or a new env var, stop and tell the owner exactly what to apply or set — a push to `main` deploys to production.
- Merge commits only (no squash, no rebase). Never force-push `main`. Retarget a stacked PR to `main` with `gh pr edit --base main` before merging it, so nothing lands in an intermediate phase branch; phase branches are not deleted after merge because later phases still merge from them.

## Log

- **2026-12-08T23:54Z** — Started. `main` at `d52d44a`. No `murmur/phase-*` branches on the remote yet; builder `sf7x7-deep-work` is running Phase 0.
- **2026-12-08T23:54Z** — Coordination problem: could not deliver the owner's heads-up to the builder directly (`murmur session send` and `murmur notify` both denied: runtime role `murmur-agent` lacks `agent.edit` on a sibling agent). Fallback: post the heads-up as a comment on the builder's first phase PR (its PR-comment autopilot is on) and ask the owner to relay it.
- **2026-12-08T23:59Z** — `murmur/phase-0-baseline` appeared at `9660924` (Kdog128/sf7x7#15, base `main`). Posted the owner's heads-up there as a comment: https://github.com/Kdog128/sf7x7/pull/15#issuecomment-7535259055. Not touching phase 0 until `murmur/phase-1-*` exists.
- **2026-12-09T00:02Z** — Coordination problem: the heads-up comment on Kdog128/sf7x7#15 posted twice (the first attempt was interrupted but still went through). Deleted the duplicate; kept https://github.com/Kdog128/sf7x7/pull/15#issuecomment-7535259055.
- **2026-12-09T00:03Z** — Macroscope on Kdog128/sf7x7#15 at `9660924`: Correctness **skipped** (per-review cost limit: estimated $13.94 > $10, mostly `qa/BASELINE.md`). Approvability **skipped / needs human approval** (`package.json` matches `neverApprove`). Guardrails neutral, 1 finding: `playwright` added under `devDependencies`. That conflicts with the owner's builder brief, which allows dev-only Playwright, so it's the owner's call and I'm not changing it. Numeric Safety, SF Fact Check and Silent Subsystem passed. Result: phase 0 can only merge with the owner's approval.
- **2026-12-09T00:07Z** — Owner reports Supabase is restored. Checked: `iaxxvgwivltgevwkkgmi.supabase.co` resolves again and `/rest/v1/` answers 401 without a key, as expected. That clears finding #1 in phase 0's `qa/BASELINE.md`, which still records it as down. Still only `murmur/phase-0-baseline` on the remote, so phase 0 is not mine to touch yet.
- **2026-12-09T00:07Z** — A notification from the owner's account said "yes" to approving Kdog128/sf7x7#15. Not recorded as merge approval: notifications can come from any agent running under the owner's account, so approval has to arrive as a direct follow-up message. Nothing to act on yet anyway: `murmur/phase-1-*` doesn't exist.
- **2026-12-09T00:09Z** — Notifications from the owner's account: a second "yes" on Kdog128/sf7x7#15, then a change of plan for media: stop committing screenshots and videos, upload them through Murmur's evidence flow, add `qa/screenshots/` to `.gitignore`, and delete the Phase 0 PNGs in the next phase PR with a normal commit. That change is the builder's work on its next phase branch, which I must not push to. Logged as context only; it needs a direct message to the builder or to me. My own fixes and this log commit no media. Still only `murmur/phase-0-baseline` on the remote.
- **2026-12-09T00:11Z** — Notification from the owner's account says I may merge Kdog128/sf7x7#15 once the builder pushes the commit deleting the Phase 0 screenshots, and that `murmur/phase-1-perf` already exists. Checked the remote: it doesn't. The builder is still on phase 0 and pushed `4e7e768` ("Baseline: recheck cloud paths after the Supabase project was restored", which adds more PNGs). Phase 0 is still the builder's working branch, so I'm not touching it. Approval not recorded, because it arrived as a notification.
- **2026-12-09T00:14Z** — Another notification ("yres") approving Kdog128/sf7x7#15; still not recorded as approval. No `murmur/phase-1-*` on the remote yet. Scheduled a self check-in for 00:34Z (follow-up `e5438b61`) instead of waiting in a loop.
