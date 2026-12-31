import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { imageKey, rewriteHtml, rewriteImage } from '../scripts/optimise-images.mjs';

const entry = { width: 1600, height: 800, file: 'chart-abc.webp' };

test('only this site’s own images are keyed', () => {
  assert.equal(imageKey('<img src="https://www.everytip.co.uk/wp-content/uploads/a.png">'), '/wp-content/uploads/a.png');
  assert.equal(imageKey('<img src="/partner-logos/pricedup.svg" alt="">'), '/partner-logos/pricedup.svg');
  assert.equal(imageKey('<img src="https://www.everytip.co.uk/wp-content/uploads/a-&#xd7;-b.jpg">'), '/wp-content/uploads/a-%C3%97-b.jpg');
  for (const src of ['https://cdn.tipstrr.com/a.png', 'data:image/png;base64,AA', '/_img/a-1.webp']) assert.equal(imageKey(`<img src="${src}">`), null);
});

test('missing sizes are added and an editor’s own size keeps its proportions', () => {
  assert.equal(rewriteImage('<img src="/a.png" alt="A">', { width: 300, height: 100 }), '<img width="300" height="100" data-sized src="/a.png" alt="A">');
  assert.match(rewriteImage('<img width="150" src="/a.png">', { width: 300, height: 100 }), /width="150" height="50"/);
  assert.equal(rewriteImage('<img src="/a.png" width="9" height="9">', { width: 300, height: 100 }), '<img src="/a.png" width="9" height="9">');
});

test('heavy images point at the smaller copy and lose the old srcset', () => {
  const out = rewriteImage('<img src="/a.png" srcset="/a-300.png 300w" sizes="100vw" width="800" height="400" alt="Chart">', entry);
  assert.equal(out, '<img src="/_img/chart-abc.webp" width="800" height="400" alt="Chart">');
});

test('scripts are untouched, unknown images are untouched, and a second run changes nothing', () => {
  const html = '<script>"<img src=\\"/a.png\\">"</script><img src="/b.png"><img src="/a.png">';
  const once = rewriteHtml(html, { '/a.png': entry });
  assert.ok(once.startsWith('<script>"<img src=\\"/a.png\\">"</script><img src="/b.png"><img width="1600"'));
  assert.equal(rewriteHtml(once, { '/a.png': entry }), once);
});

test('every smaller copy named in the manifest is in the repository', () => {
  const manifest = JSON.parse(readFileSync(new URL('../data/image-manifest.json', import.meta.url)));
  const files = Object.values(manifest).filter((item) => item.file);
  assert.ok(files.length > 50);
  for (const item of files) assert.ok(existsSync(new URL(`../public/_img/${item.file}`, import.meta.url)), item.file);
});
