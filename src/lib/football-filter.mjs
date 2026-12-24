// Football tips: day tabs, region chips, league and date lists (markup from football-tips.mjs).
import { SHOW_FIRST, dateOption, dayName } from './football-names.mjs';

const londonToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());

export function initFootball(widgets) {
  const today = widgets[0].dataset.today ?? londonToday();   // data-today: previews only
  const all = [...widgets].map((el) => widget(el, today));
  // Several lists on one page (accumulators) move together.
  all.forEach((w) => { w.onChange = (state) => all.forEach((other) => other !== w && other.set(state)); });
}

function widget(root, today) {
  const $ = (q) => root.querySelector(q), $$ = (q) => [...root.querySelectorAll(q)];
  const panels = new Map($$('.ft-day').map((el) => [el.dataset.date, el]));
  const tabs = $$('[data-ft-day]'), chips = $$('[data-ft-region]'), league = $('[data-ft-league]'), date = $('[data-ft-date]');
  const label = root.getAttribute('aria-label'), more = $('.ft-more'), none = $('.ft-none'), count = $('.ft-count');
  const dates = [...panels.keys()].sort();
  const api = { onChange() {} };
  const state = { day: tabs.find((t) => t.getAttribute('aria-pressed') === 'true')?.dataset.ftDay ?? dates.at(-1), region: '', league: '', open: false };

  // The page may have been built yesterday: drop the days gone by, name the rest again, and open on today.
  if (dates.at(-1) >= today && !root.querySelector('.ft-past')) for (const el of [...tabs, ...(date?.options ?? [])]) if ((el.dataset.ftDay ?? el.value) < today) el.remove();
  for (const tab of tabs) tab.querySelector('b').textContent = dayName(tab.dataset.ftDay, today);
  if (date) for (const o of date.options) o.textContent = dateOption(o.value, today);
  if (state.day < today) state.day = dates.find((d) => d >= today) ?? state.day;

  const groups = () => [...panels.get(state.day).querySelectorAll('tbody')];
  const inRegion = (g) => !state.region || g.dataset.region === state.region;
  const rows = (gs) => gs.reduce((n, g) => n + g.querySelectorAll('[data-ft-row]').length, 0);

  function draw() {
    for (const [d, el] of panels) el.hidden = d !== state.day;
    const gs = groups();
    // A filter with nothing in it on this day is dropped rather than leaving an empty list.
    if (!gs.some(inRegion)) state.region = '';
    const leagues = gs.filter(inRegion).map((g) => g.dataset.league);
    if (!leagues.includes(state.league)) state.league = '';
    const picked = gs.filter((g) => inRegion(g) && (!state.league || g.dataset.league === state.league));
    const total = rows(picked);
    let n = 0;
    for (const g of gs) {
      const on = picked.includes(g), first = n;
      for (const r of g.querySelectorAll('[data-ft-row]')) r.hidden = !on || (n++ >= SHOW_FIRST && !state.open);
      g.hidden = !on || (first >= SHOW_FIRST && !state.open);
    }
    tabs.forEach((t) => t.setAttribute('aria-pressed', t.dataset.ftDay === state.day));
    chips.forEach((c) => {
      const size = rows(gs.filter((g) => !c.dataset.ftRegion || g.dataset.region === c.dataset.ftRegion));
      c.setAttribute('aria-pressed', c.dataset.ftRegion === state.region);
      c.disabled = !size;
      c.querySelector('span').textContent = size;
    });
    if (league) { league.replaceChildren(new Option('All leagues', ''), ...leagues.map((l) => new Option(l, l))); league.value = state.league; }
    if (date) date.value = state.day;
    count.textContent = `${total} ${total === 1 ? label.replace(/tips$/, 'tip') : label}`;
    none.hidden = total > 0;
    more.hidden = total <= SHOW_FIRST || state.open;
    more.textContent = `Show all ${total} tips`;
  }
  const change = (next) => { Object.assign(state, { open: false }, next); draw(); api.onChange({ day: state.day, region: state.region, league: state.league }); };
  api.set = (next) => { Object.assign(state, next, { day: panels.has(next.day) ? next.day : state.day, open: false }); draw(); };

  tabs.forEach((t) => t.addEventListener('click', () => change({ day: t.dataset.ftDay })));
  chips.forEach((c) => c.addEventListener('click', () => change({ region: c.dataset.ftRegion, league: '' })));
  league?.addEventListener('change', () => change({ league: league.value }));
  date?.addEventListener('change', () => change({ day: date.value }));
  $('[data-ft-clear]').addEventListener('click', () => change({ region: '', league: '' }));
  more.addEventListener('click', () => { state.open = true; draw(); });
  draw();
  return api;
}
