# Phase 4: untested paths and balance

Played on 2026-12-09 in headless Chromium with SwiftShader, with scripted real input (Playwright mouse and keyboard on the game's own controls) wherever the game has a control, and `advanceDays` for waiting. Per the owner's screenshot rules, only visible changes get an uploaded before/after pair. The playthrough screenshots stay local (`qa/screenshots/phase-4/`), and each run is summarized here with its numbers. Before = the Phase 3 branch; after = this branch. Every script is in `qa/` and repeatable.

| Path | Result | Fixed here |
|---|---|---|
| 1999 era | Styles and teams right; **the Dot-com wave never happened** | Yes: a city that starts inside a wave starts in it |
| Olympic Games | Bid → vote (lost once, won on the re-bid) → park → Games → aftermath all work | No bugs found |
| Cable car and ferry lines, remove, undo | All work; ferries stay on the water | Undo now refunds money (Budget mode) |
| Budget balance | $29M–$65M banked in 20 years, margins 49–65%, no deficit ever | Roads cost money, operations cost per resident, windfalls capped |
| Sound | Engine starts on first input; every sound fires; **the warning sound was inaudible** | Yes: warning retuned |

## 1. Starting in the 1999 era

`qa/` scripts: `era1999.mjs` (scratch, logged in `qa/LOG.md`), plus `tests/era.test.mjs` for the rules.

- **Styles: correct.** Large buildings mix Modernist (from 1950) and Glass (from 1990) into the neighborhood styles, and no Megatowers appear (2040+). Floors are capped at 72 (`sim.fc`). The Market Street starter in 1999: 254 prewar, 54 Victorian, 20 Modernist, 20 Glass. Tallest: 86 m, 23 floors.
- **Teams: correct.** No team exists until its venue is built, in any era. With a ballpark, arena, football stadium and soccer stadium in 1999 you get the Giants (from 1958), Warriors (1962), 49ers (1946), Sharks (1991) and Earthquakes (1996). The Valkyries (2025) don't form until the yearly check reaches 2025, when they join at the existing arena (tested). Fact note, not changed: the MLS team played as the San Jose Clash until 1999 and was renamed Earthquakes for 2000. The game uses the later name for the whole run, and the brief says to keep existing names.
- **Dot-com wave: broken, now fixed.** Scheduled waves only start once the city has 4,000 residents. The Market Street starter has 3,858 and only crosses 4,000 in 2001, after the wave's 1995–2000 window, so a 1999 start never saw the Dot-com wave its era note promises ("Dot-com peak. The bust is a year away"), and an empty start never could. Now a new city that starts inside a wave's years starts in that wave (`eraWave` in `js/tech.js`, called from `startNew`):
  - 1999 runs the Dot-com boom through 2000 (heat rises to 0.88, startups found and grow) and busts in 2001 (heat −0.51, startups close).
  - The 1960s start calm.
  - **Today starts in the AI wave**, as its era note says ("Glass towers and the AI wave"). Before, it arrived around 2027 once the city reached 4,000. This changes the default start: the boom is on from day 1.

Pair (uploaded): [1999 start before and after](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/10a37237-eac7-4772-85e5-90e9d07b1f67). After: the "Dot-com begins" toast and the "Dot-com: boom" chip in the dock.

## 2. Hosting the Olympic Games, end to end

`node qa/play-olympics.mjs` on "Kdog's Project", the cloud example (676,522 residents). It's the only starter that meets the bid checklist: 50,000 residents, a 40,000-seat venue, an arena, 3 transit lines, 55% satisfaction.

| Step | What happened |
|---|---|
| Checklist | All five met (Events tab) |
| Bid | Clicked "Bid": stage 1, vote 8 game days (2 years) later |
| Vote | The first run won at score 0.92. A second run **lost** (an 8% chance), the Events tab offered a new bid, and the re-bid won. So both branches of the vote were exercised |
| Park | Build → Sports → Olympic park (unlocked only after winning), placed by Shift-click on a free lot |
| Games | On the deadline day (summer) the Games went live: stage 4, toast "The Olympic Games open in San Francisco", tourism 1,414 → 8,880 during the event, satisfaction 0.85 |
| Aftermath | The event ended. Satisfaction 0.88 with the boost fading, "Host city" award granted, no second bid allowed, the Olympic park stays buildable |

Not tested: the "no park by the deadline" branch, where the Games move to Los Angeles. Read in code, not played. No bugs found. Idea logged: the park was accepted on open land with no road access.

## 3. Cable car and ferry lines by hand; removing a line; undo

`node qa/play-transit.mjs` on the Market Street starter in Budget mode:

- **Cable car:** clicked three street points (each snapped to the street), then Finish line. "Powell and Mason" runs and $26 was charged.
- **Ferry:** clicked three shore points (Ferry Building, Treasure Island, Fisherman's Wharf), then Enter. In over a minute of play, 24 samples of where the boats actually are (their instanced mesh): **0 on land**.
- **Remove and undo:** the × chip removed the line, Ctrl+Z brought it back with the same id and stops, Shift+Ctrl+Z removed it again, and Ctrl+Z restored it. `city.lines` was exactly as expected after every step.
- **Bug found and fixed: undo kept the money.** In Budget mode, undoing a transit line, a structure, or an accepted Smart-fill design removed it but left its cost spent. Undo steps now record what was charged, refund it on undo and charge it again on redo (`logCash`, tested in `tests/undo.test.mjs`).
- Cosmetic, not changed: hand-drawn ferries are named from a fixed list ("Sausalito Ferry") whatever their landings. Logged in `IDEAS.md`.

## 4. Budget mode balance

Three scripted players (`qa/patterns.mjs`) on the Market Street starter, 20 game years each in Budget mode (`node qa/fastforward.mjs --pattern <p> --money budget --years 0,5,10,20 --json ...`):
- **dense downtown:** 8 × 7 small blocks, dark zoning
- **sprawl:** 16 × 12 blocks of houses with shop corridors
- **transit-heavy:** mixed-use around a metro and two bus lines, paid for like the Transit tool does

Raw yearly series with the income and spending breakdown: `qa/balance/before-*.json` and `after-*.json`. Chart: `qa/balance/treasury.html` (interactive, with a data table), made by `qa/balance-chart.mjs`.

**Before tuning:**

| Pattern | Residents at year 20 | Treasury at year 20 | Margin (net / income) | Seasons in deficit |
|---|---|---|---|---|
| Dense downtown | 9,254 | $29.3M | 49% | 0 |
| Sprawl | 14,680 | $65.3M | 64% | 0 |
| Transit-heavy | 14,845 | $37.5M | 65% | 0 |

Where the money came from: steady net income was only about $8M of it. The rest was windfalls. One fusion-boom IPO year added $37M to the sprawl city. Roads cost nothing to build and $2–8K a season to keep up, against $37–71K for services. Zoning is free too, which is normal for the genre and left as it is.

**What changed** (`js/city.js`, `js/tools.js`, `js/tech.js`):
1. **Roads cost money to build** in Budget mode: per metre by type at today's prices.
   - Street and one-way $3K per 100 m, avenue $5K, boulevard $8K, ramp $10K, highway $15K.
   - Three times as much over water (bridges).
   - Drawing, block stamps, pasting and upgrades (the difference) all charge it, and undo refunds it.
   - The Roads options bar shows the price.
2. **Road upkeep** 0.00006 → 0.0004 per metre per day.
3. **Operations**, a new expense: 0.002 per resident per day, rising with the city's size (×1.5 at 75,000 residents). Without it, a denser, bigger city has less road and service per resident, so its margin keeps widening. That's why the 75,000-resident city in `progress.md` banked money so quickly.
4. **Windfalls capped:** IPO tax and the transfer-tax windfall pay at most two seasons of income.

**After tuning:**

| Pattern | Residents at year 20 | Treasury at year 20 | Lowest treasury | Margin | Seasons in deficit (yearly samples) | Paid for roads and lines at year 0 |
|---|---|---|---|---|---|---|
| Dense downtown | 9,376 | $7.5M | $3.6M | 16% | 5 | $453K |
| Sprawl | 14,729 | $8.5M | $2.2M | 21% | 2 | $1.55M |
| Transit-heavy | 14,862 | $13.5M | $3.1M | 24% | 0 | $658K roads + $188K lines |

The money now feels tight but fair. Laying out a district takes a real share of the starting $4M. The first years run thin, sprawl dips to $2.2M, and busts put the city in the red. A city that keeps growing still saves enough for a few big projects a decade (a stadium is $3M at 2025 prices).

At 75,000 residents, operations cost 1.5× per head what they cost at 15,000, so the margin shrinks as the city grows instead of widening. I couldn't run a 75,000-resident city for 20 years: the scripted districts stall at about 15,000 (the growth stall from Phase 0). The cloud example isn't a fair test either: its owner set every tax to 0 and turned on every subsidy. This needs a check in a real long game.

Uploaded: [treasury chart](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/a2e23b98-9a73-4ff3-ab45-bd4ada67bbc0) and [road price in the options bar](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/11d6d523-9b6d-41f7-8094-9df97b14b9a7).

## 5. Sound

`node qa/play-sound.mjs`. A test-only init script taps everything the game connects to the speakers into a ScriptProcessor on the audio thread, which records RMS and the energy at the sounds' pitches. (Measuring on the main thread missed short sounds: SwiftShader frames block it for about 300 ms.)

- **Engine:** `off` until the first input, `running` after one click on the map.
- **Each action asks for its sound** (the cue calls spied while playing for real): ui, road, zone, undo, redo, build, line, bulldoze, warn (a refused block fill) and tier (a landmark's gold toast). All ten fire.
- **Each sound measured on its own** against the city ambience (RMS about 0.03):

| Sound | RMS | Energy at its pitch |
|---|---|---|
| ui | ×0.93 | 1,320 Hz +12.3 dB |
| road | ×1.27 | (noise thud) +4.3 dB at 988 Hz |
| zone | ×1.17 | 988 Hz +12.3 dB |
| build | ×2.27 | (thud) +4.1 dB at 784 Hz |
| bulldoze | ×3.40 | +10.9 dB at 784 Hz |
| line | ×1.26 | 1,175 Hz +19.4 dB |
| undo / redo | ×1.07 / ×1.34 | 880 Hz +12.1 / +8.4 dB |
| tier | ×1.29 | 988 Hz +12.5 dB |
| warn | ×1.21 | 1,320 Hz +19.7 dB (harmonic of 440); 587 Hz +9 to +12 dB |

- **Bug found and fixed: the warning sound was inaudible.** It was a quiet 220 Hz square wave inside the traffic rumble's own band (the hum is low-passed at 260–760 Hz) and never rose more than 3 dB at its pitch. It's now two falling blips at 587 and 440 Hz, a little louder. Before: +3 dB at most; after: +9 to +12 dB at pitch.
- **Mute:** RMS 0. Unmute brings it back (0.036).
- The only console warning in these runs is "ScriptProcessorNode is deprecated", from the measuring tap, not the game.

## Tests

`npm test`: 63 of 63 pass. New: `tests/era.test.mjs` (styles, teams, the era wave, the Valkyries in 2025), `tests/economy.test.mjs` (road cost, operations growing faster than population, road upkeep), and the Budget-mode undo refund in `tests/undo.test.mjs`.
