# Baseline vs final

Every shot of the Phase 0 capture matrix and UI set, retaken on the baseline and on the final build with the same scripts, seed, clock and weather. Baseline is on the left, final on the right.

- **Baseline:** the game as audited in Phase 0: `main` at `d52d44a`, served from the Phase 0 branch tip `4e7e768`, which has no game-code changes from it.
- **Final:** `main` at `34e3f06` (Phases 1–7 and the parallel track's Phase 12) plus the open Phase 8 branch (`murmur/phase-8-timelapse`, Kdog128/sf7x7#33). That is this branch's code.
- **How:** `qa/capture.mjs` (72 shots: 4 starter cities × day, night with realistic lights, night with stylized lights × angled, top-down and street cameras × desktop 1440 × 900 and phone 390 × 844) and `qa/ui-surfaces.mjs` (69 shots, numbered 73–141), run once against each server on 2026-12-09. `qa/compare-sheets.mjs` lays them out. Both runs logged no console messages of any kind (`qa/logs/phase-9-baseline-console.txt`, `qa/logs/phase-9-final-console.txt`).
- **One script change:** in Phase 0 the Supabase project was down, so shots 82–83 showed cloud errors. With it back, opening the cloud example loads the city, which broke the script on both builds. It now photographs the loaded example and returns to the start screen (`qa/ui-surfaces.mjs`).
- **Sheets, not 141 uploads:** 141 pairs are 282 images, so the pairs are grouped into 15 contact sheets. Each pair is labelled with its shot number and name.

## What the sheets show

| Sheet | What changed (and which phase) |
|---|---|
| [1 Market Street, desktop](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/5cbc6e87-09b5-444e-bdee-459e00306f3c) | The top bar now holds the feed ticker and the Timelapse button (Phase 8); an "AI Wave begins" toast (Phase 4: *Today* starts in the AI wave). Same seed, but the starter's generated buildings differ: the final has a 35-floor office tower where the baseline's tallest was an 18-floor mixed-use block, and 3,759 residents instead of 3,858. Most likely this comes from Phase 4's day-1 wave, which changes both the boom state and the random sequence the starter is drawn from; I didn't trace it further. Night ground still bright teal, street camera still in the trees (Phase 10). |
| [2 The Mission, desktop](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/f36f200f-1e8e-4bc2-bd11-1e8f18bd3b63) | The same top bar and toast. Street view: the baseline's office block at the right edge isn't in the final (the same generation difference). |
| [3 Outer Sunset, desktop](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/facd4957-fc74-4745-863d-7c589a9d9740) | The same; the street view's first building is a plainer block in the final. No marine layer here: the matrix holds the weather clear by hand, and that switches the Phase 6 fog bank off on purpose. |
| [4 North Beach, desktop](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/b5007129-d9bc-4edd-bd9f-d8378436cb4d) | The same kinds of difference. |
| [5 Market Street, phone](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/0b3e30f7-aaa6-411d-ad47-1510300423c1) | **The Phase 2 phone fix:** in the baseline the City panel and Menu buttons are off the right edge; in the final they sit beside the feed ticker. The top bar fits at 390 px (Phase 8 moved its button into the menu on phones). Also the AI wave status. |
| [6 The Mission, phone](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/2ce28dc3-fbd9-47d1-a7d3-f76330713c14) | The same as sheet 5. |
| [7 Outer Sunset, phone](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/3a3443ac-1e1d-461a-bd29-bf3882dc361f) | The same as sheet 5. |
| [8 North Beach, phone](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/1bfcc675-0dca-42db-b6e2-431d11988b30) | The same as sheet 5. |
| [9 UI 73–82: start screen](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/9b254a65-9449-4592-8482-ac7554d90ba2) | No visible change to the start screen or city options; the cloud example now loads (the project is back). |
| [10 UI 83–92: road and zone tools](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/fedf8a71-62cd-4b29-8050-cdc114bd8253) | The tool bars are as before; the city behind them differs as in sheet 1. (The road cost hint from Phase 4 shows only in Budget mode, and these shots use Unlimited.) |
| [11 UI 93–102: build and transit](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/aa55f9bb-a250-428f-9519-952182439af0) | Build › Smart-fill is the Phase 12 design mode (a prompt box with Design and Scatter tabs) instead of the old item checkboxes. |
| [12 UI 103–112: terrain, more, City panel](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/b00b17f3-adaa-48ae-935f-d1c872327758) | The City panel has a Permits tab (Phase 5). The feed and startups tabs show the day-1 AI wave. |
| [13 UI 113–122: panels and overlays](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/6ac3c55b-a2aa-40e8-bac2-5f1d065b2ad0) | The overlay list has Microclimate (Phase 6). The land value overlay still tints all the empty land (baseline item 8, not addressed). |
| [14 UI 123–133: overlays, highlight, info, menu](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/be97a149-30b6-4f69-a58c-613573ece3f7) | The menu has *Citizen feed written by Claude* (Phase 7) and a Timelapse button (Phase 8). Both builds now reach the save server (Phase 0's error came from the paused project), and the sync code is masked in both. |
| [15 UI 134–141: phone](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/6e7f59be-9eb0-4b29-911f-9b25be2c06c4) | The phone HUD with the City panel and Menu buttons on screen (Phase 2), and the menu's Timelapse entry (Phase 8). |

## What these shots don't show

- **Changes with no visible effect in a fixed shot:**
  - performance (Phase 1: draw calls about halved; numbers in `qa/FINAL_REPORT.md`)
  - cloud errors and retries (Phase 2)
  - Budget balance, undo refunds, sound (Phase 4)
  - permit reviews in play (Phase 5)
  - fog effects on land value and events (Phase 6)
  - the Claude feed itself (Phase 7)
  - timelapse snapshots (Phase 8)

  Each phase's own before/after evidence is linked from its PR and report.
- **The Phase 6 marine layer:** the matrix holds the weather clear by hand, which turns it off, so the comparison is like for like. `qa/MICROCLIMATE.md` has its own shots.
