// Names each click on "Back today's tips with a free bet", so it can be filtered in Clarity.
// Does nothing in Clarity for readers who have not accepted cookies.
export function trackFreeBetButtons() {
  for (const link of document.querySelectorAll('.et-cta a[href*="/bookie-free-bets-bonus-offers"]')) link.addEventListener('click', () => {
    const page = /** @type {any} */ (window);
    page.clarity?.('event', 'free_bet_button');
    page.dataLayer?.push({ event: 'free_bet_button', page_path: location.pathname });
  });
}
