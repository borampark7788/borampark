# Site maintenance rules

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

## Edit the source, then generate every entry point

- Content lives in `data/site.json`.
- Runtime logic lives in `src/site.js`.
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
   records; Short CV contains the selected published mathematics papers, the first
   grant, and the existing shared profile/education sections. Do not silently
   replace this with an invented importance score or include every paper.
   Consider whether the new work belongs in the existing curated selection;
   report a justified selection change or that the selection was reviewed and
   retained. A preprint is not eligible for `shortPublicationIds` until published
   or accepted. Mathematics-education publications follow their existing shared
   CV section rather than the mathematics-paper selection list.
7. Update activity arrays in their intended display order. Most profile arrays
   are newest first, presentations retain chronological order, and printed CV
   records follow the current print sorter. Keep the most recent selected grant
   first because Short CV uses `grants[0]`.
8. If substantive public content changes, update the visible `Last updated` date
   in `src/template.html` and matching `sitemap.xml` dates using the owner's local
   date. A code-only repair need not change the content date.

### Planned and completed academic activity

Classify supplied appointments, awards, service, grants, organized seminars/
conferences/workshops, and presentations into their existing data collections.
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
section. Short CV retains its existing scope: shared profile/service sections and
the selected grant, without the long organized-events or presentations lists.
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

Current students, project members, and alumni are displayed on the Education
page. None of the three current CV variants includes student sections; do not
promise that a student-list edit will add one to a CV.

When a student changes degree status or graduates, update the appropriate current
group and alumni record together, using only supplied or verified degree, date,
and thesis information. Check the old and new groups for unintended duplicate or
missing entries. A former student may legitimately also be a project member.

The existing alumni heading in `src/template.html` is explicitly `Ajou University`.
Before adding a Seoul National University graduate, review that institutional
label and the displayed grouping. Simply moving an SNU student into the current
`alumni` array would incorrectly place them under Ajou University. Do not make
that move without adjusting the relevant attribution to match the real records.
Institution-aware objects and named record fields remain structural improvement
proposals, not changes to apply implicitly during unrelated maintenance.

## Required validation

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
- Test desktop and mobile sizes, including horizontal timeline navigation.
- Preserve Full CV content and output, Short CV selection and output, and Full
  CV without Talks with only `Presentations` omitted. Switch among all three
  print buttons and verify that choosing one never changes the next variant's
  content. Use temporary publication/activity fixtures to verify shared updates;
  presentations must appear only in Full CV. Never publish fixture data.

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
