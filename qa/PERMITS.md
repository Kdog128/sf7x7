# Phase 5: permit queue and NIMBY hearings

`js/permits.js` (205 lines), wired into `sim.js` (growth), `place.js` (landmarks and venues), `main.js` (daily tick, signs), `panels.js` (the Permits tab), `ui.js` (setup and menu), `save.js` (v3) and `undo.js` (undoing a filing).

## How it plays

- **What waits for a permit:**
  - a growth building taller than the threshold (8 floors by default; a slider in the Permits tab, 4 to 30), whether it's a new building or an upgrade
  - every landmark (`cat: landmark`) and venue (`night`, `sport`) the player places
  - Starter cities and decor (free placements) never do.
- **While it waits:** the lot is held (`world.held`: growth and placement skip it). It shows as bare earth with a "Proposed" board on the kerb. An upgrade application keeps the old building standing until approval.
- **Review time** in game days (4 a year):
  - growth: 2 + (floors − threshold) / 5
  - landmarks: 4; venues: 3
  - plus about 0.75 per historic lock nearby (up to 4), +1 among 3 or more Victorians, up to +2 for low-density zoning around
  - −1 in core districts (Financial District/South Beach, SoMa, Mission Bay, Bayview Hunters Point, Potrero Hill, Tenderloin, Chinatown), up to −2 in industrial areas
  - Policies:
    - **By-right housing:** homes up to 20 floors skip review.
    - **Design review:** +2 days, fewer appeals.
    - **Height limits:** towers over 20 floors take 2 more days and draw more appeals.
    - **Upzoning:** −0.5 day.
- **Appeals:** odds start at 12% and go up with historic locks (+10% each), Victorians, low-density zoning (+25% if it's all around), height (+1.5% a floor over the threshold, up to 20 floors), and a club next door. They go down in core districts (−12%) and industry. Capped at 3% to 85%. An appeal is filed partway through review, adds a hearing and 2 days, and the hearing denies the project 8–70% of the time. A denied lot gets nothing tall for 2 years (short buildings still go up), and a landmark's fee is refunded.
- **Fast-track:** builds now. In Budget mode it costs money (a quarter of a landmark's cost, or 40 + 12 per floor at today's prices). Otherwise it costs political capital (3, or 5 if appealed; capital grows 0.5 a day up to 12). Satisfaction dips around the site for 2 years.
- **Withdraw** releases the lot and refunds a landmark's fee. Undoing a filing does the same, and redo files again.
- **Feed:** posts in SF voice for filings, appeals (from block associations and neighborhood groups with made-up handles), hearings, approvals, denials and fast-tracks. Landmark names go through the parody-name system.
- **Switching it off** (setup screen, the menu's More settings, or the Permits tab) approves and builds everything waiting. It's on by default for new games and **off for existing saves** (v1 and v2 have no `cfg.permits`).
- **Saves:** v3 adds the queue, capital and denial cool-downs. v1 and v2 still load (`tests/save-legacy.test.mjs`, `tests/permits.test.mjs`).

## What it does in a real city

On "Kdog's Project" (677K residents, a v2 save, so reviews start off), switched on in the menu:
- One game day later, growth had filed about 9 applications for 9- to 37-floor towers across Glen Park, Noe Valley, Bernal Heights, West of Twin Peaks and the Sunset, with appeal odds of 15–51%.
- Neighbors' appeals appeared in the feed the same day.
- Fast-track cost 3 political capital and the tower went up.

In the small starter cities, growth almost never passes 8 floors, because the tier caps building height. So there, permits mostly apply to landmarks and venues the player places, until the city reaches Big Town. That's by design, not a bug.

## Tests

`tests/permits.test.mjs`, 8 tests:
- review timing (height, neighborhood, every policy, the floor of 1 day, landmarks)
- appeal odds (each factor, the caps)
- growth filing and approval
- the threshold and the off switch
- appeal and denial with the cool-down
- fast-track in both money modes
- landmark filing with undo, redo, withdraw and refund
- a save round trip, and a v2 save loading with reviews off

## Known limits

- The sign is one shared texture, so it doesn't say what's proposed. The Permits tab's Show button flies to the lot.
- In this phase hearings resolve by chance, weighted by the neighborhood. There's no attendance or lobbying mechanic.
