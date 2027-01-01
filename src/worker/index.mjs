import { verifiedLegacyRedirects } from '../lib/legacy-redirects.mjs';
import affiliateInventory from '../../data/affiliate-redirects.json' with { type: 'json' };
import { workerArchiveRedirects } from '../lib/archive-redirects.mjs';
import observedArchiveRedirects from '../../outputs/archive-redirects.json' with { type: 'json' };

const archiveRedirects = workerArchiveRedirects(observedArchiveRedirects);

// Affiliate click counter for the weekly offer ladder (scripts/rerank-offers.mjs reads it back).
// One Analytics Engine data point per human click: the /go/ slug, where on the page it was
// (?pl=top|more from the Top offers ladder), the page it came from and the country. No cookies or
// visitor identifiers are stored. Named bots and HEAD requests are not logged at all. Everything
// else is logged with a kind (blob5) from clickKind below; only 'reader' clicks move the ladder.
const botAgent = /bot|crawl|spider|slurp|preview|monitor|curl|wget|python|java\/|headless|lighthouse|facebookexternalhit|embedly|whatsapp|telegram|skype/i;
// Server networks, not home or mobile broadband. Akamai, Cloudflare and Fastly are left out on purpose:
// iPhone readers using iCloud Private Relay arrive through them.
const hostingNetwork = /amazon|\baws\b|google cloud|google-cloud|google llc|microsoft|azure|digitalocean|ovh|hetzner|linode|vultr|choopa|contabo|leaseweb|scaleway|oracle|alibaba|tencent|huawei cloud|m247|datacamp|hosting|data ?cent(er|re)|\bservers?\b/i;

// Who followed a /go/ link: 'reader', 'unsure' or 'robot'. Crawlers now send ordinary browser names,
// so this looks at the headers a real browser adds when someone taps a link: it is opening a page
// (navigate + document), and Chrome, Edge, Samsung and Firefox add Sec-Fetch-User: ?1 for a tap.
// Safari never sends that last one (WebKit bug 247697), nor does any iPhone browser, so it is not
// expected there. 'unsure' is a page opened with no tap reported and no referring site, which is
// how some email apps open links: reported, but never used for the ranking.
export function clickKind(request) {
  const get = name => request.headers.get(name) ?? '';
  if (get('sec-fetch-mode') !== 'navigate' || get('sec-fetch-dest') !== 'document') return 'robot';
  if (/prefetch|prerender/i.test(get('sec-purpose') + get('purpose'))) return 'robot';
  if (hostingNetwork.test(request.cf?.asOrganization ?? '')) return 'robot';
  const agent = get('user-agent');
  const webkit = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && /Safari\//.test(agent) && !/Chrome|Chromium|Edg|Firefox/.test(agent));
  if (webkit || get('sec-fetch-user') === '?1') return 'reader';
  return get('sec-fetch-site') === 'none' ? 'unsure' : 'robot';
}

export function recordClick(request, env, url) {
  if (!env?.CLICKS || request.method !== 'GET') return;
  const agent = request.headers.get('user-agent') ?? '';
  if (!agent || botAgent.test(agent)) return;
  let from = '';
  try {
    const referer = new URL(request.headers.get('referer') ?? '');
    from = referer.host === url.host ? referer.pathname : `ext:${referer.host}`;
  } catch {}
  const slug = url.pathname.slice('/go/'.length).replace(/\/$/, '').toLowerCase();
  const placement = (url.searchParams.get('pl') ?? '').replace(/[^a-z0-9-]/gi, '').slice(0, 20);
  try {
    env.CLICKS.writeDataPoint({ indexes: [slug], blobs: [slug, placement, from.slice(0, 200), request.cf?.country ?? '', clickKind(request)], doubles: [1] });
  } catch {}
}

// Static assets are tried first by Cloudflare except for /index.html aliases
// and verified redirects, which Wrangler routes here first.
// Legacy extensionless WordPress pages are internally resolved without redirect.

export default {
  async fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405 });
    }

    const url = new URL(request.url);
    const path = url.pathname;
    if (path.startsWith('/go/')) {
      const redirect = affiliateInventory.redirects[path + url.search] || affiliateInventory.redirects[path];
      if (redirect) recordClick(request, env, url);
      // Unknown slugs go to the homepage, as WordPress's /go/index.php does with its default.
      return redirect ? Response.redirect(redirect.location, redirect.status) : Response.redirect(new URL('/', url), 302);
    }
    if (verifiedLegacyRedirects.has(path)) {
      // Keep the query string so newsletter UTM tags survive the redirect.
      const target = new URL(verifiedLegacyRedirects.get(path), url);
      if (!target.search) target.search = url.search;
      return Response.redirect(target, 301);
    }
    if (archiveRedirects[path]) {
      const redirect = archiveRedirects[path];
      return Response.redirect(new URL(redirect.location, url), redirect.status);
    }
    if (path.includes('\\') || path.includes('//') || /\.[^/]+\/?$/.test(path)) {
      return new Response('Not Found', { status: 404 });
    }
    // Existing public WordPress pages are extensionless without a trailing slash.
    // Pilot routes keep their slash so current design-preview links still work.
    if (path !== '/' && path.endsWith('/') && !path.startsWith('/pilot/')) {
      return new Response('Not Found', { status: 404 });
    }

    const assetPath = path === '/' ? '/index.html' : `${path.replace(/\/$/, '')}/index.html`;
    const assetUrl = new URL(assetPath, url);
    const response = await env.ASSETS.fetch(new Request(assetUrl, request));
    if (!response.ok && response.status !== 304) return new Response('Not Found', { status: 404 });
    return response;
  },
};
