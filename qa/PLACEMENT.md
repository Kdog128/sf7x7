# Phase 11: placement and snapping

## The audit

`qa/placement-audit.mjs` lays out a test arena of roads on open land beside the Market Street starter: a straight street, a 30° diagonal, a curve, an avenue × street corner, two streets 44 m apart and a 37° street.
- **Buildings:** measured through the snap the Build tool's ghost uses: a police station (4 × 5 cells) and a landmark (Coit Tower), at 33 cursor positions per street.
- **Roads:** drawn with real mouse clicks in the Roads tool.

It ran on the previous phase (`before`) and on this branch (`after`). Raw numbers are in `qa/placement/before.json` and `after.json`; the screenshots are in the evidence below.

## Bad snaps found (before), and after

| Case | Before | After |
|---|---|---|
| Setback on a straight street | even (3.3 m) | even (3.3 m) |
| Setback on a 30° diagonal | even (4.0 m) | 3.5–4.0 m (0.5 m spread) |
| **Setback on a curve** | **1.0–4.3 m (3.3 m spread)** | 3.5–4.3 m (0.8 m spread) |
| Facing the street (angle error), straight, diagonal, curve, landmark on the curve | 0° | 0° |
| **Corner: lots facing the bigger street** | **2 of 6** cursor positions | 6 of 6 |
| **Flicker: the street flips while the cursor jitters 0.6 m between two close streets** | **39 of 39 moves** | 0 |
| Fronts of a row of three, the middle one hovered 8 m further back | in line (0 m) | in line (0 m) |
| Road start 5 m from a junction | joins the junction | joins the junction |
| Road end 6 m short of a street at 37° | extends to meet it | extends to meet it |
| **A 4 m click** | **builds an 8 m stub** (the grid rounds it up) | too short; nothing built |
| **3° off parallel to a 37° street** | **ends 7° off** (15° steps counted from the map axes) | exactly parallel |
| **87° off a street, starting on it** | **ends 85° off** (grid rounding moves the end outside the angle snap) | exactly 90° |
| **An end aimed 8.5 m from the middle of a road** | **lands 10.1 m away** | joins at the midpoint |

## What changed

**Buildings** (`js/snap.js` `pickStreet`, `js/place.js` `snapToStreet`, `js/tools.js`):
- **The street a lot faces stays put.** The ghost keeps facing the street it shows until another is clearly closer (by 6 m). Before, it flipped with every small cursor move between two close streets.
- **Corner lots face the bigger street.** At a corner, a bigger street running across (avenue over street, boulevard over avenue) wins when it is nearly as close. It wins even over the street shown a moment ago.
- **An even setback.** Lots step back from the kerb in half-metre steps from a fixed start: 1 m for lots square to the grid, 3.5 m for turned lots, whose corners cross the road raster. Before, the steps were 3 m from the kerb.
- **Following a curve:** lots still turn to the curve's tangent at the nearest point, and now keep an even setback along it.
- **Lining up with neighbours:** buildings placed along a street keep the same setback from it, so their fronts line up. The audit's row of three stays in line even when one is hovered 8 m further back. Buildings that grew on their own sit on grid lots, and placed buildings don't snap to those.
- **Drag to place a row.** Drag along a street with the Build tool: lots are placed one frontage (plus 4 m) apart, each snapped to its street, as one undo step (`buildRow`). Checked in the browser: 7 police stations in one drag, all removed by one undo (`qa/row-drag-check.mjs`).
- **The ghost** highlights the stretch of street it will face, green when the lot is allowed and red when not. The options bar says why: *Can't build here: A road is in the way*, or *Faces the avenue. Drag along a street for a row.*
- **Kept:** Q, E and T turn; Shift places freely; the *Snap to street* toggle is unchanged.

**Roads** (`js/snap.js` `snapAngle`, `refsNear`, `midpointSnap`, `js/tools.js` `snap`):
- **Angle snaps at 15° steps (so 45° and 90° too), counted from the streets around.** The references are the street the road starts from, then a street it runs beside within 60 m, then the map axes. So parallel and perpendicular are exact on any street. Streets win near-ties with the axes.
- **The angle snap works on the raw cursor and wins over grid rounding.** Grid rounding used to push it out of reach.
- **Parallel and perpendicular guides:** these are the relative angle steps above. The preview line shows the snapped direction; there are no separate guide lines.
- **Midpoint snap:** an end within 10 m of the middle of a straight road joins it there, and the junction is built.
- **Endpoint snaps, extend-to-meet, and merging near-miss junctions** (an end within 7 m of a junction joins it): these already worked, the audit confirms them, and they are unchanged.
- **Length and angle readout** in the options bar while drawing, for example *70 m · 90°* (the angle against the street started from), plus a "too short" note.
- **A minimum segment length of 12 m.** A shorter click says *Too short: a road needs at least 12 m* and keeps the road going. A click on the start point still cancels, as before.

**Undo, redo and saves:** buildings and roads go through the same undo steps as before. A row is one step. `tests/placement.test.mjs` covers a row through undo, redo and a save round trip.

## Tests

`tests/placement.test.mjs` (6 tests):
- no flicker between two close streets, and a change once clearly by the other
- the bigger street at a corner, even over the one shown a moment ago
- an even setback on a diagonal
- parallel and perpendicular from a 30° street, and no snap far from a step
- a junction at a road's midpoint
- a row through undo, redo and a save

They caught one tie: a 30° street is also a 15° step from the axes, and floating point sometimes let the axis win, leaving the road 0.03° off the street.

`npm test`: 103 pass. `npm run qa:smoke`: all four starters ok.

## Evidence

- [Corner lot](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/db087742-80d0-459f-80c5-d28d547f7a56)
- [Between two close streets](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/c344a275-81e9-445f-87e3-ab4ea857bd34)
- [Setback on a curve](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/14a6cc6a-4a25-490e-8d0d-7dd7fa7c3349)
- [Near parallel](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/146fa469-d3c7-48b4-99e8-4b408c0c88ef)
- [Near perpendicular, with the readout](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/d3f13b6c-eb5c-4d79-ac1f-ac8c0359507a)
- [Near a midpoint](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/b570380b-d0da-471c-bef3-85361f2337f5)
- [A 4 m click](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/881768df-a66b-44dc-8589-1277092752d7)
- [Row drag (new)](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/4fe5f23e-bd9b-40cd-be1c-0f0e208ef6bf)
- [Recording of the whole audit on this branch](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/839f09df-be16-4c65-87e4-47307eb99fad)

## Limits

- **No separate guide lines.** Parallel and perpendicular show only as the snapped preview, and the readout says the angle.
- **Neighbour alignment means "same setback from the street".** Placed buildings don't line up with buildings that grew on grid lots.
- **Lots that can't fit stay invalid.** Between two streets 44 m apart, a 40 m-deep lot can't fit in either build. The ghost now says so, but it doesn't shrink or move the lot.
- **The row drag follows a straight line** from the press to the release. It doesn't follow a curved street, though each lot still snaps to its own street.
