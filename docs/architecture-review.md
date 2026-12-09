# Architecture review and maintenance decisions — 2026-12-09

## Scope
Review of current main after outreach synchronization, based on the actual
source files, build script, data validator, tests and release runs. No visible
design or behavior changes are authorized by this review.

## Keep
- Dependency-free Node build; five self-contained static HTML entry points.
- Schema 2 named records and stable keys; separate identity, enrollment and
  project membership; shared CV and publication data.
- Strict data validation, exact generated-file checks, browser and PDF tests.
- Lazy page rendering and existing URL/filter compatibility.

## Technical debt (in priority order)
1. Release gate: Pages deployment and stability checking ran independently
   for commit e225a60675c6b449d9482cd4dedcb1160ae008db. A successful deploy is
   therefore not evidence of a successful full test suite. Prefer validating
   an exact candidate on a branch before main; consider a gated Pages workflow
   only as a separately authorized/tested infrastructure change.
2. Media & Outreach is hard-coded in src/template.html (#miscellaneous), while
   most frequently edited content is structured in data/site.json. For future
   frequent updates, migrate it to named validated records and a renderer with
   a migration regression proving identical headings, order, dates, links,
   nested achievements and screen/print behavior. Until then template is its
   canonical source. Do not invent CV inclusion for outreach.
3. src/site.js (456 lines, ~29k characters) combines routing, publications,
   rendering, CV and visitor statistics. Some functions are dense one-liners.
   Prefer incremental readability improvements and pure helpers when touching
   a subsystem; do not rewrite everything or introduce a framework merely for
   modularity. Preserve the existing global-script concatenation contract unless
   the build and tests are deliberately adapted together.
4. Repeated configuration: page route/title definitions in build.mjs and site.js,
   and math topic definitions in validator and runtime. Consider a single
   shared configuration when changing these areas. Keep ordering and URLs.
5. Five self-contained HTML outputs repeat roughly 121k characters each.
   This is deliberate release consistency, not five manually maintained
   sources. For this small site the cost is modest; do not introduce runtime
   fetching or cache-version hazards merely to remove generated duplication.
6. Tests/browser.py is substantial (~954 lines). Keep behavior and visual/PDF
   checks, but distinguish intentional content changes from design regressions.
   Add targeted outreach and post-deployment smoke checks. Never regenerate an
   approved baseline just to obtain a passing test.
7. Visitor stats depend on an external service; existing error fallback is
   appropriate. Treat availability as separate from core site functionality.
8. README and AGENTS historically describe content as all in site.json; outreach
   is an exception, documented explicitly here and in the maintenance entry gate.

## Mandatory workflow
Read AGENTS.md first, then docs/maintenance.md; use canonical source only;
regenerate every output; inspect diff; validate exact commit; check deployment
and live URLs. No per-page patching. No fixture data in production. No
unrequested feature or content edits. Record evidence and unresolved checks.

## Review limitations
Static source inspection and observed CI status are not a performance benchmark,
a complete dead-code/security audit, or a live browser test. No claim of measured
load time, complete test coverage, or zero bugs. Recommendations above are
prioritized proposals rather than implemented refactors.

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
