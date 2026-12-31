import { parseDocument, DomUtils } from 'htmlparser2';
import { render } from 'dom-serializer';
import { readdirSync, readFileSync } from 'node:fs';
import history from '../data/racecourse-history.json' with { type: 'json' };
import fixtures from '../data/racecourse-fixtures.json' with { type: 'json' };

// Racecourse tips pages: /racecourses/kempton-racing-tips, plus a few at the top level
// (/ascot-racing-tips). The slug names the course; a few differ from the tracker's course ID.
const courseIds = { 'chelmsford-city': 'chelmsford', 'hamilton-park': 'hamilton', 'epsom-downs': 'epsom' };
const squash = (value) => value.toLowerCase().replace(/\(aw\)/g, '').replace(/[^a-z]/g, '');
const text = (node) => DomUtils.textContent(node).replace(/\s+/g, ' ').trim();
const escape = (value) => String(value).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const slugFor = (id) => Object.keys(courseIds).find((slug) => courseIds[slug] === id) ?? id;

// Course guides, one per file: src/data/racecourse-guides/{tracker course id}.json. Read from
// disk (builds run from the project root) so the page, the sitemap and the launch checks agree.
let guides;
export function racecourseGuides() {
  const dir = 'src/data/racecourse-guides';
  return guides ??= Object.fromEntries(readdirSync(dir).filter((file) => file.endsWith('.json'))
    .map((file) => [file.replace(/\.json$/, ''), JSON.parse(readFileSync(`${dir}/${file}`, 'utf8'))]));
}

// A course with a guide but no WordPress page still gets its page, /racecourses/{slug}-racing-tips,
// built from the guide and the tracker alone.
export function guideOnlyRacecourseRecords(records) {
  const covered = new Set(records.map(racecourseFor).filter(Boolean).map((course) => course.id));
  return Object.entries(racecourseGuides()).filter(([id]) => !covered.has(id)).map(([id, guide]) => ({
    kind: 'pages', guideOnly: true, databaseId: `racecourse-${id}`, uri: `/racecourses/${slugFor(id)}-racing-tips`,
    title: `${guide.name} Racing Tips`, content: '', status: 'publish', date: `${guide.updated}T09:00:00`, modified: `${guide.updated}T09:00:00`,
    seo: { title: guide.seoTitle, metaDesc: guide.seoDescription },
  }));
}

export function racecourseFor(record) {
  const match = record.kind === 'pages' && record.uri.match(/^\/(?:racecourses\/)?([a-z-]+)-racing-tips$/);
  if (!match) return null;
  const slug = match[1];
  return { slug, id: courseIds[slug] ?? slug, name: slug.replace(/(^|-)([a-z])/g, (_, dash, letter) => `${dash ? ' ' : ''}${letter.toUpperCase()}`) };
}

// Course pages by tracker course id, set once the site's records are loaded, so the tips tables can
// link each course to its page. A course with no page (or no records loaded) stays plain text.
let courseUris = new Map();
export function rememberCourseUris(records) {
  courseUris = new Map(records.map((record) => [racecourseFor(record)?.id, record.uri]).filter(([id]) => id && racecourseGuides()[id]));
}
export const courseUri = (id) => courseUris.get(id) ?? null;

// The daily tips table lists every course; keep this course's rows. On a day with no racing
// here the table is replaced by a short note.
export function filterCourseTable(html, course) {
  if (!/data-ninja_table_instance/.test(html)) return html;
  const doc = parseDocument(html, { decodeEntities: true });
  const table = DomUtils.findOne((node) => node.name === 'table' && 'data-ninja_table_instance' in (node.attribs ?? {}), doc.children, true);
  if (!table) return html;
  const headers = DomUtils.findAll((node) => node.name === 'th', [table]).map(text);
  const courseColumn = headers.findIndex((label) => /^course$/i.test(label));
  if (courseColumn < 0) return html;
  const wanted = squash(course.id);
  let kept = 0;
  for (const row of DomUtils.findAll((node) => node.name === 'tr' && node.parent?.name === 'tbody', [table])) {
    const cells = row.children.filter((child) => child.type === 'tag' && child.name === 'td');
    if (cells[courseColumn] && squash(text(cells[courseColumn])).startsWith(wanted)) kept++;
    else DomUtils.removeElement(row);
  }
  if (!kept) {
    const wrapper = table.parent?.attribs?.class?.includes('footable_parent') ? table.parent : table;
    const note = parseDocument(`<p class="racecourse-no-racing">No racing at ${escape(course.name)} today. Our tips for each race appear here on race days, and you can see our previous tips below.</p>`).children[0];
    DomUtils.replaceElement(wrapper, note);
  }
  return render(doc);
}

const longDate = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
// Previous meetings at this course, newest first, each one a closed accordion. Selections only:
// there is no results feed.
export function racecourseHistoryHtml(course, today, limit = 12) {
  const meetings = (history.courses[course.id] ?? []).filter((meeting) => meeting.date < today).slice(0, limit);
  if (!meetings.length) return '';
  const items = meetings.map(({ date, races }) => {
    const rows = races.map((race) => `<tr><td data-label="Time">${escape(race.time)}</td><td data-label="Selection"><strong>${escape(race.horse)}</strong></td><td data-label="Jockey / trainer">${escape(race.jockey)}<span>${escape(race.trainer)}</span></td></tr>`).join('');
    return `<details class="racecourse-meeting"><summary><span>${longDate(date)}</span><span class="racecourse-meeting-count">${races.length} ${races.length === 1 ? 'selection' : 'selections'}</span></summary><div class="racecourse-meeting-body"><table><thead><tr><th scope="col">Time</th><th scope="col">Selection</th><th scope="col">Jockey / trainer</th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
  }).join('');
  return `<section class="racecourse-history" aria-labelledby="racecourse-history-title"><h2 id="racecourse-history-title">Our previous ${escape(course.name)} tips</h2><p>Our selection for every race at recent ${escape(course.name)} meetings. Open a meeting to see each tip.</p>${items}</section>`;
}

// /racecourses: every course page, built from the routes, so a new course page is listed the day
// it is built. Britain and Ireland follow the official fixture lists (Northern Ireland is with HRI).
export function racecourseDirectoryHtml(records) {
  const guideFor = racecourseGuides();
  const courses = records.map((record) => ({ record, course: racecourseFor(record) })).filter(({ course }) => course)
    .map(({ record, course }) => ({ uri: record.uri, id: course.id, name: guideFor[course.id]?.name ?? course.name }))
    .sort((a, b) => a.name.replace(/^The /, '').localeCompare(b.name.replace(/^The /, '')));
  const list = (items) => `<ul class="racecourse-directory">${items.map((c) => `<li><a href="${c.uri}">${escape(c.name)} tips</a></li>`).join('')}</ul>`;
  const irish = new Set(fixtures.ireland);
  return `<p>Every course we tip, with our Top Rated tip for each race on race days, our results there and a guide to the course: how it rides, getting there and watching from home.</p>`
    + `<h2>Britain</h2>${list(courses.filter((c) => !irish.has(c.id)))}<h2>Ireland</h2>${list(courses.filter((c) => irish.has(c.id)))}`;
}
