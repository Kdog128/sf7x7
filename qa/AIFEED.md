# Phase 7: the citizen feed written by Claude

The feed used to come from about 30 fixed lines (`tech.js` `PULSE`), one a day at most, plus the event, sport, tech and permit posts. With the new setting on, residents react to *this* city: its neighborhoods, rents, the tech wave, what's on, the traffic and the permit fights.

## How it works

| Piece | What it does |
|---|---|
| Setting | Menu › More settings › **Citizen feed written by Claude**. Off by default; saved with the city (`city.cfg.aiFeed`). Older saves load with it off. A note under it says what the feed is doing (off, on, no key on this server, last season fell back and why). |
| `js/aifeed.js` | Once per game season (one game day: 3 minutes at 1x, 45 s at 4x) it builds a snapshot in about 0.4 ms on the real-scale map and calls `api/feed`. The 5–10 posts that come back go out one by one across the season, labelled **AI** in the Feed tab. They replace that season's template post; event, sport, tech and permit posts carry on. An answer that arrives after its season is dropped. |
| Snapshot | Fields: city, year and season, population, rent, satisfaction, the tech wave (name, boom/bust/calm, heat), parody on or off, and the 8 most populous neighborhoods (residents, rent, satisfaction, fog from Phase 6). It also has up to 4 events on now, with rained or fogged out from Phase 6, up to 6 recent non-life posts, up to 3 traffic hotspots and up to 5 permit applications (appeals first). `js/feedkit.js` `checkSnapshot` bounds every field on both sides. |
| `api/feed.js` | Follows `api/design.js`: structured output in a fixed schema (`FEED_SCHEMA`), a cached system prompt, effort `low` and a 25 s timeout. Limits are 60 calls per address per hour, 200 per session and `FEED_DAILY_CAP` (2000) per instance per day. An in-memory cache is keyed by the prompt. `FEED_MOCK=1` returns canned posts. |
| Model | `claude-opus-5-5` by default, with the server-side refusal fallback (`fallbacks: "default"`). `FEED_MODEL` overrides it; another model is sent without the fallback parameters. |
| Fallback | No key, a limit, a refusal, a cut-off or malformed answer, fewer than 3 usable posts, a model error or a network failure: the server answers **200** with `posts: []` and a reason. The game posts its template line for that season. A server without a key isn't asked again in that session. Expected failures never produce a 4xx or 5xx, so the browser console stays empty (Chrome logs every failed `fetch`). |
| Prompt rules | SF voice; each post under 200 characters with no hashtags, links or emoji; invented handles. Never name or describe a real private person, and don't invent full names; office holders by role only. Name businesses, teams, festivals and landmarks only as the snapshot names them; when parody names are on, never write the real names. PG-13. Don't invent numbers or events. |
| Sanitizing | `cleanPosts` drops links and markup and trims to 200 characters at a word. It drops posts with strong profanity or slurs, duplicate texts or handles, and handles that don't fit `[a-z0-9_]{3,20}`. It caps the batch at 10 and maps unknown kinds to `life`. The game also escapes all text (`esc`). |
| Parody names | With parody names on (the share view always is), every real name in any feed post, old or new, template or Claude, shows as its parody (`city.js` `parodize`), in the Feed tab and the ticker. |
| `?feedmock=1` | Turns the feed on with canned posts chosen from the snapshot: a boom, a bust or a calm pool, festival posts when something is on, the fog between the foggiest and sunniest neighborhoods, traffic, a permit hearing. Each season takes a different window of each pool. No server is called. |

## Verified

- `tests/feed-api.test.mjs` (9 tests, fake model):
  - request shape: model, refusal fallback, effort, schema, cached system prompt
  - the prompt rules
  - snapshot bounds
  - the cache
  - the three limits
  - every fallback answers 200 with no posts
  - sanitizing
  - mock posts for a boom, a bust and an event
- `tests/aifeed.test.mjs` (8 tests, through the harness's daily tick):
  - off by default
  - one request per season, released across the season and labelled
  - no key: a template post, nothing in the console, no further requests
  - network failure: a template post, retried next season
  - a late answer is dropped
  - the snapshot's contents
  - parody names
  - the toggle saved, and absent in older saves
- Browser, server without a key (`qa/feed-shots.mjs`, the `nokey` part): one request in three seasons, after which the game stopped asking. 6 template posts and none from Claude; no console messages, failed requests or page errors.
- Browser, `?feedmock=1`: boom, bust and festival pairs against the Phase 6 feed, same city, seed, seasons and sky; a phone view; one continuous recording.

## Not verified

- **A live Claude call.** This VM's `ANTHROPIC_API_KEY` belongs to the agent runtime, not the game, so no game traffic went through it (the dev servers ran without it, as in Phase 12). The request shape is tested against a fake model; the first real call may still need prompt tuning.
- **Cost.** Estimated, not measured: roughly 1,000 input and 1,300 output tokens per season (thinking included), about $0.03 per season on Claude Opus 5.5. That is about $0.60 an hour of play at 1x and $2.40 at 4x. `FEED_MODEL=claude-haiku-5-5` would cut that by about 40 times. Choosing between them is the owner's call.
- **Names of real people.** The prompt forbids them and the snapshot contains none, but nothing checks the output for them. A check that only allows names present in the snapshot would also block every street and place name.
- **Static hosting without `api/`.** There the call is a 404, which Chrome logs once. The game falls back and stops asking only on "not configured", so it keeps trying once a season. The setting is off by default.

## Evidence

- [During a boom: template posts vs the mock feed](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/083d824e-3956-4ed0-b479-196369807bbd)
- [During a bust](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/2b14138b-c39c-4c78-8b25-d48f1dfcad67)
- [During a big festival (Outside Lands, rained out)](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/a3867517-99a9-42fb-8b9c-adf6d314243b)
- [The setting in the menu](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/a6ea9950-47fe-4c6e-b743-89c88e12d81b)
- [The feed on a phone (390 px)](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/51c43400-0703-48e9-baad-2b67dc573b98)
- [Recording: the setting, two seasons of posts arriving, the Feed tab](https://attachment.cloud.murmur.dev/v1/uploads/github/291210863/01a257ff-b03d-7d61-ad47-2f3ae21ddc59/ff5f32ed-1542-48d4-a479-d651389feaa7)

Reproduce with `node qa/feed-shots.mjs --before <phase 6 server> --after <this branch>` (servers started without `ANTHROPIC_API_KEY`).
