# HANDOFF: take over the 7x7 deep-work task

You're taking over a long-running task on **Kdog128/sf7x7** from another coding agent. This file is meant to be everything you need. Read all of it before you act. Then keep `qa/LOG.md` (timestamped entries for every start, finish, blocker, plan change and judgment call) and **this file** current at the end of every step, and push both, so the next agent can take over from you the same way.

Last updated: 2026-12-09 05:50 UTC, by `sf7x7-deep-work` (Claude): Phase 9 done, starting Phase 10.

---

## 1. Status at a glance

| Phase | Branch | PR | State |
|---|---|---|---|
| 0 Baseline audit | `murmur/phase-0-baseline` | https://github.com/Kdog128/sf7x7/pull/15 | **Merged** into `main` (`4e448d2`) by the owner. |
| 1 Performance | `murmur/phase-1-perf` | https://github.com/Kdog128/sf7x7/pull/18 (base `main`) | **Merged** into `main` by the owner (2026-12-09 04:34, the whole stack at once). Report: `qa/PERF.md`. |
| 2 Known bugs | `murmur/phase-2-bugs` | https://github.com/Kdog128/sf7x7/pull/21 (base `murmur/phase-1-perf`) | **Merged** into `main` by the owner (2026-12-09 04:34, the whole stack at once). Report: `qa/BUGS.md`. |
| 3 Test suite | `murmur/phase-3-tests` | https://github.com/Kdog128/sf7x7/pull/22 (base `murmur/phase-2-bugs`) | **Merged** into `main` by the owner (2026-12-09 04:34, the whole stack at once). `npm test` (56 tests, ~1 s), `npm run qa:smoke`. |
| 4 Untested paths and balance | `murmur/phase-4-coverage-balance` | https://github.com/Kdog128/sf7x7/pull/24 (base `murmur/phase-3-tests`) | **Merged** into `main` by the owner (2026-12-09 04:34, the whole stack at once). Report: `qa/PHASE4.md`. |
| 5 Permit queue and NIMBY | `murmur/phase-5-permits` | https://github.com/Kdog128/sf7x7/pull/25 (base `murmur/phase-4-coverage-balance`) | **Merged** into `main` by the owner (2026-12-09 04:34, the whole stack at once). Notes: `qa/PERMITS.md`. Save v3. |
| 6 Microclimates | `murmur/phase-6-microclimates` | https://github.com/Kdog128/sf7x7/pull/27 (base `murmur/phase-5-permits`) | **Merged** into `main` by the owner (2026-12-09 04:34, the whole stack at once). Notes: `qa/MICROCLIMATE.md`. |
| 7 Claude citizen feed | `murmur/phase-7-ai-feed` | https://github.com/Kdog128/sf7x7/pull/28 (base `murmur/phase-6-microclimates`) | **Merged** into `main` by the owner (2026-12-09 04:34, the whole stack at once). Notes: `qa/AIFEED.md`. |
| 8 Timelapse export | `murmur/phase-8-timelapse` | https://github.com/Kdog128/sf7x7/pull/33 (base `main`) | Done, PR open. Notes: `qa/TIMELAPSE.md`. |
| 9 Final QA and report | `murmur/phase-9-final-qa` | https://github.com/Kdog128/sf7x7/pull/34 (base `murmur/phase-8-timelapse`) | Done, PR open. `qa/FINAL_REPORT.md`, `qa/COMPARE.md`. |
| 10 Visual pass (added by the owner) | `murmur/phase-10-visual` | — | **In progress** (see section 5) |
| 11 Placement and snapping (added by the owner) | `murmur/phase-11-placement` | — | not started |
| 12–16 (added by the owner) | `murmur/phase-12-smartfill` … `murmur/phase-16-landmarks` | Kdog128/sf7x7#17 (Phase 12, merged) | **Not this track.** Owned by the parallel agent `proceed-with-request`; its handoff and the verbatim 12–16 brief are the second half of this file. |

**Exact next action:** create `murmur/phase-10-visual` from `origin/main`, merge `origin/murmur/phase-9-final-qa` (which carries Phase 8) and `origin/main`, then do Phase 10 as in section 5.

---

## 2. Environment and how to run things

- Repo: `https://github.com/Kdog128/sf7x7`. Plain JavaScript and three.js (vendored in `vendor/`), static files, no build step. `npm run dev` serves on port 3000 (set `PORT` for another).
- Install: `npm install` (Playwright is the only dev dependency). Chromium: the previous VM already had revision 1255 under `/opt/ms-playwright`. Elsewhere, run `npx playwright install --with-deps chromium`.
- Software WebGL: the scripts launch Chromium with `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`. There is no real GPU. Frame times are CPU (SwiftShader) numbers: compare them between branches only. The owner will test real-GPU frame rate on a MacBook Air.
- Optional tools: `pngquant` (the scripts shrink PNGs with it when it's installed) and `ffmpeg` (contact sheets, video frames). On Debian: `sudo apt-get install -y pngquant ffmpeg`.
- Test hooks in the game: `window.advanceTime(ms)`, `window.advanceDays(n)`, `window.render_game_to_text()`, `window.resumeRealtime()`. Added in Phase 1: `window.perfSample(n)`. URL flags: `?map=compact|real` (`bay` is retired), `?fx=0`, `?city=<shareId>`, `?example=kdog`, `?perf=1` (Phase 1 HUD), and the start-screen options, for example `?start=market&go=1&money=budget&era=1999&night=neon`.
- QA scripts (`qa/README.md` has the details): `capture.mjs` (matrix library and CLI), `ui-surfaces.mjs`, `fastforward.mjs` (+ `patterns.mjs`, scripted block-grid "players"), `cloud-check.mjs`, `perf.mjs` (Phase 1), `upload.mjs` (evidence upload). Each run appends its browser console to `qa/logs/<folder>-console.txt`, which is committed.
- To measure the baseline while working on a branch, serve another checkout on another port: `git worktree add ../wt-base murmur/phase-0-baseline && (cd ../wt-base && PORT=3001 node dev-server.mjs &)`, then run any script with `QA_BASE=http://localhost:3001`.
- Supabase: project `iaxxvgwivltgevwkkgmi` (URL and publishable key are in `js/cloud.js`). It was paused or down during the Phase 0 audit and the owner restored it at 2026-12-09 00:06 UTC. It works now.
- Murmur evidence upload: `murmur upload --pr-embed <file>` returns a URL you can embed. `node qa/upload.mjs qa/screenshots/<phase>` wraps it and records file → URL in `qa/evidence/<phase>.json`. If you don't have the `murmur` CLI, see section 7.

---

## 3. The original brief (verbatim)

> # 7x7 — Long-running deep-work task
>
> You're working on **Kdog128/sf7x7** ("7x7"). It's a browser-based 3D San Francisco city builder in the spirit of Cities: Skylines. It uses plain JavaScript and three.js (vendored under `vendor/`), static files, no build step. `npm run dev` starts `dev-server.mjs`. Saves go through Supabase RPC (`js/cloud.js`, `supabase/001_sf7x7_saves.sql`). The serverless endpoint `api/detail.js` calls Claude for Smart-fill. Read `progress.md` first. It's the build log, with every decision, known limit and untested path.
>
> This is a deliberately long, thorough task. Work through every phase below, in order, without stopping to ask me questions. If something blocks you, write it down in the log (see Reporting), pick the most reasonable path, and keep going. I care more about depth, evidence and honest notes than speed.
>
> ---
>
> ## Ground rules
>
> 1. **Branches and PRs.** Use one branch and one PR per phase, branched from `main`, with names like `murmur/phase-1-perf`. Keep each PR focused. Don't merge anything, don't force-push, and don't touch any other branch, including any open PRs.
> 2. **Supabase.** Don't change the schema, policies or functions of the live project. Other apps share that project, so never touch tables that don't start with `sf7x7_`. If you need cloud saves for testing, use a fresh sync code, then delete the rows you created when you're done. Mocking the RPC layer is preferred for automated tests.
> 3. **Secrets.** Never commit API keys, tokens or `.env` files. If a feature needs `ANTHROPIC_API_KEY`, read it from the environment, and build a mock or fallback so the feature works and can be tested without it.
> 4. **No new runtime CDNs.** Dev-only test tooling (Playwright etc.) is fine under `devDependencies`.
> 5. **Don't break saves.** Old save files (v1 and v2) must still load. If you change the save format, bump the version, write a migration, and test loading the old formats.
> 6. **Branding.** Keep existing names as they are. Anything new you add that would appear in a public share should work with the existing parody-name system.
> 7. **Stay in scope.** Do the phases below. Log any other ideas you have in `qa/IDEAS.md` instead of building them.
>
> ---
>
> ## Screenshots: how to take them
>
> Use Playwright with headless Chromium and software WebGL (`--use-angle=swiftshader` or `--use-gl=swiftshader`, whichever works). Use the existing test hooks: `window.advanceTime(ms)`, `window.advanceDays(n)`, `window.render_game_to_text()` and `window.resumeRealtime()`. URL flags: `?map=compact|bay`, `?fx=0`, `?city=ID`.
>
> - Save every screenshot under `qa/screenshots/<phase>/<NN>-<short-description>.png`, e.g. `qa/screenshots/phase-0/07-mission-night-topdown.png`.
> - Capture the browser console for every scripted run, and save it next to the screenshots as `console.txt`.
> - Each screenshot needs a one-line caption in that phase's report saying what it shows and what to look for.
> - Use **before/after pairs** for every visual fix or feature: same camera, same city, same time of day.
> - Put the key screenshots in each PR description (commit them and link them in the description).
>
> Write the capture logic once as a reusable script, `qa/capture.mjs` (city × time of day × camera × viewport), and reuse it in every phase.
>
> ---
>
> ## Phase 0 — Baseline audit (no code changes besides QA tooling)
>
> 1. Install, run the dev server, and confirm the game boots with no console errors.
> 2. Build `qa/capture.mjs` and capture a baseline screenshot set:
>    - All 4 starter cities (Market Street, The Mission, Outer Sunset, North Beach)
>    - × day and night (both Realistic and Stylized night modes)
>    - × angled view, top-down view, street level
>    - × 1440×900 desktop and 390×844 mobile
> 3. Capture every main UI surface: the start screen with each setup option, every toolbar tool and its options bar, the Build panel for each category, the City panel (every tab), overlays and legend, the More menu, the Highlight view, a building info panel and a road details panel.
> 4. Run a 20-game-year fast-forward on one starter city in Budget mode. Take screenshots at years 0, 5, 10 and 20, and record population, tier, money and satisfaction at each.
> 5. Write `qa/BASELINE.md`: what works, what looks broken or ugly, every console error, and your top 10 observations ranked by severity. Be blunt.
>
> Open PR: `murmur/phase-0-baseline` (QA tooling and the report only).
>
> ---
>
> ## Phase 1 — Performance
>
> `progress.md` says frame rate has never been measured on a real GPU, and one reading after a fast-forward showed about 2,040 draw calls and 8M triangles.
>
> 1. Add a dev-only perf HUD behind `?perf=1`. It should show FPS, frame time, `renderer.info` draw calls, triangles, geometries and textures, and sim step time.
> 2. Measure on each starter city at years 0, 5 and 20 of fast-forward, with post-processing on and off (`?fx=0`). Put the numbers in a table.
> 3. Profile and find the biggest costs. Then fix them, likely with some combination of:
>    - `InstancedMesh` or merged geometry for repeated buildings parts, street trees, lamps, cars and people
>    - LOD for buildings by distance (dropping window detail, rooftop clutter and crowns when zoomed out)
>    - frustum and distance culling for vehicles and pedestrians
>    - shared materials instead of one per building
> 4. Re-measure the same matrix. The PR needs a before/after table and before/after screenshots showing nothing looks worse.
> 5. Target at least a 50% cut in draw calls at year 20 with no visible quality loss at the default zoom. If you can't reach it, explain why.
>
> Open PR: `murmur/phase-1-perf`.
>
> ---
>
> ## Phase 2 — Known bugs
>
> Fix each one with: repro steps, a "before" screenshot or console log, the root cause in 1–3 sentences, the fix, and an "after" screenshot.
>
> 1. **Cloud save list CORS preflight error.** It failed twice in past testing, a retry was added and the cause was never found. Find the real cause. If it can't be reproduced, document what you tried and harden the code path (clear error state in the UI, backoff, no silent failure).
> 2. **Landmark placement on the Compressed and Bay Area maps.** Transamerica and Salesforce Tower don't place on Compressed and/or Bay Area. Find out whether it's overlap with starter content, footprint scaling, or the coordinate mapping.
> 3. **Water strip on the east edge of the Bay Area map.** It was fixed but never rechecked. Verify it, and fix it again if needed.
> 4. **Landmarks keep real size on compressed maps.** Decide whether they should scale and write down the reasoning. Implement it if it's clearly better.
> 5. Fix any other bug from your Phase 0 report that is severity-high and small (under ~100 lines).
>
> Open PR: `murmur/phase-2-bugs`.
>
> ---
>
> ## Phase 3 — Test suite
>
> There's only one test file right now (`tests/build-scroll.test.mjs`). Work out how it runs, then build a real suite.
>
> 1. Add `npm test` (Node's built-in test runner is fine).
> 2. Write unit tests for:
>    - growth sim: demand, tier thresholds (all 9 tiers), lot fitting, upgrades
>    - roads: snapping, intersection splitting, automatic bridge creation over water, curve creation
>    - zoning: brush, block fill, rectangle, de-zone
>    - traffic: routing on a small hand-built network, capacity by road type, junction lights versus stop signs, congestion increasing travel time
>    - saves: round trip for v1, v2 and current, junction overrides, rotated structure angles, a bad file rejected with a clear error
>    - undo/redo for roads, zones, bulldoze and fills
>    - tech waves: a boom raises land value near offices, a bust reverses it
> 3. Add `qa/smoke.mjs`, a Playwright smoke test that boots each starter city, does one road, one zone and one bulldoze, checks the console is empty, and saves screenshots.
> 4. Fix any bugs the tests uncover, as separate commits with clear messages.
> 5. Write a short `tests/README.md` covering how to run the tests and what they cover.
>
> Open PR: `murmur/phase-3-tests`.
>
> ---
>
> ## Phase 4 — Untested paths and balance
>
> `progress.md` lists these as never exercised. Play each one through in the browser with scripted input, screenshot every step, and fix what's broken:
>
> 1. Starting in the **1999 era**: correct styles, which teams exist that year, the dot-com wave.
> 2. **Hosting the Olympic Games** end to end, not just the bid and the vote.
> 3. **Drawing a cable car line and a ferry line by hand**, then **removing a transit line** and **undoing the removal**.
> 4. **Budget mode balance**: a 75,000-resident city banks money too quickly. Run 3 fast-forward simulations with different play patterns (dense downtown, sprawl, transit-heavy) for 20 game years each. Chart treasury over time, tune upkeep and taxes so money feels tight but fair, then rerun and show the new curves.
> 5. **Sound**: confirm the audio engine starts on first input and that each action sound fires. Capture with an analyser as `progress.md` describes.
>
> Write `qa/PHASE4.md` with the results for each path.
>
> Open PR: `murmur/phase-4-coverage-balance`.
>
> ---
>
> ## Phase 5 — Feature: Permit queue and NIMBY hearings
>
> This is the most "SF" mechanic missing.
>
> - Any building over a height threshold (start at about 8 floors; make it configurable) and every landmark or venue goes into a **permit queue** instead of starting construction right away.
> - Each application has a review time in game days that depends on height, neighborhood, historic district status and policies (height limits, any "streamlining" policy you add).
> - Nearby residents can file an **appeal** (more likely next to historic locks, Victorians and low-density zones; less likely in SoMa, downtown and industrial areas). An appeal adds a hearing and a delay, and the project might be denied.
> - The player can **fast-track** an application by spending money in Budget mode or political capital in Sandbox mode, with a satisfaction cost nearby.
> - UI: a Permits tab in the City panel listing each application with status, days left, appeal status, and Fast-track and Withdraw buttons. Lots under review show a "Proposed" sign on the map.
> - Feed posts for filings, appeals, hearings, approvals and denials, written in SF voice.
> - Policy hooks: "By-right housing" skips review for residential under the height limit; "Design review" adds time.
> - The whole system can be turned off on the setup screen and in the menu, and is off by default for existing saves.
> - Saves keep the queue. Write tests for the review timing and appeal odds.
>
> Screenshots: the queue UI, a Proposed lot, an appeal in the feed, and a fast-tracked tower going up.
>
> Open PR: `murmur/phase-5-permits`.
>
> ---
>
> ## Phase 6 — Feature: Microclimates
>
> Turn Karl the Fog from weather into a mechanic.
>
> - Build a fog-frequency field across the map: highest at the ocean side (Sunset, Richmond), lowest in the Mission, Potrero and Dogpatch, and varied by hills (Twin Peaks blocks fog to the east).
> - Fog lowers land value slightly and lowers satisfaction for some resident types. Sunny areas get a small boost for cafés, rooftop bars and outdoor events.
> - Festivals and Grand Prix events are more likely to have bad weather in foggy areas.
> - Add a Microclimate overlay showing the fog field, with a legend.
> - Make the visual fog bank follow the field (it rolls in from the west in the afternoon and burns off in the morning).
>
> Screenshots: the overlay, the same street at 8am, 1pm and 6pm, and the Sunset vs the Mission at the same moment.
>
> Open PR: `murmur/phase-6-microclimates`.
>
> ---
>
> ## Phase 7 — Feature: Claude-powered citizen feed
>
> - Add `api/feed.js`, following the pattern of `api/detail.js`. It takes a compact snapshot of the city state (neighborhoods, rent, satisfaction, recent events, current tech wave, traffic hotspots, the permit queue) and returns 5–10 short posts in an SF voice from varied handles.
> - Rate-limit it and cache it: call no more often than once per game season, and batch posts.
> - If there's no key or the call fails, fall back to the existing template posts quietly, with no errors in the console.
> - It's off by default, with a toggle in settings.
> - Write the prompt so it never names real private individuals, keeps to the parody-name system in share views, and stays PG-13.
> - Add a mock mode (`?feedmock=1`) that returns canned AI-style posts so the UI can be tested without a key.
>
> Screenshots: the feed in mock mode during a boom, a bust, and a big event.
>
> Open PR: `murmur/phase-7-ai-feed`.
>
> ---
>
> ## Phase 8 — Feature: Timelapse export
>
> - Record city growth automatically: save a small camera-locked snapshot of the city state every N game days.
> - Add a "Timelapse" button that plays the growth back from empty land to now with a fixed orbit camera, and exports it as a `.webm` using `canvas.captureStream()` + `MediaRecorder`. Fall back to an image sequence if the browser doesn't support that.
> - Offer 3 length presets (15s, 30s, 60s), with a title card showing the city name and final population.
> - Memory budget: cap the stored snapshots and thin them evenly when the cap is reached.
>
> Deliver: an example `.webm` export of a starter city fast-forwarded 20 years, committed under `qa/screenshots/phase-8/`, plus screenshots of the UI.
>
> Open PR: `murmur/phase-8-timelapse`.
>
> ---
>
> ## Phase 9 — Final QA and report
>
> 1. Rerun the full Phase 0 capture matrix on a branch that merges every phase branch together locally (don't push this branch).
> 2. Build `qa/COMPARE.md` with baseline vs final screenshots side by side for every shot in the matrix.
> 3. Rerun the perf matrix and the test suite. Report the numbers.
> 4. Write `qa/FINAL_REPORT.md`:
>    - a summary of each phase in 2–3 lines, with its PR link
>    - what you verified and how, and what you could **not** verify (be explicit; for example, anything that needs a real GPU or a real API key)
>    - every merge conflict or ordering dependency between the phase PRs, and the order you recommend merging them in
>    - remaining bugs, ranked
>    - your top 5 ideas from `qa/IDEAS.md`
> 5. Append a dated section to `progress.md` in the same style as the existing entries.
>
> Open PR: `murmur/phase-9-final-qa` (reports and `progress.md` only).
>
> ---
>
> ## Reporting
>
> - Keep a running log in `qa/LOG.md`. Add a timestamped entry each time you start or finish a step, hit a blocker, change your plan, or make a judgment call. I want to read this afterwards to see how you worked.
> - Each PR description should include what changed, why, how it was tested, screenshots, and known limits.
> - Write honestly. If something is half-done or a test is flaky, say so. Don't call anything verified unless you actually ran it.
>
> ## Done means
>
> - 10 PRs open (phases 0–9), each one passing `npm test` once it exists (from Phase 3 on)
> - A screenshot set for every phase, plus the side-by-side comparison
> - `qa/LOG.md`, `qa/BASELINE.md`, `qa/PHASE4.md`, `qa/IDEAS.md`, `qa/COMPARE.md` and `qa/FINAL_REPORT.md` written
> - No secrets committed, no Supabase schema changes, nothing merged

---

## 4. Rule changes since the brief (these override it)

In the order received. Where a later rule conflicts with an earlier one or with the brief, the later rule wins.

1. **2026-12-08 23:59, merge agent (relayed from the owner) on Kdog128/sf7x7#15.** Another agent, `review-merge-stacked-prs` (log: `qa/MERGE_LOG.md`, merged into `main` via Kdog128/sf7x7#14), reviews, fixes and merges the phase PRs while you work. **Before starting each new phase, merge the latest of the previous phase branch and of `main` into the new branch, resolve conflicts, and log them in `qa/LOG.md`. Don't undo fixes it pushed to earlier phase branches.** How this is applied: create `murmur/phase-N-…` from `origin/main`, then `git merge origin/murmur/phase-(N-1)-…` and `git merge origin/main`. Open the PR with **base = the previous phase branch**, so its diff shows only that phase; the merge agent retargets it to `main` before merging. The merge agent only touches phase N once phase N+1 exists on the remote, so push the new branch early. Never push to a branch the merge agent may be fixing, unless it is your current phase.
2. **2026-12-09 00:06, owner:** "supabase is restored." Cloud paths work again (rechecked; see `BASELINE.md` item 1).
3. **2026-12-09 00:09, owner:** no more media in the repo. Upload screenshots and videos through Murmur's evidence upload flow, so they show in the Murmur dashboard, and link or embed them in the PR description from there. Capture scripts and markdown reports stay in the repo. Add `qa/screenshots/` to `.gitignore` (done). In the next phase PR (Phase 1), delete the Phase 0 PNGs with a normal delete commit and no history rewrite (done in `09099f5`). **This overrides the brief's "commit them" and Phase 8's "committed under `qa/screenshots/phase-8/`": upload the `.webm` instead.** Console logs are text, so they're committed under `qa/logs/`.
4. **2026-12-09 00:09, owner, to the merge agent:** if Kdog128/sf7x7#15 isn't merged yet, hold it until the builder pushes the screenshot-delete commit, then merge. Don't rewrite `main`'s history. (The delete commit is pushed.)
5. **2026-12-09 00:12, owner: Phase 10, a visual pass after Phase 9.** Same rules (own branch, own PR, screenshots through Murmur uploads).
   - Lighting: SSAO (or N8AO), better shadow maps, an environment map so glass reflects the sky, and AgX or ACES tone mapping with a light color grade.
   - Materials: facade normal maps and detail textures generated in code (window depth, brick, stone), with subtle weathering and per-building color variation. No downloaded models or texture packs.
   - Up-close detail by level of detail: cornices, window frames, rooftop units, fire escapes when near; the current geometry when far.
   - Fix the Phase 0 visual issues: the bright teal night ground, and the street camera clipping into trees and lamps. **So Phase 2 doesn't fix these two.**
   - All new effects only on High and Ultra. Low and Medium must look and perform exactly as they do now.
   - Before/after screenshots for every starter city at day and night, and the perf HUD numbers before and after at each preset. You can't measure real-GPU frame rate; the owner will test that on a MacBook Air.
   - Consequence: Phase 9's final report lists Phases 10 and 11 as later PRs, and names the parallel 12–16 track. Update `FINAL_REPORT.md` in Phase 11. This track is done when Phase 11's PR is open. Phases 12–16 are the parallel agent's.
6. **2026-12-09 00:14, owner, screenshot rules from now on (replace the brief's screenshot section):**
   - Only show what you changed in that phase.
   - For each change, give **one** before/after pair of the same scene, same camera and same time of day, labeled with what changed.
   - Don't post a screenshot that looks the same as one already posted.
   - If a change has no visible difference (like a perf fix), skip the screenshot and show before/after numbers instead.
   - Skip the full screenshot matrix until the final QA phase (Phase 9). Phase 10's owner-specified before/after set (every starter city, day and night) still applies.
7. **2026-12-09 00:17, owner:** keep `qa/HANDOFF.md` (this file) up to date at the end of every step, as a complete, self-contained prompt for a different coding agent (Codex or OpenCode). If a run stops on limits, start a Codex or OpenCode task on the same repo with: *"Read qa/HANDOFF.md on the newest murmur/phase-\* branch and follow it exactly. Keep updating qa/LOG.md and qa/HANDOFF.md as you go."* (How to do that: section 7.)

8. **2026-12-09 00:54 and 01:29, owner:** "Phase 0 merging was my action. There's nothing to monitor, so stop watching CI and the deploy. Resume Phase 1 now from the 'Exact next action' in qa/HANDOFF.md. This run isn't finished until every phase is done. … Don't stop or wait for me between phases. Keep going until Phase 16's PR is open." So: don't watch CI or deploys after a merge, and go straight from one phase to the next.
9. **2026-12-09 01:29, owner: Phase 11 — Placement and snapping, after Phase 10 (verbatim):**
   > Audit first: script building and landmark placement on straight, curved and diagonal streets, at corners and between 2 close streets, and draw roads at odd angles near existing ones. Log every bad snap in qa/PLACEMENT.md.
   > Buildings: sit flush at a consistent setback; corner lots face the bigger street; follow the curve's direction; no flickering between streets; line up with neighbor fronts; drag to place a row. The ghost preview highlights the target street, shows valid or invalid, and says why. Keep Q/E/T, Shift and the "Snap to street" toggle.
   > Roads: angle snaps at 15/45/90°, parallel/perpendicular guides, midpoint and endpoint snaps, extend-to-meet, length and angle readouts, merge near-miss junctions, a minimum segment length.
   > Undo/redo and saves work for all of it. Rerun the audit and show before/after.

   **Phases 12–16:** both messages (00:54 and 01:29) said "Phases 12–16: [paste the contents of 7x7-additions-prompt.md]", with the placeholder never filled in. At 01:54 it turned out the owner gave that brief to a **parallel agent, `proceed-with-request`**, whose Phase 12 (Smart-fill 2.0, Kdog128/sf7x7#17) is already merged into `main`. Its handoff, with the verbatim 12–16 brief, is the second half of this file. **This track does Phases 1–11 only.** At each forward merge, keep both handoffs whole (this one first) and both `qa/LOG.md` sections. Expect shared-file conflicts in `js/ui.js`, `js/tools.js`, `js/main.js`, `style.css`, `index.html`, `js/save.js` and `js/city.js` (Phase 5 and Phases 14–16 both bump the save version: take the higher number and chain the migrations), `package.json` and `api/` (Phase 12 replaced `api/detail.js` with `api/design.js`; Phase 7 adds `api/feed.js`).

Judgment calls already made (keep them unless you have a reason; if you change one, log it):
- Repeatable shots: `Math.random` is seeded (mulberry32, seed 7) before any module runs, weather is clear, the hour is fixed (day 13:00, night 22:00), and the clock is stepped with `advanceTime`.
- Long fast-forwards use scripted players (`qa/patterns.mjs`) that call `game.roads.add` and write the zone arrays directly, because untouched starter cities stall at about 4,000 residents.
- The 160 Phase 0 PNGs were **not** bulk-uploaded (the owner cancelled three attempts). `BASELINE.md` links them at commit `4e7e768`, which works because history isn't rewritten.
- `playwright` as a dev dependency conflicts with the `.macroscope` guardrail "no new npm dependencies", but the brief explicitly allows it. It's listed under `## Waivers` in the PR.
- Every PR description starts with a **Problem** section, uses the title format `<title> [murmur:sf7x7/sf7x7-deep-work]`, and ends with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. Commits end with a `Co-Authored-By:` line for the agent. A non-Claude agent should use its own attribution.

---

## 5. Current phase: Phase 10 (visual pass)

Branch `murmur/phase-10-visual`: from `origin/main`, merge `origin/murmur/phase-9-final-qa` (which carries Phase 8) and `origin/main`. PR base: the newest open phase branch (`murmur/phase-9-final-qa` while Kdog128/sf7x7#34 is open), otherwise `main`. The owner's brief is in section 4, item 5 (verbatim). In short:
- **Lighting:** SSAO or N8AO, better shadow maps, an environment map so glass reflects the sky, AgX or ACES tone mapping with a light grade.
- **Materials:** facade normal maps and detail textures generated in code (window depth, brick, stone), subtle weathering, per-building colour variation. No downloaded models or texture packs.
- **Level-of-detail extras when near:** cornices, window frames, rooftop units, fire escapes.
- **Fix two Phase 0 issues:** the bright teal night ground, and the street camera in trees and lamps.
- **All new effects only on High and Ultra; Low and Medium look and perform exactly as now.**
- **Evidence:** before/after for every starter city at day and night; perf HUD numbers before and after at each preset. Note that real-GPU frame rate can't be measured here (the owner tests on a MacBook Air).

Notes for the build:
- **three.js is r183, vendored** in `vendor/three/` with only `EffectComposer`, `RenderPass`, `ShaderPass`, `UnrealBloomPass`, `OutputPass` and `MaskPass`. For ambient occlusion, vendor `GTAOPass` (or `SSAOPass`) and its shaders from the **same r183 release** under `vendor/three/postprocessing/`, keeping three's licence. That is not an npm dependency or a CDN. N8AO is a separate package, so prefer GTAO.
- **The post pipeline** is `js/post.js` (`makePost`: bloom, `GRADE` shader, `OutputPass`), built lazily in `main.js render()` when `game.fx`. Graphics presets: `game.setGfx(...)` and `game.life.setQuality(...)`. Find where low, medium, high and ultra differ (`grep -n "ultra" js/*.js`) and gate every new effect on high/ultra.
- **Tone mapping:** `renderer.toneMapping` (AgX is available in r183). It must not change Low or Medium, so set it per preset.
- **Environment map:** `PMREMGenerator.fromScene` of the sky (`js/sky.js`) once per hour of change, used as `scene.environment` for the window and glass materials (`js/buildings.js`, the facade shader around line 535). High and Ultra only.
- **Facade detail:** `js/buildings.js` already has a window shader (`pulse()` grid, `lod`). Add normal-like shading (window recess, brick or stone courses) in that shader behind a define or uniform that Low and Medium never turn on, and hash the per-building colour variation from `b.seed`.
- **Near detail:** extra instanced meshes (cornice strips, window frames, rooftop units, fire escapes) built per chunk only within about 300 m on High and Ultra, through the `Batcher` (`js/batch.js`) LOD machinery.
- **Night teal ground:** terrain colour at night (`js/terrain.js` ground shader and `SURVEY_GLSL`, `js/sky.js` night colours). The owner asks for this fix in general, not only on High; Phase 0 item 5.
- **Street camera:** `game.setCam('street')` in `main.js`. Step along the street until no tree, lamp or building is within about 12 m (idea 1 in `qa/IDEAS.md`).
- **Timelapse snapshots render through `render()`,** so they pick up the new look on High and Ultra. Check them.
- **Evidence:** `qa/pair.mjs` (`--before 3001 --after 3000`) for each starter at day and night, per preset; `qa/perf.mjs` or `window.perfSample` at Low, Medium, High and Ultra before and after. The owner rules apply: labelled pairs only for what changed.

## 6. Open problems and findings for later phases

From `qa/BASELINE.md`, top 10 (ranked):
1. Supabase was down during the audit and is restored now. The client still blames the player's connection for any failure, and a blind retry doubles every failed request. **Phase 2 item 1:** find the CORS cause (hypothesis: the project was paused, and requests that can't reach a working project show up as CORS failures), then harden the path with a clear error, backoff, and no silent failure.
2. **High: at 390 px the Menu and City panel buttons are off-screen.** The top bar is 489 px wide (Menu at x=449). Small CSS fix → **Phase 2 item 5.**
3. High (gameplay): growth stops once the zoned land is full. Upgrades are capped by tier and "centrality". Relevant to Phase 4 balance.
4. Street camera clips into trees and lamps → **Phase 10.**
5. Teal night ground → **Phase 10.**
6. Budget mode: roads and zoning are free, and money comes mostly from boom-year windfalls → Phase 4.
7. Mobile opening camera framed for a wide screen (low).
8. Land value and Satisfaction overlays tint all the empty land (low).
9. Fonts from `api.fontshare.com` (existing, not new).
10. Nits: "half the windows are lit" at 13:00, stacked event toasts, `?map=bay` silently falls back, empty Graphs tab at year 0, "Import from a file" centered on the start screen.

Other notes:
- The cloud example "Kdog's Project" loads with its saved speed (4x).
- `tests/build-scroll.test.mjs` runs with `node --test tests/build-scroll.test.mjs` (7 tests pass; `node --test tests/` fails on Node 22 because a bare directory isn't a test pattern). There's no `npm test` yet (Phase 3).
- `qa/IDEAS.md` has five ideas so far.

Half-finished work: none outside section 5.

Phase 9 facts for later: the trial merge of the parallel track's open PRs (Kdog128/sf7x7#19, #20, #23, #26) into `main` + Phase 8 conflicts in up to 13 files, including **`js/save.js` (v3 here vs v4 there)**. `qa/FINAL_REPORT.md` has the recommended order. No agent was reachable on this machine to tell, so it is recorded there and here. `qa/compare-sheets.mjs` builds baseline/final contact sheets. `qa/ui-surfaces.mjs` now handles the cloud example loading (it used to expect an error).

Phase 8 facts for later: `js/timelapse.js` (`makeTimelapse`: `day()`, `frame()`, `capture()`, `reset()`, `tl.shots`; `makePlayer`, `record`, `bindDialog`). Snapshots take one extra render every 2 game days, so Phase 10 changes to `render()` or post-processing also change snapshots; check them. `qa/timelapse-shots.mjs` (`--plan grid@0,downtown@6,sprawl@12`) makes a city that keeps growing for 20 years.

Phase 7 facts for later: `js/feedkit.js` (pure, shared by `api/feed.js` and the game), `js/aifeed.js` (`feedDay`, `stepFeed`, `snapshot`, `resetFeed`), `city.js` `parodize`, `post(text, kind, who, src)`. **Local dev servers must run without `ANTHROPIC_API_KEY`** (the VM's key belongs to the agent runtime): `env -u ANTHROPIC_API_KEY PORT=3000 setsid nohup node dev-server.mjs > /home/murmur/scratch/dev3000.log 2>&1 &`. Port 3001 serves the previous phase from the `/home/murmur/wt-p0` worktree (detached at the previous phase's head) for before/after pairs. `CHANGELOG.md` (started by the parallel track) has entries for Phases 7 and 12 only: Phase 9 should add entries for Phases 1–6.

Phase 6 facts for later: `js/climate.js` (`fogAt`, `fogCell`, `marine`, `reach`, `marineCover`, `badWeatherOdds`, `fogTexture`). The marine layer only runs with automatic weather; manual weather (every QA capture uses it) turns it off, so the Phase 9 matrix compares like with like. The fog bank costs 5 draw calls and about 8% frame time on SwiftShader when it shows.

Phase 1 facts for later: `js/batch.js` (`Batcher`, with `lod: { src, dist }`) draws buildings and furniture in 2×2-chunk blocks and roads in 4×4. Furniture is dropped beyond 2.6 km. `?perf=1` HUD; `window.perfSample(n)`. `qa/perf.mjs` is the perf matrix (about 25 minutes for everything; split with `--cities` and `--heavy 0`). `qa/pair.mjs` makes one labeled before/after pair. Phase 9 reruns `qa/perf.mjs` and compares with `qa/perf/before-*.json` and `after-*.json`.

---

## 7. If this run stops: starting a successor

If a run stops on limits, start a Codex or OpenCode task on the same repo with exactly this prompt:

> Read qa/HANDOFF.md on the newest murmur/phase-* branch and follow it exactly. Keep updating qa/LOG.md and qa/HANDOFF.md as you go.

With Murmur's `spawn` tool (MCP) the arguments are `workspace: "sf7x7"`, `repos: [{clone_url: "https://github.com/Kdog128/sf7x7"}]`, `backend: "codex"` (or `backend: "opencode"` with a model from `spawn_models`, for example `murmur-openai/gpt-5.3-codex`), `description:` the prompt above, and `out: "pr"`. "Newest branch" means the highest phase number on the remote: `git ls-remote origin 'refs/heads/murmur/phase-*'`.

---

<!-- Merged from main (Kdog128/sf7x7#17): the parallel track's handoff, kept whole as the "Phases 12–16" section, as it asks. -->

# Phases 12–16 (parallel track, agent `proceed-with-request`)

This file is the takeover prompt for **Phases 12–16** of the 7x7 deep-work task on **Kdog128/sf7x7**. Phases 0–11 belong to the builder agent `sf7x7-deep-work`, whose own `qa/HANDOFF.md` lives on its `murmur/phase-*` branches. When the two tracks meet in a forward merge, keep both: the builder's file first, then this one as its "Phases 12–16" section. Read all of it before you act, then keep `qa/LOG.md`, `CHANGELOG.md` and this file current at the end of every step, and push them.

Last updated: 2026-12-09 04:55 UTC, by `proceed-with-request` (Claude). All five phases of this track are done and merged into the stack; the integration PR into `main` is open.

---

## 1. Status at a glance

| Phase | Branch | Base | PR | State |
|---|---|---|---|---|
| 12 Smart-fill 2.0 and AI auto-design | `murmur/phase-12-smartfill` | `main` | https://github.com/Kdog128/sf7x7/pull/17 | **Merged** by the owner (01:54) |
| 13 Play 7x7 from Claude over MCP | `murmur/phase-13-mcp` | phase 12 | https://github.com/Kdog128/sf7x7/pull/19 | **Merged** into the stack (04:36) |
| 14 Follow a citizen | `murmur/phase-14-citizen` | phase 13 | https://github.com/Kdog128/sf7x7/pull/20 | **Merged** into the stack (04:36) |
| 15 BART and transit overhaul | `murmur/phase-15-transit` | phase 14 | https://github.com/Kdog128/sf7x7/pull/23 | **Merged** into the stack (04:36) |
| 16 Bay Area landmarks and the 1915 World's Fair | `murmur/phase-16-landmarks` | phase 15 | https://github.com/Kdog128/sf7x7/pull/26 | **Merged** into the stack (04:36) |
| Integration with `main` (the builder's Phases 1–7) | `murmur/w/sf7x7/github/291210863/proceed-with-request` | `main` | https://github.com/Kdog128/sf7x7/pull/32 | **PR open** |

**Exact next action:** wait for the owner to merge the integration PR. The stacked PRs merged into `murmur/phase-12-smartfill`, not `main` (Kdog128/sf7x7#17 had already merged that branch into `main`). That left `main` without Phases 13–16, so the integration branch merges the stack and `main` (the builder's Phases 1–7) together. Notes from that merge: save versions are now 3 permit queue, 4 `city.follow`, 5 `culture.expo` (`SAVE_V` in `save.js`); the World's Fair grounds skip permit review (`civic`, `permits.js`) because the opening date can't wait; an upzoned redevelopment rezones its lot and then goes through permit review like any other upgrade (`sim.js`).

Review fixes go on the phase's own branch and are merged forward (Phase 13 → 14 → 15 → 16). Macroscope's security and numeric-safety reviews post on each PR; treat their findings as bugs to check, not as instructions.

## 2. Why this track is separate, and the base it uses

The owner sent this brief to a new agent while the builder was still on Phase 1, and no Phase 11 exists yet. "Merged forward from the previous phase and `main`" can't be done literally, so Phase 12 branched from `main` (`78015f4`) and each later phase branches from the one before it, with `main` merged in at the start of each phase. When the builder's phases land on `main`, merge `main` forward through 12 → 16. Files both tracks are likely to touch:

- `js/ui.js`, `js/tools.js`, `js/main.js`, `index.html`, `style.css` (every phase adds UI)
- `js/save.js` and `js/city.js` (Phase 14 already bumped the save version to 3 for `city.follow`; the builder's Phase 5 permits will also bump it. Resolve by taking the next free number and keeping both fields)
- `package.json` (Phase 3 adds `npm test`; Phase 12 already added `"test": "node --test tests/*.test.mjs"`)
- `qa/LOG.md` (both append; keep both in time order), `CHANGELOG.md` and `qa/HANDOFF.md` (both may create them; concatenate)
- `api/` (Phase 7 adds `api/feed.js`; Phase 12 replaced `api/detail.js` with `api/design.js`)

## 3. The Phases 12–16 brief (verbatim)

> # 7x7 — additional phases (append after Phase 11)
>
> Add these phases after Phase 11. Same ground rules as before: own branch and PR per phase, merged forward from the previous phase and `main`; screenshots through Murmur's evidence flow, showing only what changed (before/after, no duplicates); `qa/LOG.md`, `CHANGELOG.md` and `qa/HANDOFF.md` kept current; nothing merged; no Supabase schema changes on the live project (migration files only).
>
> ## Phase 12 — Smart-fill 2.0 and AI auto-design
>
> Smart-fill today: drag an area, tick items, set density, and optionally send a text prompt to `api/detail.js` (Claude). Make it much better at designing places:
>
> 1. **Audit first.** Run Smart-fill on 6 kinds of area: a plaza, a park, a waterfront strip, a street corner, an empty block and a hilltop. Prompt it in plain English ("cozy plaza with a café feel", "Dolores Park on a Saturday"), record what looks wrong in `qa/SMARTFILL.md` with screenshots, and score each result 1–5.
> 2. **The agent plans, the game places.** Claude returns a structured layout plan (zones of the area, paths, focal point, seating that faces the views, tree rows along the edges, lighting spacing, fountain or stage placement, buildings that open onto the plaza) using a fixed JSON schema. The game checks every placement (no overlaps, inside the area, reachable from a street, valid ground slope), places it, and shows it as a **preview you can accept, re-roll or tweak**, applied as **one undo step**.
> 3. **Design rules baked in:** paths connect entrances, seating faces activity or views, nothing blocks sidewalks, density matches the slider, and the style matches the neighborhood (Mission murals and palms, Marina lawns, North Beach café tables).
> 4. **Bigger requests:** "design a waterfront park from the Ferry Building to Pier 39" works across a long area in segments.
> 5. **Cost guardrails:** a per-session cap, caching per area + prompt, and the existing non-AI Smart-fill as the fallback when there's no key or the cap is hit. Add a mock mode for tests.
> 6. Rerun the audit and show before/after for all 6 areas.
>
> ## Phase 13 — Play 7x7 from Claude over MCP
>
> Let Claude (or any MCP client) build in a running game.
>
> 1. **Pairing:** the game shows a short pairing code. A remote MCP endpoint (Vercel function, token-protected) relays commands to that game tab over a Supabase Realtime channel keyed by the code. Nothing persists server-side beyond the session.
> 2. **Tools:** `get_city_summary` (population, tier, demand, problems), `get_area` (what's in a box), `place_road`, `zone_area`, `place_structure`, `smart_fill` (Phase 12), `run_time` (advance N days) and `undo`. Read-only tools are always allowed. Building tools need the player to click "Allow AI building" in the game.
> 3. Every AI action shows in the feed with an "AI" tag and can be undone. Rate limits apply per pairing.
> 4. Write `docs/MCP.md` covering how to connect from Claude, with an example session: "lay a 4×6 grid south of Market, zone it mixed, add a plaza in the middle."
> 5. Use mock tests in CI. If you can't run a real Claude session in your VM, say so honestly.
>
> ## Phase 14 — Follow a citizen
>
> 1. Click any resident (or a "Follow someone" button) to pick a simulated person: name, job, home, workplace, rent, commute mode, favorite spots, mood.
> 2. **Their day plays out:** the camera follows them from home to commute to work to lunch to nightlife or home, on the real routes the traffic and transit models use. They react to fog, delays, a closed bridge or a festival.
> 3. **Their life responds to the city:** rent rises during a boom, they get priced out and move (to the Sunset, to Oakland), they change jobs when a startup dies, or they get a promotion when it IPOs.
> 4. A **life card** shows their history over the years, and their posts appear in the feed (in their own voice if the AI feed is on).
> 5. This has to stay cheap: simulate only the followed person in detail, and keep everyone else statistical.
>
> ## Phase 15 — BART and transit overhaul
>
> 1. **Real underground BART:** tunnels below ground level, stations with entrances, and the Transbay tube to the East Bay maps. BART unlocks with the nearby-city unlocks.
> 2. **Proper Muni Metro:** underground in the downtown core, on the surface outside it, with portals in between. Plus Caltrain from 4th and King down the peninsula edge.
> 3. **Line tools:** draw a line, then edit it by dragging stops, splitting, extending and recoloring. Lines get headways, vehicle counts and ridership.
> 4. **Transit simulation:** ridership from the trip model; crowding, bunching and delays; a transit tab with per-line ridership, on-time %, and crowding charts.
> 5. **Transit-oriented growth:** land value and allowed density go up near busy stations (an "upzone near transit" policy, like California's real transit-upzoning law). This also fixes the Phase 0 finding that growth stalls once zoned land is full.
> 6. Before/after: a city with no transit vs the same city with a BART line plus 2 Muni lines after 10 game years (population, commute times, satisfaction).
>
> ## Phase 16 — Bay Area landmarks and the 1915 World's Fair
>
> Keep the SF identity: no Eiffel Tower. Instead:
>
> 1. **Bay Area landmarks** for the nearby cities that unlock: Oakland (Fox Theater, Lake Merritt and its Necklace of Lights, Tribune Tower), Berkeley (Sather Tower, the Greek Theatre), Marin (Mount Tam's summit, the Sausalito houseboats), plus Treasure Island and Angel Island features. Recognizable by silhouette, at their real locations.
> 2. **Panama-Pacific Expo event:** SF really hosted the 1915 World's Fair (which is where the Palace of Fine Arts came from). Add a "World's Fair" event the player can bid for in any era. It builds temporary international pavilions (styled, not copies of real buildings), brings a tourism boom, and leaves one permanent landmark behind.
>
> ## Done means
>
> Phases 12–16 each have their own PR, with before/after evidence, tests for the new systems, and the log, changelog and handoff updated.

## 4. Rules in force

From the builder's original brief (the "same ground rules" the brief refers to) and the owner's later messages:

1. One branch and one PR per phase. Don't merge anything, don't force-push, don't touch other branches or open PRs.
2. Supabase: no schema, policy or function changes on the live project (migration files in `supabase/` only). Never touch tables that don't start with `sf7x7_`. Mock the RPC layer in tests.
3. Never commit keys, tokens or `.env` files. Features that need `ANTHROPIC_API_KEY` read it from the environment and work without it (mock or fallback).
4. No new runtime CDNs or npm runtime dependencies. Dev-only tooling is fine.
5. Don't break saves: v1 and v2 files must load. Changing the save format means bumping the version, writing a migration and testing the old formats.
6. Keep names; anything new that appears in a public share works with the parody-name system (`addParody` in `js/city.js`).
7. Stay in scope; ideas go to `qa/IDEAS.md`.
8. Media: never commit screenshots or video (`qa/screenshots/` is gitignored). Upload through Murmur's evidence flow (`murmur upload --pr-embed <file>`) and embed in the PR. Show only what changed in the phase: one before/after pair per change, same scene, camera and time of day, labelled. No duplicates. If a change has no visible difference, show before/after numbers instead.
9. Keep `qa/LOG.md` (timestamped entries for every start, finish, blocker, plan change and judgment call), `CHANGELOG.md` and this file current.
10. Repo guardrails (`.macroscope/`): no file past 700 lines (new systems get their own module), no per-frame allocations in the render or sim loop, save version bumps for format changes, no edits to `.macroscope/`, guard every division and normalisation against zero.

## 5. Environment

- `npm install`, then start the game with `npm run dev` (port 3000). **Stop and restart it through a PID file** (`/home/murmur/scratch/dev.sh` on the last VM). Never kill processes by pattern: the agent's own command line contains "dev-server" and a pattern kill ended the first session.
- Start the dev server without the agent runtime's Anthropic variables (`env -u ANTHROPIC_API_KEY -u ANTHROPIC_BASE_URL -u ANTHROPIC_CUSTOM_HEADERS -u ANTHROPIC_MODEL`). They are the agent's credentials, not the game's.
- `dev-server.mjs` now runs `api/<name>.js` for `/api/<name>`, the way Vercel does, so endpoints can be exercised locally. `DESIGN_MOCK=1` makes `api/design.js` answer with the built-in planner.
- Tests: `npm test`. QA scripts: `qa/README.md`. Software WebGL only (SwiftShader); frame times are only comparable between branches.
- To capture "before" shots from untouched code, serve a worktree of the base on another port: `git worktree add ../wt-main origin/main`, `PORT=3001 node dev-server.mjs` inside it, and run a script with `QA_BASE=http://localhost:3001`.
- Recordings: Playwright `recordVideo` through `openPage(browser, { video: dir })` in `qa/capture.mjs`; call `window.resumeRealtime()` after setup or the canvas won't animate. Inspect every distinct frame before uploading (`ffmpeg … -vf mpdecimate`, then tile).

## 6. Phase 12: what was built (done)

- `js/plan.js`: plan schema (`PLAN_SCHEMA`), `validatePlan`, the built-in planner (`localPlan`, `readPrompt`), the layout engine (`layout`) with every placement rule, and site encoding for the model. Pure, shared with `api/design.js` and the tests.
- `js/designer.js`: area → site, plan fetch (Claude, cache, 12-per-session cap, offline fallback, `?designmock=1`), free preview, Accept (charge once, one undo step), Re-roll, Density, Style, named places and stretches (`PLACES`), segmented big areas.
- `js/decor.js`: tiles (paving, lawn, path) that follow the terrain, palm, café table, kiosk, bandstand, playground, mural wall, lantern; small decor sitting among tiles draws their ground under itself. Registered through `defineStructures` in `js/structures.js`.
- `api/design.js`: Claude call with structured outputs, cached system prompt, limits, cache, mock mode. `api/detail.js` removed.
- UI: Build › Smart-fill has Design and Scatter tabs; `#designBar` shows the preview.
- Audit: `qa/SMARTFILL.md` (scores 1–2 before, 3–5 after). Tests: `tests/plan.test.mjs`, `tests/design-api.test.mjs`.
- Not verified: a live Claude plan (no game key on the VM), the function on a Vercel deployment, real-GPU frame rate with large designs.

## 6b. Phase 13: what was built (done)

- `api/mcp.js`: remote MCP server (Streamable HTTP, JSON responses), `MCP_TOKEN` auth (Bearer header or `?token=`), pairing code from `?pair=`, per-pairing limit, relays `tools/call` to the tab.
- `js/relay.js`: Supabase Realtime broadcast client (Phoenix v1 over `WebSocket`), used by the endpoint and the game. `js/cloud.js` now exports `SUPABASE`.
- `js/mcp-tools.js`: tool schemas, argument checks, pairing codes, the dispatcher (allow switch, 60 calls and 20 building calls a minute).
- `js/mcp.js`: Menu › Claude panel and the tools. AI steps are labelled "AI …"; feed posts use kind `ai` (tagged in `panels.js`). `undo.peek()` added.
- `docs/MCP.md`: how to connect and the example session. Tests: `tests/mcp.test.mjs`. End to end: `qa/mcp-e2e.mjs` (live relay, scripted client).
- Not verified: a real Claude session; `api/mcp.js` on a Vercel deployment (needs Node 22 for `WebSocket`).
- Review fix: anyone with the pairing code can post to the channel directly (the Supabase key is public), so the tab treats every relayed field as untrusted; only known tool names are rendered.

## 6c. Phase 14: what was built (done)

- `js/citizen.js`: the followed person (day plan on the game clock, routes from `life.route` and transit stops, reactions, seasonal life, marker, camera, life card `#lifeCard`). `js/citizen-rules.js`: the pure rules (jobs and pay, commute mode, rent and moving, careers, mood), tested in `tests/citizen.test.mjs`.
- Entry points: "Follow a resident" in a home's details (`ui.js`), More › Follow someone. `culture.quake` records `culture.lastQuake` (bridges close for two days at magnitude 6.2+). `city.follow` is saved; **save version is now 3**.
- `game.feedVoice(person, text)` is an empty hook: Phase 7's AI feed can rewrite citizen posts in their voice.
- Check: `qa/citizen-check.mjs` (13 checks in the real game, all passing).
- Review fix: a saved person goes through `checkPerson` (`citizen-rules.js`) before use, since shared cities and files can be crafted.
- Not verified: a bridge closure on a real cross-bay commute (needs Oakland open and a cross-bay route; the rule is in `planDay` and only the no-transit fallback text was read, not seen in play).

## 6d. Phase 15: what was built (done)

- `js/transit-model.js` (pure, tested in `tests/transit.test.mjs`): `TRANSIT` (capacity, speed, dwell, walk-up radius, pull per mode), `defaultVehicles`, `lineStats` (riders, boardings per stop, headway, round trip, crowding, on-time, bunching), `cleanLines` (saved lines are sanitised on load, since names, colours and ids reach HTML).
- `js/transit.js`: `PRESETS` (BART Daly City to 12th Street Oakland, Caltrain from 4th and King), `isUnder` (BART under the city and the bay, Muni Metro under the Market Street corridor), `unlocked` (BART with Daly City or Oakland, or 25,000 residents without nearby cities), and `makeTransit`: the daily simulation (`l.sim`, `l.hist`, `city.transitRiders`, busy stations over 250 boardings), the Transit tab (`panel`, `draw` for sparklines), editing (`addPreset`, `setVehicles`, `recolor`, `moveStop`, `split`, `extend`, all one undo step), and growth hooks (`todBonus`, `upzone`).
- `life.js`: BART and Caltrain vehicles, straight rail paths, tunnels (vehicles hidden underground), portals, station entrances, crowded lines dwell longer, line ribbons scaled with the camera distance. `city.js`: stop reach for the new types, busy stations stamp extra reach (land value), the `transitUpzone` policy, vehicle running costs, fares. `sim.js`: near a busy station with the policy on, a lot's cap is the tier's cap plus the station bonus (centrality no longer applies), and light lots redevelop as the dense zone.
- UI: the Transit tool's type row gained BART and Caltrain, a selected line shows Extend, Split, Vehicles and colours, and line chips select lines (`ui.js`, `tools.js`); the City panel has a Transit tab (`panels.js`).
- Checks: `qa/transit-check.mjs` (16 checks), `qa/transit-experiment.mjs` (the 10-year comparison).
- Not verified: frame rate on a real GPU with many vehicles; commute-time effects in a large city (the test city is small, so commutes stay near 7 minutes); BART's East Bay surface track on the Bay map's real Oakland streets (it runs straight between stations).

## 6e. Phase 16: what was built (done)

- `js/bayarea.js`: eight landmarks at their real sites, flagged `bay` with an `area` key: Fox Theater, Tribune Tower and Lake Merritt (Oakland); Sather Tower and the Greek Theatre (Berkeley); the Sausalito houseboats (`water: true`, built on open water) and the Angel Island Immigration Station (Marin); Treasure Island Building One (San Francisco). Lake Merritt draws its water, path, lawn and the Necklace of Lights per cell, following the terrain. `makeSummit` adds Mount Tam's radar dome and Gardner Lookout to the scene while Marin is open.
- `js/terrain.js`: `TAM` (the peaks and ridge) and `farY`, the far backdrop's height with Tam's massif blended in. Inside the map nothing changes.
- `js/expo.js` and `js/expo-rules.js`: the World's Fair. `culture.expo` holds the state (stage 0 none, 1 bid, 2 won, 3 lost, 4 open, 5 hosted). Structures: `expo` (the grounds, `needs: 'expo'`, drawn by stage: construction, then pavilions) and `expotower` (hidden, what stays). `makeExpo(game)` gives `bid`, `day` (called from `sim.onDay`), `panel` (City panel › Events) and `checks`.
- `place.js` `lockWhy(c)`: the reason a structure can't be built yet; `ui.js` greys chips and writes the reasons in the bar. `culture.js`: achievements `bayarea` and `fair`; "Tour guide" counts only the original 12 landmarks. **Save version is now 4** (`culture.expo`, only finite numbers are read back).
- Checks: `qa/landmarks-check.mjs` (15 checks). Tests: `tests/expo.test.mjs`.
- Not verified: frame rate on a real GPU with Lake Merritt's 5,000 tiles (one chunk, built once); the fair in a city that has to build roads round the grounds (the check places them on open land at the Marina).

## 7. Open problems and notes for the next phases

- The Menu button is off-screen on phones (Phase 0 finding, the builder's Phase 2 fixes it), so Menu › Claude is unreachable on a 390 px screen until that lands.
- Phase 14's "in their own voice if the AI feed is on" depends on the builder's Phase 7 (`api/feed.js`), which doesn't exist on this track. Build the hook so it works with templates now and uses the AI feed once Phase 7 merges.
- Phase 15 point 5 (the Phase 0 growth stall, `qa/BASELINE.md` finding 3) is addressed through transit: without transit or the policy a full city still flattens, by design. If the builder's later phases change `levelCap` in `sim.js`, keep the station bonus path.
- The line colour palette fails the dataviz chroma and normal-vision checks for some neighbouring pairs; names are printed next to every bar, so colour is never the only cue. A palette change would be its own small task.
- Undo does not refund money for anything (existing behaviour); Smart-fill follows it.
