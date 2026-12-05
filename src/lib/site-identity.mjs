// Who EveryTip is and who writes for it, in one place. The structured data, the author boxes and
// the author profile page all read from here, so the names and links always match.
export const origin = 'https://www.everytip.co.uk';
export const organizationId = `${origin}/#organization`;
export const websiteId = `${origin}/#website`;

export const organization = {
  name: 'EveryTip',
  alternateName: 'Every Tip',
  url: `${origin}/`,
  foundingDate: '2013',
  email: 'info@everytip.co.uk',
  description: 'Free horse racing and football betting tips, bookmaker offers and reviews for UK punters, published daily since 2013.',
  knowsAbout: ['Horse racing betting', 'Football betting', 'Each-way betting', 'Bookmaker offers', 'Betting odds'],
  sameAs: ['https://www.facebook.com/everytipsite/', 'https://x.com/everytipsite', 'https://www.youtube.com/c/Everytip', 'https://www.pinterest.com/everytipsite/'],
  // Linked from the Organization once the page is published in WordPress.
  publishingPrinciples: '/editorial-policy',
  defaultImage: `${origin}/wp-content/uploads/2018/06/Everytip-Facebook-cover.png`,
};

// EveryTip's own writers. `wpNames` are the display names WordPress prints for that user.
// JP has no photo by choice: the monogram is his avatar everywhere.
export const people = {
  jp: {
    id: `${origin}/#/schema/person/8ef63ce49206865e5a0595e79ffa75f4`,
    wpNames: ['JP, Chief Editor, EveryTip', 'JP'],
    name: 'JP',
    jobTitle: 'Chief Editor',
    uri: '/author/everyt',
    image: `${origin}/authors/jp.png`,
    avatar: '/authors/jp.svg',
    bio: 'I’m JP, Chief Editor of EveryTip. I launched the site in 2013 to round up the best free betting tips in one place. I have over twenty years in the gambling industry, from professional betting to sportsbook trading, and I write our horse racing and football previews, bookmaker reviews and betting guides.',
    knowsAbout: ['Horse racing', 'Football', 'Sportsbook trading', 'Bookmaker promotions', 'Each-way betting'],
    sameAs: [],
  },
};

// WordPress posts written by the VA under the shared "Everytip" login are the team's work.
export const teamWpNames = ['Everytip', 'EveryTip Editorial Team'];

export function personForWpName(name = '') {
  return Object.values(people).find((person) => person.wpNames.includes(name.trim())) ?? null;
}

// Bookmakers EveryTip no longer works with: never shown as a page's main image.
export const formerPartnerPattern = /bet365|william-?hill|boyle/i;
