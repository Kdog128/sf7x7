# QA scripts

Headless Chromium with software WebGL (SwiftShader), driven by Playwright. Start the game first with `npm run dev` (port 3000, or set `QA_BASE`).

| Script | What it does |
|---|---|
| `capture.mjs` | Library used by the rest, plus the screenshot matrix CLI: starter city × time of day × camera × viewport. `node qa/capture.mjs --out qa/screenshots/<phase> [--cities market,mission] [--times day,night-real,night-neon] [--views angled,top,street] [--viewports desktop,mobile] [--map compact] [--fx 0]` |
| `ui-surfaces.mjs` | Every main UI surface through real clicks: start screen and options, each tool's options bar, Build categories, City panel tabs, overlays, Highlight view, building and road panels, menu, phone layout. |
| `fastforward.mjs` | Fast-forwards a starter city (Budget mode by default) and records residents, tier, treasury, satisfaction and draw calls at chosen years, with screenshots and a yearly series. `--pattern` lays a zoned block grid first. |
| `smartfill-audit.mjs` | Phase 12 Smart-fill audit: six kinds of area (plaza, park, waterfront, corner, empty block, hilltop), each cleared, prompted in plain English through Build › Smart-fill and screenshotted. `--mode before` drives the old Apply-then-drag flow, `--mode after` the Design preview with `?designmock=1`. Results and scores: `qa/SMARTFILL.md`. |
| `mcp-e2e.mjs` | Phase 13 end-to-end MCP check: a real game tab, `api/mcp.js` through the dev server and the live Supabase Realtime relay, driven by a scripted MCP client playing the `docs/MCP.md` example session. Needs `MCP_TOKEN` set for both the dev server and the script. Writes `session.json` (the transcript), screenshots and, with `--video`, a recording. |
| `citizen-check.mjs` | Phase 14 check in the real game: follow from a home's details, the day's order, moving legs on roads, fog and festival reactions, an IPO promotion and a shutdown, being priced out, save v3 round trip and a v2 save loading. Prints PASS or FAIL per check. |
| `patterns.mjs` | The scripted "players" for long runs: `grid`, `downtown`, `sprawl`, `transit`. |

For repeatable shots the scripts seed `Math.random`, hold the weather clear, fix the hour and step the frame clock with `window.advanceTime` instead of real time. Every run appends its browser console to `console.txt` beside its screenshots. If `pngquant` is installed, PNGs are shrunk with it.
