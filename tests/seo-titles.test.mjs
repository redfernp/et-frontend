import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { applySeoTitles, shortTitle } from '../src/lib/seo-titles.mjs';

test('weekly columns get a short title, old and new', () => {
  assert.equal(shortTitle('EPL Game Week 20 – 2026/27 Season Premier League Tips – John Newsome - Every Tip'), 'EPL Week 20 Predictions 2026/27 | John Newsome Tips');
  assert.equal(shortTitle('EPL Game Week 22&#8211; 2022/23 Season Premier League Tips &#8211; John Newsome - Every Tip'), 'EPL Week 22 Predictions 2022/23 | John Newsome Tips');
  const longest = shortTitle('Saturday’s Horse Racing Preview &amp; Tips- 12th September 2026 – Seymour Biz - Every Tip');
  assert.equal(longest, 'Saturday Horse Racing Tips 12th September 2026 | Seymour Biz'); assert.ok(longest.length <= 60);
});

test('the site name is dropped only when the title is too long', () => {
  assert.equal(shortTitle('Betfred Pick Your Punt Explained (Bet Builder Guide) - Every Tip'), 'Betfred Pick Your Punt Explained (Bet Builder Guide)');
  assert.equal(shortTitle('Editorial Policy - Every Tip'), 'Editorial Policy - Every Tip');
  assert.equal(shortTitle('Football World Championship 2026 – Quarter-Finals Preview &amp; Tips - Every Tip'), 'Football World Championship 2026 – Quarter-Finals Tips');
  const long = 'A long title written by hand that does not end with the name of the site at all';
  assert.equal(shortTitle(long), long); assert.equal(shortTitle(''), '');
});

test('later list pages have their own title and description, and a second run changes nothing', () => {
  const records = [{ uri: '/blog', kind: 'archive', page: 1, pageCount: 3, archiveBase: '/blog', seo: { title: 'Reviews - Every Tip', metaDesc: 'All posts.' } },
    { uri: '/blog/page/2', kind: 'archive', page: 2, pageCount: 3, archiveBase: '/blog', seo: { title: 'Reviews - Page 2 of 10 - Every Tip', metaDesc: '' } }];
  applySeoTitles(records);
  assert.deepEqual(records[1].seo, { title: 'Reviews | Page 2', metaDesc: 'All posts. Page 2 of 3.' });
  const once = structuredClone(records); applySeoTitles(records); assert.deepEqual(records, once);
});

test('the blog list gets a description when it has none', () => {
  const records = [1, 2].map((page) => ({ uri: page > 1 ? '/blog/page/2' : '/blog', kind: 'archive', page, pageCount: 2, archiveBase: '/blog', seo: { title: 'Reviews', metaDesc: '' } }));
  applySeoTitles(records);
  assert.match(records[0].seo.metaDesc, /^Browse every EveryTip post/); assert.match(records[1].seo.metaDesc, /Page 2 of 2\.$/);
});

test('every racecourse title fits', () => {
  const folder = new URL('../src/data/racecourse-guides/', import.meta.url);
  for (const file of readdirSync(folder)) { const { seoTitle } = JSON.parse(readFileSync(new URL(file, folder))); assert.ok(seoTitle.length <= 60, seoTitle); }
});
