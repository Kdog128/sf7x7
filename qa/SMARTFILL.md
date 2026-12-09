# Smart-fill audit (Phase 12)

Six kinds of area, each prompted in plain English through the real Build › Smart-fill UI, before and after Smart-fill 2.0.
Script: `node qa/smartfill-audit.mjs --mode before|after --out <dir>` (`npm run qa:smartfill`). It starts a starter city, bulldozes and de-zones the area so every case starts from bare land, types the prompt, drags over the area with the mouse and screenshots the result from a fixed camera at 13:00 with clear weather.

- **Before** ran against untouched `main` (`78015f4`), served from a separate worktree on port 3001: prompt, Apply, drag.
- **After** ran against `murmur/phase-12-smartfill`: prompt, drag, preview, Accept. It ran with `?designmock=1`, so **every "after" plan came from the built-in planner, not from Claude** (see "Not verified" below). The placement engine, validation and preview are the same for both.

Scores are 1 (broken) to 5 (I'd keep it).

| # | Area (starter city) | Prompt | Before | After |
|---|---|---|---|---|
| 1 | Plaza: the Union Square block (Market Street) | cozy plaza with a café feel | **1** | **4** |
| 2 | Park: the Dolores Park block, 28 m of slope (The Mission) | Dolores Park on a Saturday | **2** | **4** |
| 3 | Waterfront strip east of the Embarcadero (Market Street) | a waterfront promenade with seats facing the bay | **1** | **4** |
| 4 | Street corner, 6 × 6 cells (The Mission) | a little corner parklet with a bench and a tree | **2** | **4** |
| 5 | Empty block (Outer Sunset) | turn this empty block into a park for the neighbors | **2** | **5** |
| 6 | Hilltop: the Coit Tower block on Telegraph Hill (North Beach) | hilltop lookout with benches facing the bay | **1** | **3** |

## Before: what looked wrong

1. **Plaza, 1/5.** Nothing was placed, and the toast said "No empty land in that area" over an empty block. The keyword reader only matched "plaza"; the old fill places plazas only on fully clear 6 × 6 squares that also pass a random threshold, and with no other item ticked the per-cell pass places nothing. "Café" and "cozy" were ignored.
2. **Park, 2/5.** Fifty trees scattered at random over the whole block. No lawn, paths, seats or anything for a Saturday crowd. "Dolores" and "Saturday" meant nothing to it.
3. **Waterfront, 1/5.** Ten benches dropped at random on bare ground, facing the road or nowhere in particular. No promenade, no lamps, no planting. "Water" switched on fountains, which never found room.
4. **Corner, 2/5.** Four benches and six trees, scattered. Benches sat on the cells by the road facing the traffic. Reads as clutter, not a parklet.
5. **Block, 2/5.** Sixty-five random trees. No structure at all: no paths in from the streets, no open lawn, no seating.
6. **Hilltop, 1/5.** Five benches clumped by the street, facing the road. Nothing marks a lookout and nothing faces the view.

Also found while auditing: `api/detail.js` was CommonJS (`module.exports`) in a package marked `"type": "module"`, so on Vercel it would fail to load as an ES module and the game would always fall back to keywords. Not confirmed on a deployment (Vercel is not reachable from this VM). Phase 12 replaces it with `api/design.js`, written as an ES module.

## After: what changed

1. **Plaza, 4/5.** A paved square around a fountain. A café kiosk opens onto the fountain, café tables sit along the busy street edge, and palms frame it (Union Square is downtown, so the downtown style picks palms). Lamps on the paths. *Weak:* "cozy" means "few" seats, so the middle feels a little bare at default density.
2. **Park, 4/5.** Lawn that follows the slope (tiles hug the terrain), a grove on the quieter side, paths in from every street, 13 benches facing the downtown view, Mission palms along the edges. *Weak:* the playground and the fountain are left out because no 3 × 3 or 2 × 2 spot on this slope is flat enough. The preview lists what was left out and why.
3. **Waterfront, 4/5.** A paved promenade runs the length of the water's edge, 16 benches all face the bay, lamps line the promenade, there's a planted edge on the road side and lawn in between. *Weak:* the paving follows the coastline cell by cell, so its outer edge is jagged; 16 lamps is on the dense side.
4. **Corner, 4/5.** A parklet: lawn, planters, a path in from the sidewalk, two benches and Mission palms on the street edge. Only trees, lamps and planters stand on the cells next to the road.
5. **Block, 5/5.** A neighbourhood park: a paved fountain plaza in the middle, paths from every street, a grove on the quiet side, open lawn and benches facing the fountain.
6. **Hilltop, 3/5.** Paths up from the streets, lawn, and benches that face downhill toward the water. *Weak:* Coit Tower occupies most of the summit, so the "lookout terrace" is only a few paving cells; the view direction is "the lowest ground about 200 m out", which only roughly matches the bay.

## Evidence

Before and after, same camera, same time of day (left: before, right: after):

| Area | Comparison |
|---|---|
| 1 Plaza | ![Plaza before and after](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a25839-7dd0-7d79-8382-d9ee03b48e54/4bf89309-9444-40fc-b90a-b2513f9ff1da) |
| 2 Park | ![Park before and after](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a25839-7dd0-7d79-8382-d9ee03b48e54/17a688de-2994-46bc-be91-71e329299129) |
| 3 Waterfront | ![Waterfront before and after](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a25839-7dd0-7d79-8382-d9ee03b48e54/2d91b099-382f-4ba0-9907-801a99b94443) |
| 4 Corner | ![Corner before and after](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a25839-7dd0-7d79-8382-d9ee03b48e54/a52d83ab-1191-47e1-b282-4d88adc9c871) |
| 5 Block | ![Block before and after](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a25839-7dd0-7d79-8382-d9ee03b48e54/b8a8e821-01c9-4632-add6-8b5681a10de1) |
| 6 Hilltop | ![Hilltop before and after](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a25839-7dd0-7d79-8382-d9ee03b48e54/38ed857f-b144-4ee5-913e-3931bb83dcfa) |

Item counts per case are in `results.json` beside each screenshot set (`qa/screenshots/phase-12/{before,after}/`, not committed).

## Not verified

- **A live Claude plan.** This VM has no product API key for the game. I did not route game traffic through the agent runtime's own Anthropic credentials, so no real model call was made. The Claude path is covered by `tests/design-api.test.mjs` with a fake model: request shape, the structured-output schema, the cached system prompt, parsing, refusals, cut-off answers, the cache and the limits. Set `ANTHROPIC_API_KEY` on Vercel (optionally `ANTHROPIC_MODEL`, default `claude-haiku-5-5`) and rerun the "after" audit without `?designmock=1` to score real plans.
- **The serverless function on Vercel.** `api/design.js` runs locally through `dev-server.mjs`, which now routes `/api/<name>` to `api/<name>.js` the way Vercel does. It has not run on a deployment.
- **Frame rate** with large designs on a real GPU. A 7-segment waterfront design adds about 700 small items; it renders fine in software GL, but nothing was measured.
