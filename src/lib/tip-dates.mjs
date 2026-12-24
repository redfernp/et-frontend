import { darkHorses, get, hubEnabled } from './tissue-hub.mjs';
import { footballUpdated } from './football-tips.mjs';

// Tip pages filled by the hub carry the date their own tips were last published, everywhere the site
// uses a date: byline, structured data, sitemap and post lists. Never earlier than the WordPress date.
const RACING = {
  '/horse-racing-treble-tips.html': () => get('/v1/everytip/daily-treble?days=30'),
  '/lucky-15-tips.html': () => get('/v1/everytip/lucky-15?days=30'),
  '/value-bet-tips-dark-horses.html': () => darkHorses(15),
};
const londonDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
// WordPress keeps UK local time without a zone: "2026-12-25T06:00:12".
const londonTime = (iso) => new Date(iso).toLocaleString('sv-SE', { timeZone: 'Europe/London' }).replace(' ', 'T');

async function updatedAt(uri, today) {
  if (!RACING[uri]) return footballUpdated(uri, today);
  // Racing tips are published for a race day: the page is new on the latest one that has started.
  const day = ((await RACING[uri]())?.picks ?? []).map((pick) => pick.date).filter((date) => date <= today).sort().at(-1);
  return day ? `${day}T06:00:00Z` : null;
}

function redateSchema(raw, published, modified) {
  try {
    const data = JSON.parse(raw);
    for (const node of data['@graph'] ?? []) {
      if (!node.datePublished) continue;
      node.datePublished = published;
      if (!node.dateModified || new Date(node.dateModified) < new Date(modified)) node.dateModified = modified;
    }
    return JSON.stringify(data);
  } catch { return raw; }
}

export async function redateTipPages(records, today = londonDay()) {
  if (!hubEnabled) return records;
  await Promise.all(records.map(async (record) => {
    const iso = await updatedAt(record.uri, today);
    if (!iso || !record.date) return;
    const date = londonTime(iso);
    if (date <= record.date) return;
    record.date = date;
    if (!record.modified || record.modified < date) record.modified = date;
    const stamp = `${new Date(iso).toISOString().slice(0, 19)}+00:00`;
    if (record.seo?.schema?.raw) record.seo = { ...record.seo, schema: { ...record.seo.schema, raw: redateSchema(record.seo.schema.raw, stamp, stamp) } };
  }));
  // Post lists rely on newest first.
  const posts = records.filter((r) => r.kind === 'posts').sort((a, b) => b.date.localeCompare(a.date));
  const rest = records.filter((r) => r.kind !== 'posts');
  records.splice(0, records.length, ...posts, ...rest);
  return records;
}
