// Corrects the Yoast JSON-LD graph that WordPress hands us before it is printed on the static site.
// Yoast describes the old WordPress install: a site search that no longer exists, the site name with
// a space, the author's job title inside his name, and sometimes a bookmaker logo as the page image.
import { organization, organizationId, websiteId, people, personForWpName, teamWpNames, formerPartnerPattern } from './site-identity.mjs';

const typeOf = (node) => [].concat(node?.['@type'] ?? []);
const is = (node, type) => typeOf(node).includes(type);

export function refineGraph(data, { publishedPaths = null } = {}) {
  const graph = data?.['@graph'];
  if (!Array.isArray(graph)) return data;
  const removed = new Set();
  const policyLive = Boolean(publishedPaths?.has(organization.publishingPrinciples));

  for (const node of graph) {
    if (is(node, 'WebSite') || node['@id'] === websiteId) {
      node.name = organization.name;
      node.alternateName = organization.alternateName;
      node.description = organization.description;
      // The static site has no search page: ?s= just returns the homepage.
      delete node.potentialAction;
    }
    if (is(node, 'Organization') && node['@id'] === organizationId) {
      Object.assign(node, {
        name: organization.name, alternateName: organization.alternateName, description: organization.description,
        foundingDate: organization.foundingDate, email: organization.email, knowsAbout: organization.knowsAbout, sameAs: organization.sameAs,
        contactPoint: { '@type': 'ContactPoint', contactType: 'editorial', email: organization.email, availableLanguage: 'en-GB' },
      });
      if (policyLive) node.publishingPrinciples = new URL(organization.publishingPrinciples, organization.url).href;
    }
    // Bookmaker logos of former partners are never the page's image.
    if (is(node, 'ImageObject') && formerPartnerPattern.test(`${node.url ?? ''} ${node.contentUrl ?? ''}`)) removed.add(node['@id']);
  }

  // People: one clean Person per EveryTip writer; the shared team login becomes the Organization.
  const personRefs = new Map();
  for (const node of graph) {
    if (!is(node, 'Person')) continue;
    const person = personForWpName(node.name);
    if (person) {
      personRefs.set(node['@id'], person.id);
      Object.assign(node, { '@id': person.id, name: person.name, jobTitle: person.jobTitle, description: person.bio, url: new URL(person.uri, organization.url).href,
        image: { '@type': 'ImageObject', url: person.image, contentUrl: person.image, caption: `${person.name}, ${person.jobTitle}` },
        worksFor: { '@id': organizationId }, knowsAbout: person.knowsAbout });
      if (person.sameAs.length) node.sameAs = person.sameAs; else delete node.sameAs;
    } else if (teamWpNames.includes(node.name?.trim())) {
      personRefs.set(node['@id'], organizationId);
      removed.add(node['@id']);
    }
  }

  const fixRef = (value) => value && typeof value === 'object' && value['@id'] && personRefs.has(value['@id']) ? { '@id': personRefs.get(value['@id']) } : value;
  const out = graph.filter((node) => !removed.has(node['@id']));
  for (const node of out) {
    if (node.author) node.author = Array.isArray(node.author) ? node.author.map(fixRef) : fixRef(node.author);
    for (const key of ['primaryImageOfPage', 'image']) if (node[key]?.['@id'] && removed.has(node[key]['@id'])) delete node[key];
    if (node.thumbnailUrl && formerPartnerPattern.test(node.thumbnailUrl)) delete node.thumbnailUrl;
  }
  // A page that lost its image falls back to the site's sharing image.
  for (const node of out) {
    if (is(node, 'WebPage') && !node.primaryImageOfPage) {
      node.primaryImageOfPage = { '@type': 'ImageObject', url: organization.defaultImage, contentUrl: organization.defaultImage };
    }
  }
  return { ...data, '@graph': out };
}

// The Person or Organization node a page's author box should point to, for Review and other schema.
export function authorReference(wpName = '') {
  const person = personForWpName(wpName);
  if (person) return { '@type': 'Person', '@id': person.id, name: person.name, jobTitle: person.jobTitle, url: new URL(person.uri, organization.url).href };
  return { '@type': 'Organization', '@id': organizationId, name: organization.name, url: organization.url };
}

export { people };
