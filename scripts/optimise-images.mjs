// Last build step: every page image gets a width and height (so the page does not jump while it
// loads), and heavy WordPress uploads are served as smaller WebP copies from /_img/. The original
// files in WordPress are never changed. Known results are kept in data/image-manifest.json and
// public/_img/; a new image is measured during the build. Run with --save after a local build to
// keep them. A failed download only leaves that one image as it was.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const site = 'https://www.everytip.co.uk';
const heavy = 100_000;
const maxWidth = 1200;
const tag = /<(script|style|template|textarea)\b[\s\S]*?<\/\1>|<img\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi;
const attribute = (html, name) => html.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'))?.slice(1).find((v) => v !== undefined);
const decode = (value) => value.replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code))).replaceAll('&amp;', '&');

export function imageKey(html) {
  const src = attribute(html, 'src');
  if (!src || /^(?:data|blob):/i.test(src)) return null;
  try {
    const url = new URL(decode(src), site);
    if (url.hostname === 'everytip.co.uk') url.hostname = 'www.everytip.co.uk';
    return url.origin === site && !url.pathname.startsWith('/_img/') && /\.(?:jpe?g|png|webp|gif|svg|avif)$/i.test(url.pathname) ? url.pathname : null;
  } catch { return null; }
}

export function rewriteImage(html, entry) {
  if (!entry?.width || !entry?.height) return html;
  let out = html;
  if (entry.file) {
    out = out.replace(/\s(?:srcset|sizes)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
      .replace(/(\ssrc\s*=\s*)(?:"[^"]*"|'[^']*')/i, (_, start) => `${start}"/_img/${entry.file}"`);
  }
  const width = attribute(out, 'width'), height = attribute(out, 'height');
  if (width && height) return out;
  // Keep a size the editor chose, and work out the missing side from the real proportions.
  const number = (value) => (/^\d+$/.test(value ?? '') ? Number(value) : null);
  const w = number(width) ?? (number(height) ? Math.round(number(height) * entry.width / entry.height) : entry.width);
  const h = number(height) ?? Math.round(w * entry.height / entry.width);
  out = out.replace(/\s(?:width|height)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
  return out.replace(/^<img/i, `<img width="${w}" height="${h}" data-sized`);
}

export function rewriteHtml(html, manifest) {
  return html.replace(tag, (match, container) => (container ? match : rewriteImage(match, manifest[imageKey(match)])));
}

async function measure(sharp, path, dist) {
  let bytes;
  if (path.startsWith('/wp-content/')) {
    const response = await fetch(site + path, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    bytes = Buffer.from(await response.arrayBuffer());
  } else bytes = await readFile(join(dist, decodeURIComponent(path)));
  const meta = await sharp(bytes).metadata();
  const turned = (meta.orientation ?? 1) >= 5;
  const entry = { width: turned ? meta.height : meta.width, height: turned ? meta.width : meta.height };
  if (!path.startsWith('/wp-content/') || bytes.length <= heavy || !['jpeg', 'png', 'webp'].includes(meta.format) || (meta.pages ?? 1) > 1) return { entry };
  const small = await sharp(bytes).rotate().resize({ width: maxWidth, withoutEnlargement: true }).webp({ quality: 82, effort: 5 }).toBuffer();
  if (small.length > bytes.length * 0.8) return { entry };
  const name = path.split('/').pop().replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  entry.file = `${name}-${createHash('sha256').update(small).digest('hex').slice(0, 10)}.webp`;
  return { entry, small, saved: bytes.length - small.length };
}

export async function optimise({ dist = 'dist', save = false } = {}) {
  const manifestPath = 'data/image-manifest.json';
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8').catch(() => '{}'));
  const pages = (await readdir(dist, { recursive: true, withFileTypes: true })).filter((f) => f.isFile() && f.name.endsWith('.html')).map((f) => join(f.parentPath, f.name));
  const html = new Map();
  const unknown = new Set();
  for (const page of pages) {
    const source = await readFile(page, 'utf8');
    html.set(page, source);
    source.replace(tag, (match, container) => {
      const key = container ? null : imageKey(match);
      if (key && !manifest[key]) unknown.add(key);
      return match;
    });
  }
  const queue = [...unknown];
  let failed = 0, saved = 0;
  if (queue.length) {
    const { default: sharp } = await import('sharp');
    const folders = [join(dist, '_img'), ...(save ? ['public/_img'] : [])];
    for (const folder of folders) await mkdir(folder, { recursive: true });
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (queue.length) {
        const path = queue.pop();
        try {
          const result = await measure(sharp, path, dist);
          if (result.small) { for (const folder of folders) await writeFile(join(folder, result.entry.file), result.small); saved += result.saved; }
          manifest[path] = result.entry;
        } catch (error) { failed++; console.warn(`Image left unchanged: ${path} (${error.message})`); }
      }
    }));
  }
  let changed = 0;
  for (const [page, source] of html) {
    const next = rewriteHtml(source, manifest);
    if (next !== source) { await writeFile(page, next); changed++; }
  }
  if (save) await writeFile(manifestPath, `${JSON.stringify(Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b))), null, 1)}\n`);
  console.log(`Images: ${pages.length} pages read, ${changed} updated, ${unknown.size} new images measured, ${failed} left unchanged, ${Math.round(saved / 1000)} KB saved on new images.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await optimise({ save: process.argv.includes('--save') });
