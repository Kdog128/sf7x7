# Cooler running, and models from Blender (Dec 21)

Two goals: a fanless MacBook Air (M3, 2x screen) should stay comfortable, and the landmarks should look like themselves.

## What a frame cost, and what changed

Auto drew at the screen's full 2x resolution, 60 times a second, whether or not anything had changed, and only backed off below 27 fps.

| Change | Where |
|---|---|
| 60 frames a second while you do something, 30 while you watch, 20 while paused, 15 behind another window. `Settings > Frame rate > Always 60` turns it off | `js/pace.js` |
| High and Auto draw at 1.5x instead of 1.75x and 2x, then sharpen (after AMD's RCAS). Ultra still draws at 2x | `js/post.js` |
| Two full-size passes after the scene instead of five; the glow is built from quarter size down | `js/post.js` |
| Contact shade: 28 texture reads for each half-size pixel instead of about 170 | `js/occlusion.js` |
| Fog marched at a third of the size (it was half), then smoothed | `js/scenefx.js` |
| Shadow map redrawn every second frame, every sixth from far off; 3072 on High, was 4096 | `js/pace.js`, `js/life.js` |
| Sky drawn last, only where there is sky; no smoothing on the canvas itself, which only ever gets one full-screen picture | `js/sky.js`, `js/main.js` |
| Automatic graphics judges lateness against the rate asked for, and waits longer after each step down, so it settles | `js/pace.js` |

## Measured

One frame on Auto, 2x screen, software rendering (no graphics card in the test machine), quarter-size window, median of 2 runs of 4 frames:

| View | Live game | Visual overhaul (#41) | This build |
|---|---|---|---|
| A few blocks | 6863 ms | 6040 ms | **3162 ms** |
| Over the city | 7072 ms | 5130 ms | **2921 ms** |
| Fog | 8216 ms | 6707 ms | **3541 ms** |
| Bay and bridge | 4937 ms | 4557 ms | **2187 ms** |

So 54 to 59% less than the live game, and 43 to 52% less than #41.

These compare builds with each other. They are not frame rates, and not watts. While you only watch, half as many frames are drawn as well.

**To see real numbers:** open the game with `?perf=1`. In Chrome the panel shows how long the GPU works on each frame and what share of the time that keeps it busy.

## Models

`tools/blender/` holds the scripts that build them (Blender 5.3 as a Python package, `pip install bpy`): `python3 tools/blender/build.py` writes `assets/models.bin` (507 KB), and `build.py coit --look out.png` renders one. Nothing from Blender runs in the game, and there is no new dependency.

- Landmarks: Golden Gate and Bay Bridge towers, Transamerica Pyramid, Salesforce Tower, Coit Tower, Palace of Fine Arts, Painted Ladies, Ferry Building, and Sutro Tower, which is new to the catalog.
- Vehicles: saloon, crossover, driverless crossover, pickup, cable car, sailboat.
- Contact shade is baked into the vertex colours. Landmarks are copied into the chunk meshes, so they add no draw calls. Cars switch to the older, simpler shapes beyond 620 m.
- Until the file has loaded, or if it can't, the shapes built in code are used.

## Checked

- `npm test`: 152 pass, 6 of them new (pacing, Auto, every model sound and the right height, boats staying off the land).
- By eye: every landmark by day, dusk or night, fog, neon, Low, Medium and High, and a 2x screen crop beside the old build.

## Not checked

- Real GPU time, temperature or battery on any Mac. Safari and Firefox.
