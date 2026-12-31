import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { secureRedirect, withSecurityHeaders } from '../src/worker/production.mjs';
import { proxyWordPress } from '../src/worker/wordpress-origin.mjs';

const env = { WORDPRESS_ORIGIN: 'https://origin.everytip.co.uk', WORDPRESS_CANONICAL_ORIGIN: 'https://www.everytip.co.uk', ORIGIN_PRESERVE_HOST: 'true',
  ASSETS: { fetch: async () => new Response('<p>ok</p>', { headers: { 'content-type': 'text/html' } }) } };
const req = (url, init) => new Request(url, init);

test('http goes to https once, keeping the path and query', async () => {
  const response = await worker.fetch(req('http://www.everytip.co.uk/bet365-review?utm=a'), env);
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), 'https://www.everytip.co.uk/bet365-review?utm=a');
  assert.equal(secureRedirect(req('http://www.everytip.co.uk/wp-json/x', { method: 'POST' }), env).status, 308);
  for (const url of ['https://www.everytip.co.uk/', 'http://www.everytip.co.uk/.well-known/acme-challenge/x', 'http://localhost:8787/']) assert.equal(secureRedirect(req(url), env), null);
});

test('pages carry the security headers and redirects keep their location', async () => {
  const page = await worker.fetch(req('https://www.everytip.co.uk/'), env);
  assert.equal(page.status, 200); assert.equal(await page.text(), '<p>ok</p>');
  for (const name of ['strict-transport-security', 'x-content-type-options', 'referrer-policy', 'permissions-policy', 'content-security-policy']) assert.ok(page.headers.get(name), name);
  const go = await worker.fetch(req('https://www.everytip.co.uk/go/betfred'), env);
  assert.equal(go.status, 302); assert.ok(go.headers.get('location'));
});

test('WordPress admin keeps its own content rules', () => {
  const response = withSecurityHeaders(new Response('x'), new URL('https://www.everytip.co.uk/wp-admin/'));
  assert.equal(response.headers.get('content-security-policy'), null);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
});

test('uploaded images can be cached, WordPress responses cannot', async () => {
  const cache = async (path, status = 200) => (await proxyWordPress(req(`https://www.everytip.co.uk${path}`), env, async () => new Response('x', { status }))).headers.get('cache-control');
  assert.equal(await cache('/wp-content/uploads/2025/10/a.png'), 'public, max-age=604800');
  for (const path of ['/wp-admin/a.png', '/wp-content/uploads/private.pdf', '/wp-json/wp/v2/posts']) assert.equal(await cache(path), 'private, no-store');
  assert.equal(await cache('/wp-content/uploads/a.png', 404), 'private, no-store');
});

test('hashed build files are cached for a year, pages are not', () => {
  const cache = (path) => withSecurityHeaders(new Response('x', { headers: { 'cache-control': 'public, max-age=0' } }), new URL(path, 'https://www.everytip.co.uk')).headers.get('cache-control');
  assert.match(cache('/_astro/a.abc.css'), /immutable/); assert.match(cache('/_img/a-1.webp'), /immutable/); assert.equal(cache('/news'), 'public, max-age=0');
});
