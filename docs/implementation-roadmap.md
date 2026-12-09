# Local analysis roadmap

The agreed direction remains simple: **HTML, CSS, and plain JavaScript in
`app/`, opened directly in the browser without a server**. The original prototype
remains an unchanged reference.

## Implemented: interface and real imports

- Prototype-inspired responsive interface and browser navigation.
- Strict platform-name validation, real local file reading, and three platform
  parsers based on the provided structures.
- Local CSV and Excel support, with an offline pinned spreadsheet reader.
- Actual date/platform filtering and transparent metric calculations.
- Missing-data/coverage handling, deduplication, and source-scope warnings.
- Data-derived summaries rather than canned recommendations.
- Memory-only processing and an explicit discard action.
- Synthetic tests, without retaining source datasets as fixtures.
- User-requested local PDF reports containing aggregate results and data notes,
  no raw records or source filenames; locally bundled, licensed PDF writer.
- Local metric-by-metric explanations, averages/medians/ranges, and internal
  period comparisons with date, cohort, definition, and completeness checks.
- Optional AI hints using private local settings and a filtered, per-request
  consent preview. No application server or installation was added.
- Prototype-style demo login accepting all inputs, explicit German notices,
  and a separate provider/authorization interface. No database or real AD
  connection; see [demo-login.md](demo-login.md).

See [import-formats.md](import-formats.md) for the actual supported contract.

## Next: validate additional structures

- Obtain permission to inspect new export layouts and record **schemas**, not
  real datasets, in the specification.
- Add explicit parser support only with invented regression examples.
- Verify formulas and interpretation with the university's intended users.
- Expand identity/scope checks and source selection where exports overlap.
- Test broader browser and locale combinations, boundary dates, and larger
  permitted inputs without introducing persistent dataset storage.
- Consider supported PDF formats only after a separate reliability assessment.

## Optional future features — not implemented

- Further evidence-based recommendations, only when supported by real fields.
- Verified external comparisons only with compatible, reviewed benchmark
  sources; generated text is not a verified benchmark. Local insights remain
  offline; only separately approved AI summaries may leave the device.
- Further report formats or richer visualization, only on explicit request and
  without silently introducing raw dataset exports or automatic storage.
- Local background processing if permitted input sizes make rendering slow.

No hosted backend, database, app account system, or permanent dataset storage is
part of the application. External AI requests are opt-in only, using the user's
private API account. Do not silently introduce other services. Original private
reference exports and populated settings must not be bundled or committed.
The local demo login is not an app account system. A future real identity and
AD-group policy must replace the permissive demo and provide verified access;
it must not be inferred from this browser-only screen.
