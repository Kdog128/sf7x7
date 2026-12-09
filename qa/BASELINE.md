# Baseline audit (Phase 0)

Run on 2026-12-08 against `main` at `d52d44a`, in headless Chromium 159 with SwiftShader (software WebGL through ANGLE and Vulkan). No real GPU was available, so every frame-rate or visual-quality judgment here is about the software renderer. Screenshots are in [`qa/screenshots/phase-0/`](screenshots/phase-0/), and the console from every scripted run is in [`console.txt`](screenshots/phase-0/console.txt).

How the shots were made: `qa/capture.mjs` (the city × time × camera × viewport matrix), `qa/ui-surfaces.mjs` (every UI surface, driven by real clicks and taps) and `qa/fastforward.mjs` (the 20-year runs). `Math.random` is seeded, weather is held clear and the hour is fixed, so the same command on another branch gives a comparable shot. Quick tips are turned off in the matrix so they don't cover the city. They are shown in the UI set instead.

## Top 10 observations, most severe first

1. **Critical at the time of the audit, since fixed by the owner: cloud saves were down because the Supabase project didn't resolve.** During the audit, `iaxxvgwivltgevwkkgmi.supabase.co` returned NXDOMAIN from Google and Cloudflare DNS (Supabase removes the record while a project is paused). Every cloud path failed: the save list in the menu, Save, "Load a saved city", share links (`?city=`), and the "Kdog's Project" example (shots 82, 83, 131, 141). The owner restored the project at 2026-12-09 00:06 UTC. Rechecked straight away: the CORS preflight answers 200 with `Access-Control-Allow-Origin: *`, the list loads for a fresh sync code, and the example loads in about 1 s (shots 158–160). Two client problems remain for Phase 2. First, the error message (*"Could not reach the save server. Check the connection and try again."*) blames the player's connection, whatever the cause. Second, the single blind retry doubles every failed request. A paused project also explains the old "CORS preflight error" in `progress.md`: when a request can't reach a working project, the browser often reports it as a CORS failure. That's a hypothesis, to be tested in Phase 2.
2. **High: on a phone the Menu and City panel buttons are off-screen.** At 390 px the top bar is 489 px wide. The Menu button sits at x=449 and City panel at x=395 (shot 136). The only ways in are the collapse chevron, which brings back Menu but hides City panel (shot 140), or tapping the feed ticker, which opens the City panel on Feed (shot 139). `progress.md` lists "390 px layout" as verified, so this probably regressed with the "Layout v2" CSS block (the `.top-right` row doesn't wrap or shrink).
3. **High (gameplay): growth stops once the zoned land is full, and stays stopped.** Market Street left alone in Budget mode goes from 3,858 to 4,116 residents in 5 years, then to 4,122 at year 20 (shots 142–149). With a scripted 10 × 8 block grid (7,496 zoned cells) it reaches 8,516 by year 5 and 8,524 at year 20 (shots 150–157). Residential demand is still +0.51 at year 20. The cause: the 294 "frontier" dark-residential cells left over are 1-cell slivers (99 are blocked behind built lots, 77 behind unzoned cells; only 27 could fit a 2 × 2 lot). The upgrade path is capped by tier (a Town caps buildings at level 3) and by "centrality", the share of dark-zoned buildings within about 230 m. In a mixed district that share stays under 0.15, so 181 of 181 dark-residential buildings stay at level 1. A city that has filled its zoning can't densify its way to the next tier. That may be intended ("zone more"), but a 15-year flat line reads as broken.
4. **Medium: the street-level camera stands inside street trees and lamp posts.** The camera snaps onto the nearest street at 55 m distance and 0.14 rad pitch, so on some streets trees and a lamp head fill a third of the frame (shot 3, Market Street by day; the other cities land on clearer kerbs, shots 12, 21, 30). It never checks what's on the kerb.
5. **Medium: the night ground is a bright, flat teal.** In both night modes the unbuilt land and the block interiors render as saturated blue-green (shots 4–9), brighter than the buildings. From the top-down camera the buildings barely read (shots 5, 8, 14, 17). The lamp pools and windows look good. The ground color is what makes night look off.
6. **Medium (balance): Budget mode charges nothing to build roads or zone.** Roads only add upkeep (`roadsLen × 0.00006` a day), and zoning is free. Most of the money in the 20-year runs comes from one-off windfalls rather than taxes: in the grid run the treasury jumps from 15,211 to 21,836 to 26,941 to 33,817 across 2034–2037 during the robotics boom (startup IPO cash in `tech.js`), while daily net income is about 70. Phase 4 will chart this properly.
7. **Medium: the mobile opening camera is framed for a wide screen.** On 390 × 844 each starter city's opening view cuts the district off at the left edge and leaves the bottom half of the screen as empty grass (shots 37, 46, 55, 64). `buildPreset` sets yaw, pitch and distance without looking at the aspect ratio.
8. **Low: the Land value and Satisfaction overlays tint the whole map.** Both paint every land cell, including kilometres of empty grass, in the middle of their ramp (shots 117 and 123), so the city itself doesn't stand out. Density, Traffic and Noise are faint at this zoom (118, 119, 121).
9. **Low: the game always loads fonts from a third-party CDN.** `index.html` loads Gambetta and Switzer from `api.fontshare.com` on every page load. This is existing behavior, not new, and the rules say no *new* CDNs. If it is blocked, the UI falls back to system fonts. In headless Chromium the Switzer letter spacing looks uneven at 2× (for example "Win ter", "residen ts" in the mobile shots). That may be a rasterizer artifact, so I'm not filing it as a bug.
10. **Low: assorted copy and state nits.** The opening feed post says "Half the windows are lit already" at 13:00. During a fast-forward three event toasts stack at the top centre and sit over the city (shots 144–157). `?map=bay` silently falls back to the region map. The Bay Area map was retired, so links using it now land on a different map without saying so. The Graphs tab is empty at year 0 with no "no history yet" text (shot 115).

## What works

- Cloud, after the owner restored the project: "Load a saved city" and the menu list read an empty list for a fresh sync code with no error (shots 158, 159). "Kdog's Project" loads from its share link in about 1.1 s with 676,522 residents, 150,852 buildings and 4,174 road segments in 2128 (shot 160). Its saved camera view draws 393 calls and 4.3M triangles in one frame. That's the scale the 2,040-draw reading in `progress.md` came from, so Phase 1 uses it as the heavy case.

- Boot: the loading veil is gone in about 6.5 s on the region map, 3.2 s on the real-scale map. There are no console messages of any kind during boot or the whole matrix (see `console.txt`).
- All four starter cities open on the region map, at day and at night in both night modes, from all three cameras, at both viewports. Each matches its description (Market Street towers, Dolores Park in the Mission, N Judah through the Sunset, Coit Tower in North Beach).
- `?map=compact` (the Mission) and `?map=real` (Market Street) boot and build their starter cities with no console output. `?fx=0` (North Beach) works.
- Every toolbar tool shows the right options bar: Roads (Straight, Curve, Blocks, Copy, Upgrade), Zones (Brush, Block fill, Rectangle), Build (Parks and decor, Services, Landmarks, Nightlife, Sports, Smart-fill), Transit (Bus, Cable car, Metro, Ferry, with the starter's three lines as removable chips), Terrain (Raise, Pier), Bulldoze, and Disasters from the More menu.
- All nine City panel tabs render: Economy, Neighborhoods, Feed, Startups, Nightlife, Sports, Events, Graphs and Awards.
- All eight overlays render with a legend. The Highlight view draws its beams and Next flies the camera to a hit.
- Building info (clicking the tallest building on screen) and road details (clicking an avenue) open with complete data, including junction controls and the type buttons.
- The menu, its "Sync code and files" and "More settings" sections, the time-of-day and weather pop-overs all open correctly.
- Fast-forward is stable: 80 game days run in 30–50 s of wall time with no errors, the tier changes (Village to Town) and the tech waves cycle (AI bust, robotics boom, fusion boom).

## What looks broken or ugly

Covered in the top 10 above. Also:
- The 1999 era starts with no errors (year 1999, empty "Street grid" start). The full era check is Phase 4.
- Highlight beams are drawn through the overlays pop-over (shot 125). They're 3D, so this is expected, but the open pop-over hides the beams on the right.
- On the start screen, "Import from a file" under the cloud list is centered in the card while everything else is left-aligned (shot 158).
- A loaded save resumes at its saved speed; the example opens at 4x.
- At 390 px the zone and build option rows scroll sideways, and the last chip is cut off mid-word ("In…"), which is the only hint that you can scroll (shots 137, 138).

## Console errors

There were no errors, warnings or page errors in any run, except the cloud calls failing on DNS:

```
[requestfailed] https://iaxxvgwivltgevwkkgmi.supabase.co/rest/v1/rpc/sf7x7_get_shared net::ERR_NAME_NOT_RESOLVED   (Kdog's Project example; ?city= share link)
[requestfailed] https://iaxxvgwivltgevwkkgmi.supabase.co/rest/v1/rpc/sf7x7_list net::ERR_NAME_NOT_RESOLVED         (Load a saved city; opening the Menu)
[error] Failed to load resource: net::ERR_NAME_NOT_RESOLVED                                                         (Chrome's echo of each)
```

Each one appears twice per attempt because `cloud.js` retries once after 700 ms. After the project was restored, the cloud check run (shots 158–160) logged no console messages at all.

## 20-year fast-forward, Market Street, Budget mode

Read at the opening camera after each checkpoint. "Draws" and "tris" are from that one rendered frame in SwiftShader (the Phase 1 perf HUD will measure them properly).

**Left alone** (`node qa/fastforward.mjs --city market --years 0,5,10,20`, 30 s of wall time):

| Year | Date | Residents | Tier | Jobs | Buildings | Treasury | Income/day | Spend/day | Satisfaction | Economy | Draws | Triangles |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 2025 | 3,858 | Village | 1,662 | 357 | $4,000 | 0 | 0 | 70% | calm | 154 | 904K |
| 5 | 2030 | 4,116 | Village | 1,666 | 420 | $4,120 | 58 | 57 | 67% | AI wave bust | 147 | 893K |
| 10 | 2035 | 4,122 | Village | 1,775 | 423 | $4,197 | 78 | 68 | 64% | Robotics boom | 146 | 894K |
| 20 | 2045 | 4,122 | Village | 1,775 | 423 | $13,278 | 114 | 95 | 63% | Fusion boom | 149 | 894K |

**With a scripted 10 × 8 block grid zoned at year 0** (`--pattern grid`, 178 road pieces, 7,496 zoned cells, 49 s):

| Year | Date | Residents | Tier | Jobs | Buildings | Treasury | Income/day | Spend/day | Satisfaction | Economy | Draws | Triangles |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 2025 | 3,861 | Village | 1,662 | 358 | $4,000 | 0 | 0 | 70% | calm | 164 | 933K |
| 5 | 2030 | 8,516 | Town | 3,722 | 1,366 | $11,134 | 85 | 58 | 60% | AI wave bust | 173 | 1.02M |
| 10 | 2035 | 8,524 | Town | 3,722 | 1,368 | $21,836 | 118 | 69 | 57% | Robotics boom | 175 | 1.02M |
| 20 | 2045 | 8,524 | Town | 3,780 | 1,373 | $35,541 | 169 | 97 | 55% | Fusion boom | 180 | 1.02M |

Year-by-year treasury, grid run: 4,627 · 4,721 · 7,901 · 11,016 · 11,134 · 11,254 · 11,416 · 14,244 · 15,211 · 21,836 · 26,941 · 33,817 · 33,953 · 34,059 · 34,269 · 34,456 · 34,632 · 34,938 · 35,229 · 35,541. The steps are boom-year windfalls; between them the treasury grows by about 100–300 a year.

`progress.md` mentions 2,040 draw calls and 8M triangles after a fast-forward. Neither run here gets near that, because neither city grows past 8,500 residents. That reading must have come from a much larger, hand-zoned city. Phase 1 needs a bigger scripted city to reproduce it.

## Screenshots

| # | What it shows and what to look for |
|---|---|
| [01](screenshots/phase-0/01-market-day-angled-desktop.png) | Market Street, 13:00, opening camera of the starter city, 1440×900. Look for: district scale against the empty land around it. |
| [02](screenshots/phase-0/02-market-day-top-desktop.png) | Market Street, 13:00, top-down camera, 1440×900. Look for: empty zoned cells (pale squares) inside the blocks; zoning past the outer streets. |
| [03](screenshots/phase-0/03-market-day-street-desktop.png) | Market Street, 13:00, street-level camera, 1440×900. Look for: look for the camera standing inside street trees and lamp heads. |
| [04](screenshots/phase-0/04-market-night-real-angled-desktop.png) | Market Street, 22:00, Realistic night, opening camera of the starter city, 1440×900. Look for: window lights, lamp pools along streets, teal ground. |
| [05](screenshots/phase-0/05-market-night-real-top-desktop.png) | Market Street, 22:00, Realistic night, top-down camera, 1440×900. Look for: buildings barely read from above at night; the ground is a bright teal. |
| [06](screenshots/phase-0/06-market-night-real-street-desktop.png) | Market Street, 22:00, Realistic night, street-level camera, 1440×900. Look for: look for the camera standing inside street trees and lamp heads. |
| [07](screenshots/phase-0/07-market-night-neon-angled-desktop.png) | Market Street, 22:00, Stylized night, opening camera of the starter city, 1440×900. Look for: window lights, lamp pools along streets, teal ground. |
| [08](screenshots/phase-0/08-market-night-neon-top-desktop.png) | Market Street, 22:00, Stylized night, top-down camera, 1440×900. Look for: buildings barely read from above at night; the ground is a bright teal. |
| [09](screenshots/phase-0/09-market-night-neon-street-desktop.png) | Market Street, 22:00, Stylized night, street-level camera, 1440×900. Look for: look for the camera standing inside street trees and lamp heads. |
| [10](screenshots/phase-0/10-mission-day-angled-desktop.png) | The Mission, 13:00, opening camera of the starter city, 1440×900. Look for: district scale against the empty land around it. |
| [11](screenshots/phase-0/11-mission-day-top-desktop.png) | The Mission, 13:00, top-down camera, 1440×900. Look for: empty zoned cells (pale squares) inside the blocks; zoning past the outer streets. |
| [12](screenshots/phase-0/12-mission-day-street-desktop.png) | The Mission, 13:00, street-level camera, 1440×900. Look for: look for the camera standing inside street trees and lamp heads. |
| [13](screenshots/phase-0/13-mission-night-real-angled-desktop.png) | The Mission, 22:00, Realistic night, opening camera of the starter city, 1440×900. Look for: window lights, lamp pools along streets, teal ground. |
| [14](screenshots/phase-0/14-mission-night-real-top-desktop.png) | The Mission, 22:00, Realistic night, top-down camera, 1440×900. Look for: buildings barely read from above at night; the ground is a bright teal. |
| [15](screenshots/phase-0/15-mission-night-real-street-desktop.png) | The Mission, 22:00, Realistic night, street-level camera, 1440×900. Look for: look for the camera standing inside street trees and lamp heads. |
| [16](screenshots/phase-0/16-mission-night-neon-angled-desktop.png) | The Mission, 22:00, Stylized night, opening camera of the starter city, 1440×900. Look for: window lights, lamp pools along streets, teal ground. |
| [17](screenshots/phase-0/17-mission-night-neon-top-desktop.png) | The Mission, 22:00, Stylized night, top-down camera, 1440×900. Look for: buildings barely read from above at night; the ground is a bright teal. |
| [18](screenshots/phase-0/18-mission-night-neon-street-desktop.png) | The Mission, 22:00, Stylized night, street-level camera, 1440×900. Look for: look for the camera standing inside street trees and lamp heads. |
| [19](screenshots/phase-0/19-sunset-day-angled-desktop.png) | Outer Sunset, 13:00, opening camera of the starter city, 1440×900. Look for: district scale against the empty land around it. |
| [20](screenshots/phase-0/20-sunset-day-top-desktop.png) | Outer Sunset, 13:00, top-down camera, 1440×900. Look for: empty zoned cells (pale squares) inside the blocks; zoning past the outer streets. |
| [21](screenshots/phase-0/21-sunset-day-street-desktop.png) | Outer Sunset, 13:00, street-level camera, 1440×900. Look for: look for the camera standing inside street trees and lamp heads. |
| [22](screenshots/phase-0/22-sunset-night-real-angled-desktop.png) | Outer Sunset, 22:00, Realistic night, opening camera of the starter city, 1440×900. Look for: window lights, lamp pools along streets, teal ground. |
| [23](screenshots/phase-0/23-sunset-night-real-top-desktop.png) | Outer Sunset, 22:00, Realistic night, top-down camera, 1440×900. Look for: buildings barely read from above at night; the ground is a bright teal. |
| [24](screenshots/phase-0/24-sunset-night-real-street-desktop.png) | Outer Sunset, 22:00, Realistic night, street-level camera, 1440×900. Look for: look for the camera standing inside street trees and lamp heads. |
| [25](screenshots/phase-0/25-sunset-night-neon-angled-desktop.png) | Outer Sunset, 22:00, Stylized night, opening camera of the starter city, 1440×900. Look for: window lights, lamp pools along streets, teal ground. |
| [26](screenshots/phase-0/26-sunset-night-neon-top-desktop.png) | Outer Sunset, 22:00, Stylized night, top-down camera, 1440×900. Look for: buildings barely read from above at night; the ground is a bright teal. |
| [27](screenshots/phase-0/27-sunset-night-neon-street-desktop.png) | Outer Sunset, 22:00, Stylized night, street-level camera, 1440×900. Look for: look for the camera standing inside street trees and lamp heads. |
| [28](screenshots/phase-0/28-northbeach-day-angled-desktop.png) | North Beach, 13:00, opening camera of the starter city, 1440×900. Look for: district scale against the empty land around it. |
| [29](screenshots/phase-0/29-northbeach-day-top-desktop.png) | North Beach, 13:00, top-down camera, 1440×900. Look for: empty zoned cells (pale squares) inside the blocks; zoning past the outer streets. |
| [30](screenshots/phase-0/30-northbeach-day-street-desktop.png) | North Beach, 13:00, street-level camera, 1440×900. Look for: look for the camera standing inside street trees and lamp heads. |
| [31](screenshots/phase-0/31-northbeach-night-real-angled-desktop.png) | North Beach, 22:00, Realistic night, opening camera of the starter city, 1440×900. Look for: window lights, lamp pools along streets, teal ground. |
| [32](screenshots/phase-0/32-northbeach-night-real-top-desktop.png) | North Beach, 22:00, Realistic night, top-down camera, 1440×900. Look for: buildings barely read from above at night; the ground is a bright teal. |
| [33](screenshots/phase-0/33-northbeach-night-real-street-desktop.png) | North Beach, 22:00, Realistic night, street-level camera, 1440×900. Look for: look for the camera standing inside street trees and lamp heads. |
| [34](screenshots/phase-0/34-northbeach-night-neon-angled-desktop.png) | North Beach, 22:00, Stylized night, opening camera of the starter city, 1440×900. Look for: window lights, lamp pools along streets, teal ground. |
| [35](screenshots/phase-0/35-northbeach-night-neon-top-desktop.png) | North Beach, 22:00, Stylized night, top-down camera, 1440×900. Look for: buildings barely read from above at night; the ground is a bright teal. |
| [36](screenshots/phase-0/36-northbeach-night-neon-street-desktop.png) | North Beach, 22:00, Stylized night, street-level camera, 1440×900. Look for: look for the camera standing inside street trees and lamp heads. |
| [37](screenshots/phase-0/37-market-day-angled-mobile.png) | Market Street, 13:00, opening camera of the starter city, 390×844. Look for: the district is framed for a wide screen and runs off the left edge. |
| [38](screenshots/phase-0/38-market-day-top-mobile.png) | Market Street, 13:00, top-down camera, 390×844. Look for: empty zoned cells (pale squares) inside the blocks; zoning past the outer streets. |
| [39](screenshots/phase-0/39-market-day-street-mobile.png) | Market Street, 13:00, street-level camera, 390×844. Look for: look for foreground clutter: the camera stands on the kerb among trees and lamps. |
| [40](screenshots/phase-0/40-market-night-real-angled-mobile.png) | Market Street, 22:00, Realistic night, opening camera of the starter city, 390×844. Look for: window lights, lamp pools along streets, teal ground. |
| [41](screenshots/phase-0/41-market-night-real-top-mobile.png) | Market Street, 22:00, Realistic night, top-down camera, 390×844. Look for: buildings barely read from above at night; the ground is a bright teal. |
| [42](screenshots/phase-0/42-market-night-real-street-mobile.png) | Market Street, 22:00, Realistic night, street-level camera, 390×844. Look for: look for foreground clutter: the camera stands on the kerb among trees and lamps. |
| [43](screenshots/phase-0/43-market-night-neon-angled-mobile.png) | Market Street, 22:00, Stylized night, opening camera of the starter city, 390×844. Look for: window lights, lamp pools along streets, teal ground. |
| [44](screenshots/phase-0/44-market-night-neon-top-mobile.png) | Market Street, 22:00, Stylized night, top-down camera, 390×844. Look for: buildings barely read from above at night; the ground is a bright teal. |
| [45](screenshots/phase-0/45-market-night-neon-street-mobile.png) | Market Street, 22:00, Stylized night, street-level camera, 390×844. Look for: look for foreground clutter: the camera stands on the kerb among trees and lamps. |
| [46](screenshots/phase-0/46-mission-day-angled-mobile.png) | The Mission, 13:00, opening camera of the starter city, 390×844. Look for: the district is framed for a wide screen and runs off the left edge. |
| [47](screenshots/phase-0/47-mission-day-top-mobile.png) | The Mission, 13:00, top-down camera, 390×844. Look for: empty zoned cells (pale squares) inside the blocks; zoning past the outer streets. |
| [48](screenshots/phase-0/48-mission-day-street-mobile.png) | The Mission, 13:00, street-level camera, 390×844. Look for: look for foreground clutter: the camera stands on the kerb among trees and lamps. |
| [49](screenshots/phase-0/49-mission-night-real-angled-mobile.png) | The Mission, 22:00, Realistic night, opening camera of the starter city, 390×844. Look for: window lights, lamp pools along streets, teal ground. |
| [50](screenshots/phase-0/50-mission-night-real-top-mobile.png) | The Mission, 22:00, Realistic night, top-down camera, 390×844. Look for: buildings barely read from above at night; the ground is a bright teal. |
| [51](screenshots/phase-0/51-mission-night-real-street-mobile.png) | The Mission, 22:00, Realistic night, street-level camera, 390×844. Look for: look for foreground clutter: the camera stands on the kerb among trees and lamps. |
| [52](screenshots/phase-0/52-mission-night-neon-angled-mobile.png) | The Mission, 22:00, Stylized night, opening camera of the starter city, 390×844. Look for: window lights, lamp pools along streets, teal ground. |
| [53](screenshots/phase-0/53-mission-night-neon-top-mobile.png) | The Mission, 22:00, Stylized night, top-down camera, 390×844. Look for: buildings barely read from above at night; the ground is a bright teal. |
| [54](screenshots/phase-0/54-mission-night-neon-street-mobile.png) | The Mission, 22:00, Stylized night, street-level camera, 390×844. Look for: look for foreground clutter: the camera stands on the kerb among trees and lamps. |
| [55](screenshots/phase-0/55-sunset-day-angled-mobile.png) | Outer Sunset, 13:00, opening camera of the starter city, 390×844. Look for: the district is framed for a wide screen and runs off the left edge. |
| [56](screenshots/phase-0/56-sunset-day-top-mobile.png) | Outer Sunset, 13:00, top-down camera, 390×844. Look for: empty zoned cells (pale squares) inside the blocks; zoning past the outer streets. |
| [57](screenshots/phase-0/57-sunset-day-street-mobile.png) | Outer Sunset, 13:00, street-level camera, 390×844. Look for: look for foreground clutter: the camera stands on the kerb among trees and lamps. |
| [58](screenshots/phase-0/58-sunset-night-real-angled-mobile.png) | Outer Sunset, 22:00, Realistic night, opening camera of the starter city, 390×844. Look for: window lights, lamp pools along streets, teal ground. |
| [59](screenshots/phase-0/59-sunset-night-real-top-mobile.png) | Outer Sunset, 22:00, Realistic night, top-down camera, 390×844. Look for: buildings barely read from above at night; the ground is a bright teal. |
| [60](screenshots/phase-0/60-sunset-night-real-street-mobile.png) | Outer Sunset, 22:00, Realistic night, street-level camera, 390×844. Look for: look for foreground clutter: the camera stands on the kerb among trees and lamps. |
| [61](screenshots/phase-0/61-sunset-night-neon-angled-mobile.png) | Outer Sunset, 22:00, Stylized night, opening camera of the starter city, 390×844. Look for: window lights, lamp pools along streets, teal ground. |
| [62](screenshots/phase-0/62-sunset-night-neon-top-mobile.png) | Outer Sunset, 22:00, Stylized night, top-down camera, 390×844. Look for: buildings barely read from above at night; the ground is a bright teal. |
| [63](screenshots/phase-0/63-sunset-night-neon-street-mobile.png) | Outer Sunset, 22:00, Stylized night, street-level camera, 390×844. Look for: look for foreground clutter: the camera stands on the kerb among trees and lamps. |
| [64](screenshots/phase-0/64-northbeach-day-angled-mobile.png) | North Beach, 13:00, opening camera of the starter city, 390×844. Look for: the district is framed for a wide screen and runs off the left edge. |
| [65](screenshots/phase-0/65-northbeach-day-top-mobile.png) | North Beach, 13:00, top-down camera, 390×844. Look for: empty zoned cells (pale squares) inside the blocks; zoning past the outer streets. |
| [66](screenshots/phase-0/66-northbeach-day-street-mobile.png) | North Beach, 13:00, street-level camera, 390×844. Look for: look for foreground clutter: the camera stands on the kerb among trees and lamps. |
| [67](screenshots/phase-0/67-northbeach-night-real-angled-mobile.png) | North Beach, 22:00, Realistic night, opening camera of the starter city, 390×844. Look for: window lights, lamp pools along streets, teal ground. |
| [68](screenshots/phase-0/68-northbeach-night-real-top-mobile.png) | North Beach, 22:00, Realistic night, top-down camera, 390×844. Look for: buildings barely read from above at night; the ground is a bright teal. |
| [69](screenshots/phase-0/69-northbeach-night-real-street-mobile.png) | North Beach, 22:00, Realistic night, street-level camera, 390×844. Look for: look for foreground clutter: the camera stands on the kerb among trees and lamps. |
| [70](screenshots/phase-0/70-northbeach-night-neon-angled-mobile.png) | North Beach, 22:00, Stylized night, opening camera of the starter city, 390×844. Look for: window lights, lamp pools along streets, teal ground. |
| [71](screenshots/phase-0/71-northbeach-night-neon-top-mobile.png) | North Beach, 22:00, Stylized night, top-down camera, 390×844. Look for: buildings barely read from above at night; the ground is a bright teal. |
| [72](screenshots/phase-0/72-northbeach-night-neon-street-mobile.png) | North Beach, 22:00, Stylized night, street-level camera, 390×844. Look for: look for foreground clutter: the camera stands on the kerb among trees and lamps. |
| [73](screenshots/phase-0/73-start-screen.png) | Start screen as a first-time visitor sees it. |
| [74](screenshots/phase-0/74-start-city-options.png) | City options expanded: map, nearby cities, night lights, start, era, money, growth. |
| [75](screenshots/phase-0/75-start-city-options-lower.png) | City options scrolled: traffic, land value, interface, camera, weather and graphics. |
| [76](screenshots/phase-0/76-start-era-1906.png) | Era 1906 selected; the note under the grid describes it. |
| [77](screenshots/phase-0/77-start-era-1960.png) | Era 1960 selected; the note under the grid describes it. |
| [78](screenshots/phase-0/78-start-era-1999.png) | Era 1999 selected; the note under the grid describes it. |
| [79](screenshots/phase-0/79-start-era-today.png) | Era today selected; the note under the grid describes it. |
| [80](screenshots/phase-0/80-start-map-compact.png) | Compressed SF picked: the note warns the page reloads. |
| [81](screenshots/phase-0/81-start-starter-cities.png) | Starter cities list, including the "Kdog's Project" example that loads from the cloud. |
| [82](screenshots/phase-0/82-start-example-cloud-error.png) | Opening the cloud example while the Supabase project does not resolve. |
| [83](screenshots/phase-0/83-start-load-saved-error.png) | "Load a saved city" while the Supabase project does not resolve. |
| [84](screenshots/phase-0/84-hud-inspect.png) | In-game HUD with the Inspect tool: no options bar. |
| [85](screenshots/phase-0/85-tool-road-straight.png) | road tool, straight options bar. |
| [86](screenshots/phase-0/86-tool-road-curve.png) | road tool, curve options bar. |
| [87](screenshots/phase-0/87-tool-road-blocks.png) | road tool, blocks options bar. |
| [88](screenshots/phase-0/88-tool-road-copy.png) | road tool, copy options bar. |
| [89](screenshots/phase-0/89-tool-road-upgrade.png) | road tool, upgrade options bar. |
| [90](screenshots/phase-0/90-tool-zone-brush.png) | zone tool, brush options bar. |
| [91](screenshots/phase-0/91-tool-zone-fill.png) | zone tool, fill options bar. |
| [92](screenshots/phase-0/92-tool-zone-rect.png) | zone tool, rect options bar. |
| [93](screenshots/phase-0/93-tool-build-park.png) | build tool, park options bar. |
| [94](screenshots/phase-0/94-tool-build-service.png) | build tool, service options bar. |
| [95](screenshots/phase-0/95-tool-build-landmark.png) | build tool, landmark options bar. |
| [96](screenshots/phase-0/96-tool-build-night.png) | build tool, night options bar. |
| [97](screenshots/phase-0/97-tool-build-sport.png) | build tool, sport options bar. |
| [98](screenshots/phase-0/98-tool-build-fill.png) | build tool, fill options bar. |
| [99](screenshots/phase-0/99-tool-transit-bus.png) | transit tool, bus options bar. |
| [100](screenshots/phase-0/100-tool-transit-metro.png) | transit tool, metro options bar. |
| [101](screenshots/phase-0/101-tool-transit-cable.png) | transit tool, cable options bar. |
| [102](screenshots/phase-0/102-tool-transit-ferry.png) | transit tool, ferry options bar. |
| [103](screenshots/phase-0/103-tool-terrain-raise.png) | terrain tool, raise options bar. |
| [104](screenshots/phase-0/104-tool-terrain-pier.png) | terrain tool, pier options bar. |
| [105](screenshots/phase-0/105-tool-bulldoze.png) | bulldoze tool selected. |
| [106](screenshots/phase-0/106-more-menu.png) | More menu: lock, unlock, disasters. |
| [107](screenshots/phase-0/107-tool-disaster.png) | Disasters options bar (fire on click, earthquake slider). |
| [108](screenshots/phase-0/108-city-panel-economy.png) | City panel, economy tab. |
| [109](screenshots/phase-0/109-city-panel-hoods.png) | City panel, hoods tab. |
| [110](screenshots/phase-0/110-city-panel-feed.png) | City panel, feed tab. |
| [111](screenshots/phase-0/111-city-panel-tech.png) | City panel, tech tab. |
| [112](screenshots/phase-0/112-city-panel-night.png) | City panel, night tab. |
| [113](screenshots/phase-0/113-city-panel-sports.png) | City panel, sports tab. |
| [114](screenshots/phase-0/114-city-panel-events.png) | City panel, events tab. |
| [115](screenshots/phase-0/115-city-panel-graphs.png) | City panel, graphs tab. |
| [116](screenshots/phase-0/116-city-panel-ach.png) | City panel, ach tab. |
| [117](screenshots/phase-0/117-overlay-lv.png) | Overlay lv with its legend. |
| [118](screenshots/phase-0/118-overlay-dens.png) | Overlay dens with its legend. |
| [119](screenshots/phase-0/119-overlay-traffic.png) | Overlay traffic with its legend. |
| [120](screenshots/phase-0/120-overlay-transit.png) | Overlay transit with its legend. |
| [121](screenshots/phase-0/121-overlay-noise.png) | Overlay noise with its legend. |
| [122](screenshots/phase-0/122-overlay-svc.png) | Overlay svc with its legend. |
| [123](screenshots/phase-0/123-overlay-sat.png) | Overlay sat with its legend. |
| [124](screenshots/phase-0/124-overlay-hood.png) | Overlay hood with its legend. |
| [125](screenshots/phase-0/125-highlight-view.png) | Highlight view: beams over nightclubs and services at night. |
| [126](screenshots/phase-0/126-highlight-next.png) | Highlight view after Next: camera flies to the first hit. |
| [127](screenshots/phase-0/127-popover-sun.png) | Time of day pop-over. |
| [128](screenshots/phase-0/128-popover-wx.png) | Weather pop-over. |
| [129](screenshots/phase-0/129-info-building.png) | Building info panel for the tallest building on screen. |
| [130](screenshots/phase-0/130-info-road.png) | Road details panel: lanes, flow, junction controls. |
| [131](screenshots/phase-0/131-menu.png) | Menu: cloud saves (with the save-server error), settings, city. |
| [132](screenshots/phase-0/132-menu-expanded.png) | Menu with "Sync code and files" and "More settings" open. |
| [133](screenshots/phase-0/133-menu-expanded-lower.png) | Menu scrolled to the bottom. |
| [134](screenshots/phase-0/134-mobile-start-screen.png) | Start screen at 390 px. |
| [135](screenshots/phase-0/135-mobile-start-options.png) | City options at 390 px. |
| [136](screenshots/phase-0/136-mobile-hud.png) | HUD at 390 px: the Menu and City panel buttons are off the right edge. |
| [137](screenshots/phase-0/137-mobile-build.png) | Build options at 390 px. |
| [138](screenshots/phase-0/138-mobile-zone.png) | Zone options at 390 px. |
| [139](screenshots/phase-0/139-mobile-city-panel.png) | City panel at 390 px, opened from the feed ticker (its own button is off-screen). |
| [140](screenshots/phase-0/140-mobile-collapsed.png) | Top bar collapsed at 390 px: the Menu button comes back, the City panel button stays hidden. |
| [141](screenshots/phase-0/141-mobile-menu.png) | Menu at 390 px. |
| [142](screenshots/phase-0/142-ff-market-year-00-angled.png) | Market Street in Budget mode, left alone, year 0, opening camera. Compare with the other years: almost nothing changes after year 5. |
| [143](screenshots/phase-0/143-ff-market-year-00-far.png) | Market Street in Budget mode, left alone, year 0, pulled-back view. Compare with the other years: almost nothing changes after year 5. |
| [144](screenshots/phase-0/144-ff-market-year-05-angled.png) | Market Street in Budget mode, left alone, year 5, opening camera. Compare with the other years: almost nothing changes after year 5. |
| [145](screenshots/phase-0/145-ff-market-year-05-far.png) | Market Street in Budget mode, left alone, year 5, pulled-back view. Compare with the other years: almost nothing changes after year 5. |
| [146](screenshots/phase-0/146-ff-market-year-10-angled.png) | Market Street in Budget mode, left alone, year 10, opening camera. Compare with the other years: almost nothing changes after year 5. |
| [147](screenshots/phase-0/147-ff-market-year-10-far.png) | Market Street in Budget mode, left alone, year 10, pulled-back view. Compare with the other years: almost nothing changes after year 5. |
| [148](screenshots/phase-0/148-ff-market-year-20-angled.png) | Market Street in Budget mode, left alone, year 20, opening camera. Compare with the other years: almost nothing changes after year 5. |
| [149](screenshots/phase-0/149-ff-market-year-20-far.png) | Market Street in Budget mode, left alone, year 20, pulled-back view. Compare with the other years: almost nothing changes after year 5. |
| [150](screenshots/phase-0/150-ff-market-grid-year-00-angled.png) | Market Street in Budget mode with the scripted block grid (patterns.mjs grid), year 0, opening camera. Compare with the other years: the grid fills by year 5 and then stops changing. |
| [151](screenshots/phase-0/151-ff-market-grid-year-00-far.png) | Market Street in Budget mode with the scripted block grid (patterns.mjs grid), year 0, pulled-back view. Compare with the other years: the grid fills by year 5 and then stops changing. |
| [152](screenshots/phase-0/152-ff-market-grid-year-05-angled.png) | Market Street in Budget mode with the scripted block grid (patterns.mjs grid), year 5, opening camera. Compare with the other years: the grid fills by year 5 and then stops changing. |
| [153](screenshots/phase-0/153-ff-market-grid-year-05-far.png) | Market Street in Budget mode with the scripted block grid (patterns.mjs grid), year 5, pulled-back view. Compare with the other years: the grid fills by year 5 and then stops changing. |
| [154](screenshots/phase-0/154-ff-market-grid-year-10-angled.png) | Market Street in Budget mode with the scripted block grid (patterns.mjs grid), year 10, opening camera. Compare with the other years: the grid fills by year 5 and then stops changing. |
| [155](screenshots/phase-0/155-ff-market-grid-year-10-far.png) | Market Street in Budget mode with the scripted block grid (patterns.mjs grid), year 10, pulled-back view. Compare with the other years: the grid fills by year 5 and then stops changing. |
| [156](screenshots/phase-0/156-ff-market-grid-year-20-angled.png) | Market Street in Budget mode with the scripted block grid (patterns.mjs grid), year 20, opening camera. Compare with the other years: the grid fills by year 5 and then stops changing. |
| [157](screenshots/phase-0/157-ff-market-grid-year-20-far.png) | Market Street in Budget mode with the scripted block grid (patterns.mjs grid), year 20, pulled-back view. Compare with the other years: the grid fills by year 5 and then stops changing. |
| [158](screenshots/phase-0/158-cloud-restored-load-saved.png) | "Load a saved city" after the owner restored the Supabase project: "No cloud saves for this browser yet" for a fresh sync code, no error. Also look at "Import from a file", which is centered while the rest of the card is left-aligned. |
| [159](screenshots/phase-0/159-cloud-restored-menu.png) | Menu after the restore: "No cloud saves yet" for a fresh sync code, no error. |
| [160](screenshots/phase-0/160-cloud-restored-example.png) | "Kdog's Project" loaded from the cloud: 676,522 residents in 2128, 150,852 buildings. Its saved camera view draws 393 calls. This is the heavy case for Phase 1. |
