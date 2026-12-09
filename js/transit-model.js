// The transit ridership model, pure so it can be tested (transit.js feeds it the city).
// lineStats({ type, lenM, stops: [{ x, z (real-scale metres), P (residents), A (jobs) }], totalA, vehicles, delay, under })
//   -> { riders, board, headway, roundTrip, crowd, onTime, bunching, delay, under }
// cleanLines(saved) -> the lines a save may hold, with only the fields and types the game writes
// Riders: residents at each stop travelling to jobs at the others, in proportion to the jobs there, falling off with
// distance, both ways. Round trip: length at the mode's speed, slowed by road traffic on the part that is not
// underground, plus a dwell at every stop. Crowding: the peak hour on the busiest stretch against the seats an hour.
// cap: riders a vehicle carries; kmh: average speed with stops; dwell: seconds per stop; R: walk-up radius at real scale
export const TRANSIT = {
  bus: { cap: 70, kmh: 14, dwell: 25, R: 260, pull: 0.55 }, cable: { cap: 60, kmh: 9, dwell: 30, R: 260, pull: 0.45 },
  metro: { cap: 220, kmh: 22, dwell: 30, R: 650, pull: 0.8 }, ferry: { cap: 400, kmh: 26, dwell: 240, R: 520, pull: 0.5 },
  bart: { cap: 1000, kmh: 52, dwell: 40, R: 900, pull: 1 }, caltrain: { cap: 900, kmh: 48, dwell: 60, R: 700, pull: 0.85 },
};
export const defaultVehicles = (l, lenM) => Math.max(1, Math.min(24, Math.round(lenM / ({ bus: 650, cable: 420, metro: 1100, ferry: 1800, bart: 2400, caltrain: 3000 }[l.type] || 1000))));

export function lineStats({ type, lenM, stops, totalA, vehicles, delay = 1, under = 0 }) {
  const T = TRANSIT[type], n = stops.length, board = new Array(n).fill(0); let riders = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (i === j) continue; const d = Math.hypot(stops[i].x - stops[j].x, stops[i].z - stops[j].z) / 1000, f = Math.exp(-d / 12) * Math.min(1, d / 0.6);
    const t = stops[i].P * 0.52 * (stops[j].A / Math.max(totalA, 1)) * T.pull * 2.2 * f; riders += t * 2; board[i] += t; board[j] += t;
  }
  const roundTrip = (2 * lenM / 1000 / T.kmh) * 60 * (1 + (delay - 1) * (1 - under)) + (n * 2 * T.dwell) / 60, v = Math.max(1, vehicles || 1);
  const headway = roundTrip / v, crowd = (riders * 0.11 * 0.6) / Math.max((60 / Math.max(headway, 1)) * T.cap, 1);
  const bunching = headway < 9 && (crowd > 0.95 || delay > 1.25) && under < 0.9;
  const onTime = Math.round(Math.max(35, Math.min(99, 97 - 60 * (delay - 1) * (1 - under) - 30 * Math.max(0, crowd - 0.85) - (bunching ? 8 : 0))));
  return { riders: Math.round(riders), board: board.map(Math.round), headway: +headway.toFixed(1), roundTrip: Math.round(roundTrip), crowd: +crowd.toFixed(2), onTime, bunching, delay: +delay.toFixed(2), under: +under.toFixed(2) };
}

// Lines read back from a save. Shared cities and files can be crafted: names, colours and ids end up in HTML, and
// stops drive the track builder and the ridership model, so keep only well-formed lines and fields, within limits far
// beyond any real city (the owner's 676,000-resident example has 22 lines, at most 26 stops, all within 4.1 km).
// Every map mode lies within 12 km of the origin. A line's path is rebuilt from its stops after loading (life.js).
const HEX = /^#[0-9a-f]{6}$/i, MAX_LINES = 200, MAX_STOPS = 200, MAX_XZ = 20000;
const nums = (a) => Array.isArray(a) && a.every(Number.isFinite), coords = (a) => nums(a) && a.every((v) => Math.abs(v) <= MAX_XZ);
export function cleanLines(saved) {
  if (!Array.isArray(saved)) return [];
  return saved.filter((l) => l && Number.isInteger(l.id) && Object.hasOwn(TRANSIT, l.type) && coords(l.stops) && l.stops.length >= 2 && l.stops.length <= MAX_STOPS * 2 && l.stops.length % 2 === 0).slice(0, MAX_LINES).map((l) => ({
    id: l.id, type: l.type, name: String(l.name ?? 'Line').slice(0, 60), color: HEX.test(l.color) ? l.color : '#8a8f96', stops: l.stops,
    ...(Number.isFinite(l.vehicles) && { vehicles: Math.max(1, Math.min(40, Math.round(l.vehicles))) }), ...(nums(l.hist) && { hist: l.hist.slice(-80) }),
  }));
}
