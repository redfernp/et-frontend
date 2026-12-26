import { get, hubEnabled } from './tissue-hub.mjs';

// Homepage: the week's biggest football in ten competitions. Fixtures come from the FootyStats API at
// build time (FOOTYSTATS_API_KEY, never sent to the browser); our tips come from the Tissue Hub.
// Without the key, or if FootyStats does not answer, the hub's own matches are used instead.
export const DAYS_SHOWN = 7;
const TIP_DAYS = 3;       // the tips pages show tips up to three days ahead
const BIG_GAMES = 6;
const BIG_PER_COMPETITION = 4;

// Points a game only helps pick the biggest games. It is never shown: EveryTip gives the tip, not the stats (that is OddsTips).
// In page order. `weight` is how much the competition counts when picking the week's biggest games.
export const COMPETITIONS = [
  { id: 'premier-league', name: 'Premier League', country: 'England', league: 'Premier League', weight: 1.4, uri: '/english-premier-league-betting-tips.html' },
  { id: 'champions-league', name: 'Champions League', country: 'Europe', league: 'UEFA Champions League', weight: 1.6, uri: '/uefa-champions-league-betting-tips-predictions.html' },
  { id: 'europa-league', name: 'Europa League', country: 'Europe', league: 'UEFA Europa League', weight: 0.8 },
  { id: 'conference-league', name: 'Conference League', country: 'Europe', league: 'UEFA Europa Conference League', weight: 0.4 },
  { id: 'championship', name: 'Championship', country: 'England', league: 'Championship', weight: 0.5 },
  { id: 'scottish-premiership', name: 'Scottish Premiership', country: 'Scotland', league: 'Premiership', weight: 0.2 },
  { id: 'la-liga', name: 'La Liga', country: 'Spain', league: 'La Liga', weight: 0.8 },
  { id: 'serie-a', name: 'Serie A', country: 'Italy', league: 'Serie A', weight: 0.7 },
  { id: 'bundesliga', name: 'Bundesliga', country: 'Germany', league: 'Bundesliga', weight: 0.7 },
  { id: 'ligue-1', name: 'Ligue 1', country: 'France', league: 'Ligue 1', weight: 0.5 },
];
const competition = (country, league) => COMPETITIONS.find((c) => c.country === country && c.league === league);
// Clubs with a big following in Britain and Ireland: a nudge when picking the biggest games.
const BIG_CLUBS = /^(Arsenal|Liverpool|Manchester (City|United)|Chelsea|Tottenham( Hotspur)?|Newcastle( United)?|Celtic|Rangers|Real Madrid|(FC )?Barcelona|Atl[eé]tico( de)? Madrid|(FC )?Bayern M[uü]nchen|(Borussia|BV) .*Dortmund|PSG|Paris Saint.Germain|Juventus|Inter( Milan)?|(AC )?Milan|Napoli|Roma)( FC)?$/i;

export const shiftDay = (date, days) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const uk = (unix) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(unix * 1000)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
};

async function call(endpoint, params) {
  const url = `https://api.football-data-api.com/${endpoint}?${new URLSearchParams({ key: process.env.FOOTYSTATS_API_KEY, ...params })}`;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      const json = res.ok ? await res.json() : null;
      if (Array.isArray(json?.data)) return json;
    } catch { /* try again */ }
    // The address holds the key, so it never goes in a message.
    if (attempt === 3) throw new Error(`FootyStats ${endpoint} did not answer`);
    await new Promise((done) => setTimeout(done, attempt * 1000));
  }
}

let season;
/** Every remaining fixture this season in our ten competitions, or null without FootyStats. */
function seasonFixtures() {
  season ??= (async () => {
    if (!process.env.FOOTYSTATS_API_KEY) return null;
    try {
      const { data: leagues } = await call('league-list', { chosen_leagues_only: 'true' });
      const lists = await Promise.all(COMPETITIONS.map(async (c) => {
        const seasons = leagues.find((l) => l.name === `${c.country} ${c.league}`)?.season ?? [];
        const latest = [...seasons].sort((a, b) => Number(a.year) - Number(b.year)).at(-1);
        if (!latest) return [];
        const out = [];
        for (let page = 1, last = 1; page <= last; page++) {
          const json = await call('league-matches', { season_id: latest.id, max_per_page: 500, page });
          out.push(...json.data);
          last = Number(json.pager?.max_page ?? 1);
        }
        return out.filter((m) => m.status === 'incomplete' && m.date_unix > 0).map((m) => ({
          id: `${String(m.match_url ?? '').replace(/#.*$/, '').replace(/\/+$/, '')}@${uk(m.date_unix).date}`,
          competition: c.id, home: m.home_name, away: m.away_name, ...uk(m.date_unix),
          points: [m.pre_match_teamA_overall_ppg, m.pre_match_teamB_overall_ppg].map(Number),
        }));
      }));
      return lists.flat();
    } catch (error) {
      console.warn(`Football week: ${error.message}, so the homepage uses the hub's matches.`);
      return null;
    }
  })();
  return season;
}

const size = (m) => {
  const c = COMPETITIONS.find((x) => x.id === m.competition);
  const [a, b] = m.points.map((p) => (p > 0 ? p : 1.2));
  // The weaker side counts most: two strong teams make a big game, a mismatch does not.
  return c.weight + (a + b) / 4 + Math.min(a, b) + [m.home, m.away].filter((t) => BIG_CLUBS.test(t)).length * 0.7;
};
const byKickOff = (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time);

/** Our tip in words: the result tip names the team. */
function tipWords(tips, m) {
  if (!tips) return null;
  const odds = (t) => (t?.odds ? Number(t.odds).toFixed(2) : null);
  const result = tips['1x2'], out = {};
  if (result) out.result = { text: result.tip === 'DRAW' ? 'Draw' : `${result.tip === 'HOME WIN' ? m.home : m.away} to win`, odds: odds(result) };
  // Each market is tipped on its own, so a 1-1 score can sit beside a win tip. Together here, only show a score that agrees.
  const [h, a] = String(tips.correct?.tip ?? '').split('-').map(Number);
  if (tips.correct && (!result || result.tip === (h > a ? 'HOME WIN' : h < a ? 'AWAY WIN' : 'DRAW'))) out.score = tips.correct.tip;
  if (tips.btts) out.btts = { text: tips.btts.tip === 'YES' ? 'Yes' : 'No', odds: odds(tips.btts) };
  return Object.keys(out).length ? out : null;
}

export async function footballWeek(today, count = 8) {
  const dates = Array.from({ length: count }, (_, i) => shiftDay(today, i));
  const [fixtures, ...feeds] = await Promise.all([seasonFixtures(), ...dates.map((d) => (hubEnabled ? get(`/v1/everytip/football/${d}`) : null))]);
  const off = /^(canceled|cancelled|suspended|postponed)$/;
  const hub = feeds.flatMap((feed) => feed?.matches ?? []).filter((m) => competition(m.country, m.league));
  const held = new Map(hub.map((m) => [m.id, m]));
  const all = (fixtures ?? hub.map((m) => ({ id: m.id, competition: competition(m.country, m.league).id, home: m.home, away: m.away, date: m.date, time: m.time, points: [0, 0] })))
    .filter((m) => m.date >= today && !off.test(held.get(m.id)?.status ?? ''))
    .map((m) => ({ ...m, tips: m.date <= shiftDay(today, TIP_DAYS) ? tipWords(held.get(m.id)?.tips, m) : null }))
    .sort(byKickOff);

  const days = dates.map((date) => {
    const games = all.filter((m) => m.date === date);
    const groups = COMPETITIONS.map((c) => ({ ...c, games: games.filter((m) => m.competition === c.id) })).filter((c) => c.games.length);
    return { date, count: games.length, groups };
  });
  const lastShown = shiftDay(today, DAYS_SHOWN - 1);
  const now = uk(Date.now() / 1000);
  const week = all.filter((m) => m.date <= lastShown);
  const big = [];
  for (const m of week.filter((g) => g.date > now.date || g.time > now.time).sort((a, b) => size(b) - size(a))) {
    if (big.length === BIG_GAMES) break;
    if (big.filter((g) => g.competition === m.competition).length < BIG_PER_COMPETITION) big.push(m);
  }
  // Competitions with no games this week: when they are back, and the biggest game that day.
  const later = COMPETITIONS.filter((c) => !week.some((m) => m.competition === c.id)).map((c) => {
    const first = all.find((m) => m.competition === c.id);
    const game = first && all.filter((m) => m.competition === c.id && m.date === first.date).sort((a, b) => size(b) - size(a))[0];
    return { ...c, date: first?.date ?? null, game: game ?? null };
  }).sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'));
  return { days, big: big.sort(byKickOff), later: fixtures ? later : [], counts: Object.fromEntries(COMPETITIONS.map((c) => [c.id, week.filter((m) => m.competition === c.id).length])) };
}
