# Changelog

Player-facing changes, newest first. Each phase ships in its own PR; see `qa/LOG.md` for how the work was done and `qa/HANDOFF.md` for what is open.

## Cooler running, better landmarks

- **Runs cooler.** The game draws 60 frames a second while you play and fewer while you watch, and each frame costs about half as much on a Retina screen. Settings › Frame rate › Always 60 turns the slowing down off (`qa/COOL.md`).
- **Landmarks modelled in Blender:** the Golden Gate's Art Deco towers, the Bay Bridge, the Transamerica Pyramid, Salesforce Tower, Coit Tower, the Palace of Fine Arts, the Painted Ladies and the Ferry Building.
- **Sutro Tower** can be built at its real site.
- **Sailboats** on the bay on clear days. New cars, driverless cars and cable cars.
- Low graphics gets the same colour treatment as the other levels.

## Visual overhaul

- **Karl the Fog is real.** On High and Ultra the fog is a volume: it rolls in through the Golden Gate, breaks around the hills, leaves the bridge towers standing above it and glows over lit streets at night. It thins out where you're looking, so it never hides your city.
- **The land looks like San Francisco:** green hills after the winter rain, gold by late summer, with scrub, rock and yards. The Embarcadero's piers are concrete now, not sand.
- **Real trees,** with cypress and eucalyptus in the parks and palms down the boulevards.
- **The bay reflects** the skyline, the bridges and their lights, with surf on the ocean side and sun glitter at dusk.
- **The Golden Gate and Bay Bridge have roadways.** Draw a road across and it sits on the deck.
- **Streets** have worn asphalt, sidewalk joints and zebra crossings, and shine in the rain.
- **Buildings** are made of the right things (painted Victorians no longer have brick walls), and windows have rooms, blinds and lights behind them.
- Clouds and their shadows, a new title screen, better-dressed people.
- High graphics draws about half as much as before (`qa/VISUAL2.md`).

## Fix: the headquarters freeze

- The game no longer freezes on High, Ultra or Auto graphics when a startup makes its headquarters in a very tall tower. Saves that froze on load open again.
- Headquarters' rooftop signs show the company's own colour. They were always black.

## Phase 16: Bay Area landmarks and the 1915 World's Fair

- **Bay Area landmarks at their real sites**, each opening with its nearby city. Until then the chip in Build › Landmarks is greyed out, says which city it waits for, and the bar spells it out for phones.
  - **Oakland:** the Fox Theater (tiled facade, domed towers, the red FOX blade sign and a lit marquee), Tribune Tower (brick shaft, clock faces, the red hip roof with corner turrets and the red neon), and Lake Merritt, a park with the lake, its arms and channel, a shoreline path and the Necklace of Lights that comes on at night.
  - **Berkeley:** Sather Tower (granite campanile, open belfry, clocks and spire) and the Greek Theatre (a nine-tier bowl round the orchestra, a colonnaded stage building, eucalyptus).
  - **Marin:** the Sausalito houseboats (ten painted houseboats on a dock, built on the water and homes for 40 people) and the Angel Island Immigration Station.
  - **Treasure Island:** Building One, the Streamline Moderne terminal with its stepped tower.
- **Mount Tam on the skyline.** The real mountain is 2.5 km beyond the map, so it now rises in the backdrop north of the Golden Gate: West, Middle and East Peak and the ridge towards Bolinas. When Marin opens, its summit gets the radar dome on West Peak and the Gardner Lookout on East Peak.
- **The World's Fair** (City panel › Events), in any era. San Francisco hosted the 1915 Panama-Pacific Exposition, and the Palace of Fine Arts is what it left behind.
  - **The bid:** it needs 10,000 residents, 50% satisfaction and a landmark. The vote comes a year later, and the chance grows with satisfaction, tourism, landmarks and earlier tries.
  - **The fairgrounds:** a win unlocks them in Build › Landmarks; build them before the spring opening, two years on.
  - **The fair:** it runs spring to fall with eight international pavilions in regional building styles (not copies of real buildings) round a central tower. The tower is Beaux-Arts before 1940, space-age to 1990 and a glass spire after.
  - **The boom:** tourism runs about four times higher while it's on, plus gate takings in Budget mode and visitors posting in the feed.
  - **What stays:** when the fair closes the pavilions come down and the tower stays as the Exposition Tower.
- **Achievements:** Bay Area tour (build all eight) and World's Fair (host one). "Tour guide" still counts the original 12 landmarks.
- **Save version 5** stores the World's Fair. Older files load as before, with no fair.
- **The fairgrounds skip permit review:** the city's own project can't wait for hearings past its opening date. The Bay Area landmarks go through review like every other landmark.

## Phase 15: BART and transit overhaul

- **BART underground.** A new BART line type and a **Add BART** preset with the real stations from Daly City through Glen Park, the Mission, Civic Center, Powell, Montgomery and Embarcadero, then the Transbay tube to West Oakland and 12th Street. Tracks run in tunnels under the city and under the bay, surface in the East Bay, and every underground station gets a street entrance. BART opens with Daly City or Oakland (or at 25,000 residents on maps without nearby cities); until then the button explains why it's locked.
- **Muni Metro in the subway.** Metro lines run underground along the Market Street corridor and on the street outside it, with a portal where they go down or come up. The F Market starter line is now mostly in the subway.
- **Caltrain** from 4th and King down the peninsula edge (22nd Street, Bayshore, South San Francisco), as a line type and a preset.
- **Line editing** in the Transit tool: click a line's name to select it, then drag its stops on the map, **Extend** it with new stops, **Split** it at a stop into two lines, set its **Vehicles** and pick a colour. Every edit is one undo step. Rail lines (BART, Caltrain) place stations anywhere on open land; buses and Muni stop on streets.
- **Ridership model.** Riders come from the residents and jobs around each stop. Each line gets a headway from its length, speed, stops and vehicle count; crowding at the peak; delays from road traffic on its street-running parts (tunnels don't care); bunching and an on-time share. Overcrowded or bunched lines get posts in the feed.
- **Transit tab** in the City panel: riders a day, share of homes near a stop, on-time share; per-line riders and peak crowding bars (the mark is a full vehicle); and a card per line with headway, vehicles (+/−), on-time, round trip, share underground and a ridership sparkline.
- **Upzone near transit** (a new policy, also in the Transit tab): lots near busy stations may build taller, and light zoning there redevelops as the dense zone. Busy stations also raise land value, policy or not. Running costs grow with vehicles; fares come in as income.
- **Growth no longer stalls when the zoning is full**, if you build transit and upzone around it: in the 10-year test the same city reached 18,310 residents with BART, two Muni lines and the policy, against 8,492 with no transit (see the PR for the full table). Growth then follows the network; a new line lifts it again.
- **Phones:** the transit bar wraps into rows, so its hint and the line names stay readable (the hint used to squeeze into a one-word column).
- Save format unchanged (still version 3): line types, colours, vehicles and stops already round-trip; saves without vehicle counts get defaults.

## Phase 14: Follow a citizen

- **Follow someone:** **Follow a resident** in any home's details, or **More › Follow someone**, picks a person who lives there. Each has a name, age, job and employer, pay, home and rent, workplace, how they commute, favourite spots and a mood.
- **Their day plays out** on the game clock: asleep, the commute, work, lunch nearby, an evening at a favourite venue, a park or a festival, home. A gold marker and beam show where they are, and the camera follows (untick **Camera follows** to look around). Drives and walks use the same road routing the traffic model uses; transit riders take the real line from stop to stop.
- **They react:** fog on the commute, a jammed drive (from the traffic model's congestion), a bridge closed for two days after a strong earthquake (they switch to transit or work from home) and festivals (they leave work early).
- **Their life responds to the city** each season: rent rises in a boom; two seasons above 45% of their pay and they're priced out to the cheapest clearly cheaper neighbourhood (the Sunset, Excelsior or Oakland first), or take roommates if there's nothing cheaper. Their startup going public promotes them with a raise; it closing or being bought costs them the job until they find another.
- **Life card** with their history over the years, and posts in the feed under their own handle. `game.feedVoice` is the hook for the AI feed (Phase 7) to rewrite them in their voice.
- **Cheap:** only the followed person is simulated in detail. Everyone else stays statistical, and the day plan is computed once per game day.
- **Save version 4** (after the permit queue's version 3) stores the followed person. Older files load as before, with nobody followed.

## Phase 13: Play 7x7 from Claude over MCP

- **Menu › Claude** shows a pairing code and the server address to give Claude (or any MCP client). Claude can always look; it builds only after you tick **Allow AI building**.
- **Remote MCP server** at `/api/mcp` (Streamable HTTP, protected by `MCP_TOKEN`). It relays each tool call to your game tab over a Supabase Realtime broadcast channel named after the pairing code. Nothing is stored server-side.
- **Tools:** `get_city_summary` (numbers, demand, problems in plain words, named places, the structure catalog), `get_area` (what's in a box, with a cell map), `place_road` (polylines or a grid of blocks at any angle), `zone_area` (box or polygon, open land only), `place_structure`, `smart_fill` (Phase 12 designer), `run_time` and `undo`.
- **Every AI change** is one undo step labelled "AI …", posted in the feed with an **AI** tag and shown as a toast. The AI's `undo` only takes back AI changes. Rate limits: 120 calls a minute per pairing at the endpoint; 60 calls and 20 building calls a minute in the game.
- **How to connect:** `docs/MCP.md` (Claude Code, Claude Desktop and claude.ai connectors, other clients, the example session).
- Smart-fill without a key no longer logs a failed request in the browser console: `api/design.js` answers 200 with no plan instead of 503.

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
