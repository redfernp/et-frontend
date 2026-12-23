import { parseDocument, DomUtils } from 'htmlparser2';
import { render } from 'dom-serializer';

// Tissue Hub (hub.oddstips.co.uk): EveryTip's own horse racing tips, read at build time.
// EveryTip only ever gets the top-rated horse per race, the Dark Horses and racecourse records,
// never full race cards. Set TISSUE_HUB_URL=off to build without it (old Ninja tables stay).
const base = (process.env.TISSUE_HUB_URL ?? 'https://hub.oddstips.co.uk').replace(/\/$/, '');
export const hubEnabled = base !== 'off' && base !== '';

const cache = new Map();
const failed = new Set();
// JSON, or null when there is nothing there (404) or the hub cannot be reached after 3 tries (hubFailed).
async function load(path) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(20_000) });
      if (res.ok) return await res.json();
      if (res.status === 404) return null;
    } catch { /* try again */ }
    await new Promise((done) => setTimeout(done, attempt * 1000));
  }
  failed.add(path);
  console.warn(`Tissue Hub: no answer for ${path}`);
  return null;
}
async function get(path) {
  if (!hubEnabled) return null;
  if (!cache.has(path)) cache.set(path, load(path));
  return cache.get(path);
}
const coursePath = (id) => `/v1/everytip/course/${encodeURIComponent(id)}?limit=400`;
export const courseFailed = (id) => failed.has(coursePath(id));

export const topRatedDay = (date) => get(`/v1/everytip/top-rated/${date}`);
export const darkHorses = (days = 15) => get(`/v1/everytip/dark-horses?days=${days}`);
export const courseFeed = (id) => get(coursePath(id));

const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const longDate = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortDate = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);

/** "537 selections, 164 won (31%), 312 placed (58%)" */
export function recordLine(record, noun = 'selections') {
  if (!record?.selections) return '';
  return `${record.selections} ${noun}, ${record.won} won (${pct(record.won, record.selections)}%), ${record.placed} placed (${pct(record.placed, record.selections)}%)`;
}

const londonDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
const ordinal = (n) => `${n}${[11, 12, 13].includes(n % 100) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' })[n % 10] ?? 'th'}`;
const result = (tip) => {
  if (!tip.finish) return `<span class="hub-pending">${tip.date < londonDay() ? 'Result to come' : tip.date > londonDay() ? 'To run' : 'Runs today'}</span>`;
  if (tip.finish === 'Void') return '<span class="hub-void">Non-runner</span>';
  if (tip.won === 'Y') return '<span class="hub-won">Won</span>';
  if (tip.placed === 'Y') return `<span class="hub-placed">Placed ${esc(tip.finish)}</span>`;
  return `<span class="hub-lost">${/^\d+$/.test(tip.finish) ? ordinal(Number(tip.finish)) : esc(tip.finish)}</span>`;
};
const price = (frac, dec) => (frac ? `<strong>${esc(frac)}</strong>${dec ? `<span class="hub-sub">${Number(dec).toFixed(2)}</span>` : ''}` : '<span class="hub-sub">SP</span>');

/** Top-rated tips as a table: Time, Course?, Selection, Jockey / trainer, Our price, Forecast SP, Result. */
export function tipsTable(tips, { showCourse = true, showDate = false } = {}) {
  const head = [showDate && 'Date', 'Time', showCourse && 'Course', 'Selection', 'Jockey / trainer', 'Our price', 'Forecast SP', 'Result'].filter(Boolean);
  const rows = tips.map((t) => `<tr${t.won === 'Y' ? ' class="hub-row-won"' : ''}>${[
    showDate && `<td data-label="Date">${esc(shortDate(t.date))}</td>`,
    `<td data-label="Time">${esc(t.time)}</td>`,
    showCourse && `<td data-label="Course">${esc(t.course)}</td>`,
    `<td data-label="Selection"><strong>${esc(t.horse)}</strong><span class="hub-sub">${esc(t.race ?? '')}</span></td>`,
    `<td data-label="Jockey / trainer">${esc(t.jockey ?? '')}<span class="hub-sub">${esc(t.trainer ?? '')}</span></td>`,
    `<td data-label="Our price" class="hub-price">${price(t.tissue_frac ?? t.tissue, t.tissue_decimal ?? (t.tissue_frac ? t.tissue : null))}</td>`,
    `<td data-label="Forecast SP" class="hub-price">${price(t.forecast_frac ?? t.forecast_sp, t.forecast_sp_decimal ?? (t.forecast_frac ? t.forecast : null))}</td>`,
    `<td data-label="Result">${result(t)}</td>`,
  ].filter(Boolean).join('')}</tr>`).join('');
  return `<div class="table-scroll hub-tips"><table data-stack><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

/** Racecourse page: today's (and upcoming) Top Rated tips at this course, or a no-racing note. */
export function courseTipsHtml(feed, courseName) {
  if (!feed?.upcoming?.length) {
    return `<p class="racecourse-no-racing">No racing at ${esc(courseName)} today. Our Daily Top Rated tip for every race appears here on race days, and you can see our previous tips and results below.</p><!--hub-tips-end-->`;
  }
  const byDate = Map.groupBy ? Map.groupBy(feed.upcoming, (t) => t.date) : feed.upcoming.reduce((m, t) => m.set(t.date, [...(m.get(t.date) ?? []), t]), new Map());
  return [...byDate].map(([date, tips]) =>
    `<h2 class="hub-day">${esc(courseName)} Top Rated tips, ${esc(longDate(date))}</h2>${tipsTable(tips, { showCourse: false })}`).join('') + '<!--hub-tips-end-->';
}

/** Racecourse page: the course record, then previous meetings with results (closed accordions). */
export function courseHistoryHtml(feed, courseName, limit = 20) {
  if (!feed?.past?.length) return '';
  const meetings = [];
  for (const tip of feed.past) {
    const last = meetings.at(-1);
    if (last?.date === tip.date) last.tips.push(tip); else meetings.push({ date: tip.date, tips: [tip] });
  }
  const items = meetings.slice(0, limit).map(({ date, tips }) => {
    const won = tips.filter((t) => t.won === 'Y').length;
    return `<details class="racecourse-meeting"><summary><span>${esc(longDate(date))}</span><span class="racecourse-meeting-count">${tips.length} ${tips.length === 1 ? 'selection' : 'selections'}, ${won} won</span></summary><div class="racecourse-meeting-body">${tipsTable([...tips].sort((a, b) => a.time.localeCompare(b.time)), { showCourse: false })}</div></details>`;
  }).join('');
  const dh = feed.darkHorses?.length
    ? `<p class="hub-record"><strong>Dark Horses at ${esc(courseName)}:</strong> ${esc(recordLine(feed.darkHorsesRecord, 'Dark Horses'))}. <a href="/value-bet-tips-dark-horses.html">See today’s Dark Horses</a></p>` : '';
  return `<section class="racecourse-history" aria-labelledby="racecourse-history-title"><h2 id="racecourse-history-title">Our ${esc(courseName)} tips record</h2>` +
    `<p class="hub-record"><strong>Top Rated at ${esc(courseName)}:</strong> ${esc(recordLine(feed.record))}.</p>${dh}` +
    `<p>Our Top Rated tip for every race at recent ${esc(courseName)} meetings, with the result. Open a meeting to see each tip.</p>${items}</section>`;
}

/** Dark Horses page: today's picks first, then the last 15 days with results and the record. */
export function darkHorsesHtml(feed, today) {
  if (!feed) return '';
  const todays = feed.picks.filter((p) => p.date === today);
  const past = feed.picks.filter((p) => p.date < today);
  const map = (p) => ({ ...p, tissue_frac: p.tissue, forecast_frac: p.forecast_sp });
  const now = todays.length
    ? `<h2 class="hub-day">Today’s Dark Horses, ${esc(longDate(today))}</h2>${tipsTable(todays.map(map))}`
    : `<p class="racecourse-no-racing">Today’s Dark Horses appear here once the day’s tips are published. Here is how our recent picks did.</p>`;
  const record = feed.record?.selections ? `<p class="hub-record"><strong>Last 15 days:</strong> ${esc(recordLine(feed.record, 'Dark Horses'))}.</p>` : '';
  return `${now}<!--hub-tips-end-->${record}${past.length ? `<h2 class="hub-day">Recent Dark Horses and results</h2>${tipsTable(past.map(map), { showDate: true })}` : ''}`;
}

/** Swap the first Ninja tip table (with its wrapper) for hub HTML. */
export function replaceTipTable(html, replacement) {
  if (!/data-ninja_table_instance/.test(html)) return `${replacement}${html}`;
  const doc = parseDocument(html, { decodeEntities: true });
  const table = DomUtils.findOne((node) => node.name === 'table' && 'data-ninja_table_instance' in (node.attribs ?? {}), doc.children, true);
  if (!table) return `${replacement}${html}`;
  const wrapper = table.parent?.attribs?.class?.includes('footable_parent') ? table.parent : table;
  const marker = parseDocument('<div data-hub-slot></div>').children[0];
  DomUtils.replaceElement(wrapper, marker);
  return render(doc).replace('<div data-hub-slot></div>', replacement);
}

export const overallRecord = () => get('/v1/everytip/record');

// ---------------- Daily Treble, Lucky 15 and Templegate ----------------
// The hub picks the treble and Lucky 15 from the day's upload. How they are picked is private:
// these pages show the picks and results only.
const multiples = {
  '/horse-racing-treble-tips.html': { feed: 'daily-treble', bet: 'treble', name: 'Daily Treble' },
  '/lucky-15-tips.html': { feed: 'lucky-15', bet: 'Lucky 15', name: 'Lucky 15' },
};
const TEMPLEGATE = '/templegates-tips.html';
/** Pages whose WordPress tip table is replaced by the hub (racecourse pages are matched by their guide). */
export const hubTipUris = new Set([...Object.keys(multiples), TEMPLEGATE, '/value-bet-tips-dark-horses.html']);

/** Hub HTML for one of these pages, or null when it is another page or the hub cannot be reached. */
export async function hubTipPage(uri, today) {
  if (uri === TEMPLEGATE) {
    const feed = await topRatedDay(today);
    if (!feed) return null;
    const tips = feed.tips.length
      ? `<h2 class="hub-day">Our Daily Top Rated, ${esc(longDate(today))}</h2>${tipsTable(feed.tips)}`
      : '<p class="racecourse-no-racing">Our Top Rated tip for every race appears here once the day’s tips are published.</p>';
    return `${tips}<p class="course-more">See our <a href="/daily-top-rated-tips">Daily Top Rated</a> page for past days and results.</p><!--hub-tips-end-->`;
  }
  const page = multiples[uri];
  if (!page) return null;
  const feed = await get(`/v1/everytip/${page.feed}?days=30`);
  if (!feed) return null;
  const todays = feed.picks.filter((pick) => pick.date === today);
  const days = [...feed.picks.filter((pick) => pick.date < today)
    .reduce((map, pick) => map.set(pick.date, [...(map.get(pick.date) ?? []), pick]), new Map())];
  const now = todays.length ? tipsTable(todays)
    : `<p class="racecourse-no-racing">Today’s ${page.bet} appears here once the day’s tips are published. There is no ${page.bet} on days with no racing.</p>`;
  if (!days.length) return `${now}<!--hub-tips-end-->`;
  const past = days.map(([date, picks]) => {
    const won = picks.filter((pick) => pick.won === 'Y').length;
    const settled = picks.every((pick) => pick.finish);
    return `<details class="racecourse-meeting"><summary><span>${esc(longDate(date))}</span><span class="racecourse-meeting-count">${settled ? `${won} of ${picks.length} won` : 'Results to come'}</span></summary><div class="racecourse-meeting-body">${tipsTable(picks)}</div></details>`;
  }).join('');
  const record = feed.record.selections ? `<p class="hub-record"><strong>Last 30 days:</strong> ${esc(recordLine(feed.record))}.</p>` : '';
  return `${now}<!--hub-tips-end--><section class="racecourse-history"><h2 class="hub-day">${page.name} results</h2>${record}${past}</section>`;
}

/** The tip headings carry a date typed in WordPress ("16th December 2026"): show today's instead. */
export function datedHeadings(html, today) {
  const day = new Date(`${today}T12:00:00Z`);
  const label = `${ordinal(day.getUTCDate())} ${day.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}`;
  return html.replace(/<h([23])\b[^>]*>[\s\S]*?<\/h\1>/g, (heading) => heading.replace(
    /\b\d{1,2}(?:st|nd|rd|th)\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d\b/g, label));
}
