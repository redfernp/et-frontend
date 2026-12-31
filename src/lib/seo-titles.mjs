// Page titles that fit in a Google result (about 60 characters). Yoast adds " - Every Tip" to every
// title and the weekly columns have long names, so this applies the same rules to old and new posts.
// A title written by hand in Yoast is only touched if it is too long and ends with the site name.
const limit = 60;
const blogDescription = 'Browse every EveryTip post in one place: free betting tips, previews, bookmaker reviews and betting guides, newest first.';
const decode = (value) => value.replace(/&#8211;|&ndash;/g, '–').replace(/&#8217;|&#0?39;|&rsquo;/g, '’').replace(/&amp;/g, '&');
const length = (value) => decode(value).length;

export function shortTitle(title) {
  if (!title || length(title) <= limit) return title;
  const plain = decode(title);
  const week = plain.match(/^EPL Game Week (\d+)\s*[–-]\s*(\d{4}\/\d{2}) Season Premier League Tips/);
  if (week) return `EPL Week ${week[1]} Predictions ${week[2]} | John Newsome Tips`;
  const saturday = plain.match(/^Saturday[’']s Horse Racing Preview (?:&|and) Tips\s*[–-]?\s*(\d{1,2}(?:st|nd|rd|th) \w+ \d{4})/);
  if (saturday) return `Saturday Horse Racing Tips ${saturday[1]} | Seymour Biz`;
  const bare = title.replace(/\s*(?:[-|–]|&#8211;)\s*Every ?Tip(?:\.co\.uk)?\s*$/i, '');
  if (length(bare) <= limit || !/^Football World Championship/.test(bare)) return bare;
  return bare.replace(/ Preview (?:&amp;|&) Tips$/, ' Tips');
}

// Later pages of a list say which page they are, in the title and the description, so no two match.
export function applySeoTitles(records) {
  const byUri = new Map(records.map((record) => [record.uri, record]));
  for (const record of records) if (record.seo?.title) record.seo = { ...record.seo, title: shortTitle(record.seo.title) };
  // The posts page takes its details from the rendered page, so a description set in Yoast never arrives.
  const blog = byUri.get('/blog');
  if (blog?.kind === 'archive' && blog.seo && !blog.seo.metaDesc) blog.seo.metaDesc = blogDescription;
  for (const record of records) {
    if (record.kind !== 'archive' || !(record.page > 1) || !record.seo) continue;
    const first = byUri.get(record.archiveBase)?.seo;
    const base = (first?.title ?? record.seo.title ?? '').replace(/\s*(?:[-|–]|&#8211;)\s*Every ?Tip(?:\.co\.uk)?\s*$/i, '').replace(/\s*[-|–]?\s*Page \d+(?: of \d+)?/i, '');
    record.seo = { ...record.seo, title: `${base} | Page ${record.page}` };
    if (first?.metaDesc) record.seo.metaDesc = `${first.metaDesc} Page ${record.page} of ${record.pageCount}.`;
  }
  return records;
}
