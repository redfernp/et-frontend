// Section 4 launch gate: compare the build's fresh-source receipt with its assets.
import { canonicalFor } from '../src/lib/launch-templates.mjs';
import { exPartnerFor } from '../src/lib/ranked-cards.mjs';
import { launchOfferLineup } from '../src/lib/launch-offers.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { parseDocument, DomUtils } from 'htmlparser2';
import { robotsFor, authorPageSeo } from '../src/lib/launch-content.mjs';
import { verifiedLegacyRedirects } from '../src/lib/legacy-redirects.mjs';
import { workerArchiveRedirects } from '../src/lib/archive-redirects.mjs';
import { racecourseFor, filterCourseTable, racecourseGuides } from '../src/lib/racecourse-tips.mjs';
import { hubTipUris } from '../src/lib/tissue-hub.mjs';
import { footballTableCount } from '../src/lib/football-tips.mjs';
import { competitionFor, filterCompetitionTables } from '../src/lib/league-tips.mjs';
const source = JSON.parse(await readFile('outputs/launch-source.json', 'utf8'));
const origin = process.argv.find(arg=>arg.startsWith('--origin='))?.slice('--origin='.length);
const sitemap = origin ? await (await fetch(new URL('/sitemap.xml',origin))).text() : await readFile('dist/sitemap.xml', 'utf8');
const failures = [];
const tierAIds = new Set(JSON.parse(await readFile('data/builder-tiers.json', 'utf8')).records.filter(r => r.tier === 'A').map(r => r.id));
let offerPlacements = 0;
if (process.argv.includes('--fresh') && (source.mode !== 'fresh' || !source.receipts?.length || source.receipts.some(receipt => receipt.cached))) {
  failures.push({ field: 'fresh-source', error: 'Final launch check requires WPGRAPHQL_FRESH=1 and no reused disk pages.' });
}
let checked = 0;
let ninjaTables = 0;
let ninjaRows = 0;
let matchingSourceRedirects = 0;
let stagingQueue=Promise.resolve();
function elements(node, name) {
  return [...(node.name === name ? [node] : []), ...(node.children ?? []).flatMap(child => elements(child, name))];
}
function text(node) { return node?.type === 'text' ? node.data : (node?.children ?? []).map(text).join(''); }
async function inspect(record) {
  const asset = record.uri === '/' ? 'dist/index.html' : `dist${record.uri}${record.uri.endsWith('.html') ? '' : '/index.html'}`;
  let html;
  try {
    if(origin){
      const response=await fetch(new URL(record.uri,origin),{redirect:'manual',signal:AbortSignal.timeout(30000)});
      if(response.status!==200){
        const location=response.headers.get('location');
        await response.body?.cancel();
        if(response.status===301 && verifiedLegacyRedirects.has(record.uri)){
          const check=stagingQueue.then(async()=>{
            const staging=await fetch(new URL(record.uri,source.endpoint),{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(30000)});
            const expected=staging.headers.get('location');
            return staging.status===301 && expected && new URL(expected,source.endpoint).pathname===new URL(location,origin).pathname;
          });
          stagingQueue=check.catch(()=>{});
          if(await check){matchingSourceRedirects++;return;}
        }
        failures.push({path:record.uri,field:'http-status',expected:200,actual:response.status,location});return;
      }
      html=await response.text();
    }else html = await readFile(asset, 'utf8');
  } catch(error) { failures.push({ path: record.uri, field: 'asset', error: origin?error.message:'missing' }); return; }
  checked++;
  if (html.includes('data-everytip-offer-slot')) failures.push({ path: record.uri, field: 'unresolved-offer-slot' });
  const doc = parseDocument(html);
  // The Top 3 block the template adds to posts is not article content; leave it out of the comparison.
  for (const node of elements(doc, 'div').filter(node => 'data-template-offers' in node.attribs)) DomUtils.removeElement(node);
  const sourceDoc = parseDocument(record.content || '');
  // Inline offer cards (aside) and in-article top-offers ladders ([everytip_top_offers], li rows).
  const sourceAsides = elements(sourceDoc, 'aside').filter(node => node.attribs['data-offer-id']);
  const sourceOffers = [...sourceAsides, ...elements(sourceDoc, 'li').filter(node => node.attribs['data-offer-id'])];
  const builtOffers = elements(doc, 'aside').filter(node => node.attribs['data-offer-id']);
  offerPlacements += builtOffers.length;
  const ladder = elements(doc, 'li').filter(node => node.attribs['data-offer-id']);
  if (tierAIds.has(record.databaseId) && !builtOffers.length && !ladder.length) failures.push({path:record.uri,field:'missing-tier-a-offers'});
  const offerSignature = nodes => nodes.map(node => ({id:node.attribs['data-offer-id'],text:text(node),ctas:elements(node,'a').map(a => ({path:new URL(a.attribs.href,'https://www.everytip.co.uk').pathname,rel:a.attribs.rel}))}));
  if (ladder.length && !builtOffers.length) {
    // Designed hubs show their offers in the ladder rather than as inline slots.
    offerPlacements += ladder.length;
    // Offer cards link from both the logo and the button, so compare each offer's distinct links.
    const key = nodes => nodes.map(node => `${node.attribs['data-offer-id']} ${[...new Set(elements(node,'a').map(a => new URL(a.attribs.href,'https://www.everytip.co.uk').pathname))].join(',')}`).sort();
    // Ladder rows come from src/data/offers.json, so a live offer listed there is a valid source too
    // (a new partner is in offers.json before any WordPress page mentions it).
    const sourceKeys = new Set([...key(sourceOffers), ...launchOfferLineup().map(offer => `${offer.offerId} ${offer.ctaPath}`)]);
    if (!ladder.length || key(ladder).some(entry => !sourceKeys.has(entry))) failures.push({path:record.uri,field:'central-offer-content'});
  } else if (JSON.stringify(offerSignature(sourceAsides)) !== JSON.stringify(offerSignature(builtOffers))) failures.push({path:record.uri,field:'central-offer-content'});
  // Racecourse pages show only their own course's rows from the daily tips table, by design.
  const course = racecourseFor(record);
  const competition = competitionFor(record);
  // Course pages with a guide use the racecourse template: tips come from the tracker, not WordPress tables.
  const guidePage = course && racecourseGuides()[course.id];
  const filtered = guidePage || hubTipUris.has(record.uri) ? '' : course ? filterCourseTable(record.content || '', course) : competition ? filterCompetitionTables(record.content || '', competition) : record.content || '';
  const sourceTables = elements(parseDocument(filtered), 'table').filter(node => /ninja/i.test(JSON.stringify(node.attribs)))
    // Football pages: the hub replaces the tip tables, the team tables below them stay.
    .slice(footballTableCount(record.uri));
  for (const table of sourceTables) {
    const built = elements(doc, 'table').find(node => node.attribs.id === table.attribs.id);
    // Rows listing a former partner (first cell) are removed by the build on purpose.
    const listsExPartner = row => { const first = (row.children ?? []).find(child => child.type === 'tag' && ['td', 'th'].includes(child.name)); return first?.name === 'td' && exPartnerFor(text(first).replace(/\s+/g, ' ').trim()); };
    const expectedRows = elements(table, 'tr').filter(row => !listsExPartner(row)).map(row => text(row).replace(/\s+/g, ' ').trim());
    const actualRows = built ? elements(built, 'tr').map(row => text(row).replace(/\s+/g, ' ').trim()) : [];
    ninjaTables++; ninjaRows += expectedRows.length;
    if (JSON.stringify(expectedRows) !== JSON.stringify(actualRows)) failures.push({path:record.uri,field:'ninja-table-rows',table:table.attribs.id,expected:expectedRows.length,actual:actualRows.length});
  }
  const meta = Object.fromEntries(elements(doc, 'meta').map(node => [node.attribs.name, node.attribs.content]));
  const canonical = elements(doc, 'link').find(node => node.attribs.rel === 'canonical')?.attribs.href ?? '';
  const actual = { title: text(elements(doc, 'title')[0]), description: meta.description ?? '', canonical, robots: meta.robots };
  const expected = { title: record.seo?.title || text(parseDocument(record.title)), description: record.seo?.metaDesc || '', canonical: canonicalFor(record), robots: robotsFor(record), ...authorPageSeo(record) };
  // Course pages with a guide take their title and description from it.
  if (guidePage) Object.assign(expected, { title: guidePage.seoTitle, description: guidePage.seoDescription });
  for (const field of Object.keys(expected)) if (actual[field] !== expected[field]) failures.push({ path: record.uri, field, expected: expected[field], actual: actual[field] });
  const sitemapPath = new URL(record.uri, 'https://www.everytip.co.uk').href.replaceAll('&', '&amp;');
  const included = sitemap.includes(`<loc>${sitemapPath}</loc>`);
  const expectedInSitemap = !robotsFor(record).includes('noindex') && !verifiedLegacyRedirects.has(record.uri);
  if (included !== expectedInSitemap) failures.push({ path: record.uri, field: 'sitemap' });
  for (const a of elements(doc, 'a')) if (/\/go\//.test(a.attribs.href ?? '') && (() => { const rel = (a.attribs.rel ?? '').split(/\s+/); return !rel.includes('nofollow') || rel.includes('sponsored'); })()) failures.push({ path: record.uri, field: 'affiliate-rel' });
}
const remaining=[...source.records];
await Promise.all(Array.from({length:origin?5:1},async()=>{while(remaining.length)await inspect(remaining.shift());}));
let redirectsChecked=0;
if(origin){
  const affiliate=JSON.parse(await readFile('data/affiliate-redirects.json','utf8')).redirects;
  const redirects={...affiliate,...Object.fromEntries([...verifiedLegacyRedirects].map(([path,location])=>[path,{status:301,location}])),...workerArchiveRedirects(source.archiveRedirects)};
  for(const[path,expected]of Object.entries(redirects)){
    const response=await fetch(new URL(path,origin),{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(30000)});
    redirectsChecked++;
    const location=new URL(expected.location,origin).href;
    if(response.status!==expected.status||response.headers.get('location')!==location)failures.push({path,field:'redirect',expected,actual:{status:response.status,location:response.headers.get('location')}});
  }
}
const result = { fetchedAt: source.fetchedAt, origin:origin||'local assets', checked, matchingSourceRedirects, redirectsChecked, ninjaTables, ninjaRows, offerPlacements, failures, scope: 'Post/page and discovered archive routes; browser QA is separate.' };
await writeFile(origin?'outputs/launch-network-parity.json':'outputs/launch-parity.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify({ checked, ninjaTables, ninjaRows, offerPlacements, failures: failures.length, firstFailures: failures.slice(0, 10) }));
if (failures.length) process.exitCode = 1;
