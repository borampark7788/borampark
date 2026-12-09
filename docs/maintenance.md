# Content maintenance guide

## Purpose and source of truth

This site is updated frequently through plain-language requests. Translate each
request into an explicit change to `data/site.json`, validate it, generate every
page, and check the affected website and CV views. The accepted design is fixed.
Do not create new facts to complete a record or turn an illustrative example into
an actual update.

`schemaVersion` is **2**. Stable `key` values identify records; array position does
not. Keep a key when a title, date, status, affiliation, or publication venue
changes. A new key is for a genuinely new record. The legacy migration is a
one-time tool and a test-baseline adapter, not a content-update command.

## Choose the correct collection

| Information | Collection and relevant fields | Resulting views |
| --- | --- | --- |
| Mathematics paper | `papers`: existing stable `key`, publication `id`, authors, title, venue, date, DOI/arXiv | Publications, applicable Home counts, both Full CVs; selected published/accepted papers in Short |
| Mathematics-education article | `education`: article fields and Mathematics Education tag | Education and the existing education-publication section in all CVs |
| Textbook | `textbooks`: `key`, `label`, `url` | Education and existing CV education-publication sections |
| Appointment, degree, award, editorial role, committee service | `positions`, `degrees`, `awards`, `editorial`, `service`: `key`, `date`, `description`, optional `url` and `details` | Academic Profile and all three CVs |
| Grant | `grants`: named activity fields | Both Full CVs; no grants in Short |
| Organized event | `seminarSeries`, `conferences`, `miniWorkshops`: named activity fields | Academic Profile and both Full CVs; omitted from Short |
| Presentation or designated discussion | `talks`: `key`, `date`, `event`, `title`, `role` | Presentations in Full CV only |
| Person's display name | `people`: `key`, `name`, optional verified `aliases` | Every linked student/project/alumni entry |
| Degree enrollment or graduation | `enrollments`: person, institution, degree, state, dates, thesis | Current Students or institution-specific Former Graduate Students on Education |
| Research-project participation | `projectMemberships`: person, institution, state, dates | Active Research Project Members on Education; past records remain in data |

Attendance, organizing, and speaking are different facts. Do not put simple
attendance into the organized-events lists or invent a presentation title. A
person can both organize and speak, but each role needs evidence. Match existing
planned records before adding a completed event so the event is not duplicated.

## Updating publications

Match the title and authors, then DOI/arXiv identifiers and the stable key. When a
preprint is accepted or published, edit the existing record in place. Preserve its
key and the original arXiv `firstSubmitted` timestamp. Assign a unique positive
publication `id` for published/accepted mathematics papers; preprints and
manuscripts use `id: null`. Preserve existing publication numbers.

Keep the actual publication year/month and verified exact dates. Unknown month is
`0`; unknown exact dates are omitted. An announced arXiv ID replaces pending
status and the Manuscript venue label. DOI comparisons ignore letter case, and
arXiv versions belong to the same paper; duplicate identifiers fail validation.

Review `shortPublicationIds` as an editorial part of the requested update. It is
an explicit selection of published/accepted mathematics papers, not a browser AI
ranking service. Explain whether the selection changed or was retained. Short CV
never includes grants, organized-event lists, or presentations. Both Full variants
include all mathematics publications and all grants.

When selecting Short CV papers, weigh the journal's standing in the relevant
subject category, the individual paper's citation count, and international
coauthorship. Check journal ranks for a named year and use a consistent citation
index and retrieval date for comparisons. Identify international collaboration
from a coauthor's affiliation outside Korea on the paper. Treat missing evidence
as unknown. Weigh the three criteria together using editorial judgment.

### Publication navigation contract

Published, Preprints / manuscripts, Coauthors, and both All controls clear the
previous year, author, paper, topic, and search text before opening their list.
Clicking an already active list tab has the same effect. Specific topics and
search input add constraints to the current selection; home years, coauthor
counts, and paper links begin a new selection. Reload and Back/Forward use only
the visited URL. In particular, Home 2013 → Preprints must display all preprints,
and reload must not restore the cleared 2013 selection.

## Named activity and presentation records

Activities use `key`, `date`, and `description`; `url` is optional. Appointment
subrecords use the same named fields under `details`. Dates retain their existing
human-readable labels, including an explicit scheduled label where appropriate.
Most profile arrays are newest first; talks remain chronological. The printed CV
retains its established year/month ordering and source order for equal months.
Check same-month entries when inserting an activity; do not assume a different
day-level print-order policy.

Talks separate `event` from `title` and from `role`. Allowed roles are:

| Value | Printed event suffix |
| --- | --- |
| `speaker` | No suffix |
| `invited` | `(invited)` |
| `plenary` | `(plenary)` |
| `designated-discussant` | `(designated discussant)` |

Do not repeat the role suffix inside `event`. Keep an original Korean talk title
when no verified English title is available; a translation must be identified as
a translation rather than presented as an official English title.

## People, degrees, and project roles

The identity of a person is separate from their role. `people` is the only source
of their display name. `enrollments` and `projectMemberships` reference that
person's `key` through `personKey`. `institutionKey` references an entry in
`institutions`. Never use an array index or a matching first name as identity.
Different people may have the same name; use degree, institution, and known dates
to disambiguate. Aliases must be verified names, not guessed romanizations.

### Enrollment fields

| Field | Meaning |
| --- | --- |
| `key` | Permanent identity of this degree record |
| `personKey` | Person whose degree this is |
| `institutionKey` | University awarding or supervising this degree |
| `degree` | `masters` or `doctoral` |
| `status` | `current`, `graduated`, or `inactive` |
| `startDate` | Known start date; `null` for unknown historical starts |
| `endDate` | Actual graduation/end date; current students use `null` |
| `thesisTitle` | Verified title or `null` while unknown |
| `thesisUrl` | Optional public institutional-repository URL |
| `note` | Optional verified explanatory display text |

Dates use `YYYY`, `YYYY-MM`, or `YYYY-MM-DD`, retaining the precision actually
known. A year alone must not turn into an invented January date. A planned
graduation is not a completed degree; keep the student current until completion
is confirmed. A confirmed expected date may be described explicitly in `note`
when requested, without treating it as the actual graduation date.

For graduation, edit the **existing enrollment**, set `status: "graduated"`, set
its verified `endDate`, and supply the thesis title/URL when verified. Keep its
institution. It then leaves Current Students and appears in that university's
alumni group automatically. Do not create an additional alumni row or a new
person. For a later degree, create a new enrollment for the same person.

An `inactive` enrollment is not a confirmed completed degree, so it is retained in
data but is not displayed as a graduate. Current students and active projects
must belong to `studentInstitutionKey`, which supplies the current group heading;
the validator rejects mismatches rather than silently assigning the wrong school.
Alumni can belong to any declared institution, with empty groups omitted.

### Project membership fields and transitions

Project records have `key`, `personKey`, `institutionKey`, `status`, `startDate`,
and `endDate`, with optional `note`. Status is `active` or `past`. A verified future
end date can be recorded while status stays active. Closing a confirmed finished
membership sets `past` and its end date; it leaves the active display but remains
in data. Never delete or change the person's independent degree record as a side
effect. Conversely, graduation does not end project participation.

For example, a **synthetic** person may have an SNU master's enrollment and an
active project membership. Graduating that enrollment must add an SNU alumni
entry while retaining the project role. Ending the project later must leave the
SNU graduate record intact. The browser tests run this full sequence with a
synthetic person; no real student's data is changed for demonstrations.

### Verifying a thesis

When asked to find a thesis, prefer the official university repository or the
specifically relevant material supplied or connected for the task. Match author,
university, degree, and date. A similarly named author is insufficient evidence.
If the degree completion is confirmed but the title is not, record the confirmed
graduation with `thesisTitle: null` and report the missing title honestly. Do not
invent a title, copy a project title into a thesis field, or substitute another
person's work.

A verified thesis URL with an unknown title uses the neutral link label `Thesis`;
it must never produce an empty link or an invented title.

## Evidence and update record

Supported records can have `sourceUrls` containing public HTTP(S) references and
`verificationNote` describing the verified fact briefly. Keep a concise source
entry in `data/sources.md` for substantive researched updates. The source JSON,
generated pages, and relevant documentation must be committed together.

The repository and embedded page data are public. Record verified public-facing
facts; do not include private email bodies, message IDs, private attachment links,
credentials, or unrelated personal details. A supplied fact may be attributed to
the owner without reproducing the private message.

Each maintenance task should leave a clear commit description of the actual
change, the stable records affected, the views/CV variants affected, and the
validation performed. Explain unverified or deliberately deferred items in the
task response. KMS Discrete Mathematics renewal is currently deferred at the
owner's request; keep the existing published service dates until a new request.

## Required checks before publishing

1. Compare the changed records with the request and sources; preserve unrelated
   people, papers, dates, and selection decisions. Check for an existing record
   before adding one.
2. Run `npm run build` and `npm test`. Unknown field names, broken references,
   invalid states/dates, duplicate keys and publication identifiers must be fixed.
3. Run the real browser suite locally or in CI. It includes navigation, all
   timeline years, both All buttons, reload/history, mobile layouts, all CV modes,
   future publication/activity records, and the synthetic student lifecycle.
4. Inspect affected screen/PDF output. Full without Talks excludes only
   Presentations; Short excludes all research support. Verify exact inclusion and
   omission, as well as layout and pagination.
5. After deployment, verify the public website. Distinguish a saved commit,
   successful deployment, and a verified public interaction.

These procedures apply when the owner requests an update. They do not start
background monitoring or turn a tentative conversation into permission to publish.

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

## Regression lesson: hidden CV print DOM (2026-12-09)

The Academic Profile/CV consolidation introduced a browser-test failure
(run 48203133187, tests/browser.py line 683). The test used Playwright
get_by_role("heading", name=heading, exact=True) within #cv-print-content.
That print-only container is hidden/aria-hidden in normal screen mode, so
the default accessible-role query excluded its headings and returned an
empty date list even when the generated print DOM contained the records.
Do not mistake a hidden-element locator failure for a CV rendering failure.

The fix (commit 7a1ae55111427d0bf4ecaf9875cf93eb0179725f) scopes the locator
to #cv-print-content > .section and uses exact heading matching with
include_hidden=True. Require exactly one expected section, zero for an
intentionally excluded section, and compare the complete ordered date lists.
Include the CV mode, heading, actual and expected values in assertion errors.
Run 48204498063 subsequently passed the real-browser functional and
future-content regression step, confirming this fix.

For future browser tests, distinguish visible screen interactions from hidden
print DOM inspection. Use normal visibility checks for the screen; use explicit
DOM scope or include_hidden=True for print-only markup; then emulate print media
and generate actual PDFs to verify visible print output. Test all three modes,
including repeated switching and exact inclusion/exclusion. Never remove a
failed assertion just to pass CI. A separate visual-baseline comparison may
still fail for approved content/section changes; investigate that separately
and do not treat the browser functional pass as a full release pass.

## Validation redesign decision and unresolved release status (2026-12-09)

The owner authorized improving maintenance efficiency without changing accepted
site content/design. This is a proposed implementation plan, not a claim that
the new pipeline exists. Until implemented and verified, all existing required
checks remain mandatory.

- Always validate schema, unique keys/references, script syntax and byte-exact
  regeneration of all five delivery files. A docs-only change need not rebuild
  identical outputs, but must not alter production files.
- Classify changes mechanically from the actual git diff and changed JSON
  collections, not just a commit message or an AI's choice. Unknown changes
  default to the complete suite. Paper changes affect Home, Publications and
  CV; profile/service affects Profile and all CVs; organized events affect
  Profile and both Full CVs; student data affects Education; outreach affects
  Education only. Shared runtime/style/template changes default to full checks
  unless a narrowly verified exception is implemented.
- Use independent record inclusion, exclusion, order, links and duplication
  assertions on changed views. For PDFs check expected records and headings
  against actual extracted PDF text, not solely the hidden print DOM. Preserve
  logo location, blue rules, typography, page bounds and CV mode isolation.
- Retain strict visual comparison for unchanged regions. For approved content
  changes, compare stable design attributes and exact authorized record deltas,
  allowing resulting height/pagination differences. Never silently replace
  a baseline or blanket-skip a failed comparison. Retain historical baseline
  evidence. Establish any new approved baseline from independently validated
  content and design, with a documented diff and commit.
- Split the browser suite into focused checks with a full regression fallback;
  cache pinned browser dependencies where safe. Validate a candidate branch
  before production; only promote the exact tested commit. A gated Pages
  workflow is the desired end state, but the current branch-based Pages
  deployment is independent of CI. Do not claim the gate is active until tested.
- Record actual failures, root causes, fixes and evidence in this repository.
  Keep task completion claims separate for commit, tests, deployment, live
  browser and actual PDF review.

Current evidence: commit 6f5e664441b566239ba1c8b54fc2541d579523ab,
CI run 48204944437, Pages run 48204942413. Data/syntax/generated-page tests
and real-browser functions including future content passed; visual/PDF
comparison failed. Profile section consolidation changed its height; earlier
Media & Outreach additions changed Education height; CV heading/order changes
triggered old text/typography comparisons. No logo, blue-rule or page-bound
failure was reported. This is NOT proof of complete PDF content preservation
or visual correctness. Review current and baseline PDF artifacts and
independently check record preservation before accepting a new reference.
The validation artifact is 16239420014 (temporary retention). The proposed
selective pipeline and deployment gate are not yet implemented.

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
