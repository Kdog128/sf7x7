# Play 7x7 from Claude over MCP

7x7 runs a small remote [MCP](https://modelcontextprotocol.io) server, so Claude, or any MCP client, can read a running game and build in it. The game tab and the server never talk directly. They meet on a Supabase Realtime broadcast channel named after a pairing code the game shows. Nothing is stored server-side: the channel only carries messages while the tab is open.

```
Claude ──HTTP (MCP, token)──▶ /api/mcp?pair=CODE ──broadcast "cmd"──▶ Supabase Realtime ──▶ the 7x7 tab
       ◀──────────────────────────────────────── broadcast "res" ◀───────────────────────────┘
```

## 1. Turn it on

- **On Vercel:** set `MCP_TOKEN` to a long random string (for example `openssl rand -hex 24`) and redeploy. Without it, `/api/mcp` answers 503. The endpoint needs Node 22 or later (it uses the built-in `WebSocket`); `vercel.json` gives it up to 60 seconds for `run_time`.
- **Locally:** `MCP_TOKEN=some-secret npm run dev`. The dev server runs `api/mcp.js` at `http://localhost:3000/api/mcp`.

## 2. Pair the game

In 7x7 open **Menu › Claude › Connect Claude**. You get a pairing code such as `TZSM-G9R9` and the server address with the code in it: `https://<your-deployment>/api/mcp?pair=TZSMG9R9`. **Copy** puts the address on the clipboard.

Claude can always look (`get_city_summary`, `get_area`). To let it build, tick **Allow AI building**. Every AI change is one undo step labelled "AI …", shows in the feed with an **AI** tag, and pops a toast. The AI's `undo` tool only takes back AI changes, never yours. The code dies when you disconnect or close the tab, and a new one is made each time you connect.

## 3. Connect a client

**Claude Code**

```sh
claude mcp add --transport http sf7x7 "https://<your-deployment>/api/mcp?pair=TZSMG9R9" \
  --header "Authorization: Bearer $MCP_TOKEN"
```

Then ask it for something, for example: *"Lay a 4×6 grid south of Market, zone it mixed, add a plaza in the middle."*

**Claude Desktop or claude.ai (custom connector)**

Add a custom connector with the address, and put the token in the URL, because connectors don't send custom headers:

```
https://<your-deployment>/api/mcp?pair=TZSMG9R9&token=<MCP_TOKEN>
```

Treat that URL like a password.

**Anything else.** Any client that speaks Streamable HTTP works: POST JSON-RPC to the address with `Authorization: Bearer <MCP_TOKEN>`. The server answers with JSON (there is no event stream) and supports protocol versions `2025-06-18`, `2025-03-26` and `2024-11-05`. The [MCP Inspector](https://github.com/modelcontextprotocol/inspector) works for poking at it by hand.

## 4. Tools

Coordinates are **world metres: x grows east, z grows south**, on the same map the game draws (1 cell = 8 m; the default map is San Francisco at 0.6× scale). `get_city_summary` restates this and lists named places with their coordinates, so a client can say "south of Market" and find it.

| Tool | Needs "Allow AI building" | What it does |
|---|---|---|
| `get_city_summary` | no | Population, tier, money, R/C/O/I demand, satisfaction, traffic, commute, transit, **problems** in plain words, top neighborhoods, transit lines, named places, and the structure catalog |
| `get_area` | no | A box (`x0, z0, x1, z1`) or `place` plus `radius`: roads with their points, buildings by kind, zoning, open land, residents and jobs, and for boxes up to 512 m a cell map in the same legend Smart-fill sends Claude |
| `place_road` | yes | `lines` of `[x, z]` points, or a `grid` of blocks (`x, z, blocks_x, blocks_z, block_w, block_h, angle`), as street, avenue, boulevard, one-way or highway. Water crossings become bridges |
| `zone_area` | yes | Zones the open land in a box or `polygon` (residential, commercial, office or industrial in light or dark density; mixed, tech, tourism or port; or none). Cells with buildings are left alone |
| `place_structure` | yes | One catalog structure at `x, z`, turned to face the street; parks and plazas fill `x, z, x1, z1`; landmarks can go `at_real_site` |
| `smart_fill` | yes | Phase 12's designer: a plain-English prompt over a box or polygon, built straight away |
| `run_time` | yes | Advances 1–20 game days (4 days = 1 year) and reports what changed |
| `undo` | yes | Takes back the latest change if an AI tool made it |

Limits: 120 calls a minute per pairing at the endpoint; 60 calls and 20 building calls a minute in the game.

## 5. Example session

*"Lay a 4×6 grid south of Market, zone it mixed, add a plaza in the middle."* This is the session `qa/mcp-e2e.mjs` plays against a real game tab, the real endpoint and the live relay. The calls are scripted the way a model would make them; it is **not** a recorded Claude conversation (see section 7). Results are trimmed.

1. `get_city_summary {}` → `"coordinates": "World metres: x grows east, z grows south; 1 cell = 8 m…"`, `"population": 3858`, `"demand": {"residential": 28, "industrial": 96, …}`, `"places": [… {"name": "soma", "x": 1954, "z": -566} …]`, `"ai_building_allowed": false`
2. `zone_area {…}` before the player ticks the box → error: *The player has not allowed AI building. Ask them to tick "Allow AI building" in 7x7 (Menu > Claude). Read-only tools still work.*
3. `get_area {"place": "soma", "radius": 400}` → `"neighborhood": "South of Market"`, `"open_land_cells": 8675`, the roads, a cell map
4. `place_road {"type": "street", "grid": {"x": 1445, "z": -804, "blocks_x": 4, "blocks_z": 6, "block_w": 96, "block_h": 176, "angle": -45}}` → `"road_pieces_added": 65`. South of Market the streets run parallel to Market Street, hence −45°
5. `zone_area {"zone": "mixed", "polygon": [[1445, -804], [1716, -1075], [2463, -328], [2192, -57]]}` → `"cells_zoned": 3386, "built_cells_left_alone": 39`
6. `smart_fill {"prompt": "a plaza in the middle of the neighborhood with a fountain", "polygon": [[1774, -623], [1830, -678], [1941, -566], [1886, -511]]}` (one block at the middle of the grid) → `"items": 159, "cost": "$76K"`
7. `place_structure {"key": "fountain", "x": 2008, "z": -444}` then `undo {}` → `"undid": "AI build"`
8. `run_time {"days": 4}` → `"from": "Winter 2025", "to": "Winter 2026", "population": [3625, 6177]`, `"problems": ["Strong industrial demand (92%) but almost no empty industrial zoning along roads."]`

## 6. Safety notes

- `MCP_TOKEN` protects the endpoint. Compare it to an API key: anyone with it can talk to any game whose code they also have.
- The pairing code is 8 characters from a 30-letter alphabet (about 40 bits) and lives only while the tab is connected. The Supabase key in the game is public, so anyone who learns a code could post to that channel directly. Treat the code like a session password: the game still applies "Allow AI building", the rate limits, and the AI-only undo to every command, whoever sent it.
- No tables, functions or policies were added to Supabase: Realtime broadcast needs none.
- A shared, read-only city (`?city=…`) has no Claude section.

## 7. Testing and what was verified

- `npm test` runs `tests/mcp.test.mjs` with mocks: token checks, JSON-RPC handling, tool listing, relaying to a fake game, the permission switch, argument errors, rate limits, the relay round trip and pairing codes.
- `MCP_TOKEN=… node qa/mcp-e2e.mjs [--video]` drives the real thing end to end: a game tab in headless Chromium, `api/mcp.js` through the dev server, and the live Supabase Realtime relay. It plays the session above and writes the transcript to `session.json`.
- **Not verified:** a real Claude session. This VM can't run Claude Desktop or add a connector to claude.ai, and I didn't point a Claude Code session at the endpoint, because that would run on the agent's own credentials. The protocol, relay, permissions and tools are exercised for real by the scripted client; whether Claude plans well with these tool descriptions has not been observed.
