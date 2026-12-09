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
| `data/sources.md` | Public source references and verification notes for activity updates |
| `src/site.js` | Shared filtering, routing, rendering, citations, CV, and existing visitor-statistics behavior |
| `src/content-model.js` | Shared presentation of dates, degrees, and presentation roles |
| `src/styles.css` | Existing screen, mobile, and print styles |
| `src/template.html` | Shared page markup and site metadata |
| `snu-logo.png` | Verified SNU blue emblem for the first-page printed CV header |
| `scripts/build.mjs` | Generate the five entry points and parse delivered JavaScript |
| `scripts/validate-data.mjs` | Validate the data contract before writing any generated page |
| `scripts/migrate-legacy-data.mjs` | One-time schema migration and immutable test-baseline adaptation; not an ordinary update command |
| `tests/data.test.mjs` | Invalid-data, generated-page, safe-embedding, and future-update regressions |
| `tests/browser.py` | Real-browser interaction, responsive, CV, and future-update regressions |

The root HTML files are generated outputs committed alongside the sources. Each
contains its own complete CSS, application script, and JSON data. No server, build
framework, data request, or runtime dependency is needed to view the site. This
keeps the existing deployment model and avoids a cached HTML page requesting an
incompatible version of its script or data.

The current data contract is **schema 2**. Frequently updated records use named
fields and stable keys. Student identity, university, degree status, and project
participation are separate, linked records. Unknown fields, broken references,
duplicate identities, and contradictory state fail validation before deployment.
See [the maintenance guide](docs/maintenance.md) for precise update procedures.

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

When the owner supplies a paper or related material and requests an update, the
maintenance task includes classifying it, matching an existing entry, updating
the relevant page and CVs, and reviewing whether it belongs in Short CV. The owner
does not need to request each dependent view separately. These are steps within
the requested task, not continuous email monitoring or authorization to publish
unrequested changes.

Classify mathematics research under `papers`, mathematics-education articles
under `education`, and textbook links under `textbooks`. Check the work's subject
and verified publication information. Before creating a record, match its title,
authors, DOI, and arXiv ID against existing entries. An existing preprint that is
accepted or published must be updated in place, preserving its stable key and
avoiding a second copy of the same work.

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

Selecting Published, Preprints / manuscripts, Coauthors, or either All starts a
fresh list and clears the previous year, author, paper, topic, and search text.
This also applies when the selected tab is clicked again. A specific topic or
search query instead adds a constraint to the current selection. Home years,
coauthor counts, and paper links start their own selection. Reload and browser
history restore the visited URL, including a prior year only when that URL
explicitly contains it.

Changing the shared paper record updates the publication list, filter results,
coauthor counts, permalink content, BibTeX, Full CV, and Full CV without Talks in
one build. For education articles, verify the Education page and shared CV
education-publication section. Full CV inclusion is required for applicable new
publications. Review the Short CV selection as part of the same update and report
whether it was changed or retained. The tests
reject duplicate identifiers, missing status, string years, invalid dates, unknown
topics, unsafe URLs, and references to missing Short CV selections.

## Research activity and CV maintenance

Appointments, education, awards, editorial service, academic service, grants,
seminars, conferences, workshops, and presentations use their existing arrays in
`data/site.json`. Preserve each array's intended screen order. Most profile
records are newest first; presentations remain chronological. Dates are displayed
as recorded, including ranges and scheduled labels.

For material about planned or completed activity, use the existing collection
that represents the actual role. Organized seminars, conferences, or workshops
belong in their activity collections; a talk title and event belong in `talks`.
Distinguish attending, organizing, and speaking: simple attendance is not an
organizing role and must not be inserted in `Conferences and Workshops Organized`
or described as a presentation. Use the supplied or verified role, resolving any
missing information rather than guessing.
Update a matching planned entry when supported completion or date information
arrives, rather than duplicating it. Preserve the supplied or verified status;
the passage of an event's date alone does not prove it took place.

The following mapping defines the existing update destinations:

| Material | Shared data | Website destination | CV propagation |
| --- | --- | --- | --- |
| Mathematics paper or preprint | `papers` | Publications; published/accepted mathematics counts also feed Home | Full and Full without Talks; selected published/accepted papers in Short |
| Mathematics-education article or textbook | `education`, `textbooks` | Education | Existing education-publication section in all three variants |
| Appointments, education, awards, editorial or academic service | Corresponding named arrays | Academic Profile | Existing shared sections in all three variants |
| Research grant | `grants` | CV | All grants in both Full variants; none in Short |
| Organized seminar, conference, or workshop | `seminarSeries`, `conferences`, `miniWorkshops` | Academic Profile and CV | Both Full variants; omitted from Short under the existing rule |
| Presentation | `talks` | CV's existing Presentations section | Full only |
| Student, project member, or alumnus | `people`, `enrollments`, `projectMemberships`, `institutions` | Education, with alumni grouped by university | No student sections in the current CV variants |

Full CV derives from the same records as the website, includes all mathematics
papers and the existing education-publication sections, and retains the existing
screen/print ordering and formatting. No separate CV copy should be edited.

The owner explicitly requested the print-button order **Full CV → Full CV without
Talks → Short CV**. Full CV without Talks is exactly Full CV with the
`Presentations` section excluded. It keeps all publications, grants, organized
events, other sections, ordering, and print style. This additional option is an
approved feature; it does not change the meaning of Full CV or Short CV.

The owner authorized three PDF-only refinements after the stability work: the
authentic SNU blue emblem at the left of the first-page header, blue divider lines,
and slightly wider vertical gaps. These apply to all three CV variants without
changing screen layout, CV content, selection, or ordering. The verified local
`snu-logo.png` is included in isolated builds, so PDF output does not depend on a
third-party image request. Do not redraw or generate a replacement emblem.

Short CV derives from the same records but retains its existing selection rules:

- Published mathematics papers referenced by `shortPublicationIds`.
- The current shared research, education, appointments, awards, editorial and
  academic-service sections, and mathematics-education publications.
- The existing omission of the long organized-events and presentations lists.
- No research-grant or selected-research-support section.

The selection is curated during maintenance; the page does not run an AI ranking
service. When asked to add a paper or research activity, review the Short CV
selection as part of that task and preserve the owner's existing intent. Do not
automatically turn Short CV into a second Full CV or select every new paper by
default. Assess its suitability for the current curated selection and the owner's
stated priorities. All variants use updated titles, authors, venues, and dates
directly from shared records wherever the record is included.

## Student and alumni maintenance

Each person has one identity record in `people`. Their degree records live in
`enrollments`; project roles live separately in `projectMemberships`. References
to `institutions` provide the correct university label. Current students and
graduates are views of the same enrollment, so graduation does not require moving
or copying a row between separate lists. An SNU graduate automatically appears
under SNU, while existing Ajou graduates remain under Ajou. Empty university
groups are omitted.

Ending a project role does not remove the person's degree history. Graduating
does not end an independent project role. Use an explicit status and dates at the
precision actually known; leave an unverified thesis title null. None of the
three CV variants contains student sections. See `docs/maintenance.md` for fields,
identity matching, thesis verification, and examples using synthetic people.

The migration preserves existing names, dates, titles, affiliations, and order.
It does not apply hypothetical examples supplied while discussing maintenance.
Do not run the legacy migration again on current data: keys are permanent.

## Release verification

The required checks include all years 2009–2026 (and newly added years), both
`All` buttons, reset followed by reload, Back/Forward, coauthor/year transitions,
desktop/mobile layouts, and all three CV variants. Full CV without Talks must
omit only Presentations; test switching among all three print buttons so one
selection cannot affect the next output. Test future publication/activity
fixtures and a synthetic student's degree/project lifecycle against the mapping
above. Short must omit every grant while both Full variants retain all grants.
The empty year 2024 is
expected to have a disabled timeline button.

For the authorized PDF refinements, compare the old and new text and ordering,
verify the emblem occurs only in the first-page header, and inspect all PDFs for
clipping and pagination issues. The intended blue rules and increased spacing
change PDF pixels; screen screenshots should still match the approved baseline
apart from the explicitly requested third print button.
Subsequent stability-only updates should preserve the approved new print design.

Complete the data and browser checks on the proposed code before a production
update. Include sources and all regenerated pages in one commit. Inspect the
deployment status and verify the public site's Publications tab and representative
timeline years after deployment. A successful GitHub write alone does not prove
that the public website is running that version.

See `AGENTS.md` for the persistent maintenance requirements and complete checklist.

## Approved Academic Profile and CV organization (2026-12-09)

Academic Profile displays exactly five sections in this order: Academic
Appointments, Education, Awards and Honors, Academic and Professional Service,
Conferences, Workshops and Seminars Organized. All five sort newest to oldest
by recorded start date, except the website-only ongoing SNU Math Seminar pin.
Preserve the source
collections: editorial + service and seminarSeries + conferences + miniWorkshops
are merged only for rendering. Year-only records follow known months in that
year; month-only records follow known days in that month. Equal dates keep source
order. Never invent a date. Keep nested appointment details and all links.
The same section definitions apply to on-screen and printed CVs, but their
ordering is independently oldest-first (Education before Academic Appointments). Short CV includes merged service but no organized events,
grants or talks. Both Full variants include all organized events; only Full has
Presentations. Other CV sorting, including the existing independent publication
and grant print ordering, is unchanged by this profile-specific request.

## Superseding owner decisions: chronology and hidden permalink (2026-12-09)

Website academic records and publications retain newest-to-oldest ordering.
The ongoing SNU Math Seminar (stable key seminar-series-001, 2026 – present)
is pinned first in the website organized-events section only; all other events
remain newest-first. All three CV modes, including screen previews and PDFs,
use oldest-to-newest within each dated section, including appointments, nested
appointment details, education, awards, merged service, organized events,
grants, presentations and mathematics publication groups. Publication categories
and selection rules stay unchanged; preprint dates use original submission.
CV records share source data but use separate ordering functions; never copy
website ordering or its pinned exception into CV. Preserve section titles,
links, source facts, and CV mode omissions. Date ranges sort by start date;
unknown month/day uses a sort-only zero, not a fabricated displayed date.
This supersedes the earlier instruction applying newest-first to CVs.
Tests must verify both directions and the website-only pin. Do not reverse
an already sorted CV DOM.

The owner requested removal of the visible Permalink control from publication
cards only. Keep stable paper keys, paperUrl, and direct ?paper=KEY routing
and refresh behavior; never delete or change existing paper addresses.
Keep other publication controls (including Copy BibTeX, arXiv and DOI).
Test absence of the visible control and direct URL navigation independently.

## Activities in Mathematics Education (owner decision, 2026-12-09)

Use `educationActivities` (dated records, same contract as service) for mathematics
education research projects, advisory roles, editorial activities and research
presentations. Render directly after Publications in Mathematics Education in
Education and all three CV modes, website newest-first and CV oldest-first.
Do not duplicate new records in general mathematics service, grants or talks.
For education presentations, omit them in the Without Talks/Short modes if
specifically classified as presentations; add the classification and tests
before introducing such records. The current initial KAST project is not a talk.
Do not preemptively add the future editorial appointment or relocate existing
education-related activities without owner instruction. Mathematics presentations
remain in `talks`, Full CV only. Store only public source URLs or non-sensitive
verification notes, never private email links or private message contents.
