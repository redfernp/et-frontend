import test from 'node:test';
import assert from 'node:assert/strict';
import { nearbyCourses, milesBetween, MIN_LINKS } from '../src/lib/nearby-courses.mjs';
import { racecourseGuides, rememberCourseUris, courseUri } from '../src/lib/racecourse-tips.mjs';
import { tipsTable } from '../src/lib/tissue-hub.mjs';
import locations from '../src/data/racecourse-locations.json' with { type: 'json' };
import fixtures from '../src/data/racecourse-fixtures.json' with { type: 'json' };

const ids = Object.keys(racecourseGuides());
const nearby = nearbyCourses(ids);
const irish = new Set(fixtures.ireland);

test('every racecourse page has a map position and a nearby list', () => {
  for (const id of ids) {
    assert.ok(locations[id], `${id} has no location`);
    assert.ok(nearby.get(id).length >= 6, `${id} lists ${nearby.get(id).length}`);
    assert.ok(nearby.get(id).length <= 10, `${id} lists ${nearby.get(id).length}`);
    assert.ok(nearby.get(id).every((c) => c.id !== id && irish.has(c.id) === irish.has(id)), id);
    assert.equal(new Set(nearby.get(id).map((c) => c.id)).size, nearby.get(id).length, id);
  }
});
test('every racecourse page is linked from several others', () => {
  for (const id of ids) {
    const links = [...nearby.values()].filter((list) => list.some((c) => c.id === id)).length;
    assert.ok(links >= MIN_LINKS, `${id} is linked from ${links}`);
  }
});
test('distances are real miles', () => {
  const miles = milesBetween(locations.kempton, locations.sandown);
  assert.ok(miles > 2 && miles < 6, String(miles));
});
test('tips tables link the course only once its page is known', () => {
  const tip = { date: '2026-12-31', time: '12:00', course: 'Lingfield (AW)', course_id: 'lingfield', horse: 'Tribe' };
  assert.match(tipsTable([tip]), /<td>Lingfield<\/td>/);
  rememberCourseUris([{ kind: 'pages', uri: '/racecourses/lingfield-racing-tips' }, { kind: 'pages', uri: '/epsom-downs-racing-tips' }]);
  assert.match(tipsTable([tip]), /<td><a href="\/racecourses\/lingfield-racing-tips">Lingfield<\/a><\/td>/);
  assert.equal(courseUri('epsom'), '/epsom-downs-racing-tips');
  assert.match(tipsTable([{ ...tip, course: 'Nowhere', course_id: 'nowhere' }]), /<td>Nowhere<\/td>/);
  assert.doesNotMatch(tipsTable([tip], { showCourse: false }), /<a /);
});
