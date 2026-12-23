import official from '../data/racecourse-fixtures.json';

// Course fixtures for the racecourse pages. The official BHA / HRI list
// (src/data/racecourse-fixtures.json, built by scripts/build-racecourse-fixtures.py) decides the
// dates and sessions for its year; the course guide's own fixtures add names for big days
// ("King George VI Chase Day") and cover dates before that year.
const plain = /^(flat|jumps|all-weather|premier raceday \(.*\))?$/i;

export function courseFixtures(id, guideFixtures = []) {
  const list = official.courses[id];
  if (!list) return { fixtures: guideFixtures, source: null };
  const firstDay = `${official.year}-01-01`;
  const named = new Map(guideFixtures.filter((f) => f.note && !plain.test(f.note)).map((f) => [f.date, f.note]));
  const fixtures = [
    ...guideFixtures.filter((f) => f.date < firstDay),
    ...list.map((f) => ({ ...f, note: named.get(f.date) ?? f.note ?? '' })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const irish = official.ireland.includes(id);
  return {
    fixtures,
    source: irish
      ? { label: `the Horse Racing Ireland ${official.year} fixture list`, url: official.sources.ireland }
      : { label: `the BHA ${official.year} fixture list`, url: official.sources.uk },
  };
}
