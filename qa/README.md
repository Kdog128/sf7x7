# QA scripts

Headless Chromium with software WebGL (SwiftShader), driven by Playwright. Start the game first with `npm run dev` (port 3000, or set `QA_BASE`).

| Script | What it does |
|---|---|
| `capture.mjs` | Library used by the rest, plus the screenshot matrix CLI: starter city × time of day × camera × viewport. `node qa/capture.mjs --out qa/screenshots/<phase> [--cities market,mission] [--times day,night-real,night-neon] [--views angled,top,street] [--viewports desktop,mobile] [--map compact] [--fx 0]` |
| `ui-surfaces.mjs` | Every main UI surface through real clicks: start screen and options, each tool's options bar, Build categories, City panel tabs, overlays, Highlight view, building and road panels, menu, phone layout. |
| `fastforward.mjs` | Fast-forwards a starter city (Budget mode by default) and records residents, tier, treasury, satisfaction and draw calls at chosen years, with screenshots and a yearly series. `--pattern` lays a zoned block grid first. |
| `patterns.mjs` | The scripted "players" for long runs: `grid`, `downtown`, `sprawl`, `transit`. |

For repeatable shots the scripts seed `Math.random`, hold the weather clear, fix the hour and step the frame clock with `window.advanceTime` instead of real time. Every run appends its browser console to `console.txt` beside its screenshots. If `pngquant` is installed, PNGs are shrunk with it.
