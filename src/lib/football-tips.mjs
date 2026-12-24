import { get, hubEnabled, replaceTipTables } from './tissue-hub.mjs';
import { SHOW_FIRST, dateOption, dayName } from './football-names.mjs';

// EveryTip's football tips, picked by the hub from FootyStats each morning. The pages show the tips
// only: how they are picked stays private.
const DAYS_AHEAD = 3;          // today, tomorrow and the two days after
const SHOW_RESULTS = false;    // past days with results, and the 30-day record: off for now (Paul, 24 December 2026)
const MARKET = {
  correct: { label: 'correct score', column: 'Score' },
  btts: { label: 'BTTS', column: 'BTTS', tip: { YES: 'Yes', NO: 'No' } },
  o15: { label: 'over/under 1.5 goals', column: '1.5 goals', tip: { OVER: 'Over', UNDER: 'Under' } },
  o25: { label: 'over/under 2.5 goals', column: '2.5 goals', tip: { OVER: 'Over', UNDER: 'Under' } },
  '1x2': { label: '1X2', column: '1X2', tip: { 'HOME WIN': 'Home win', DRAW: 'Draw', 'AWAY WIN': 'Away win' } },
};
// Markets in the same order as the tables already on each page.
const ACCA = ['1x2', 'o25', 'btts', 'o15'];
// `only`: never fill the page with other competitions (Paul, 24 December 2026).
const pages = {
  '/football-correct-score-tips.html': { markets: ['correct'] },
  '/1x2-betting-tips.html': { markets: ['1x2'] },
  '/both-teams-to-score-btts-tips.html': { markets: ['btts'] },
  '/under-over-1-5-goals-tips.html': { markets: ['o15'] },
  '/over-2-5-goals-tips.html': { markets: ['o25'] },
  '/football-accumulator-tips.html': { markets: ACCA },
  '/uefa-champions-league-betting-tips-predictions.html': { markets: ACCA, country: 'Europe', league: 'UEFA Champions League', name: 'Champions League', only: true },
  '/english-premier-league-betting-tips.html': { markets: ['o15', '1x2', 'o25', 'btts'], country: 'England', league: 'Premier League', name: 'Premier League' },
};
/** How many of a page's WordPress tip tables the hub replaces (0 for any other page). */
export const footballTableCount = (uri) => (hubEnabled ? pages[uri]?.markets.length ?? 0 : 0);

const esc = (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const shiftDay = (date, days) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const shortDay = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

// "England League One", but not "Egypt Egyptian Premier League" or "Europe UEFA Champions League".
const leagueName = ({ country, league }) => {
  const name = league.replace(/^EFL /, '');
  return /^(International|Europe|Asia|Africa|South America)$/.test(country) || name.slice(0, 4) === country.slice(0, 4) ? name : `${country} ${name}`;
};

const badge = (result) => ({ won: '<span class="ft-won">Won</span>', lost: '<span class="ft-lost">Lost</span>', void: '<span class="ft-void">Void</span>' })[result] ?? '';
const REGIONS = { uk: 'UK & Ireland', europe: 'Europe', world: 'Rest of World', international: 'International' };
/** One day's tips for one market: a table grouped by competition, the biggest first. */
export function footballDay(market, date, matches, { past = false, shown = true } = {}) {
  const { column, tip: words } = MARKET[market];
  const odds = market !== 'correct';
  const groups = new Map();
  for (const m of matches) {
    const id = `${m.country}|${m.league}`;
    groups.set(id, [...(groups.get(id) ?? []), m]);
  }
  const sorted = [...groups.values()].sort((a, b) => a[0].order - b[0].order || leagueName(a[0]).localeCompare(leagueName(b[0])));
  const cols = 3 + (odds ? 1 : 0) + (past ? 1 : 0);
  let n = 0;
  const body = sorted.map((games) => {
    const start = n;
    const rows = games.map((m) => {
      const t = m.tips[market];
      const no = /^(NO|UNDER|DRAW)$/.test(t.tip);
      return `<tr data-ft-row${n++ >= SHOW_FIRST ? ' hidden' : ''}><td class="ft-time">${esc(m.time)}</td><td class="ft-match"><span>${esc(m.home)}</span> <i>v</i> <span>${esc(m.away)}</span></td><td class="ft-tip"><b${no ? ' class="ft-alt"' : ''}>${esc(words?.[t.tip] ?? t.tip).replace(/ win$/, '<span> win</span>')}</b></td>${
        odds ? `<td class="ft-odds">${t.odds ? Number(t.odds).toFixed(2) : '-'}</td>` : ''}${past ? `<td class="ft-result">${m.score ? `<strong>${esc(m.score)}</strong> ` : ''}${badge(t.result)}</td>` : ''}</tr>`;
    }).join('');
    const name = leagueName(games[0]);
    return `<tbody data-league="${esc(name)}" data-region="${esc(games[0].region)}"${start >= SHOW_FIRST ? ' hidden' : ''}><tr class="ft-league"><th colspan="${cols}" scope="colgroup">${esc(name)}</th></tr>${rows}</tbody>`;
  }).join('');
  const head = ['Time', 'Match', column, odds && 'Odds', past && 'Result'].filter(Boolean);
  return `<div class="ft-day" data-date="${date}"${shown ? '' : ' hidden'}><table class="ft-table${past ? ' ft-past' : ''}"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>${body}</table></div>`;
}

/** Tabs, filters and every day's tips for one market. */
export function footballWidget(market, days, today, { filters = true, first = true } = {}) {
  const { label } = MARKET[market];
  const next = days.find((d) => d.date >= today) ?? days.at(-1);
  // Today and what follows first, then yesterday; older results are in the date list.
  const ahead = days.filter((d) => d.date >= today).slice(0, DAYS_AHEAD + 1), back = days.filter((d) => d.date === shiftDay(today, -1));
  const tab = (d) => `<button type="button" data-ft-day="${d.date}" aria-pressed="${d === next}"><b>${dayName(d.date, today)}</b><span>${esc(shortDay(d.date))}</span></button>`;
  const count = (region) => next.matches.filter((m) => !region || m.region === region).length;
  const chip = (id, name) => `<button type="button" data-ft-region="${id}" aria-pressed="${!id}"${count(id) ? '' : ' disabled'}>${esc(name)} <span>${count(id)}</span></button>`;
  const hasInternationals = days.some((d) => d.matches.some((m) => m.region === 'international'));
  const leagues = [...new Map([...next.matches].sort((a, b) => a.order - b.order || leagueName(a).localeCompare(leagueName(b))).map((m) => [leagueName(m), m])).keys()];
  const option = (d) => `<option value="${d.date}"${d === next ? ' selected' : ''}>${esc(dateOption(d.date, today))}</option>`;
  const past = days.filter((d) => d.date < today).reverse();
  const n = next.matches.length;
  return `<section class="ft" data-ft="${market}"${process.env.FOOTBALL_TODAY ? ` data-today="${today}"` : ''} aria-label="${esc(label)} tips">${first ? '<noscript><style>.ft [hidden]{display:revert!important}.ft-bar,.ft-more{display:none!important}</style></noscript>' : ''}
<div class="ft-bar"><div class="ft-tabs" role="group" aria-label="Choose a day">${[...ahead, ...back].map(tab).join('')}</div>${filters ? `
<div class="ft-filters"><div class="ft-regions" role="group" aria-label="Choose a region">${chip('', 'All')}${Object.entries(REGIONS).filter(([id]) => id !== 'international' || hasInternationals).map(([id, name]) => chip(id, name)).join('')}</div>
<div class="ft-selects"><label><span>League</span><select data-ft-league><option value="">All leagues</option>${leagues.map((l) => `<option>${esc(l)}</option>`).join('')}</select></label>
<label><span>Date</span><select data-ft-date>${days.filter((d) => d.date >= today).map(option).join('')}${past.length ? `<optgroup label="Results">${past.map(option).join('')}</optgroup>` : ''}</select></label></div></div>` : ''}</div>
<p class="ft-count" aria-live="polite">${n} ${esc(label)} ${n === 1 ? 'tip' : 'tips'}</p>
${days.map((d) => footballDay(market, d.date, d.matches, { past: d.date < today, shown: d === next })).join('')}
<p class="ft-none" hidden>No tips match those filters. <button type="button" data-ft-clear>Show all tips</button></p>
<button type="button" class="ft-more"${n > SHOW_FIRST ? '' : ' hidden'}>Show all ${n} tips</button></section>`;
}

/** When a page's tips were last published (ISO time): the latest fixed day on show with games for it. */
export async function footballUpdated(uri, today) {
  const page = pages[uri];
  if (!page || !hubEnabled) return null;
  if (process.env.FOOTBALL_TODAY) today = process.env.FOOTBALL_TODAY;
  const days = await Promise.all(Array.from({ length: DAYS_AHEAD + 1 }, (_, i) => get(`/v1/everytip/football/${shiftDay(today, i)}`)));
  return days.filter((day) => day?.fixedAt && day.matches.some((m) => !page.league || (m.league === page.league && m.country === page.country)))
    .map((day) => day.fixedAt).sort().at(-1) ?? null;
}

/** The page body with the hub's tips in place of the WordPress tables, or null to leave it alone. */
export async function footballBody(uri, body, today) {
  const page = pages[uri];
  if (!page || !hubEnabled) return null;
  // FOOTBALL_TODAY is for previews only: it shows the pages as they will be on that date.
  if (process.env.FOOTBALL_TODAY) today = process.env.FOOTBALL_TODAY;
  const query = page.league ? `&country=${encodeURIComponent(page.country)}&league=${encodeURIComponent(page.league)}` : '';
  const back = SHOW_RESULTS ? 7 : 0;
  const [record, ...days] = await Promise.all([
    SHOW_RESULTS ? get(`/v1/everytip/football/record?days=30${query}`) : null,
    ...Array.from({ length: back + 8 }, (_, i) => get(`/v1/everytip/football/${shiftDay(today, i - back)}`)),
  ]);
  // No tips to show is worse than a late update: stop the build, so the last good pages stay up.
  if (days.some((day) => !day)) throw new Error('Football tips: the Tissue Hub did not answer, so the site was left as it was.');
  const off = (m) => /^(canceled|cancelled|suspended|postponed)$/.test(m.status ?? '');
  const mine = (m) => m.league === page.league && m.country === page.country;
  const last = shiftDay(today, DAYS_AHEAD);
  // Days with a tip for this market: today and up to three days ahead. Days not published yet
  // hold the tier 1 games priced so far; the rest join when the day is published, the morning before.
  // `any` looks further ahead, for when there is nothing else to show.
  const daysFor = (market, keep, any = false) => days.flatMap((d) => {
    const past = d.date < today;
    if (past ? !d.fixed : d.date > last && !any) return [];
    const matches = d.matches.filter((m) => m.tips[market] && keep(m) && (past ? m.tips[market].result : !off(m)));
    return matches.length ? [{ date: d.date, matches }] : [];
  });
  const ahead = (list) => list.some((d) => d.date >= today);
  const EMPTY = '<!--ft-empty-->';
  const blocks = page.markets.map((market, i) => {
    const { label } = MARKET[market];
    let note = '', list = daysFor(market, page.league ? mine : () => true), filters = !page.league;
    // Never an empty page: a competition with no games shows our other tips, and a market with none
    // in the next three days shows the next day that has some.
    const nextDay = (which) => daysFor(market, which, true).filter((d) => d.date >= today).slice(0, 1);
    if (page.league && !ahead(list)) list = nextDay(mine);
    if (page.only && !ahead(list)) {
      return EMPTY + (i ? '' : `<p class="ft-note">There are no ${esc(page.name)} tips right now. They will be here as soon as the next matches are priced up.</p><!--hub-tips-end-->`);
    }
    if (page.league && !ahead(list)) {
      note = `<p class="ft-note">No ${esc(page.name)} ${esc(label)} tips for the next few days. Here are our tips from other competitions.</p>`;
      list = daysFor(market, () => true); filters = true;
    }
    if (!ahead(list)) list = nextDay(() => true);
    const r = record?.record?.[market], settled = (r?.won ?? 0) + (r?.lost ?? 0);
    // A record means little until enough tips are settled.
    const line = settled >= 20 && !note ? `<p class="hub-record"><strong>Our ${esc(label)} tips, last 30 days:</strong> ${settled} settled, ${r.won} won (${Math.round((100 * r.won) / settled)}%).</p>` : '';
    const now = list.length ? footballWidget(market, list, today, { filters, first: i === 0 }) : `<p class="ft-note">Our next ${esc(label)} tips appear here as soon as the odds are out.</p>`;
    // The Top 3 offers go straight after the first list, as they do now.
    return `${note}${now}${i ? '' : '<!--hub-tips-end-->'}${line}`;
  });
  // A market with nothing to show loses its heading too.
  return replaceTipTables(body, blocks).replace(/<h([2-4])\b[^>]*>(?:(?!<\/h\1>)[\s\S])*<\/h\1>((?:\s|&nbsp;|<\/?(?:div|p|span|br)\b[^>]*>)*)<!--ft-empty-->/g, '$2').replaceAll(EMPTY, '');
}
