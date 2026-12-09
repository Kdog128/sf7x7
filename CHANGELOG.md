# Changelog

Player-facing changes, newest first. Each phase ships in its own PR; see `qa/LOG.md` for how the work was done and `qa/HANDOFF.md` for what is open.

## Phase 11: Placement and snapping

- **Buildings snap better.**
  - The ghost keeps facing one street instead of flickering between two close ones.
  - Corner lots face the bigger street.
  - The setback from the kerb stays even on curves and diagonals.
  - The street a building will face is highlighted, and the options bar says why a spot isn't allowed.
- **Drag along a street with the Build tool to place a row** (one undo step).
- **Roads snap to 15°, 45° and 90° counted from the streets around them,** so parallel and perpendicular are exact on any street. An end near the middle of a road joins it there. A length and angle readout shows while you draw. Segments shorter than 12 m aren't built.

## Phase 10: Visual pass

- **Night looks like night.** The ground no longer glows teal after dark; it darkens to a warm grey, so lamps and lit windows carry the scene. On every preset.
- **The street camera** stands just behind a junction, a little over the street trees, and looks down the street instead of into a tree.
- **High and Ultra** gain:
  - ambient occlusion
  - softer, sharper shadows
  - glass that reflects the sky
  - brick and stone facades with window frames, recessed glass and weathering, generated in code
  - cornices, rooftop units and fire escapes when you're close

  Low and Medium look and run as before.

## Phase 8: Timelapse

- **The game records your city as it grows.** Every 2 game days, at midday, it takes a small snapshot from a camera that circles the city. The snapshots stay evenly spaced however long you play, capped at 240.
- **Timelapse button** (the clapperboard in the top bar, or Menu › City › Timelapse): play the growth back in 15, 30 or 60 seconds, with a title card showing the city's name, the years covered and its final population, then **Export .webm**. Browsers that can't record video get the frames as images instead.
- Snapshots aren't saved with the city: a city you load starts a new timelapse.

## Phase 7: Citizen feed written by Claude

- **A new setting, off by default:** Menu › More settings › *Citizen feed written by Claude*. Once a game season the city's residents post 5–10 lines about this city: rents in named neighborhoods, the tech boom or bust, what's on, the traffic, permit fights and the fog. The posts arrive one by one over the season and carry an **AI** label in the Feed tab.
- **Falls back quietly.** Without `ANTHROPIC_API_KEY` on the server, or when a call fails, is refused or hits a limit, the season gets the usual built-in post and the console stays clean. The note under the setting says what happened.
- **Rules for the writer:** PG-13, no real private people, and names of places and teams only as the game gives them. With parody names on (always in shared cities), real names in any feed post show as their parodies.
- `api/feed.js`: structured output in a fixed schema. Caps per address (60 an hour), per game session (200) and per instance per day (`FEED_DAILY_CAP`, default 2000), plus a cache. `FEED_MODEL` picks the model (default `claude-opus-5-5`) and `FEED_MOCK=1` serves canned posts.
- `?feedmock=1` shows the feature without a server: canned posts picked from the city (a boom, a bust, a festival).

## Phase 12: Smart-fill 2.0 and AI auto-design

- **Design mode in Build › Smart-fill.** Describe a place ("cozy plaza with a café feel", "Dolores Park on a Saturday"), drag over an area, and get a designed space instead of scattered props: zones (plaza, lawn, garden, grove, café, playground, market, lookout), paths from every street entrance, a focal point (fountain, bandstand or kiosk), seating that faces the focal point or the view, rows of trees along the edges and lamps along the paths.
- **Preview before it's built.** A design arrives as a preview with its cost and anything that was left out (and why). Accept it, Re-roll for a different design, or change Density and Style to re-lay the same plan. Accepting charges for it once and makes it one undo step. Esc cancels, Enter accepts.
- **The agent plans, the game places.** With `ANTHROPIC_API_KEY` set, Claude returns a layout plan in a fixed JSON schema (`api/design.js`, structured outputs). The game checks every placement: inside the area, no overlaps, reachable from a street, nothing on the cells next to the road except street trees, lamps and planters, and flat enough ground for fountains, kiosks, bandstands and playgrounds.
- **Built-in planner.** Without a key, after the per-session cap (12 Claude designs) or with `?designmock=1`, a rule-based planner reads the prompt and the site and produces the same kind of plan, so Smart-fill works everywhere. The old item scatter stays as the Scatter tab.
- **Neighborhood styles.** Mission palms and murals, Marina lawns, North Beach café tables, Chinatown lanterns, Sunset lawns, downtown paving and palms. Picked from the neighborhood, or set in the preview.
- **Big requests.** "a waterfront park from the Ferry Building to Pier 39" designs the waterfront between two named places in segments, as one preview. "Dolores Park on a Saturday" with the Design button designs the street block the place is in.
- **New decor**, also placeable by hand in Parks and decor: paving, lawn and path tiles (drag a rectangle), palm tree, café table, café kiosk, bandstand, playground, mural wall, lantern post. Ground tiles follow the terrain, so lawns on slopes stay smooth.
- **Fixes:** the old Smart-fill placed nothing for prompts that only matched "plaza" and then said the area had no empty land. `api/detail.js` was CommonJS in an ES-module package, so it could not have loaded on Vercel; it is replaced by `api/design.js`.
- **Cost guardrails** in `api/design.js`: per address (30 an hour), per game session (20) and per instance per day (`DESIGN_DAILY_CAP`, default 300), a cache per area and prompt, and `DESIGN_MOCK=1` for previews and tests without a key.
