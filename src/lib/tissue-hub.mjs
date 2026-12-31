import { parseDocument, DomUtils } from 'htmlparser2';
import { render } from 'dom-serializer';
import { courseUri } from './racecourse-tips.mjs';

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
export async function get(path) {
  if (!hubEnabled) return null;
  if (!cache.has(path)) cache.set(path, load(path));
  return cache.get(path);
}
const coursePath = (id) => `/v1/everytip/course/${encodeURIComponent(id)}?limit=400`;
export const courseFailed = (id) => failed.has(coursePath(id));

export const topRatedDay = (date) => get(`/v1/everytip/top-rated/${date}`);
/**
 * True once the race-day sheet for `date` is in. The sheet uploaded the evening before has the
 * races but no forecast prices, so a day with no picks only means "none today" when prices are there.
 */
export function daySheetIn(feed) {
  const tips = feed?.tips ?? [];
  return tips.length > 0 && tips.filter((tip) => tip.forecast).length * 2 >= tips.length;
}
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
  if (!tip.finish) return `<span class="hub-pending">${tip.date < londonDay() ? 'Result to come' : tip.date > londonDay() ? 'To run' : 'Today'}</span>`;
  if (tip.finish === 'Void') return '<span class="hub-void">Non-runner</span>';
  if (tip.won === 'Y') return '<span class="hub-won">Won</span>';
  if (tip.placed === 'Y') return `<span class="hub-placed">Placed ${esc(tip.finish)}</span>`;
  return `<span class="hub-lost">${/^\d+$/.test(tip.finish) ? ordinal(Number(tip.finish)) : esc(tip.finish)}</span>`;
};
const price = (frac) => (frac ? esc(frac) : 'SP');

// Race details for the ET Daily Top Rated filters. Irish races have no class.
export const RACE_TYPES = { HDL: 'Hurdle', CHS: 'Chase', NHF: 'Bumper', FLT: 'Flat (turf)', AWF: 'Flat (all-weather)' };
export const raceClass = (tip) => (tip.class ? String(tip.class) : 'none');
const raceWords = (t) => [RACE_TYPES[t.type]?.replace(/ \(.*/, ''), t.class && `Class ${t.class}`, Number(t.handicap) === 1 && 'handicap'].filter(Boolean).join(', ');

const courseCell = (tip) => {
  const name = esc((tip.course ?? '').replace(/ \(AW\)$/, '')), uri = courseUri(tip.course_id);
  return uri ? `<a href="${esc(uri)}">${name}</a>` : name;
};

/** Never show the official race name anywhere on the site: we have no rights to use it.
 * Tips as one compact table, a line per tip, ordered by racecourse then time (newest day first when dated). Results are for past days only. */
export function tipsTable(tips, { showCourse = true, showDate = false, showResult = false, showRace = false } = {}) {
  const head = [showDate && 'Date', showCourse && 'Course', 'Time', 'Horse', showRace && 'Race', 'Jockey / trainer', 'Our price', 'Forecast', showResult && 'Result'].filter(Boolean);
  const ordered = [...tips].sort((a, b) => (showDate ? b.date.localeCompare(a.date) : 0)
    || (a.course ?? '').localeCompare(b.course ?? '') || a.time.localeCompare(b.time));
  const rows = ordered.map((t) => `<tr${t.won === 'Y' ? ' class="hub-row-won"' : ''}${showRace ? ` data-course="${esc(t.course_id)}" data-type="${esc(t.type)}" data-handicap="${Number(t.handicap) === 1 ? 1 : 0}" data-class="${esc(raceClass(t))}"${showResult && t.won ? ` data-won="${t.won}" data-placed="${t.placed}"` : ''}` : ''}>${[
    showDate && `<td class="hub-date">${esc(new Date(`${t.date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }))}</td>`,
    showCourse && `<td>${courseCell(t)}</td>`,
    `<td class="hub-time">${esc(t.time)}</td>`,
    `<td class="hub-horse"${showRace ? ` data-race="${esc(raceWords(t))}"` : ''}><strong>${esc(t.horse)}</strong></td>`,
    showRace && `<td class="hub-race">${esc(raceWords(t))}</td>`,
    `<td class="hub-people">${esc([t.jockey, t.trainer].filter(Boolean).join(' / '))}</td>`,
    `<td class="hub-price hub-ours">${price(t.tissue_frac ?? t.tissue)}</td>`,
    `<td class="hub-price">${price(t.forecast_frac ?? t.forecast_sp)}</td>`,
    showResult && `<td>${result(t)}</td>`,
  ].filter(Boolean).join('')}</tr>`).join('');
  const th = (h) => `<th scope="col"${h === 'Jockey / trainer' ? ' class="hub-people"' : h === 'Race' ? ' class="hub-race"' : h === 'Our price' ? ' class="hub-ours"' : h === 'Time' ? ' class="hub-time"' : ''}>${h}</th>`;
  return `<div class="table-scroll hub-tips${showDate ? ' hub-dated' : ''}${showResult && showCourse ? ' hub-results' : ''}"><table class="hub-table"><thead><tr>${head.map(th).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

/** Racecourse page: today's (and upcoming) Top Rated tips at this course, or a no-racing note. */
export function courseTipsHtml(feed, courseName) {
  if (!feed?.upcoming?.length) {
    return `<p class="racecourse-no-racing">No racing at ${esc(courseName)} today. Our ET Daily Top Rated tip for every race appears here on race days, and you can see our previous tips and results below.</p><!--hub-tips-end-->`;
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
    return `<details class="racecourse-meeting"><summary><span>${esc(longDate(date))}</span><span class="racecourse-meeting-count">${tips.length} ${tips.length === 1 ? 'selection' : 'selections'}, ${won} won</span></summary><div class="racecourse-meeting-body">${tipsTable([...tips].sort((a, b) => a.time.localeCompare(b.time)), { showCourse: false, showResult: true })}</div></details>`;
  }).join('');
  const dh = feed.darkHorses?.length
    ? `<p class="hub-record"><strong>Dark Horses at ${esc(courseName)}:</strong> ${esc(recordLine(feed.darkHorsesRecord, 'Dark Horses'))}. <a href="/value-bet-tips-dark-horses.html">See today’s Dark Horses</a></p>` : '';
  return `<section class="racecourse-history" aria-labelledby="racecourse-history-title"><h2 id="racecourse-history-title">Our ${esc(courseName)} tips record</h2>` +
    `<p class="hub-record"><strong>Top Rated at ${esc(courseName)}:</strong> ${esc(recordLine(feed.record))}.</p>${dh}` +
    `<p>Our Top Rated tip for every race at recent ${esc(courseName)} meetings, with the result. Open a meeting to see each tip.</p>${items}</section>`;
}

/** Dark Horses page: today's picks first, then the last 15 days with results and the record. */
export function darkHorsesHtml(feed, today, sheetIn = false) {
  if (!feed) return '';
  const todays = feed.picks.filter((p) => p.date === today);
  const past = feed.picks.filter((p) => p.date < today);
  const map = (p) => ({ ...p, tissue_frac: p.tissue, forecast_frac: p.forecast_sp });
  const now = todays.length
    ? `<h2 class="hub-day">Today’s Dark Horses, ${esc(longDate(today))}</h2>${tipsTable(todays.map(map))}`
    : sheetIn
      ? `<h2 class="hub-day">No Dark Horses today, ${esc(longDate(today))}</h2><p class="racecourse-no-racing">We have been through every race on today’s cards and no horse qualifies as a Dark Horse, so we have no pick today. That happens about one day in seven. For a tip in every race, see our <a href="/daily-top-rated-tips">ET Top Rated</a> page.</p>`
      : `<p class="racecourse-no-racing">Today’s Dark Horses are not out yet. They appear here each morning once the day’s tips are published, and there are none on days with no racing. Here is how our recent picks did.</p>`;
  const record = feed.record?.selections ? `<p class="hub-record"><strong>Last 15 days:</strong> ${esc(recordLine(feed.record, 'Dark Horses'))}.</p>` : '';
  return `${now}<!--hub-tips-end-->${record}${past.length ? `<h2 class="hub-day">Recent Dark Horses and results</h2>${tipsTable(past.map(map), { showDate: true, showResult: true })}` : ''}`;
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

/** Swap a page's first Ninja tip tables, in order, for the given HTML; any tables after those stay. */
export function replaceTipTables(html, replacements) {
  const doc = parseDocument(html, { decodeEntities: true });
  const tables = DomUtils.findAll((node) => node.name === 'table' && 'data-ninja_table_instance' in (node.attribs ?? {}), doc.children);
  const slot = (i) => `<div data-hub-slot="${i}"></div>`;
  replacements.forEach((_, i) => {
    if (!tables[i]) return;
    const wrapper = tables[i].parent?.attribs?.class?.includes('footable_parent') ? tables[i].parent : tables[i];
    DomUtils.replaceElement(wrapper, parseDocument(slot(i)).children[0]);
  });
  const missing = replacements.slice(tables.length).join('');
  return replacements.reduce((out, replacement, i) => out.replace(slot(i), () => replacement), render(doc)) + missing;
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

/** Calculator with the day's picks and forecast prices filled in, then the Betfred link. */
function calculatorHtml(picks, page) {
  const treble = page.feed === 'daily-treble';
  const options = [['won', 'Won'], ['placed', 'Placed'], ['lost', 'Lost'], ['nr', 'Non-runner']]
    .map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
  const rows = picks.map((pick) => `<div class="bet-calc-leg" data-leg><span><strong>${esc(pick.horse)}</strong> ${esc(pick.time)}</span>`
    + `<input type="text" autocomplete="off" value="${esc(pick.forecast_frac ?? '')}" aria-label="Odds for ${esc(pick.horse)}">`
    + `<select autocomplete="off" aria-label="Result for ${esc(pick.horse)}">${options}</select></div>`).join('');
  return `<form class="bet-calc" data-bet-calc="${treble ? 'treble' : 'lucky-15'}" autocomplete="off"><h2>${page.name} calculator</h2>`
    + `<p>Today’s picks are filled in at their forecast prices. Change the odds, stake or results to see what the bet would return.</p>`
    + `<div class="bet-calc-leg bet-calc-head" aria-hidden="true"><span>Horse</span><span>Odds</span><span>Result</span></div>${rows}`
    + `<div class="bet-calc-options"><label>${treble ? 'Stake' : 'Stake per bet'} (£) <input type="number" name="stake" min="0.01" step="0.01" value="${treble ? '1.00' : '0.10'}" inputmode="decimal"></label>`
    + `<label><input type="checkbox" name="eachway"${treble ? '' : ' checked'}> Each way</label>`
    + `<label>Place terms <select name="terms"><option value="0.2">1/5 odds</option><option value="0.25">1/4 odds</option></select></label></div>`
    + `<p class="bet-calc-error" data-out="error" role="alert" hidden>Enter a stake, and odds for every horse such as 11/4 or 3.75.</p>`
    + `<dl class="bet-calc-totals" aria-live="polite"><div><dt>Total stake</dt><dd data-out="staked">-</dd></div><div><dt>Total return</dt><dd data-out="returns">-</dd></div><div><dt>Profit</dt><dd data-out="profit">-</dd></div></dl>`
    + '<p class="bet-calc-parts" data-out="parts" hidden></p>'
    + (treble ? '' : '<div class="bet-calc-offer"><label><input type="checkbox" name="onewinner"> Only one winner? Betfred pays 3x the odds</label><p data-out="onewinner" aria-live="polite"></p>'
      + '<p class="bet-calc-note">#Ad. New and existing verified customers. Win or each way Lucky 15s on horse racing. All four horses must run and only one can win. The bonus is paid in cash on winnings, not stakes. Not on voided bets or bets placed with Free Bets. We add it to the win part only. Check Betfred’s terms before you bet. 18+. GambleAware.org.</p></div>')
    + `<p class="bet-calc-cta"><a href="/go/betfred-horse-racing?pl=calc" rel="nofollow">Bet this ${page.bet} with Betfred</a></p>`
    + `<p class="bet-calc-note">#Ad. 18+. GambleAware.org. A guide only: starts with every horse set to win, ${treble ? 'and leaves out bookmaker bonuses' : 'and leaves out bookmaker bonuses unless you tick the box above'}. Prices change, so check the odds and place terms before you bet.</p></form>`;
}

/** Hub HTML for one of these pages, or null when it is another page or the hub cannot be reached. */
export async function hubTipPage(uri, today) {
  if (uri === TEMPLEGATE) {
    const feed = await topRatedDay(today);
    if (!feed) return null;
    const tips = feed.tips.length
      ? `<h2 class="hub-day">ET Daily Top Rated, ${esc(longDate(today))}</h2>${tipsTable(feed.tips)}`
      : '<p class="racecourse-no-racing">Our Top Rated tip for every race appears here once the day’s tips are published.</p>';
    return `${tips}<p class="course-more">See our <a href="/daily-top-rated-tips">ET Daily Top Rated</a> page for past days and results.</p><!--hub-tips-end-->`;
  }
  const page = multiples[uri];
  if (!page) return null;
  const feed = await get(`/v1/everytip/${page.feed}?days=30`);
  if (!feed) return null;
  const todays = feed.picks.filter((pick) => pick.date === today);
  const days = [...feed.picks.filter((pick) => pick.date < today)
    .reduce((map, pick) => map.set(pick.date, [...(map.get(pick.date) ?? []), pick]), new Map())];
  const now = todays.length ? tipsTable(todays) + calculatorHtml(todays, page)
    : daySheetIn(await topRatedDay(today))
      ? `<h2 class="hub-day">No ${page.bet} today, ${esc(longDate(today))}</h2><p class="racecourse-no-racing">Not enough horses qualify for our ${page.bet} from today’s races, so we have no pick today. For a tip in every race, see our <a href="/daily-top-rated-tips">ET Top Rated</a> page.</p>`
      : `<p class="racecourse-no-racing">Today’s ${page.bet} is not out yet. It appears here once the day’s tips are published. There is no ${page.bet} on days with no racing.</p>`;
  if (!days.length) return `${now}<!--hub-tips-end-->`;
  const past = days.map(([date, picks]) => {
    const won = picks.filter((pick) => pick.won === 'Y').length;
    const settled = picks.every((pick) => pick.finish);
    return `<details class="racecourse-meeting"><summary><span>${esc(longDate(date))}</span><span class="racecourse-meeting-count">${settled ? `${won} of ${picks.length} won` : 'Results to come'}</span></summary><div class="racecourse-meeting-body">${tipsTable(picks, { showResult: true })}</div></details>`;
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
