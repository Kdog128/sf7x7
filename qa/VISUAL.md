# Phase 10: visual pass

## What changed

**On every preset (bug fixes from the Phase 0 audit):**
- **Night ground.** Under the blue night light, unbuilt land and block interiors were a bright, saturated teal, brighter than the buildings. The terrain shader now moves the ground toward a darker warm grey at night, on the map and the far land; overlays keep their colours (`js/terrain.js` `nightGround`).
- **Street camera.** It stood mid-block at 8 m, among the street trees and lamp heads. It now stands 12 m behind the junction end of the nearest street, with the eye at about 11 m (just over the crowns), looking along the street (`main.js` `setCam('street')`, `roads.degree()`).

**On High and Ultra only** (and Auto while it runs at High; `js/hq.js`):
- **Ambient occlusion:** GTAO, vendored from three.js r183, the same release as the vendored three.js; no npm package or CDN. It is built the first time it's switched on, so Medium never pays for it.
- **Shadows:** a wider PCF filter (shadow radius 3) for softer edges; High's shadow map is 4096 instead of 2048 (Ultra was already 4096). three.js r183 has deprecated its separate soft-PCF type; the first version used it, logged a warning and silently fell back, which the smoke test caught.
- **Sky reflections:** a PMREM environment map of the live sky gradient, used only for reflections in the glass. Walls keep their old light; a first version also lit the walls and washed the city out. It is rebuilt when the sky changes, at once for a jump in the clock.
- **Facade detail generated in code** (the `HQ` define in the building shader; no textures or models):
  - brick and dressed-stone courses with mortar joints
  - window frames: dark mullions on curtain walls, light or dark frames elsewhere
  - glass recessed in the wall
  - streaks under the sills and patchy weathering
  - a shade per building
  - a bump from all of it, using screen-space derivatives

  The detail fades with distance.
- **Near detail** (`js/detail.js`): cornices where a masonry mass ends, rooftop units on commercial roofs, and fire escapes down the front of half the 3–7-floor walk-ups. They go into a separate batch source that is only drawn within 700 m of the camera; further away the geometry is the same as before.
- **Tone mapping:** ACES and the colour grade were already in place on every preset, so they are unchanged.

## Low and Medium are unchanged

Daytime opening views of every starter city, previous phase vs this branch, same preset (`qa/perf/phase-10-same.json`). PSNR in dB; a re-encode of an identical frame is about 38, and higher means closer.

| | Market Street | The Mission | Outer Sunset | North Beach |
|---|---|---|---|---|
| Low | 43.2 | 45.6 | 60.1 | 44.1 |
| Medium | identical | 44.6 | 104 | 65 |

At night Low and Medium do change, on purpose: the night ground fix applies on every preset.

## Cost

Market Street, 13:00, SwiftShader. Each frame is a median of 12 with a 1-pixel `readPixels` sync (`qa/perf/phase-10.json`). The close view is 120 m from a building, inside the near-detail distance.

| Preset | View | Draw calls before → after | Triangles before → after | Frame ms before → after |
|---|---|---|---|---|
| Low | opening | 48 → 47 | 0.66M → 0.66M | 257 → 280 |
| Low | close | 44 → 44 | 0.61M → 0.61M | 351 → 278 |
| Medium | opening | 73 → 72 | 0.97M → 0.97M | 582 → 580 |
| Medium | close | 78 → 78 | 0.95M → 0.95M | 614 → 634 |
| High | opening | 73 → **135** | 0.97M → **1.93M** | 597 → **1,011** |
| High | close | 76 → **145** | 0.98M → **2.00M** | 665 → **1,132** |
| Ultra | opening | 73 → **135** | 0.97M → **1.93M** | 583 → **1,002** |
| Ultra | close | 78 → **141** | 1.01M → **2.06M** | 657 → **1,127** |

Low and Medium frame times move by up to about 70 ms in both directions between runs (SwiftShader noise); their draw calls and triangles are unchanged.

On High and Ultra, draw calls and triangles roughly double. That fits the ambient occlusion pass, which draws the scene a second time for its depth and normals, plus the near detail and the wider shadow filter. In SwiftShader the frame is about 1.7× as slow. **These are software-rendering numbers; real-GPU frame rate isn't measured here** (the owner's MacBook Air check). If High is too heavy there, the cheapest step is to keep ambient occlusion for Ultra only (`js/hq.js` `set()` → `post.ao(...)`). Auto steps down when it stays under 27 fps: first the resolution, then to Medium, which drops all of this.

## Evidence

Every starter city by day and at night, from its opening camera, both on High:
- Market Street: [day](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/b9941d32-5170-400e-a8d8-63043f404580), [night](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/31c7dba1-3a2e-44f5-a4c2-2fd5dad772e8)
- The Mission: [day](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/39fbc0f3-95ed-4078-9cfe-9a74406bdb64), [night](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/7e89c6cb-5805-496f-98e3-67ac29846cd4)
- Outer Sunset: [day](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/1ec52a92-353c-4731-b183-816f5db5c7f2), [night](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/378779ed-edf7-41fd-8f69-a04be1ba89aa)
- North Beach: [day](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/5d10a73c-715e-4c51-9780-c9509724b4de), [night](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/536900ff-f01f-472d-953b-6f760ae6bf96)

From the opening camera, the daytime difference is small: PSNR about 38, because the facade and near detail are close-range effects. The close-ups show them:
- [Facade close-up by day](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/dd51443f-cc39-4dc8-bc2a-8ae7930f1ff0)
- [Facade close-up at night](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/24bfc2c6-278c-425a-89a8-86d031a24e69)
- [The street camera](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/a80da3cd-eea4-48f7-8ab2-533e253aefd9)
- [Phone, at night](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/935e26df-5b0c-414a-937b-5f0b4431b9f9)

Reproduce with `node qa/visual-shots.mjs --only pairs|close|street|same|perf` (previous phase on port 3001, this branch on 3000).

## Limits

- No real-GPU numbers (above).
- Brick and stone are picked per building from its style and seed, not from real San Francisco building records.
- Fire escapes go on the front of the lot. Many real ones are at the side or back.
- Near detail switches on and off a 512 m block at a time at 700 m, so a block can visibly gain its cornices as the camera approaches.
- The ambient occlusion radius (6 m) is tuned for street and close views; from far views it is barely visible.
