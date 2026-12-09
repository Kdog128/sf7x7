# Phase 2: known bugs

Tested on 2026-12-09 in headless Chromium with SwiftShader. "Before" is the Phase 1 branch (`murmur/phase-1-perf`, served from a worktree on :3001). "After" is `murmur/phase-2-bugs`. Each change has one labeled before/after pair (uploaded through Murmur; manifest `qa/evidence/phase-2.json`).

## 1. Cloud save list: the "CORS preflight error"

**Repro.** `node qa/cloud-faults.mjs`. It loads the real client, points its Supabase calls at a local fake gateway on :3999 (so Chrome applies real cross-origin rules between ports 3000 and 3999), and opens "Load a saved city" under each failure mode: DNS failure, 503 and 502 without CORS headers, 500 with CORS headers, a 400 "save limit reached", a server that never answers, and offline then back online. A "live" case reads the real list once.

**Before** (console, 503 without CORS headers):

```
[error] Access to fetch at 'http://localhost:3999/rest/v1/rpc/sf7x7_list' from origin 'http://localhost:3000' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.
[requestfailed] http://localhost:3999/rest/v1/rpc/sf7x7_list net::ERR_FAILED
... the same pair again 700 ms later (the blind retry)
```

The screen said "Could not reach the save server. Check the connection and try again." under the menu, and the list disappeared. A server that never answered left "Loading saves" up forever (still there after 25 s).

**Root cause.** The live project's CORS setup is fine: its preflight answers 200 with `Access-Control-Allow-Origin: *` and allows `apikey, authorization, content-type`, exactly what the client sends (checked with curl on 2026-12-09). The failures came from the save server itself being unhealthy. The project was paused during the Phase 0 audit (its DNS record was gone) until the owner restored it. While a Supabase project is paused, pausing or waking, the gateway answers with error pages that carry no CORS headers, and Chrome reports those as CORS failures. `fetch` then rejects with the same opaque `TypeError` as being offline. So the client blamed the player's connection, and its single retry 700 ms later hit the same state. *Confidence: the console text matches exactly and the project was observed paused. The gateway's exact responses during a pause weren't captured live, since the project was already down (DNS) when first checked.*

**Fix** (`js/cloud.js`, `js/ui.js`, `js/main.js`):
- Every failure is a `CloudError` with a kind:
  - `offline` (`navigator.onLine` is false)
  - `unreachable` (DNS failure, refused connection, or an error page without CORS headers)
  - `timeout`
  - `server` (5xx or 429)
  - `rejected` (4xx, with the server's reason mapped to plain words)
- Reads, deletes, share toggles and saves with an id retry after 0.8 s and 2.5 s, for `unreachable` and `server` only. A new save (no id) never retries, because a request that reached the server before the connection dropped would insert a duplicate row.
- Per-call timeouts through `AbortController`: 12 s, or 30 s for loads and 60 s for saves (up to 9 MB). A timed-out call isn't retried.
- The menu and start-screen lists keep their place on failure: the reason in a red-bordered row, with a Try again button (except for `rejected`, where retrying can't help).
- The 5-minute cloud autosave used to swallow failures (`.catch(() => {})`). It now shows "Cloud autosave failed. <reason> Export to file keeps a copy." and tries again on the next cycle.

**After.** Each failure mode shows a specific message. Offline recovers with Try again once the connection is back. A hang ends after 12 s. DNS, no-CORS and 5xx make three requests (with backoff) instead of two blind ones.

Live round trip with a fresh sync code, against the real project: save, list, load (334 of 334 buildings), overwrite (same row), share, read the shared copy, unshare, delete. The list was empty afterwards, so no rows were left behind. No schema, policy or function was touched.

Pair: [01-cloud-error-pair.png](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/44ec2ace-2150-48fd-80b5-d08232862155)

## 2. Landmarks at their real site on the Compressed and region maps

**Repro.** For each map (region "SF and neighbors", which replaced the retired Bay Area map; Compressed; Real-scale) × start (empty, Market Street, North Beach), call "Build at real site" for Transamerica, Salesforce Tower, Coit Tower, the Ferry Building and the Golden Gate Bridge, and record why each lot is refused.

**Before.** Transamerica placed on every map and start. The old failure came from the demo district, which the starter cities replaced. Salesforce Tower failed on **Compressed + Market Street** with "A road is in the way": its 7 × 7 lot covered 25 cells of the starter's buildings and 10 of its roads. "Already built" refusals (Ferry Building in every starter, Coit Tower in North Beach) are correct.

**Root cause.** Overlap with starter content, not footprint scaling or the coordinate mapping. Sites go through the same `ll()` mapping as the coastline. But starter districts keep real block sizes (112 × 80 m) on the half-size map, so the Market Street grid covers about twice as much of compressed downtown and reaches Mission and Fremont.

**Fix** (`js/place.js`, `js/tools.js`). When the exact lot is taken, `placeAtSite` falls back to the nearest free, fully dry lot within 300 m, facing its street, and the toast says how far away it landed ("Salesforce Tower built 120 m from its real site, which is taken"). If nothing fits it says why, instead of naming one blocked cell.

Pair: [02-salesforce-compact-pair.png](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/bdc578bd-41c9-4071-87e1-efb06f99fef4)

## 3. Water strip on the east edge

**Repro.** Top-down shots along the east edge (north, middle, south) of all three maps, plus height and coast distance sampled every 100 m across the edge.

**Finding.** The water strip is gone. On the region map the land is continuous across the edge (7.9 m on both sides in the middle, 99 m in the north). In the south the real shoreline lies 25–70 m past the edge, and the 240 m backdrop grid draws it as a straight line. That's a resolution limit, not a gap. Compressed and Real-scale have water at their east edges.

What *was* visibly wrong was a **seam**. Locked nearby cities (Oakland, Berkeley) read as a grey survey map inside the map, then switched to green backdrop in a straight line at the edge, clearly visible from anywhere in SF looking east.

**Fix** (`js/terrain.js`). The area lines and the grey hatch now live in one GLSL snippet shared by the map and the backdrop. A locked area stays grey past the edge and fades back to natural colour 1.5 to 6 km out, then turns green when the city opens (the backdrop reads the same `uLock` uniform). This applies to the region map only; the other maps' backdrop shader is unchanged.

Pair: [03-east-edge-pair.png](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/c55c613e-5fb8-4f73-861c-64a2de31ebc3)

## 4. Landmarks keep real size on compressed maps: decision

**Keep them at real size. No change.**

In this game "compressed" means the geography shrinks: distances by `K` (0.5 Compressed, 0.6 region) and hills by about √K. The city fabric is real size on every map: road widths, the 8 m lot grid, generated buildings (up to their real floor heights), cars and people. Landmarks belong to that fabric.
- Scaling their **footprint** by `K` would make Transamerica's base 24 m wide next to 9 m half-width streets and 48 m lots, a toy among real buildings.
- Scaling their **height** by √K (as the hills are) would make Salesforce Tower about 230 m on Compressed. Generated office towers can grow taller than that, and the city's tallest building would lose its identity.
- The one landmark type that has to fit the geography already does: the **bridges** span between real anchor points mapped through `ll()` (so the deck fits the narrower strait), and their towers already scale by √K (`emitBridge`).

Mixed scales (geography compressed, objects real size) are standard for city builders, which can't fit a real city on a playable map. The trade-off: on Compressed, landmarks take a larger share of their neighborhood than in reality. No screenshot, since nothing changed.

## 5. Severity-high small bugs from Phase 0

**Phone top bar** (`BASELINE.md` item 2). At 390 px the top bar was 489 px wide: Menu at x = 449 and City panel at x = 395, both off-screen and not tappable (Playwright `tap` timed out). On screens up to 720 px the clock row now takes the full width, and the two buttons sit beside the feed ticker on the second row (`style.css`, `display: contents` on the top-right group). Both buttons open their panels when tapped. Collapsing the bar still works. Desktop is unchanged (PSNR 40.3 dB with the HUD visible).

Pair: [04-phone-top-bar-pair.png](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/50d70066-e6a8-4781-9942-f809240b914e)

Not fixed here, on purpose: the teal night ground and the street camera clipping into trees and lamps. The owner moved both to Phase 10. The other Phase 0 findings are medium or low, or belong to later phases (growth stalling: Phase 4 balance and the parallel track's Phase 15; Budget mode: Phase 4).

## Checks

- `npm test` (the suite added by Phase 12): 25 of 25 pass.
- Console: no errors in any after-run except the expected network errors that `qa/cloud-faults.mjs` provokes on purpose.
