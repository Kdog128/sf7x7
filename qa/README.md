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

For repeatable shots the scripts seed `Math.random`, hold the weather clear, fix the hour and step the frame clock with `window.advanceTime` instead of real time. Every run appends its browser console to `console.txt` beside its screenshots. If `pngquant` is installed, PNGs are shrunk with it.
