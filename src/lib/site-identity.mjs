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
    imageSize: 400,
    bio: 'I’m JP, Chief Editor of EveryTip. I launched the site in 2013 to round up the best free betting tips in one place. I have over twenty years in the gambling industry, from professional betting to sportsbook trading, and I write our horse racing and football previews, bookmaker reviews and betting guides.',
    knowsAbout: ['Horse racing', 'Football', 'Sportsbook trading', 'Bookmaker promotions', 'Each-way betting'],
    sameAs: [],
    seo: {
      title: 'JP, Chief Editor of EveryTip',
      description: 'JP is the Chief Editor of EveryTip: horse racing and football previews, bookmaker reviews and betting guides since 2013.',
    },
  },
  // The columnists keep the portraits their WordPress profiles already use; the ids match Yoast's.
  john: {
    id: `${origin}/#/schema/person/49821cbeae257f0365f7ee05f55a465c`,
    wpNames: ['John Newsome'],
    name: 'John Newsome',
    jobTitle: 'Football Columnist',
    uri: '/author/jnewsome',
    image: `${origin}/wp-content/uploads/2025/06/John-Newsome-Everytip-Football-Feature-Writer-300x300.png`,
    avatar: '/wp-content/uploads/2025/06/John-Newsome-Everytip-Football-Feature-Writer-300x300.png',
    imageSize: 300,
    bio: 'I’m John Newsome, EveryTip’s football columnist, author of the book Three Days at Anfield and a lifelong Barnsley FC supporter. My main focus is the Premier League: every game week I preview the fixtures with correct score predictions, using team form, past meetings and managerial changes, and point out where I see value in the goalscorer markets. I also cover international football, from qualifiers to the major tournaments.',
    knowsAbout: ['Premier League', 'International football', 'Football betting', 'Correct score betting', 'Goalscorer markets'],
    sameAs: [],
    books: [{ name: 'Three Days at Anfield', url: 'https://www.amazon.co.uk/dp/B0FHKTVZJ1',
      description: 'a riotous and heartfelt tribute to Barnsley FC that blends football nostalgia, fan memoir and a love letter to the beautiful game' }],
    column: { label: 'John’s Premier League predictions', href: '/english-premier-league-predictions-for-saturday' },
    seo: {
      title: 'John Newsome, Football Columnist at EveryTip',
      description: 'John Newsome is EveryTip’s football columnist and author of Three Days at Anfield: weekly Premier League correct score predictions, goalscorer tips and international football.',
    },
  },
  seymour: {
    id: `${origin}/#/schema/person/960b0d001eac4406f2e1cb836d3c04f7`,
    wpNames: ['Seymour Biz'],
    name: 'Seymour Biz',
    jobTitle: 'Saturday Horse Racing Columnist',
    uri: '/author/seymourb',
    image: `${origin}/wp-content/uploads/2025/06/Seymour-Biz-Horse-Racing-Feature-Writer-300x300.png`,
    avatar: '/wp-content/uploads/2025/06/Seymour-Biz-Horse-Racing-Feature-Writer-300x300.png',
    imageSize: 300,
    bio: 'I’m Seymour Biz, EveryTip’s Saturday horse racing columnist. Every week I go through the big Saturday races and big-field handicaps runner by runner and put together my Lucky 15, and I preview the major festivals such as Cheltenham, the Grand National and Royal Ascot.',
    knowsAbout: ['Horse racing', 'Handicaps', 'Lucky 15 bets', 'Cheltenham Festival', 'Grand National'],
    sameAs: [],
    column: { label: 'Seymour’s Saturday racing tips', href: '/saturday-horse-racing-tips' },
    seo: {
      title: 'Seymour Biz, Saturday Horse Racing Columnist at EveryTip',
      description: 'Seymour Biz writes EveryTip’s Saturday horse racing column: runner by runner previews of the big races and a Lucky 15 every week.',
    },
  },
};

export function personForUri(uri = '') {
  return Object.values(people).find((person) => person.uri === uri) ?? null;
}

// WordPress posts written by the VA under the shared "Everytip" login are the team's work.
export const teamWpNames = ['Everytip', 'EveryTip Editorial Team'];

export function personForWpName(name = '') {
  return Object.values(people).find((person) => person.wpNames.includes(name.trim())) ?? null;
}

// Bookmakers EveryTip no longer works with: never shown as a page's main image.
export const formerPartnerPattern = /bet365|william-?hill|boyle/i;
