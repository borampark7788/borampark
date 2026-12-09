# Site maintenance rules

## Mandatory entry point for every website task

For any owner request about borampark.com (including 홈페이지 수정, 홈페이지 기록,
홈페이지 설정, inspection, maintenance, or deployment), first read the latest
root AGENTS.md and docs/maintenance.md from the repository's current branch.
Read README.md and docs/architecture-review.md when the task concerns structure,
performance, settings or release. Never rely solely on a previous chat or an
old local copy. These repository instructions are the durable project record;
they do not grant permission beyond the owner's current request.

### Non-negotiable release gate

1. Read current main and identify the canonical source before editing.
2. Edit only the source, never a generated HTML file independently.
3. Regenerate all five outputs using the actual build algorithm. If execution
   is unavailable, reproduce its transformations exactly and verify with CI.
4. Inspect the diff for unrelated changes and include source and all affected
   outputs in a single atomic commit. Prefer a validation branch before main.
5. Require npm test (including build --check) and the browser suite; do not
   weaken assertions, change the approved baseline to hide regressions, or
   interpret skipped/pending tests as passed.
6. Verify Actions for the exact commit, then the Pages deployment for that commit,
   then the public URLs and affected interactions. Report each separately.
   If a check cannot be executed or a deployment is pending, say so explicitly.
7. For Media & Outreach, the current canonical content is in src/template.html
   (#miscellaneous), not data/site.json. Until a separately tested migration,
   update that single block, regenerate all five pages, and verify the three
   headings and actual changed records on Education, including after navigating
   there from each entry point. Never copy the block into individual outputs.
8. Do not use a successful write as evidence of a successful build or deploy.
   If CI fails, inspect the failing step/log and correct the cause; preserve the
   accepted design and unrelated content.

The current architecture and prioritized technical debt are recorded in
[docs/architecture-review.md](docs/architecture-review.md).

## Preserve the accepted website

The owner has approved the present design and feature set. Preserve the layout,
colors, typography, responsive behavior, wording, navigation, publication ordering,
and the accepted CV print formats. Do not add features or redesign the site as part of
content maintenance or stability fixes.

The owner subsequently authorized exactly three print/PDF design refinements:

- The authentic SNU blue emblem at the left of the first-page CV header.
- Blue divider lines in the printed CV.
- Slightly wider vertical gaps in the printed CV.

These refinements apply only to print/PDF output and are now part of the accepted
CV print design shared by all three variants. Preserve the screen design and all CV content, selection,
and ordering. Keep the emblem in the first-page header rather than repeating it
on later pages. Use the verified local `snu-logo.png`; never substitute a drawn,
generated, or unofficial approximation. Include this asset in isolated builds so
printing does not depend on a third-party image request.

The owner also explicitly authorized a third print option, `Full CV without
Talks`, placed between Full CV and Short CV. It is the same Full CV with only
the `Presentations` section omitted. Retain every other Full CV section,
publication, grant, and organized-event record with the same ordering and print
style. This button and variant are an authorized exception to the earlier
no-new-features constraint; they do not authorize other interface changes.

The owner subsequently requested that Short CV omit research support entirely,
and authorized the schema 2 maintenance structure for frequent content updates.
Both Full variants retain every grant. Preserve the existing visible design;
institution-aware alumni groups appear only when actual records require them.

## Edit the source, then generate every entry point

- Content lives in `data/site.json`.
- Runtime logic lives in `src/site.js`.
- Shared record/date presentation helpers live in `src/content-model.js`.
- The existing visual rules live in `src/styles.css`.
- Shared page markup lives in `src/template.html`.
- The verified SNU emblem used in the printed header lives in `snu-logo.png`.
- `index.html`, `publications.html`, `profile.html`, `education.html`, and `cv.html`
  are generated delivery files. Never patch them individually. Run `npm run build`
  and include all changed generated files with their source in the same commit.
- Keep the five public URLs and the existing legacy route/permalink compatibility.
  All entry points must use the same application program and data.
- There are no runtime package dependencies and no browser data-fetch step. Keep
  the generated pages self-contained so content and code cannot load out of sync.

## Publication and research updates

When the owner supplies material and asks for a site update, handle classification,
matching existing records, related page/CV propagation, and Short CV selection
review as parts of that task. Do not leave these as separate follow-up tasks for
the owner when the supplied or verified information is sufficient. This workflow
applies to requested maintenance; it is not a standing instruction to monitor
email, invent future activity, or publish changes outside the current request and
session authorization.

1. Verify bibliographic details supplied by the owner or authoritative sources.
   Do not invent dates, DOI/arXiv IDs, author names, status, or research activities.
2. Add/update the record once in `data/site.json`. Maintain author spelling and
   existing topic labels. `id` is an integer for published/accepted mathematics
   papers and explicit `null` for preprints/manuscripts. `year`/`month` are numbers;
   month `0` means unknown. Preserve the stable `key` when a preprint is accepted.
   Classify mathematics research in `papers`, mathematics-education articles in
   `education`, and textbook links in `textbooks`. Use the work's actual subject
   and publication information rather than its author or venue name alone.
3. Preserve existing publication numbers. New publication numbers must be unique.
   Do not duplicate a preprint as a separate published paper when promoting it.
   Match the supplied title/authors and verified DOI/arXiv identifiers against
   existing records before creating a new one. Update the existing preprint in
   place when acceptance or publication details arrive.
4. Use `firstSubmitted` only for the original verified arXiv v1 UTC date, never a
   revision date. Use `publishedDate` only when its exact publication date is
   verified. Preserve the current sorting rules.
5. Check the publication list, timeline, coauthor counts, permalink, BibTeX, and
   applicable education page after changes. Full CV must contain the new or
   updated publication, and Full CV without Talks must contain the same record.
   Both derive from the shared data.
6. Review `shortPublicationIds` whenever publications or research activity change.
   Preserve the current curated selection unless the new information warrants a
   revision under the owner's existing intent. Full CV contains all qualifying
   records; Short CV contains the selected published mathematics papers and the
   existing shared profile/education sections, with no research-support section. Do not silently
   replace this with an invented importance score or include every paper.
   Consider whether the new work belongs in the existing curated selection;
   report a justified selection change or that the selection was reviewed and
   retained. A preprint is not eligible for `shortPublicationIds` until published
   or accepted. Mathematics-education publications follow their existing shared
   CV section rather than the mathematics-paper selection list.
7. Update activity arrays in their intended display order. Most profile arrays
   are newest first, presentations retain chronological order, and printed CV
   records follow the current print sorter. Both Full variants include all grants;
   grant ordering has no effect on Short CV because it includes none.
8. If substantive public content changes, update the visible `Last updated` date
   in `src/template.html` and matching `sitemap.xml` dates using the owner's local
   date. A code-only repair need not change the content date.

### Planned and completed academic activity

Classify supplied appointments, awards, service, grants, organized seminars/
conferences/workshops, and presentations into their existing data collections.
Schema 2 uses named fields and stable `key` values. Never restore positional
records or regenerate keys when editing titles, dates, status, or affiliations.
See `docs/maintenance.md` for the record contracts and update procedures.
An organizing role belongs in the relevant activity collection; a presentation
with a talk title belongs in `talks`. Match an existing planned record before
adding a completed one, and keep distinct roles only when both are supported.
Distinguish attendance, organization, and speaking. Attendance alone must not be
listed under `Conferences and Workshops Organized` or converted into a talk.
Use the role established by the supplied material or verified evidence; if it is
unclear, resolve the missing fact rather than inventing a role to fit a section.

The owner has asked to defer the KMS Discrete Mathematics committee renewal.
Keep its existing service dates until a future owner request authorizes updating
the confirmed term. This does not defer the separately verified KSIAM term update.

Preserve supplied or verified dates and status. Mark a planned event as scheduled
when appropriate; remove or revise that status only when completion, cancellation,
or a date change is supported by new information. A date passing by itself does
not establish that the activity occurred. Keep unspecified dates unspecified.

Check the existing destination page and Full CV for every relevant update.
Full CV without Talks includes all Full CV activity except the `Presentations`
section. Short CV retains shared profile/service sections and selected papers,
without grants, long organized-events lists, or presentations.
Do not add a separate activity page or broaden a CV's scope implicitly.

The wording that Short CV is selected by AI describes the editorial selection
made during maintenance. The browser does not call an AI service. Keep selection
references synchronized and report which of the three CV variants includes each
updated item.

### arXiv announcement updates

When a pending preprint receives its verified arXiv identifier, update the same
paper record: set `arxiv`, remove `arxivPending` (or set it to `false`), and change
`venue` from `Manuscript` to `arXiv preprint`. Preserve its `key`, original
`firstSubmitted`, and unpublished `id: null`. The validator rejects an announced
ID combined with pending status or a stale Manuscript label. Check the website,
BibTeX, Full CV, and Full CV without Talks; Short CV continues to select
published/accepted mathematics papers only.

### Student updates

Current students, project members, and alumni are displayed on Education. None of
the three CV variants includes student sections. The schema separates `people`
(identity), `enrollments` (degree records), `projectMemberships` (project roles),
and `institutions`. Names come from `people`; do not maintain separate copies of
the same person's name in degree and project records.

Match the person's key, institution, and degree before editing. Different people
may share a name. A person can have several degree records and can be an Ajou
graduate while participating in an SNU project. Never infer that ending one role
ends another. Keep all existing stable keys.

Graduation updates the existing enrollment: set `status: "graduated"`, record the
verified `endDate`, and add the verified thesis title and public thesis URL when
available. Its institution stays attached to that degree. Rendering then removes
it from current students and places it in the correct university's alumni group.
Do not create a second alumni copy. `inactive` is for a degree record that ended
without a confirmed degree; it must not be represented as graduation.

Project membership has its own `active`/`past` status and start/end dates. A known
future end date can be recorded while a membership remains active; do not invent
completion merely because an estimated date passes. Retain past records when
closing a role. Dates may use YYYY, YYYY-MM, or YYYY-MM-DD according to the evidence;
unknown dates and unverified thesis titles stay `null`, not guessed text.

The owner's examples of a student's future graduation or a project member's end
date were illustrative, not instructions to change those real records. Apply
only an explicit actual update request. Test lifecycle changes with synthetic
people in isolated fixtures, never by altering real students as a demonstration.

For a requested thesis lookup, use the official university repository or the
specifically relevant supplied/connected material, then match author, degree,
institution, and date. Store only verified public-facing facts and public source
URLs; do not publish private email bodies, message IDs, or access credentials.

## Required validation

Publication list tabs (`Published`, `Preprints / manuscripts`, `Coauthors`, and
either `All`) start a fresh selection. Clear the previous year, author, paper,
topic, and search text before selecting the requested list, including when the
active tab is clicked again. Specific topics and search input add constraints to
the current selection. Home years, coauthor counts, and paper permalinks start
their own selection. Reload and browser history restore only the visited URL;
do not revive cleared filters from hidden state.

Run `npm run build`, `npm test`, and `npm run test:browser` for a runtime change.
For content changes, also run the same checks to catch malformed data and stale
generated pages. Use CI with a working Chromium when the local environment cannot
execute a browser; do not describe unrun checks as passed.

The owner's explicit regression checklist is:

- Parse JavaScript in source and all delivered pages.
- Test every year 2009–2026 through the home timeline and direct URL; 2024 has no
  published/accepted mathematics papers and its timeline button stays disabled.
  Extend coverage when later years appear.
- Test both independent `All` buttons. Each resets all publication filters.
- Reload after each reset, and confirm the old year/selection does not return.
- Test browser Back and Forward between home and year-selected publications.
- Test switching between coauthor and year filtering without stale selection.
- Test every year followed by each list tab, especially Home 2013 → Preprints,
  including reload and Back/Forward. Topics and search must still add constraints.
- Test desktop and mobile sizes, including horizontal timeline navigation.
- Preserve Full CV content and output, Short CV selection and output, and Full
  CV without Talks with only `Presentations` omitted. Switch among all three
  print buttons and verify that choosing one never changes the next variant's
  content. Use temporary publication/activity fixtures to verify shared updates;
  presentations must appear only in Full CV. Never publish fixture data.
- Test adding a synthetic current student/project member, graduating the SNU
  enrollment while retaining project participation, and closing the project
  while retaining the graduate record. Existing Ajou alumni must remain intact.
- Test that Short CV has no grant section or grant text while both Full variants
  retain every grant.

Also check direct visits to all five pages, topic/status/search intersections,
`Clear selection`, individual permalinks, citation copy, and print buttons.

For visual changes in a stability refactor, compare the prior and new rendering
and CV output. Record browser errors and test results. Validate the public site
after deployment; distinguish a saved commit, a successful deployment, and a
verified public interaction. Never report all three from a source-string check.

For the three authorized PDF refinements, preserve exact CV text and section/
publication order while checking the requested first-page emblem, blue rules,
and increased gaps. Preserve screen appearance except for the explicitly
requested third CV button. Old PDF pixel
equality is intentionally not an acceptance criterion for this design change;
inspect the resulting PDFs for missing content, clipping, awkward page breaks,
and an emblem repeated on later pages. Future stability-only work must preserve
the newly approved print rendering as well as its content.

## Permissions and release discipline

Honor the owner's current authorization in the conversation; do not ask again for
actions already authorized. Prepare and validate a coherent change before writing
to the production branch. Use a branch-head lease when updating the remote so a
concurrent change cannot be overwritten. Do not publish secrets, fixture records,
diagnostic screenshots, browser profiles, or generated test output.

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
