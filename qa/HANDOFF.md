# HANDOFF: Phases 12–16 (parallel track)

This file is the takeover prompt for **Phases 12–16** of the 7x7 deep-work task on **Kdog128/sf7x7**. Phases 0–11 belong to the builder agent `sf7x7-deep-work`, whose own `qa/HANDOFF.md` lives on its `murmur/phase-*` branches. When the two tracks meet in a forward merge, keep both: the builder's file first, then this one as its "Phases 12–16" section. Read all of it before you act, then keep `qa/LOG.md`, `CHANGELOG.md` and this file current at the end of every step, and push them.

Last updated: 2026-12-09 04:00 UTC, by `proceed-with-request` (Claude), at the end of Phase 16. All five phases of this track are done.

---

## 1. Status at a glance

| Phase | Branch | Base | PR | State |
|---|---|---|---|---|
| 12 Smart-fill 2.0 and AI auto-design | `murmur/phase-12-smartfill` | `main` | https://github.com/Kdog128/sf7x7/pull/17 | **Merged** by the owner (01:54) |
| 13 Play 7x7 from Claude over MCP | `murmur/phase-13-mcp` | phase 12 | https://github.com/Kdog128/sf7x7/pull/19 | **Done**, PR open |
| 14 Follow a citizen | `murmur/phase-14-citizen` | phase 13 | https://github.com/Kdog128/sf7x7/pull/20 | **Done**, PR open |
| 15 BART and transit overhaul | `murmur/phase-15-transit` | phase 14 | https://github.com/Kdog128/sf7x7/pull/23 | **Done**, PR open |
| 16 Bay Area landmarks and the 1915 World's Fair | `murmur/phase-16-landmarks` | phase 15 | https://github.com/Kdog128/sf7x7/pull/26 | **Done**, PR open |

**Exact next action:** none is left in Phases 12–16. Wait for the owner's review of Kdog128/sf7x7#19, Kdog128/sf7x7#20, Kdog128/sf7x7#23 and Kdog128/sf7x7#26. Fix review findings on the phase's own branch and merge them forward. When the builder's Phases 1–11 land on `main`, merge `main` forward into `murmur/phase-13-mcp` and on up the stack (section 2 lists the shared files; the save version is the likeliest conflict).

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
