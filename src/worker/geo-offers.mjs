// Bookmaker offers on EveryTip are for UK-licensed bookmakers. On pages whose visitors are mostly
// abroad (for example Indian racing tips), the offer blocks are only shown to visitors from the UK,
// Ireland, the Isle of Man and the Channel Islands. Everyone else gets the page without them.
export const ukOnlyOfferPages = new Set([
  '/indian-horse-racing-tips.html',
]);

const offerCountries = new Set(['GB', 'IE', 'IM', 'JE', 'GG']);

// Offer blocks the template prints, plus anything in WordPress content wrapped in data-geo="uk-ie".
export const offerSelectors = ['.home-ladder', '[data-template-offers]', '.featured-offers', '[data-geo="uk-ie"]'];

// An unknown country (local tests, previews) keeps the offers.
export function hideOffersFor(pathname, country) {
  return ukOnlyOfferPages.has(pathname) && Boolean(country) && !offerCountries.has(String(country).toUpperCase());
}

export function withoutOffers(response) {
  if (!(response.headers.get('content-type') ?? '').includes('text/html')) return response;
  let rewriter = new HTMLRewriter();
  for (const selector of offerSelectors) rewriter = rewriter.on(selector, { element(element) { element.remove(); } });
  const out = rewriter.transform(response);
  const headers = new Headers(out.headers);
  headers.set('cache-control', 'private, max-age=300');
  return new Response(out.body, { status: out.status, statusText: out.statusText, headers });
}
