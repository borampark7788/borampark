# Boram Park — academic website

The local `snu-logo.png` is the unmodified blue emblem supplied by Seoul National
University at https://www.snu.ac.kr/webdata/uploads/kor/image/2022/09/snu_ui_download.png.
Its original blue (`#1a2d56`) is also used for CV print divider rules.

The five public pages are static HTML suitable for the existing GitHub Pages
deployment. Their accepted design and functionality are preserved. A small,
dependency-free Node build keeps their application code, styles, and content
consistent so a fix or new paper cannot reach only one page.

## Source layout

| Source | Purpose |
| --- | --- |
| `data/site.json` | Publications, author profiles, appointments, grants, students, activities, talks, and Short CV selections |
| `src/site.js` | Shared filtering, routing, rendering, citations, CV, and existing visitor-statistics behavior |
| `src/styles.css` | Existing screen, mobile, and print styles |
| `src/template.html` | Shared page markup and site metadata |
| `snu-logo.png` | Verified SNU blue emblem for the first-page printed CV header |
| `scripts/build.mjs` | Generate the five entry points and parse delivered JavaScript |
| `scripts/validate-data.mjs` | Validate the data contract before writing any generated page |
| `tests/data.test.mjs` | Invalid-data, generated-page, safe-embedding, and future-update regressions |
| `tests/browser.py` | Real-browser interaction, responsive, CV, and future-update regressions |

The root HTML files are generated outputs committed alongside the sources. Each
contains its own complete CSS, application script, and JSON data. No server, build
framework, data request, or runtime dependency is needed to view the site. This
keeps the existing deployment model and avoids a cached HTML page requesting an
incompatible version of its script or data.

## Build and checks

Use Node.js 20 or later. No `npm install` is required for the build or data tests.

```sh
npm run build
npm test
```

`npm run build` validates all data and parses the application script before
writing the five pages. `npm test` also verifies that the delivered files exactly
match their sources, preventing forgotten regeneration. `npm run check` runs
that consistency check alone.

The browser suite uses Python, Playwright, Pillow, and Chromium:

```sh
python -m pip install playwright==1.62.0 Pillow==13.0.0 PyMuPDF==1.26.6
python -m playwright install chromium --with-deps --only-shell
npm run test:browser
```

Use `CHROMIUM_EXECUTABLE` if a Chromium executable is already provided by the
environment. The tests create temporary local HTTP servers; they do not require
or alter production data. Test-only future records are built into a temporary
directory and never written to `data/site.json`.

PyMuPDF checks printed PDF text, page count, and rendering; Pillow compares the
desktop/mobile screenshots. The versions above match the CI workflow.

For baseline screenshots and print comparison, use the browser runner's
`capture` and `compare` modes. Keep the reference built from the previous
production commit, not from the proposed change. See `python tests/browser.py
--help` for exact options.

An isolated build is also available:

```sh
node scripts/build.mjs --data /path/to/fixture.json --out-dir /tmp/borampark-fixture
```

## Adding or updating a paper

Edit only `data/site.json`, then build and test. A mathematics paper has these
essential fields:

```json
{
  "id": null,
  "key": "preprint-stable-descriptive-key",
  "year": 2027,
  "month": 0,
  "authors": ["Boram Park", "Example Coauthor"],
  "title": "Example title — replace with verified content",
  "venue": "Manuscript",
  "detail": "",
  "tags": ["Graph Coloring"],
  "arxiv": "",
  "doi": ""
}
```

This is documentation only; never copy the example into the live dataset.

- `id: null` means preprint/manuscript. Assign the next unused positive integer
  when the paper is published/accepted. Do not renumber earlier papers.
- The `key` is the permanent internal identity used by direct paper links. Keep
  it unchanged when acceptance, venue, date, DOI, or arXiv status changes.
- `year` and `month` are integers. Use month `0` if unknown; do not fabricate a
  day. Verified exact journal dates may use `publishedDate: "YYYY-MM-DD"`.
- `firstSubmitted` is the original arXiv v1 submission time in UTC, such as
  `"2027-01-10T12:00:00Z"`; it is not the latest arXiv revision date.
- Keep existing topic names and exact author spellings. Add a verified personal
  homepage to `profiles` when appropriate; external links use HTTP(S) only.
- For a preprint awaiting announcement, use `arxivPending: true` without an
  invented arXiv identifier. Once its ID is verified, update that same record:
  set `arxiv`, remove `arxivPending` (or set it to `false`), and change `venue`
  from `Manuscript` to `arXiv preprint`. Preserve the stable `key`, original
  `firstSubmitted`, and `id: null`. The validator rejects a stale pending flag
  or Manuscript label alongside an announced arXiv ID.

Published/accepted mathematics papers supply the timeline and coauthor counts.
Preprints and mathematics-education publications are excluded from those counts
under the current rules. Publication display retains online-first priority and
the existing date ordering. Preprints retain their original-submission ordering.

Changing the shared paper record updates the publication list, filter results,
coauthor counts, permalink content, BibTeX, and Full CV in one build. The tests
reject duplicate identifiers, missing status, string years, invalid dates, unknown
topics, unsafe URLs, and references to missing Short CV selections.

## Research activity and CV maintenance

Appointments, education, awards, editorial service, academic service, grants,
seminars, conferences, workshops, and presentations use their existing arrays in
`data/site.json`. Preserve each array's intended screen order. Most profile
records are newest first; presentations remain chronological. Dates are displayed
as recorded, including ranges and scheduled labels.

Full CV derives from the same records as the website, includes all mathematics
papers and the existing education-publication sections, and retains the existing
screen/print ordering and formatting. No separate CV copy should be edited.

The owner authorized three PDF-only refinements after the stability work: the
authentic SNU blue emblem at the left of the first-page header, blue divider lines,
and slightly wider vertical gaps. These apply to Full and Short CV output without
changing screen layout, CV content, selection, or ordering. The verified local
`snu-logo.png` is included in isolated builds, so PDF output does not depend on a
third-party image request. Do not redraw or generate a replacement emblem.

Short CV derives from the same records but retains its existing selection rules:

- Published mathematics papers referenced by `shortPublicationIds`.
- The first grant in `grants`.
- The current shared research, education, appointments, awards, editorial and
  academic-service sections, and mathematics-education publications.
- The existing omission of the long organized-events and presentations lists.

The selection is curated during maintenance; the page does not run an AI ranking
service. When asked to add a paper or research activity, review the Short CV
selection as part of that task and preserve the owner's existing intent. Do not
automatically turn Short CV into a second Full CV. Both CVs use updated titles,
authors, venues, and dates directly from shared records.

## Student and alumni maintenance

`students` and `alumni` supply the Education page. Full and Short CV do not
currently contain student sections. Update a student's current group and alumni
record together when their degree status changes; review both views for missing
or unintended duplicate entries. Keep legitimate project-member affiliations.

The current alumni section has an `Ajou University` label in `src/template.html`.
A future SNU graduate must not be appended under that label without reviewing
and correcting the institutional attribution. This is a known maintenance
constraint of the present array structure, not an automatic school-classification
feature. More explicit student/activity objects and selection keys remain
possible future structural improvements; the existing display rules are retained.

## Release verification

The required checks include all years 2009–2026 (and newly added years), both
`All` buttons, reset followed by reload, Back/Forward, coauthor/year transitions,
desktop/mobile layouts, and Full/Short CV preservation. The empty year 2024 is
expected to have a disabled timeline button.

For the authorized PDF refinements, compare the old and new text and ordering,
verify the emblem occurs only in the first-page header, and inspect both PDFs for
clipping and pagination issues. The intended blue rules and increased spacing
change PDF pixels; screen screenshots should still match the approved baseline.
Subsequent stability-only updates should preserve the approved new print design.

Complete the data and browser checks on the proposed code before a production
update. Include sources and all regenerated pages in one commit. Inspect the
deployment status and verify the public site's Publications tab and representative
timeline years after deployment. A successful GitHub write alone does not prove
that the public website is running that version.

See `AGENTS.md` for the persistent maintenance requirements and complete checklist.
