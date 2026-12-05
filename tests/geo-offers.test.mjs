import test from 'node:test';
import assert from 'node:assert/strict';
import { hideOffersFor } from '../src/worker/geo-offers.mjs';
import inventory from '../data/affiliate-redirects.json' with { type: 'json' };

test('Indian racing tips hide bookmaker offers outside the UK and Ireland', () => {
  assert.equal(hideOffersFor('/indian-horse-racing-tips.html', 'IN'), true);
  assert.equal(hideOffersFor('/indian-horse-racing-tips.html', 'US'), true);
  for (const country of ['GB', 'IE', 'IM', 'JE', 'GG', 'gb']) assert.equal(hideOffersFor('/indian-horse-racing-tips.html', country), false, country);
});

test('other pages and unknown countries keep their offers', () => {
  assert.equal(hideOffersFor('/greyhound-tips.html', 'IN'), false);
  assert.equal(hideOffersFor('/indian-horse-racing-tips.html', ''), false);
  assert.equal(hideOffersFor('/indian-horse-racing-tips.html', undefined), false);
});

test('the Tipstrr horse racing link carries the EveryTip affiliate tag', () => {
  const redirect = inventory.redirects['/go/paid-horse-racing-tips-tipstrr'];
  assert.equal(redirect.status, 302);
  assert.equal(redirect.location, 'https://tipstrr.com/horse-racing?ref-a=everytip');
});
