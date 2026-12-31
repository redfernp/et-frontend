// "Racecourses near X" on each racecourse page: the closest courses on the same island, from the
// map positions the homepage uses. Remote courses (Perth, Newton Abbot, Listowel) are nobody's
// nearest, so they are added to the lists of the courses closest to them: every course page gets
// links from at least MIN_LINKS others, not only from /racecourses.
import locations from '../data/racecourse-locations.json' with { type: 'json' };
import fixtures from '../data/racecourse-fixtures.json' with { type: 'json' };

const SHOWN = 6;
export const MIN_LINKS = 5;
const irish = new Set(fixtures.ireland);
const rad = (degrees) => (degrees * Math.PI) / 180;

/** Straight-line miles between two [lat, lon] points. */
export function milesBetween([lat1, lon1], [lat2, lon2]) {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * 3958.8 * Math.asin(Math.sqrt(a));
}

/** Map of course id to its nearby courses, closest first: [{ id, miles }]. */
export function nearbyCourses(ids) {
  const placed = ids.filter((id) => locations[id]);
  const closest = new Map(placed.map((id) => [id, placed
    .filter((other) => other !== id && irish.has(other) === irish.has(id))
    .map((other) => ({ id: other, miles: Math.round(milesBetween(locations[id], locations[other])) }))
    .sort((a, b) => a.miles - b.miles || a.id.localeCompare(b.id))]));
  const lists = new Map(placed.map((id) => [id, closest.get(id).slice(0, SHOWN)]));
  for (const id of placed) {
    let links = placed.filter((other) => lists.get(other).some((c) => c.id === id)).length;
    for (const { id: other, miles } of closest.get(id)) {
      if (links >= MIN_LINKS) break;
      const list = lists.get(other);
      if (list.some((c) => c.id === id)) continue;
      list.push({ id, miles });
      links++;
    }
  }
  for (const list of lists.values()) list.sort((a, b) => a.miles - b.miles || a.id.localeCompare(b.id));
  return lists;
}
