# QA scripts

Headless Chromium with software WebGL (SwiftShader), driven by Playwright. Start the game first with `npm run dev` (port 3000, or set `QA_BASE`).

| Script | What it does |
|---|---|
| `capture.mjs` | Library used by the rest, plus the screenshot matrix CLI: starter city × time of day × camera × viewport. `node qa/capture.mjs --out qa/screenshots/<phase> [--cities market,mission] [--times day,night-real,night-neon] [--views angled,top,street] [--viewports desktop,mobile] [--map compact] [--fx 0]` |
| `ui-surfaces.mjs` | Every main UI surface through real clicks: start screen and options, each tool's options bar, Build categories, City panel tabs, overlays, Highlight view, building and road panels, menu, phone layout. |
| `fastforward.mjs` | Fast-forwards a starter city (Budget mode by default) and records residents, tier, treasury, satisfaction and draw calls at chosen years, with screenshots and a yearly series. `--pattern` lays a zoned block grid first. |
| `smartfill-audit.mjs` | Phase 12 Smart-fill audit: six kinds of area (plaza, park, waterfront, corner, empty block, hilltop), each cleared, prompted in plain English through Build › Smart-fill and screenshotted. `--mode before` drives the old Apply-then-drag flow, `--mode after` the Design preview with `?designmock=1`. Results and scores: `qa/SMARTFILL.md`. |
| `mcp-e2e.mjs` | Phase 13 end-to-end MCP check: a real game tab, `api/mcp.js` through the dev server and the live Supabase Realtime relay, driven by a scripted MCP client playing the `docs/MCP.md` example session. Needs `MCP_TOKEN` set for both the dev server and the script. Writes `session.json` (the transcript), screenshots and, with `--video`, a recording. |
| `citizen-check.mjs` | Phase 14 check in the real game: follow from a home's details, the day's order, moving legs on roads, fog and festival reactions, an IPO promotion and a shutdown, being priced out, save v3 round trip, a v2 save loading and a crafted save being ignored. Prints PASS or FAIL per check. |
| `transit-check.mjs` | Phase 15 check in the real game: BART locked until the East Bay opens, the BART and Caltrain presets, the share underground, line editing through the Transit tool (select, drag a stop, undo, vehicles, colour, extend, split), the Transit tab, the policy switch and a save round trip. |
| `transit-experiment.mjs` | Phase 15 experiment: the same Budget-mode city for 10 game years with no transit, with BART and two Muni lines, and with the network plus "Upzone near transit". Prints the year-10 table, writes `experiment.json` (a yearly series) and a screenshot of each city. |
| `landmarks-check.mjs` | Phase 16 check in the real game: Bay Area landmarks locked until their city opens (and the chip says why), all eight at their real sites in the right area, Mount Tam's summit shown with Marin, a World's Fair from the win through the opening, the tourism boom and the Exposition Tower it leaves, save version 4 round trip and a version 3 save loading. |
| `patterns.mjs` | The scripted "players" for long runs: `grid`, `downtown`, `sprawl`, `transit`. |
| `cloud-check.mjs` | Cloud paths with a fresh sync code (read-only): "Load a saved city", the menu's save list, the cloud example city. |
| `perf.mjs` | Perf matrix: draw calls, triangles, geometries, textures and frame cost per starter city × year × fx on/off × opening/far view, plus the Kdog cloud city. `--json` writes the rows. |
| `upload.mjs` | Uploads new or changed media from a screenshot folder through `murmur upload --pr-embed` and records file → URL in `qa/evidence/<phase>.json`. `--links file.md` points that report's `screenshots/<phase>/…` links at the uploads. |
| `pair.mjs` | One labeled before/after pair: the same scene, camera and hour from two servers (the previous phase and this branch), with PSNR. |
| `smoke.mjs` | `npm run qa:smoke`: each starter city boots, then real mouse input draws a street, zones and bulldozes. |
| `cloud-faults.mjs` | Phase 2: each cloud failure mode (offline, unreachable, timeout, server error, rejected) against a fake gateway; what the player sees and the console says. |
| `play-olympics.mjs`, `play-transit.mjs`, `play-sound.mjs` | Phase 4 playthroughs: the Olympics end to end, transit lines drawn and removed by hand, and every sound cue measured on the audio thread. |
| `balance-chart.mjs` | Phase 4: treasury over time for the balance runs, before and after tuning (`qa/balance/treasury.html`). |
| `play-permits.mjs`, `permits-pairs.mjs`, `permits-lot-pairs.mjs` | Phase 5: the permit queue played through, and its before/after pairs. |
| `climate-shots.mjs` | Phase 6: the Microclimate overlay, one Sunset street at 8am, 1pm and 6pm, and the Sunset vs the Mission at 6pm (`qa/MICROCLIMATE.md`). |
| `feed-shots.mjs` | Phase 7: the feed during a boom, a bust and a festival (template vs `?feedmock=1`), the menu setting, the phone view, a no-key run that must leave the console empty, and a recording (`qa/AIFEED.md`). `--only feeds,menu,nokey,video`. |
| `timelapse-shots.mjs` | Phase 8: a starter city fast-forwarded 20 years (with a scripted player zoning new districts) with the Timelapse dialog, playback and a `.webm` export in one recording; the phone dialog, the top bar pair, the no-MediaRecorder fallback and the snapshot cost on Low and High (`qa/TIMELAPSE.md`). |
| `visual-shots.mjs` | Phase 10: every starter at day and night on High (previous phase vs this branch), facade close-ups, the street camera, Low and Medium sameness (PSNR) and the cost at each preset (`qa/VISUAL.md`). `--only pairs\|close\|street\|same\|perf`. |
| `placement-audit.mjs` | Phase 11: a road arena beside Market Street; building snaps (setback, angle, corner rule, flicker, rows) and road snaps (junctions, extend-to-meet, minimum length, parallel, perpendicular, midpoint) measured and photographed (`qa/PLACEMENT.md`, `qa/placement/*.json`). `--label before|after --base URL [--video DIR]`. |
| `row-drag-check.mjs` | Phase 11: a row of police stations by mouse drag, then one undo. |

For repeatable shots the scripts seed `Math.random`, hold the weather clear, fix the hour and step the frame clock with `window.advanceTime` instead of real time. Every run appends its browser console to `qa/logs/<folder>-console.txt` (committed). If `pngquant` is installed, PNGs are shrunk with it.

**Media is not committed.** `qa/screenshots/` is gitignored. Each phase shares only before/after pairs of what it changed (same scene, camera and time of day), uploaded with `upload.mjs` and embedded in its PR. Changes with no visible effect, like perf fixes, are shown with before/after numbers instead. The full matrix runs only in the final QA phase. Check every image for secrets before uploading. `ui-surfaces.mjs` replaces the sync code with a placeholder before it photographs the menu.
