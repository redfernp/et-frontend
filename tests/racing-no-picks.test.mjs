import test from 'node:test';
import assert from 'node:assert/strict';

const today = '2026-12-30';
const priced = { tips: [{ forecast: 7.5 }, { forecast: 2 }, { forecast: null }] };
const early = { tips: [{ forecast: null }, { forecast: null }] };
let top = priced;
globalThis.fetch = async (url) => {
  const body = String(url).includes('/top-rated/') ? top : { picks: [], record: { selections: 0 } };
  return { ok: true, status: 200, json: async () => body };
};
const hub = await import('../src/lib/tissue-hub.mjs');
const feed = { picks: [], record: { selections: 0 } };

test('the evening-before sheet, no races and a hub failure do not count as in', () => {
  assert.equal(hub.daySheetIn(priced), true);
  assert.equal(hub.daySheetIn(early), false);
  assert.equal(hub.daySheetIn({ tips: [] }), false);
  assert.equal(hub.daySheetIn(null), false);
});
test('Dark Horses: none today is different from not out yet', () => {
  assert.match(hub.darkHorsesHtml(feed, today, true), /No Dark Horses today, Wednesday,? 30 December 2026/);
  assert.match(hub.darkHorsesHtml(feed, today, false), /not out yet/);
  const pick = { date: today, time: '12:15', course: 'Limerick', horse: 'Slotty Dotty', tissue: '10/1', forecast_sp: '7/1' };
  const html = hub.darkHorsesHtml({ ...feed, picks: [pick] }, today, true);
  assert.match(html, /Slotty Dotty/);
  assert.doesNotMatch(html, /No Dark Horses/);
});
test('Treble and Lucky 15 say when there is none', async () => {
  assert.match(await hub.hubTipPage('/lucky-15-tips.html', today), /No Lucky 15 today/);
  assert.match(await hub.hubTipPage('/horse-racing-treble-tips.html', today), /No treble today/);
  top = early;
  assert.match(await hub.hubTipPage('/lucky-15-tips.html', '2026-12-31'), /Lucky 15 is not out yet/);
});
