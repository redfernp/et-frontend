// The homepage "racing this week" section: every UK and Irish meeting from today, day by day.
// Race times, going and Top Rated picks come from Tissue Hub once a day's tips are published;
// later days come from the fixture lists behind the racecourse pages. Never the official race
// names, and never full race cards (those are OddsTips only).
import locations from '../data/racecourse-locations.json' with { type: 'json' };
import outline from '../data/uk-ireland-outline.json' with { type: 'json' };
import fixtureList from '../data/racecourse-fixtures.json' with { type: 'json' };
import { courseFixtures } from './racecourse-fixtures.mjs';
import { racecourseFor, racecourseGuides } from './racecourse-tips.mjs';
import { courseFeed, topRatedDay } from './tissue-hub.mjs';

export const DAYS_SHOWN = 7;
const irish = new Set(fixtureList.ireland);
const allWeatherOnly = new Set(['chelmsford', 'dundalk', 'wolverhampton']);
const goingNames = {
  HY: 'Heavy', H: 'Heavy', SH: 'Soft to heavy', S: 'Soft', YS: 'Yielding to soft', Y: 'Yielding', GY: 'Good to yielding',
  GS: 'Good to soft', G: 'Good', GF: 'Good to firm', F: 'Firm', SD: 'Standard', SS: 'Standard to slow', SF: 'Standard to fast',
};

export const shiftDay = (date, days) => {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
};

/** Jumps, Flat or All-weather for a fixture with no race types yet; '' when we cannot be sure. */
export function fixtureKind(id, { date, note = '' }) {
  if (allWeatherOnly.has(id) || /all-weather/i.test(note)) return 'All-weather';
  if (/\bjumps?\b/i.test(note)) return 'Jumps';
  if (/\bflat\b/i.test(note)) return 'Flat';
  // Turf Flat racing stops from mid-November to mid-March, so any other winter turf meeting is jumps.
  const monthDay = date.slice(5);
  return monthDay >= '11-15' || monthDay <= '03-10' ? 'Jumps' : '';
}

/** What the published races say: one kind, or "Flat and jumps" on a mixed card. */
export function racesKind(tips) {
  const kinds = new Set(tips.map(({ type = '' }) => (/^AW/.test(type) ? 'All-weather' : /^(HDL|CHS|NHF)$/.test(type) ? 'Jumps' : 'Flat')));
  return kinds.size === 1 ? [...kinds][0] : 'Flat and jumps';
}

const goingOf = (tips) => {
  const counts = new Map();
  for (const { going } of tips) if (goingNames[going]) counts.set(going, (counts.get(going) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([code], i) => (i ? goingNames[code].toLowerCase() : goingNames[code])).join(', ');
};

const factOf = (guide, label) => guide.trackFacts?.find(([name]) => name === label)?.[1] ?? '';

/** `count` days from today: [{ date, races, meetings: [...] }]. */
export async function raceWeek(records, today, count = DAYS_SHOWN + 1) {
  const guides = racecourseGuides();
  const uris = new Map(records.map((record) => [racecourseFor(record)?.id, record.uri]));
  const dates = Array.from({ length: count }, (_, i) => shiftDay(today, i));
  const feeds = await Promise.all(dates.map(topRatedDay));
  const days = dates.map((date, i) => {
    const byCourse = new Map();
    for (const tip of feeds[i]?.tips ?? []) byCourse.set(tip.course_id, [...(byCourse.get(tip.course_id) ?? []), tip]);
    // Published races win over the fixture list, so an abandoned meeting drops out by itself.
    const listed = byCourse.size
      ? [...byCourse].map(([id, tips]) => ({ id, tips }))
      : Object.keys(guides).flatMap((id) => {
        const fixture = courseFixtures(id, guides[id].fixtures).fixtures.find((f) => f.date === date);
        return fixture ? [{ id, fixture, tips: [] }] : [];
      });
    const meetings = listed.filter(({ id }) => guides[id] && uris.has(id)).map(({ id, fixture, tips }) => ({
      id, name: guides[id].name, uri: uris.get(id), country: irish.has(id) ? 'Ireland' : 'Britain',
      kind: fixture ? fixtureKind(id, fixture) : racesKind(tips),
      session: fixture?.session ?? '',
      going: goingOf(tips),
      direction: factOf(guides[id], 'Direction'), suits: factOf(guides[id], 'Suits'),
      location: locations[id] ?? null,
      races: tips.map(({ time, horse, jockey, tissue_frac }) => ({ time, horse, jockey, price: tissue_frac ?? '' })).sort((a, b) => a.time.localeCompare(b.time)),
    })).sort((a, b) => (a.races[0]?.time ?? '').localeCompare(b.races[0]?.time ?? '')
      || Number(/evening|twilight|floodlit/i.test(a.session)) - Number(/evening|twilight|floodlit/i.test(b.session)) || a.name.localeCompare(b.name));
    return { date, meetings, races: meetings.reduce((sum, m) => sum + m.races.length, 0) };
  });
  // Our record at each course, from the same feed its own page uses (fetched once per build).
  const ids = [...new Set(days.flatMap((day) => day.meetings.map((m) => m.id)))];
  const records_ = new Map();
  for (let i = 0; i < ids.length; i += 8) {
    await Promise.all(ids.slice(i, i + 8).map(async (id) => records_.set(id, (await courseFeed(id))?.record)));
  }
  for (const day of days) for (const meeting of day.meetings) {
    const record = records_.get(meeting.id);
    // A strike rate from a handful of tips says nothing, so wait for 20.
    meeting.record = record?.selections >= 20 ? { tips: record.selections, won: Math.round((100 * record.won) / record.selections) } : null;
  }
  return days;
}

// ---------------- Map ----------------
const SCALE = 40;
const LON = Math.cos((54 * Math.PI) / 180) * SCALE;
export const map = { ...outline, x: (lon) => (lon + 10.7) * LON, y: (lat) => (58.75 - lat) * SCALE };

/** Pins with name labels placed where they do not cover another pin or label. */
export function mapPins(meetings) {
  const pins = meetings.filter((m) => m.location).map((m) => ({ ...m, x: map.x(m.location[1]), y: map.y(m.location[0]) }));
  const boxes = pins.map(({ x, y }) => [x - 5, y - 5, x + 5, y + 5]);
  const hits = (a) => a[0] < 1 || a[2] > map.width + 22 || boxes.some((b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]);
  return pins.map((pin) => {
    const w = pin.name.length * 5.5 + 2, h = 9;
    const spots = [['start', 8, 3.5], ['end', -8, 3.5], ['middle', 0, -8], ['middle', 0, 15], ['start', 6, -6], ['start', 6, 13], ['end', -6, -6], ['end', -6, 13]];
    for (const [anchor, dx, dy] of spots) {
      const left = pin.x + dx - (anchor === 'end' ? w : anchor === 'middle' ? w / 2 : 0);
      const box = [left, pin.y + dy - h + 2, left + w, pin.y + dy + 2];
      if (hits(box)) continue;
      boxes.push(box);
      return { ...pin, label: { anchor, x: pin.x + dx, y: pin.y + dy } };
    }
    return { ...pin, label: null };
  });
}

// ---------------- Timeline ----------------
export const minutes = (time) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };

/** The shared time axis for a day with published races: padded range and hour marks, in %. */
export function dayAxis(day) {
  const times = day.meetings.flatMap((m) => m.races.map((race) => minutes(race.time)));
  if (!times.length) return null;
  const start = Math.min(...times) - 15, end = Math.max(...times) + 15;
  const at = (value) => Math.round((10_000 * (value - start)) / (end - start)) / 100;
  const hours = [];
  for (let h = Math.ceil(start / 60); h * 60 <= end; h++) hours.push({ label: `${h}:00`, at: at(h * 60) });
  return { start, end, at, hours };
}
