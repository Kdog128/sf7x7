// The citizen feed's shared pieces, used by api/feed.js (the server) and js/aifeed.js (the game): the snapshot the game
// sends and its checks, the prompt text, the output schema, post sanitizing, and the canned posts for mock mode
// (?feedmock=1 in the game, FEED_MOCK=1 on the server). Pure: no DOM, no three.js.
//   checkSnapshot(s) -> a clean snapshot or null     userMessage(s) -> the prompt for one season
//   cleanPosts(posts) -> at most 10 safe posts       mockPosts(s) -> canned posts chosen by the snapshot
export const KINDS = ['life', 'tech', 'fest', 'sport', 'night', 'permit'];   // the feed's colour classes (k-<kind>)
export const MAX_POSTS = 10, MAX_TEXT = 200;
export const FEED_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['posts'],
  properties: { posts: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['handle', 'text', 'kind'], properties: { handle: { type: 'string' }, text: { type: 'string' }, kind: { type: 'string', enum: KINDS } } } } },
};
export const SEASONS = ['winter', 'spring', 'summer', 'fall'];

// ---- the snapshot ---------------------------------------------------------------------------------------
const num = (v, lo, hi) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : lo);
const name = (v, n = 40) => String(v ?? '').replace(/[^\w .,'&/()-]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const line = (v, n = 140) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export function checkSnapshot(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.hoods)) return null;
  const list = (a, n, f) => (Array.isArray(a) ? a.slice(0, n).map(f).filter(Boolean) : []);
  const w = s.wave && typeof s.wave === 'object' ? s.wave : {};
  return {
    city: name(s.city) || 'the city', year: Math.round(num(s.year, 1800, 2300)), season: SEASONS.includes(s.season) ? s.season : 'spring',
    pop: Math.round(num(s.pop, 0, 1e8)), rent: Math.round(num(s.rent, 0, 1e6)), sat: +num(s.sat, 0, 1).toFixed(2), parody: !!s.parody,
    wave: { name: name(w.name), phase: ['boom', 'bust', 'calm'].includes(w.phase) ? w.phase : 'calm', heat: +num(w.heat, -1, 1).toFixed(2) },
    hoods: list(s.hoods, 8, (h) => h && name(h.name) && { name: name(h.name), pop: Math.round(num(h.pop, 0, 1e7)), rent: Math.round(num(h.rent, 0, 1e6)), sat: +num(h.sat, 0, 1).toFixed(2), fog: +num(h.fog, 0, 1).toFixed(2) }),
    events: list(s.events, 4, (e) => line(e, 80) || null),
    news: list(s.news, 6, (e) => line(e) || null),
    traffic: list(s.traffic, 3, (t) => name(t) || null),
    permits: list(s.permits, 5, (p) => p && name(p.what) && { what: name(p.what), hood: name(p.hood), status: name(p.status, 60) }),
  };
}

// ---- the prompt -----------------------------------------------------------------------------------------
export const SYSTEM = `You write the citizen feed for 7x7, a San Francisco city-building game. Once a season the game sends a snapshot of the player's city; you return 5 to 10 short posts from its residents, as JSON in the given schema.

Voice: San Franciscans posting online. Dry, specific, a little exasperated, fond of the place underneath. Each post reacts to something in the snapshot: rents in a named neighborhood, the tech boom or bust, an event, a traffic jam, a permit fight, the fog. One or two can be everyday city life (Muni, burritos, parking, layers).

Rules:
- Each post is one or two sentences and under ${MAX_TEXT} characters. No hashtags, links or emoji.
- Handles are invented: lowercase letters, digits and underscores, 3 to 20 characters, all different, like mission_mike or n_judah_nell. Mix renters, owners, shop owners, founders, commuters, artists and the odd city account.
- Never name or describe a real private person, and never invent a full name for anyone. Refer to public office holders by role only (the mayor, a supervisor) and to people by what they do (my landlord, a founder).
- Name businesses, teams, festivals, venues and landmarks only as the snapshot names them. When the snapshot says "parody names: yes", those are parodies of real names: never write the real name they stand for.
- Keep it PG-13: mild language at most; nothing sexual, hateful or graphically violent.
- Don't invent numbers, events or projects that aren't in the snapshot.
- kind: tech (startups, the boom or bust), fest (festivals and big events), sport, night (bars, clubs, music), permit (building fights and hearings), or life (everything else, rent and traffic included).`;

const usd = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const pct = (v) => `${Math.round(v * 100)}%`;
export function userMessage(s) {
  const waveText = s.wave.name ? `${s.wave.name}, ${s.wave.phase}` : s.wave.phase === 'calm' ? 'calm, no wave' : s.wave.phase;
  return [
    `City: ${s.city}. ${s.season[0].toUpperCase() + s.season.slice(1)} ${s.year}. Population ${s.pop.toLocaleString('en-US')}. Average rent ${usd(s.rent)} a month. Satisfaction ${pct(s.sat)}.`,
    `Tech economy: ${waveText} (heat ${s.wave.heat} on -1 to 1).`,
    `Parody names: ${s.parody ? 'yes' : 'no'}.`,
    s.hoods.length ? `Neighborhoods (residents, rent, satisfaction, how often the fog comes in from 0 to 1):\n${s.hoods.map((h) => `- ${h.name}: ${h.pop.toLocaleString('en-US')}, ${usd(h.rent)}, ${pct(h.sat)}, fog ${h.fog}`).join('\n')}` : 'Neighborhoods: none built yet.',
    s.events.length ? `Happening now:\n${s.events.map((e) => `- ${e}`).join('\n')}` : '',
    s.news.length ? `Recent posts in the feed:\n${s.news.map((e) => `- ${e}`).join('\n')}` : '',
    s.traffic.length ? `Worst traffic: ${s.traffic.join(', ')}.` : '',
    s.permits.length ? `Permit queue:\n${s.permits.map((p) => `- ${p.what}${p.hood ? ` in ${p.hood}` : ''}: ${p.status}`).join('\n')}` : '',
    'Write this season\'s posts.',
  ].filter(Boolean).join('\n');
}

// ---- the answer -----------------------------------------------------------------------------------------
const BLOCK = /\b(fuck|cunt|motherf|nigg|fag|retard)/i;   // a last guard for PG-13; the prompt does the real work
export function cleanPosts(posts) {
  const out = [], seen = new Set(), handles = new Set();
  for (const p of Array.isArray(posts) ? posts : []) {
    if (!p || typeof p !== 'object' || out.length >= MAX_POSTS) continue;
    let text = String(p.text ?? '').replace(/https?:\/\/\S+/g, '').replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim();
    if (text.length > MAX_TEXT) { const cut = text.lastIndexOf(' ', MAX_TEXT - 1); text = text.slice(0, cut > 100 ? cut : MAX_TEXT - 1).replace(/[,;:]$/, '') + '…'; }
    const who = String(p.handle ?? '').toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').slice(0, 20);
    if (text.length < 8 || BLOCK.test(text) || seen.has(text.toLowerCase()) || who.length < 3 || handles.has(who)) continue;
    seen.add(text.toLowerCase()); handles.add(who);
    out.push({ who, text, kind: KINDS.includes(p.kind) ? p.kind : 'life' });
  }
  return out;
}

// ---- mock mode: canned posts picked by what the snapshot says -------------------------------------------
export const moodOf = (s) => (s.wave.phase === 'bust' || s.wave.heat < -0.2 ? 'bust' : s.wave.phase === 'boom' || s.wave.heat > 0.5 ? 'boom' : 'calm');
const short = (h) => (h ? h.name.split('/')[0] : 'the city');
// lines for each mood; a season takes a few of them, starting at a different one each season
const POOLS = {
  boom: [
    ['vc_vince', 'tech', (c) => `Took three pitch meetings in one ${short(c.dear)} coffee line. ${c.wave} is real and it ordered oat milk.`],
    ['rent_board_rita', 'life', (c) => `${short(c.dear)} rent is ${usd(c.dear ? c.dear.rent : c.s.rent)} now. A studio. With a "vintage" kitchen, meaning a hot plate.`],
    ['moving_truck_mo', 'life', () => 'Third moving truck on my block this week. Nobody leaves, they just get replaced by someone with a lanyard.'],
    ['taqueria_tally', 'life', () => 'Burrito line is forty deep at noon and half of it is on a sales call. Prices went up a dollar. Worth it.'],
    ['open_house_olu', 'life', () => 'Open house Saturday: sixty people, one bathroom, offers due Monday. Over asking, obviously.'],
    ['robotaxi_rae', 'tech', () => 'Counted eleven robotaxis on one block of Valencia. Not one of them would let me merge.'],
    ['founder_fern', 'tech', (c) => `Our startup has nine employees and four of them are dogs. ${c.wave} money hits different.`],
  ],
  bust: [
    ['laid_off_lin', 'tech', (c) => `Day 40 of funemployment. ${c.wave} giveth, ${c.wave} taketh away. At least Dolores is sunny.`],
    ['sublet_sasha', 'life', (c) => `${short(c.dear)} landlords are suddenly saying "negotiable". Never thought I'd see the day.`],
    ['soma_sam', 'tech', () => 'Whole floors dark downtown. The office plants are the last employees standing.'],
    ['bike_lane_barb', 'life', () => 'Market Street at rush hour and I could hear birds. Unsettling. Lovely, but unsettling.'],
    ['desk_sale_dev', 'tech', () => 'Office liquidation sale: forty standing desks, a kombucha tap and one very confused ping-pong table.'],
    ['for_lease_lou', 'life', () => 'Fourteen For Lease signs between the Ferry Building and Montgomery. The lunch spots are empty. Tip well.'],
  ],
  calm: [
    ['n_judah_nell', 'life', () => 'The N showed up on time and I didn\'t know what to do with the extra four minutes.'],
    ['sourdough_sam', 'life', (c) => `Honest review of ${short(c.happy)}: good bread, nice neighbors, would not change a thing. Don't tell anyone.`],
    ['garden_gwen', 'life', (c) => `Community garden plots just opened in ${short(c.happy)}. The waitlist is only two years. Basically tomorrow.`],
  ],
};
const take = (list, n, k) => Array.from({ length: Math.min(n, list.length) }, (_, i) => list[(k * n + i) % list.length]);   // each season its own window
export function mockPosts(s) {
  const by = (k) => s.hoods.slice().sort((a, b) => b[k] - a[k]), c = { s, dear: by('rent')[0], happy: by('sat')[0], wave: s.wave.name || 'The boom' };
  const k = s.year * 4 + Math.max(0, SEASONS.indexOf(s.season)), foggy = by('fog')[0], sunny = by('fog').at(-1), mood = moodOf(s);
  const P = ([who, kind, text]) => ({ handle: who, kind, text: text(c) });
  const posts = take(POOLS[mood], mood === 'calm' ? 2 : 4, k).map(P);
  const [ev, state = ''] = (s.events[0] || '').split(': on now');
  if (ev) posts.unshift(
    { handle: 'outside_olivia', kind: 'fest', text: state ? `${ev} in full weather mode. Heard the headliner, saw a lot of grey. Ten out of ten, would shiver again.` : `${ev} today. Half the city is in the park and the other half is stuck behind the shuttle buses.` },
    { handle: 'shuttle_steve', kind: 'fest', text: `Every bus to ${ev} is packed to the doors. Walk. It's faster and you'll warm up.` });
  if (foggy && sunny && foggy.fog - sunny.fog > 0.3) posts.push({ handle: 'fog_horn_fran', kind: 'life', text: k % 2 ? `Left ${short(foggy)} in a fleece and a beanie, got to ${short(sunny)} and had to carry them both. Every time.` : `It's sunny in ${short(sunny)} and Karl is parked over ${short(foggy)} like he pays rent there.` });
  if (s.traffic[0]) posts.push({ handle: 'double_parked_dan', kind: 'life', text: `${short({ name: s.traffic[0] })} traffic is a lifestyle now. I've made friends with the guy in the next lane.` });
  if (s.permits[0]) posts.push({ handle: 'hearing_harriet', kind: 'permit', text: `Going to the hearing on the ${s.permits[0].what}${s.permits[0].hood ? ` in ${short({ name: s.permits[0].hood })}` : ''}. Bringing snacks. These run long.` });
  posts.push({ handle: 'muni_diaries', kind: 'life', text: s.season === 'summer' ? 'Coldest winter I ever spent, etc. Bring a jacket.' : 'Bus bunching on the 38. Three in a row, then none for twenty minutes. Nature is healing.' });
  return cleanPosts(posts);
}
