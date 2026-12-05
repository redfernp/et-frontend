// Helpers for the existing-customer offers hub and the extra places page.
// Both pages are built from WordPress content: Offer News posts (category 92) for the hub,
// and the daily generated block in the extra places post for the race board.
import offerData from '../data/offers.json';
import { plainTitle as plain } from './launch-templates.mjs';

// Partner brands, keyed by the start of their /go/ slug (betfred-builder-bonus -> betfred).
const brands = new Map();
for (const offer of offerData.offers) {
  if (!offer.active) continue;
  const key = offer.partner.replace(/-.*$/, '');
  if (!brands.has(key)) brands.set(key, { key, name: offer.bookmaker.replace(/ Sports$/, ''), logo: offer.logo, color: offer.brandColor, link: `/go/${key}` });
}
export const partnerBrands = brands;

export function brandForSlug(slug = '') {
  const s = slug.toLowerCase();
  for (const [key, brand] of brands) if (s === key || s.startsWith(`${key}-`) || s.startsWith(key)) return brand;
  return null;
}

// First partner named by a /go/ link in the post.
export function brandFromHtml(html = '') {
  for (const m of html.matchAll(/\/go\/([a-z0-9-]+)/gi)) { const b = brandForSlug(m[1]); if (b) return b; }
  return null;
}

const typeRules = [
  ['Extra places', /extra place|places each[- ]way|\b[4-9] places\b/i],
  ['Refund', /refund|money back|stake back|moneyback/i],
  ['Bet Builder', /bet builder|builder bonus/i],
  ['Acca', /\bacca|accumulator/i],
  ['Price boost', /boost|enhanced odds|super price/i],
  ['Free to play', /free[- ]to[- ]play|predictor|prediction game/i],
  ['Bonus', /bonus|lucky 15|lucky 31|lucky 63|odds multiplied|multiply/i],
  ['Free bet', /free bet/i],
];
export function offerType(text) {
  for (const [label, re] of typeRules) if (re.test(text)) return label;
  return 'Offer';
}

const racing = /racing|race|horse|greyhound|cheltenham|aintree|ascot|lucky 15|lucky 31|extra place|each[- ]way|nap\b|festival|chase|hurdle|placepot/i;
const football = /football|premier league|champions league|europa|bet builder|\bv\b|fa cup|efl|championship|goal|world cup|euro 20/i;
export function sportOf(text) {
  const r = racing.test(text), f = football.test(text);
  if (r && !f) return 'racing';
  if (f && !r) return 'football';
  if (r && f) return /bet builder|premier league/i.test(text) ? 'football' : 'racing';
  return 'other';
}

// Bullet points under the post's "Key terms" heading, printed in full on the card.
export function keyTerms(html = '') {
  const m = html.match(/<h2[^>]*>\s*Key terms\s*<\/h2>\s*<ul>([\s\S]*?)<\/ul>/i);
  if (!m) return [];
  return [...m[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x) => plain(x[1])).filter(Boolean);
}

export function firstParagraph(html = '', max = 230) {
  const m = html.match(/<p>([\s\S]*?)<\/p>/);
  const text = m ? plain(m[1]) : '';
  return text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}…` : text;
}

// Offer News posts from the last `days` days, newest first, ready for the hub cards.
export function hubOffers(records, { days = 14, now = new Date() } = {}) {
  const uris = new Set(records.filter((r) => r.kind === 'archive' && /\/offer-news$/.test(r.archiveBase ?? r.uri)).flatMap((r) => r.posts.map((p) => p.uri)));
  const cutoff = new Date(now.getTime() - days * 86400000).toISOString().slice(0, 10);
  return records
    .filter((r) => r.kind === 'posts' && uris.has(r.uri) && r.date.slice(0, 10) >= cutoff)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((r) => {
      const content = r.content ?? '';
      const title = plain(r.title);
      const text = `${title} ${plain(content).slice(0, 600)}`;
      return { uri: r.uri, title, date: r.date, brand: brandFromHtml(content), type: offerType(title) !== 'Offer' ? offerType(title) : offerType(text),
        sport: sportOf(text), summary: firstParagraph(content), terms: keyTerms(content) };
    });
}

// The daily race list between the automation's marker comments in the extra places post.
export function parseExtraPlaces(html = '') {
  const start = html.indexOf('PASTE HTML FROM BELOW');
  const end = html.indexOf('PASTE HTML ABOVE');
  const block = start > -1 && end > start ? html.slice(start, end) : '';
  const races = [];
  for (const m of block.matchAll(/<h3>\s*(\d{1,2}:\d{2})\s+([^<]+?)\s*<\/h3>\s*<ul>([\s\S]*?)<\/ul>/g)) {
    const offers = [];
    for (const li of m[3].matchAll(/href="[^"]*\/go\/([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      const text = plain(li[2]);
      const t = text.match(/(\d+)\s+Places?\s+with\s+(1\/\d)/i);
      const brand = brandForSlug(li[1]);
      if (t && brand) offers.push({ brand, slug: li[1], places: Number(t[1]), terms: t[2] });
    }
    if (offers.length) races.push({ time: m[1], course: plain(m[2]), offers: offers.sort((a, b) => b.places - a.places) });
  }
  return races.sort((a, b) => a.time.localeCompare(b.time));
}

// WordPress copy around the generated block: intro before it, guide after it.
export function extraPlacesCopy(html = '') {
  const start = html.search(/<h2[^>]*>[^<]*(Enhanced|Extra) Place Races on all/i);
  const end = html.indexOf('PASTE HTML ABOVE');
  // Skip the end marker comment and the <p> WordPress may wrap it in.
  const after = end > -1 ? html.slice(html.indexOf('-->', end) + 3).replace(/^\s*<\/p>/, '') : '';
  return { intro: start > -1 ? html.slice(0, start) : '', guide: after };
}
