import wordpressRedirects from '../../data/wordpress-redirects.json' with { type: 'json' };

// Read-only live HEAD verification on 2026-10-03 (first two) and 2026-10-04
// (the rest). Keep exact old paths; these are not Astro content routes.
export const verifiedLegacyRedirects = new Map([
  // The Redirection plugin's list (scripts/import-wordpress-redirects.mjs): WordPress no longer
  // serves public pages, so its own redirects never fire.
  ...Object.entries(wordpressRedirects.redirects),
  ['/free-betting-tips-old', '/free-betting-tips'],
  // Moved 5 Dec 2026 to target "extra places today"; same WordPress post (22466), new slug.
  ['/which-bookies-paying-5-places-each-way.html', '/extra-places-today.html'],
  // Two NetBet reviews competed; the newer partner review replaced the old one (31 Dec 2026).
  ['/netbet-sportsbook-review.html', '/netbet-review'],
  // Weak pages retired 31 Dec 2026: MansionBet closed in 2022, the Singapore odds page was out of date (the Singapore tips page is live and in the newsletter: keep it),
  // the rest were out of date. The last one is the same post with a readable address.
  ['/mansionbet-review', '/bookmaker-reviews'],
  ['/singapore-horse-racing-odds.html', '/singapore-horse-racing-tips.html'],
  ['/todays-tips-updated', '/free-betting-tips'],
  ['/pro-tipster-list', '/professional-winning-tipsters-comparison-table'],
  ['/tipster-links', '/free-betting-tips'],
  ['/60156.html', '/epl-game-week-22-2022-23-season-premier-league-tips-john-newsome.html'],
  // Retired 1 Jan 2027: PayPal casinos deleted; golf tips parked as a draft (post 4037), so remove its line
  // here and in both wrangler files if the page comes back.
  ['/casino-sites-that-accept-paypal.html', '/best-paypal-betting-sites.html'],
  ['/golf-betting-tips.html', '/free-betting-tips'],
  ['/latest-betting-offers', '/existing-customer-betting-offers'],
  ['/live-streaming-top-bookmakers', '/best-betting-sites-for-live-sports-streaming'],
  ['/william-hill-scratch-of-the-day', '/william-hill-review'],
  ['/william-hill-acca-club', '/acca-insurance/william-hill'],
  ['/bet365-tournament-challenge-win-up-to-250000-during-the-world-cup.html', '/bet365-review'],
  ['/bet365-pays-out-30m-on-sub-on-play-on-offer.html', '/bet365-review'],
  ['/bet365-world-cup-offer', '/bet365-review'],
  ['/bet365-bonus-code', '/bet365-review'],
  ['/como-depositar-y-retirar-dinero-de-bet365.html', '/bet365-review'],
  ['/how-to-deposit-on-bet365-from-india', '/bet365-review'],
  ['/new-bet365-feature-how-to-edit-a-bet-on-bet365.html', '/bet365-review'],
  ['/fafabet-bonus-code', '/bookie-free-bets-bonus-offers'],
  ['/football-world-cup-offer', '/bet365-review'],
  ['/qf-value-tips-review.html', '/free-horse-racing-tips'],
  ['/betting-gods-review.html', '/free-horse-racing-tips'],
  ['/professional-sports-betting-tipsters', '/free-horse-racing-tips'],
  ['/professional-tipster-views-tips', '/free-horse-racing-tips'],
  ['/winning-professional-tipsters', '/free-horse-racing-tips'],
  ['/courses-hippiques-pronostics-gratuits.html', '/france-horse-racing-tips.html'],
]);
