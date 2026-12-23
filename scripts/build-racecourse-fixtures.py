"""Build src/data/racecourse-fixtures.json from the official fixture lists.

UK: the BHA fixture list spreadsheet (sheet "List - Full Year", plus "Premier Fixture List").
Ireland: the HRI weekly fixture list PDF ("Sat 2 Cork", "(e)" = evening, "(TBC)" = to be confirmed).

Usage: python scripts/build-racecourse-fixtures.py <BHA .xlsx> <HRI .pdf> <year>
Course ids match the Tissue Hub ids and src/data/racecourse-guides/{id}.json.
"""
import json, re, sys, datetime
import openpyxl, pypdf

xlsx, pdf, year = sys.argv[1], sys.argv[2], int(sys.argv[3])
out_path = 'src/data/racecourse-fixtures.json'

uk_ids = {
    'Catterick Bridge': 'catterick', 'Chelmsford City': 'chelmsford', 'Epsom Downs': 'epsom',
    'Haydock Park': 'haydock', 'Kempton Park': 'kempton', 'Lingfield Park': 'lingfield',
    'Sandown Park': 'sandown', 'Hamilton Park': 'hamilton', 'Newmarket (Rowley)': 'newmarket',
    'Fontwell Park': 'fontwell', 'Stratford-On-Avon': 'stratford', 'Bangor-On-Dee': 'bangor-on-dee',
}
slug = lambda name: re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')

courses = {}
irish = set()
def add(cid, date, session, note=''):
    courses.setdefault(cid, []).append({'date': date, 'session': session, **({'note': note} if note else {})})

wb = openpyxl.load_workbook(xlsx, read_only=True)
premier = {(r[0].date().isoformat(), r[2]) for r in list(wb['Premier Fixture List'].iter_rows(values_only=True))[1:] if r[0]}
for date, _, course, time, _, _, code, surface, _ in list(wb['List - Full Year'].iter_rows(values_only=True))[1:]:
    if not date:
        continue
    day = date.date().isoformat()
    session = {'Afternoon': 'Afternoon', 'Evening': 'Evening', 'Floodlit': 'Floodlit evening'}[time.strip()]
    kind = 'All-weather' if surface == 'AWT' else ('Jumps' if code == 'Jump' else 'Flat')
    add(uk_ids.get(course, slug(course)), day, session, f'Premier Raceday ({kind})' if (day, course) in premier else kind)

months = {m: i for i, m in enumerate(['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'], 1)}
month = None
text = '\n'.join(page.extract_text() for page in pypdf.PdfReader(pdf).pages)
for line in (l.strip() for l in text.splitlines()):
    head = re.fullmatch(r'\d{1,2} ([A-Z]+)', line)
    if head and head.group(1) in months:
        month = months[head.group(1)]
        continue
    m = re.fullmatch(r'(Mon|Tue|Wed|Thu|Fri|Sat|Sun) (\d{1,2}) (.+?)((?: \((?:e|TBC)\))*)', line)
    if not (m and month):
        continue
    day = datetime.date(year, month, int(m.group(2)))
    assert day.strftime('%a') == m.group(1), line
    flags = m.group(4)
    irish.add(slug(m.group(3)))
    add(slug(m.group(3)), day.isoformat(), 'Evening' if '(e)' in flags else 'Afternoon', 'To be confirmed' if 'TBC' in flags else '')

for fixtures in courses.values():
    fixtures.sort(key=lambda f: f['date'])
json.dump({'year': year, 'sources': {
    'uk': 'https://www.britishhorseracing.com/racing/fixtures/',
    'ireland': 'https://www.hri.ie/fixtures',
}, 'ireland': sorted(irish), 'courses': dict(sorted(courses.items()))}, open(out_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(courses), 'courses,', sum(map(len, courses.values())), 'fixtures ->', out_path)
