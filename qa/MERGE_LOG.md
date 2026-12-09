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
