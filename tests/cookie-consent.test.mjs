import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/components/launch/CookieConsent.astro', import.meta.url), 'utf8');
const [head, bannerScript] = [...source.matchAll(/<script is:inline[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1]);

// Runs both inline scripts as a page load would, with what the visitor chose before.
function visit(stored = {}) {
  const store = new Map(Object.entries(stored));
  const loaded = [];
  const banner = { hidden: true };
  let click;
  const context = {
    gtmId: 'GTM', clarityId: 'CLARITY', location: { reload() { context.reloaded = true; } },
    localStorage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
    document: { head: { appendChild: (node) => loaded.push(node.src.includes('clarity') ? 'clarity' : 'gtm') }, createElement: () => ({}),
      querySelector: () => banner, addEventListener: (type, handler) => { click = handler; } },
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(head, context);
  vm.runInContext(bannerScript, context);
  const choose = (value) => click({ target: { closest: (selector) => selector === '[data-cookie-choice]' ? { getAttribute: () => value } : null } });
  return { loaded, banner, store, choose, context };
}

test('nothing loads before a choice or after Reject', () => {
  const page = visit();
  assert.equal(page.banner.hidden, false);
  page.choose('denied');
  assert.deepEqual(page.loaded, []);
  const next = visit(Object.fromEntries(page.store));
  assert.deepEqual([next.loaded, next.banner.hidden], [[], true]);
});
test('Accept loads Analytics and Clarity, now and on the next page', () => {
  const page = visit();
  page.choose('granted');
  assert.deepEqual(page.loaded, ['gtm', 'clarity']);
  const next = visit(Object.fromEntries(page.store));
  assert.deepEqual([next.loaded, next.banner.hidden], [['gtm', 'clarity'], true]);
});
test('someone who accepted before Clarity keeps Analytics and is asked again', () => {
  const page = visit({ 'everytip-consent': 'granted' });
  assert.deepEqual([page.loaded, page.banner.hidden], [['gtm'], false]);
});
test('someone who rejected before Clarity is not asked again', () => {
  const page = visit({ 'everytip-consent': 'denied' });
  assert.deepEqual([page.loaded, page.banner.hidden], [[], true]);
});
test('changing to Reject clears Clarity and reloads', () => {
  const page = visit({ 'everytip-consent': 'granted', 'everytip-consent-clarity': 'granted' });
  page.choose('denied');
  assert.ok(page.context.clarity.q.some((args) => args[0] === 'consent' && args[1] === false));
  assert.equal(page.context.reloaded, true);
});
