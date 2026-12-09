# Phase 8: timelapse export

A city's growth was gone once it happened: there was no way to look back at how it got here, or to share it. The game now records it and plays it back as a short video.

## How it works (`js/timelapse.js`)

| Piece | What it does |
|---|---|
| Snapshots | One every 2 game days, at midday (12:00–15:00 game time). A snapshot waits up to two days for fog or rain to clear, and none is taken while an overlay is on. Each is an 854×480 WebP, about 40–65 KB, of the middle 16:9 of a normal frame (post-processing included). |
| The camera | A locked camera circles the built-up area: the centre eases toward the buildings' bounding box, the distance fits it and never shrinks, and the yaw turns 0.03 rad per game day, so playback is a steady orbit. The player's camera is restored before the frame is drawn, so the player never sees the snapshot view. |
| Memory | At most 240 snapshots, about 12 MB. At the cap every other one is dropped and the interval doubles, so the record stays evenly spaced from the first day to the latest (tested out to 20,000 game days). |
| Not saved | Snapshots live in memory: a city you load starts a new timelapse. The dialog says so. Saving them would mean about 12 MB per save file, so persisting to IndexedDB is in `qa/IDEAS.md`. |
| Dialog | The clapperboard button in the top bar, or Menu › City › Timelapse (on phones, where the top bar is full, only there). It shows a preview with the title card and lengths of 15, 30 and 60 seconds. **Play** plays in the preview; **Export .webm** records the same playback. |
| Playback | A title card (city name, the years covered, final population, over the final city darkened), then every snapshot in order with its date and population, each fading into the next, and a short hold. Snapshots are decoded a few at a time, never all at once. |
| Export | `canvas.captureStream(30)` + `MediaRecorder` (VP9, falling back to VP8) at 4 Mbps, downloaded as `<city>-timelapse.webm`. |
| Fallback | Without `MediaRecorder` or `captureStream` the button reads **Save frames** and lists numbered WebP frames (the title card first, then every snapshot with its label). Each is a download link; there is no zip library and no new dependency. |

## Verified

- `tests/timelapse.test.mjs` (4 tests): the schedule; the cap and even thinning after 480, 482, 3,000 and 20,000 days; the playback timing for 2, 40 and 240 snapshots at each length (title card, every snapshot shows, in order, fading, within the length); the title card and the file name.
- Browser (`qa/timelapse-shots.mjs`), one continuous recording:
  - Market Street fast-forwarded 20 years, with a scripted player zoning a new district in years 0, 6 and 12; 4,940 to 23,770 residents.
  - 40 snapshots.
  - The dialog, a 15-second playback, then a 30-second export. The export and the recording were both inspected frame by frame.
  - The console was empty throughout.
- Without `MediaRecorder`: the button reads Save frames and 7 frames are offered for 6 snapshots.
- `npm test` 97 pass; `npm run qa:smoke` ok on all four starters.

## Cost

One snapshot next to one normal frame, on the 20-year city, in SwiftShader (software rendering), median of 7:

| Graphics | Normal frame | Snapshot |
|---|---|---|
| Low | 333 ms | 766 ms |
| High | 671 ms | 1,165 ms |

A snapshot costs about 1.7–2.3 normal frames. It renders the frame once and reads it back. It also brings level of detail and the sky to the orbit camera, then back to the player's. That happens once every 2 game days: every 6 minutes at 1x, every 90 seconds at 4x. On a GPU it should be a single short hitch; I can't measure that here.

## Limits

- A starter city stops growing once its zoned land is full (a known issue, `qa/BASELINE.md` item 3). Without a player the timelapse would be still for most of 20 years. The example therefore uses a scripted player that zones new districts.
- No snapshots in shared (read-only) cities. A city loaded from a save starts a new record.
- Export is real time: a 60-second video takes 60 seconds to record, and the dialog stays open meanwhile.
- The image-sequence fallback is a list of links, not a zip. Saving all of them is one click per frame.

## Evidence

- [The example export: Market Street over 20 years (30 s, .webm)](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/21b16faf-758d-4a0e-8920-8c69b15d1a10)
- [The dialog](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/b9ca755d-01d1-421a-9e1b-41caa8638bbd) and [playing](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/a9637030-657e-4d07-a398-6c5e6ccabfb7)
- [On a phone (from the menu)](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/bd6d4389-0a34-49d0-b525-1962dc1a6b2c)
- [The top bar before and after](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/75c62fd3-3880-4b25-9a63-88c1cdde6dbe)
- [Without MediaRecorder: frames](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/ea88f3ee-857e-458e-9792-d3ae9b00235f)
- [Recording of the whole session: 20 years, the dialog, playback, export](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/8dc29617-d7fa-4d49-b97b-69769eeb751f)

Reproduce with `node qa/timelapse-shots.mjs --before <phase 7 server> --after <this branch>`.
