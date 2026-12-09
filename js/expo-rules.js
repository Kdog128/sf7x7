// The World's Fair rules, kept pure for tests (expo.js applies them to the game). A game year is 4 days, one a season.
// fairChecks({ pop, sat, landmarks }) -> [[label, ok]]   bidScore({ sat, tourism, landmarks, tries }) -> chance 0..1
// openingDay(day) -> the first spring day at least two years on   eraOf(year) -> 'classic' | 'space' | 'modern'
export const FAIR_DAYS = 3;   // spring to fall, like 1915's February to December
export const BID_COST = 400;   // $K at 2025 prices
export const PAVILIONS = [
  ['dome', 'Pavilion of the Mediterranean'], ['tiers', 'Pacific Asia pavilion'], ['gables', 'Nordic pavilion'], ['arcade', 'Iberian pavilion'],
  ['terraces', 'Pavilion of the Americas'], ['shells', 'Pavilion of the Oceans'], ['sphere', 'Pavilion of Tomorrow'], ['tent', 'Pavilion of Nations'],
];
export const fairChecks = ({ pop, sat, landmarks }) => [['10,000 residents', pop >= 10000], ['Satisfaction of 50%', sat >= 0.5], ['A landmark to show the world', landmarks >= 1]];
export function bidScore({ sat, tourism, landmarks, tries }) {
  const s = 0.25 + 0.3 * (sat || 0) + Math.min(0.2, (tourism || 0) / 150) + Math.min(0.15, (landmarks || 0) * 0.03) + (tries || 0) * 0.06;
  return Math.max(0.25, Math.min(0.9, s));
}
export function openingDay(day) { let d = day + 8; while ((d - 1) % 4 !== 1) d++; return d; }
export const eraOf = (year) => (year < 1940 ? 'classic' : year < 1990 ? 'space' : 'modern');
