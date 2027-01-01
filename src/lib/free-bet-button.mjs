// "Back today's tips with a free bet": the button above the tips on UK tip pages that show no offer
// box there. Same markup as the one written into the Dark Horses page in WordPress, so it shares the
// ".et-cta" styles in styles/launch.css. It is added here so the daily tip updates can't remove it.
// The ET Top Rated page has its own template and prints freeBetButtonHtml itself.
// It links to our own free bets page, never straight to a bookmaker, so no offer terms are needed.

// A page's tips start at its first heading, unless it needs its own pattern.
export const freeBetButtonPages = {
  '/templegates-tips.html': null,
  '/nap-of-the-day.html': null,
  '/lucky-15-tips.html': null,
  '/horse-racing-treble-tips.html': null,
  '/kevin-blake-horse-racing-tips-for-today.html': null,
  '/jason-weaver-horse-racing-tips.html': null,
  '/mick-fitzgeralds-horse-racing-tips.html': null,
  '/ruby-walsh-horse-racing-tips.html': null,
  '/matt-chapmans-horse-racing-tips.html': null,
  '/fran-berry-horse-racing-tips.html': null,
  '/tote-scoop6-tips.html': null,
  '/alan-shearer-football-tips.html': null,
  '/peter-crouch-football-tips.html': null,
  '/english-premier-league-betting-tips.html': /<p[^>]*>(?:\s|<[^>]+>)*Over 1\.5 Goals|<section|<h2/i,
};

export const freeBetButtonHtml = '<p class="et-cta"><strong><a href="/bookie-free-bets-bonus-offers">Back today’s tips with a free bet</a></strong></p>';

// Skips a page whose WordPress text already has the button or an offer box above the tips.
export function withFreeBetButton(uri, body) {
  if (!Object.hasOwn(freeBetButtonPages, uri) || !body) return body;
  const at = body.search(freeBetButtonPages[uri] ?? /<h2/i);
  if (at < 0 || /class="[^"]*\b(?:et-cta|home-ladder|template-offers)\b/.test(body.slice(0, at))) return body;
  return `${body.slice(0, at)}${freeBetButtonHtml}${body.slice(at)}`;
}
