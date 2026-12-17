// Pure offline comparison. No cloud, player identities, betting or payout estimates.
const PRIZE_LABELS = Object.freeze(['', '一等奖', '二等奖', '三等奖', '四等奖', '五等奖', '六等奖']);
const ACCEPTED_ISSUE = /^\d{7}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function ball(v, cap) {
  if (typeof v === 'string' && /^[0-9]{1,2}$/.test(v)) v = Number(v);
  return Number.isInteger(v) && v > 0 && v <= cap ? v : null;
}

function splitRed(s) {
  // Require meaningful separators; do not extract digit runs from malformed input.
  if (!/^\d{1,2}(?:(?:\s+|\s*,\s*)\d{1,2})*$/.test(s)) return null;
  return s.split(/[\s,]+/);
}

export function parseStrict(input) {
  let red, blue;
  if (typeof input === 'string') {
    const parts = input.normalize('NFKC').trim().split(/\s*\+\s*/);
    if (parts.length === 1) {
      const tokens = splitRed(parts[0]);
      if (tokens?.length !== 7) return null;
      red = tokens.slice(0, 6);
      blue = tokens[6];
    } else if (parts.length === 2 && /^\d{1,2}$/.test(parts[1])) {
      red = splitRed(parts[0]);
      blue = parts[1];
    } else return null;
  } else if (input && typeof input === 'object') {
    ({red, blue} = input);
  } else return null;
  if (!Array.isArray(red) || red.length !== 6) return null;
  red = Array.from(red, v => ball(v, 33));
  blue = ball(blue, 16);
  if (red.some(v => v === null) || new Set(red).size !== 6 || blue === null) return null;
  return {red: red.sort((a,b) => a-b), blue};
}

export function prizeRank(redMatches, blueMatched) {
  if (!Number.isInteger(redMatches) || redMatches < 0 || redMatches > 6) return null;
  if (typeof blueMatched !== 'boolean') return null;
  if (redMatches === 6) return blueMatched ? 1 : 2;
  if (redMatches === 5) return blueMatched ? 3 : 4;
  if (redMatches === 4) return blueMatched ? 4 : 5;
  if (redMatches === 3) return blueMatched ? 5 : null;
  return blueMatched ? 6 : null;
}

function isIsoDay(s) {
  if (typeof s !== 'string' || !DATE_PATTERN.test(s)) return false;
  const t = Date.parse(s + 'T00:00:00Z');
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s;
}

export function matchHistory(input, catalog) {
  const pick = parseStrict(input);
  const draws = catalog?.draws;
  if (!pick || !Array.isArray(draws) || !draws.length || catalog.count !== draws.length) return null;
  const pickReds = new Set(pick.red);
  const seen = new Set(), matches = [];
  let exactCount = 0, from = null, to = null;
  for (const d of draws) {
    const issue = d?.issue, date = d?.date, draw = parseStrict(d);
    if (typeof issue !== 'string' || !ACCEPTED_ISSUE.test(issue) || seen.has(issue)
        || !isIsoDay(date) || !date.startsWith(issue.slice(0,4)) || !draw) return null;
    seen.add(issue);
    from = from === null || date < from ? date : from;
    to = to === null || date > to ? date : to;
    const matchedReds = draw.red.filter(n => pickReds.has(n));
    const redMatches = matchedReds.length, blueMatched = draw.blue === pick.blue;
    const rank = prizeRank(redMatches, blueMatched);
    if (rank === null) continue;
    if (rank === 1) exactCount++;
    matches.push({issue, date, red: draw.red, blue: draw.blue, redMatches, matchedReds,
      blueMatched, rank, label: PRIZE_LABELS[rank]});
  }
  if (from !== catalog.from || to !== catalog.to) return null;
  matches.sort((a,b) => a.rank - b.rank || b.date.localeCompare(a.date) || b.issue.localeCompare(a.issue));
  return {matches, exactCount, checked: draws.length, from, to};
}
