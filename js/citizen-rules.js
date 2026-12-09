// The rules of a followed citizen's life, kept pure for tests (citizen.js applies them to the game).
// jobFor(kind, roll, year) -> { title, salary }   commuteMode(metres, transit, hasLines, roll) -> 'walk' | 'transit' | 'bike' | 'car'
// rentStep(person, rent) -> { raised, burden, warn, move }   careerStep(job, before, now) -> 'promoted' | 'laid off' | null
export const FIRST = ['Maria', 'Wei', 'Jamal', 'Priya', 'Diego', 'Hannah', 'Kenji', 'Aaliyah', 'Tomás', 'Grace', 'Sam', 'Noor', 'Luis', 'Mei', 'Andre', 'Sofia', 'Ravi', 'Chloe', 'Marcus', 'Ana', 'Jonah', 'Fatima', 'Elena', 'Kai'];
export const LAST = ['Gonzalez', 'Chen', 'Washington', 'Patel', 'Ramirez', 'Nguyen', 'Okafor', 'Kim', 'Murphy', 'Rossi', 'Lee', 'Hernandez', 'Wong', 'Cohen', 'Silva', 'Tanaka', 'Johnson', 'Lopez', 'Ahmed', 'Park'];
// [titles, salary range in $K at 2025 prices] by kind of workplace
export const JOBS = {
  office: [['accountant', 'paralegal', 'product manager', 'analyst', 'architect', 'claims adjuster'], 95, 165], tech: [['software engineer', 'product designer', 'data scientist', 'founding engineer', 'growth lead'], 130, 230],
  shop: [['barista', 'line cook', 'bookseller', 'shop manager', 'server', 'bartender'], 38, 72], hotel: [['hotel concierge', 'tour guide', 'event planner'], 45, 80],
  works: [['warehouse lead', 'brewer', 'machinist', 'baker', 'mechanic'], 52, 96], port: [['longshore worker', 'ferry deckhand', 'harbor pilot'], 70, 140],
  hospital: [['nurse', 'paramedic', 'radiologist'], 110, 190], school: [['teacher', 'school counselor'], 70, 105], university: [['lecturer', 'lab manager', 'professor'], 80, 170],
  police: [['police officer', 'dispatcher'], 95, 150], fire: [['firefighter'], 95, 150],
};
export const ZONE_KIND = { 3: 'shop', 4: 'shop', 5: 'office', 6: 'office', 7: 'works', 8: 'works', 9: 'tech', 10: 'hotel', 11: 'shop', 12: 'port' };
export const SERVICE_KINDS = ['hospital', 'school', 'university', 'police', 'fire'];
export const priceAt = (year) => Math.exp((year - 2025) * 0.034);   // the game's price index (city.js)

export function jobFor(kind, roll, year) {
  const [titles, lo, hi] = JOBS[kind];
  return { title: titles[Math.floor(roll() * titles.length) % titles.length], salary: Math.round((lo + (hi - lo) * roll()) * priceAt(year)) };
}
// metres are real-world metres (map distance divided by the map scale); transit: the weaker stop coverage of the two ends
export function commuteMode(metres, transit, hasLines, roll) {
  if (metres < 1100) return 'walk';
  if (transit > 0.25 && hasLines) return 'transit';
  return metres < 3500 && roll() < 0.3 ? 'bike' : 'car';
}
// a season of rent: more than 6% up is news; more than 45% of pay two seasons running means moving out
export function rentStep(p, rent) {
  const burden = (rent * 12) / (p.salary * 1000), warn = burden > 0.45 ? p.warn + 1 : 0;
  return { raised: rent > p.rent * 1.06, burden, warn, move: warn >= 2 };
}
// a home they can move to: at least a tenth cheaper than now (citizen.js takes the cheapest, the Sunset, Oakland and the like first)
export const canMoveTo = (rentThere, rentNow) => rentThere < rentNow * 0.9;
export function careerStep(before, now) {
  if (before === now) return null;
  if (now === 'public') return 'promoted';
  return now === 'closed' || now === 'acquired' ? 'laid off' : null;
}
export const promote = (job) => (job.startsWith('senior ') ? job.replace('senior ', 'lead ') : job.startsWith('lead ') ? job : `senior ${job}`);
export function moodNext(mood, sat, burden, commute) { return Math.max(0, Math.min(1, mood * 0.7 + 0.3 * (sat - Math.max(0, burden - 0.35) - (commute > 40 ? 0.08 : 0)))); }
