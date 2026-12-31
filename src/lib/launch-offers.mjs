import {splitOfferSlots} from './offer-slots.mjs';
import offerFile from '../data/offers.json' with {type:'json'};
import {isOfferVisible} from './partner-preview.mjs';

// All offer copy lives in src/data/offers.json (edited by Paul). WordPress only decides
// where an offer appears: in-article offer blocks reference an offer by its id.
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const required=['id','partner','bookmaker','headline','terms','buttonText','link','logo','brandColor','position'];
for(const offer of offerFile.offers){
  const missing=required.filter(key=>offer[key]===undefined||offer[key]==='');
  if(missing.length)throw new Error(`Offer ${offer.id??offer.partner??'?'} in src/data/offers.json is missing: ${missing.join(', ')}`);
  if(!/^\/go\/[a-z0-9-]+$/.test(offer.link))throw new Error(`Offer ${offer.id} link must be a /go/ path, got ${offer.link}`);
}
// Offers marked "preview" (unpaid new partners) only appear in that partner's preview build.
const isNewPartner=offer=>Boolean(offer.preview)||(typeof offer.newUntil==='string'&&offer.newUntil>=new Date().toISOString().slice(0,10));
const active=offerFile.offers.filter(offer=>offer.active!==false&&isOfferVisible(offer))
  // A new partner (preview, or its first week live with newUntil) wins a tie for its position.
  .sort((a,b)=>a.position-b.position||isNewPartner(b)-isNewPartner(a));
const byId=new Map(active.map(offer=>[offer.id,offer]));

// The shape the offer components use. "lineup": false keeps an offer (e.g. an existing-customer
// promo) out of ladders and the sidebar; it still renders wherever an article places it.
const lineup=active.filter(offer=>offer.lineup!==false).map(offer=>({id:offer.partner,offerId:offer.id,bookmaker:offer.bookmaker,brandColor:offer.brandColor,reviewColor:offer.reviewColor,
  logoUrl:offer.logo,logoOnLight:offer.logoOnLight===true,headline:offer.headline,compactTerms:offer.terms,
  ctaPath:offer.link,ctaLabel:offer.buttonText}));
if(!lineup.length)throw new Error('No active offers in src/data/offers.json');

// Button text plus the bookmaker's name for screen readers, so twelve "Claim offer" links
// on one page are not identical out of context.
export function ctaHtml(label,bookmaker){
  const name=bookmaker.replace(/ Sports$/,'');
  return label.toLowerCase().includes(name.toLowerCase())?escape(label):`${escape(label)}<span class="vh"> at ${escape(name)}</span>`;
}

// Active offers in ladder order, for the homepage ladder, hubs and the sidebar.
export function launchOfferLineup(){return lineup;}

// WordPress stores the block heading attribute HTML-escaped.
const decode=value=>value.replace(/&quot;/g,'"').replace(/&#0?39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
// One offer card: logo on its brand colour, headline, the block's optional one-line reason,
// terms and button. Offer blocks placed one after another become a numbered ranking.
function offerCard(offer,reason,rank){
  return `<aside class="rank-card offer-card" data-offer-id="${offer.id}">${rank?`<span class="rank-number"><span class="vh">Rank </span>${rank}</span>`:''}`
    +`<div class="rank-logo" style="background:${escape(offer.brandColor)}"><a href="${escape(offer.link)}" rel="nofollow"><img src="${escape(offer.logo)}" alt="${escape(offer.bookmaker)}" loading="lazy"></a></div>`
    +`<div class="rank-body"><p class="offer-bookmaker">${escape(offer.bookmaker)}</p><h3>${escape(offer.headline)}</h3>${reason?`<p class="rank-reason">${escape(reason)}</p>`:''}<p class="rank-terms">${escape(offer.terms)}</p></div>`
    +`<div class="rank-cta"><a href="${escape(offer.link)}" rel="nofollow">${ctaHtml(offer.buttonText,offer.bookmaker)}</a></div></aside>`;
}
export function renderOfferSlots(content){
  const pieces=splitOfferSlots(content);
  const isSlot=index=>pieces[index]?.type==='offer-slot';
  const gap=index=>pieces[index]?.type==='html'&&!pieces[index].html.replace(/<\/?(?:p|div|br)[^>]*>|\s/g,'');
  let rank=0;
  return pieces.map((piece,index)=>{
    if(piece.type==='html'){if(!(isSlot(index-1)&&isSlot(index+1)&&gap(index)))rank=0;return piece.html;}
    const offer=byId.get(piece.offerId);
    // A switched-off or removed offer simply disappears from the article.
    if(!offer){console.warn(`Offer ${piece.offerId} is not active; its in-article placement is omitted`);return '';}
    const inRun=(isSlot(index-2)&&gap(index-1))||(isSlot(index+2)&&gap(index+1));
    return offerCard(offer,decode(piece.heading??'').trim(),inRun?++rank:0);
  }).join('');
}

// [everytip_top_offers count="3"] in an article: the current top offers from offers.json as a
// numbered ladder of offer cards, so tip posts never hold offer copy or a plugin table.
const topOffersPattern=/(?:<p>\s*)?\[everytip_top_offers(?:\s+count=[^\d\]]{0,10}(\d+)[^\]]{0,10})?\s*\](?:\s*<\/p>)?/g;
export function renderTopOffers(content){
  // WordPress turns the quotes round count into entities (&#8221;); drop them before matching.
  return content.replace(/\[everytip_top_offers[^\]]*\]/g,marker=>marker.replace(/&#\d+;|&quot;/g,'')).replace(topOffersPattern,(_,count)=>{
    // Every ladder offer is in the page: the top N show, the rest open under "View all".
    const all=active.filter(offer=>offer.lineup!==false);
    const shown=Math.min(Number(count)||3,all.length);
    const top=all.slice(0,shown), more=all.slice(shown);
    // Same markup and styles as the homepage/free bets ladder (HomeOfferLadder). The ?pl= tag tells
    // the /go/ click counter whether the reader clicked in the top N or in the expanded list.
    const row=(offer,rank,placement)=>`<li class="home-ladder-row" data-offer-id="${offer.id}" style="--ladder-brand:${escape(offer.brandColor)}">`
      +`<span class="home-ladder-rank">${rank}</span>`
      +`<a class="home-ladder-logo${offer.logoOnLight===true?' logo-on-light':''}" href="${escape(offer.link)}?pl=${placement}" rel="nofollow"><img src="${escape(offer.logo)}" alt="${escape(offer.bookmaker)}" loading="lazy"></a>`
      +`<div class="home-ladder-copy"><h3>${escape(offer.headline)}</h3><p>${escape(offer.terms)}</p></div>`
      +`<a class="home-ladder-cta" href="${escape(offer.link)}?pl=${placement}" rel="nofollow">${ctaHtml(offer.buttonText,offer.bookmaker)}</a></li>`;
    const rows=top.map((offer,index)=>row(offer,index+1,'top')).join('');
    const expand=more.length?`<details class="home-ladder-more"><summary><span class="show-more">View all ${all.length} offers</span><span class="show-less">Show top ${shown} only</span></summary>`
      +`<ol class="home-ladder-list" start="${shown+1}">${more.map((offer,index)=>row(offer,shown+index+1,'more')).join('')}</ol></details>`:'';
    return `<section class="home-ladder post-ladder" aria-label="Today’s top ${top.length} betting offers"><div class="home-ladder-heading"><div><h2>Today’s Top ${top.length} Betting Offers</h2>`
      +`<p>Our current top picks for new customers · 18+ · T&amp;Cs apply</p></div><span class="home-ladder-badge">Top ${top.length}</span></div>`
      +`<ol class="home-ladder-list">${rows}</ol>${expand}<p class="home-ladder-foot">Please gamble responsibly · 18+ · BeGambleAware.org</p></section>`;
  });
}
// [everytip_offer_card offer="91918"] in an article: that one offer as a ladder card, e.g. at the end of
// a partner's press release. Its post-ladder class also stops the template adding the top 3 offers.
const offerCardPattern=/(?:<p>\s*)?\[everytip_offer_card\s+offer=[^\d\]]{0,10}(\d+)[^\]]{0,10}\](?:\s*<\/p>)?/g;
export function renderOfferCards(content){
  // As with top offers, WordPress turns the quotes into entities; drop them before matching.
  return content.replace(/\[everytip_offer_card[^\]]*\]/g,marker=>marker.replace(/&#\d+;|&quot;/g,'')).replace(offerCardPattern,(marker,id)=>{
    const offer=active.find(o=>String(o.id)===id);
    if(!offer)throw new Error(`[everytip_offer_card] offer ${id} is not an active offer in src/data/offers.json`);
    return `<section class="home-ladder post-ladder" aria-label="${escape(offer.bookmaker)} offer"><div class="home-ladder-heading"><div><h2>New to ${escape(offer.bookmaker)}?</h2>`
      +`<p>Welcome offer for new customers · 18+ · T&amp;Cs apply</p></div></div>`
      +`<ol class="home-ladder-list"><li class="home-ladder-row" data-offer-id="${offer.id}" style="--ladder-brand:${escape(offer.brandColor)}">`
      +`<span class="home-ladder-rank" aria-hidden="true">★</span>`
      +`<a class="home-ladder-logo${offer.logoOnLight===true?' logo-on-light':''}" href="${escape(offer.link)}?pl=card" rel="nofollow"><img src="${escape(offer.logo)}" alt="${escape(offer.bookmaker)}" loading="lazy"></a>`
      +`<div class="home-ladder-copy"><h3>${escape(offer.headline)}</h3><p>${escape(offer.terms)}</p></div>`
      +`<a class="home-ladder-cta" href="${escape(offer.link)}?pl=card" rel="nofollow">${ctaHtml(offer.buttonText,offer.bookmaker)}</a></li></ol>`
      +`<p class="home-ladder-foot">Please gamble responsibly · 18+ · BeGambleAware.org</p></section>`;
  });
}
// Newsletter bridge pages (e.g. /nap-of-the-day-soldier-reeves-free-bets-19-december.html): one tip,
// one offer, no other bookmakers. The page's own /go/ link (e.g. /go/betfred-nl-horses, a tracked link
// used only on that page) names the offer, and every offer button on the page uses that link.
const bridgeSlug=/-free-bets-\d{1,2}-(?:january|february|march|april|may|june|july|august|september|october|november|december)(?:\.html)?\/?$/;
export function bridgeOfferFor(record){
  if(record?.kind!=='posts'||!bridgeSlug.test(record.uri??''))return null;
  const link=(record.content??'').match(/\/go\/[a-z0-9-]+/)?.[0];
  if(!link)return null;
  const offer=active.filter(o=>o.lineup!==false&&(link===o.link||link.startsWith(`${o.link}-`))).sort((a,b)=>b.link.length-a.link.length)[0];
  if(!offer)return null;
  const card=lineup.find(item=>item.offerId===offer.id);
  return {link,offer,lineup:[{...card,ctaPath:link}]};
}
export function renderBridgeOffer({link,offer}){
  return `<section class="home-ladder post-ladder" aria-label="Today’s best free bet offer"><div class="home-ladder-heading"><div><h2>Today’s Best Free Bet Offer</h2>`
    +`<p>New customers · 18+ · T&amp;Cs apply</p></div></div>`
    +`<ol class="home-ladder-list"><li class="home-ladder-row" data-offer-id="${offer.id}" style="--ladder-brand:${escape(offer.brandColor)}">`
    +`<span class="home-ladder-rank" aria-hidden="true">★</span>`
    +`<a class="home-ladder-logo${offer.logoOnLight===true?' logo-on-light':''}" href="${escape(link)}" rel="nofollow"><img src="${escape(offer.logo)}" alt="${escape(offer.bookmaker)}" loading="lazy"></a>`
    +`<div class="home-ladder-copy"><h3>${escape(offer.headline)}</h3><p>${escape(offer.terms)}</p></div>`
    +`<a class="home-ladder-cta" href="${escape(link)}" rel="nofollow">${ctaHtml(offer.buttonText,offer.bookmaker)}</a></li></ol>`
    +`<p class="home-ladder-foot">Please gamble responsibly · 18+ · BeGambleAware.org</p></section>`;
}
export async function resolveLaunchOffers(records){
  for(const record of records){
    if(record.content?.includes('data-everytip-offer-slot'))record.content=renderOfferSlots(record.content);
    if(record.content?.includes('[everytip_top_offers'))record.content=renderTopOffers(record.content);
    if(record.content?.includes('[everytip_offer_card'))record.content=renderOfferCards(record.content);
  }
}
