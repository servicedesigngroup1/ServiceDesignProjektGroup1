# Current project analysis

Updated: 9 December 2026.

## Application

**[../app/index.html](../app/index.html)** is a local browser application using
HTML, CSS, plain JavaScript, and a pinned local Excel-reading library. It opens
without a server, installation, build, account, or internet connection.
Only the optional, separately approved AI request needs internet access and
the user's configured API account.

It now imports actual Instagram, Facebook, and LinkedIn files. The preceding
UI-only sample mode was removed: no embedded metric fixtures, fake delays,
simulated errors, manual platform override, or sample-data fallback.
The first screen is a prototype-style **demo login**, not a sample dataset:
all inputs are accepted, with German notices that no database or AD group is
connected. Password values are never read. See [demo-login.md](demo-login.md).

## Implemented behavior

- Enforce exactly one platform name in the filename before reading contents.
- Parse the supported Meta post/story/video CSV structures and LinkedIn binary
  XLS/XLSX/CSV structures; reject a mismatched schema.
- Handle quoted/multiline CSV, encodings, numeric/null fields, dates, preamble
  rows, and workbook sheets.
- For LinkedIn workbooks, use post metrics without additionally summing the
  daily metrics sheet. Separate daily and content files cannot be added.
- Normalize only needed identities, dates, categories, and metrics in memory.
- Apply real date/platform filters and selected metrics.
- Count duplicate record keys once; disclose conflicting snapshots and
  unresolved Facebook post/video overlap.
- Label absent metrics and partial coverage rather than invent zeros.
- Show explicit platform-specific rate formulas and no mixed overall rate.
- Summarize actual imported data and its limitations rather than canned advice.
- Explain every selected metric with local means, medians, ranges, and
  interpretation hints. Compare against an immediately preceding equal-length
  window only when date, cohort, coverage, and definition checks pass.
- Discard application-held datasets on removal, reset, reload, navigation away,
  or close; prevent a pending import from restoring discarded state.
- Download a locally generated, paginated PDF of the current aggregate result,
  selected metrics, platform values, warnings, and calculation notes. No raw
  records, source filenames, or account/profile identifiers are included.
- Optional AI checkbox, disabled with German information until local provider,
  API key, and model settings are complete. Each request requires a new filtered
  summary preview and explicit external-processing/cost consent. No app server.
- In-memory demo sign-in/sign-out, public help/legal pages, and a separate
  identity-provider/authorization interface for a future AD-group integration.
  This is not actual authentication or access protection.

Details and interpretation rules:
[import-formats.md](import-formats.md), [local-insights.md](local-insights.md),
and [../app/README.md](../app/README.md).

## Privacy and reference materials

The files in `sample data files/` are local **format and type references only**.
No actual source records were copied into application code, fixtures, snapshots,
or new datasets. The application never automatically reads that folder. Tests
generate invented data in memory. The reference folder is excluded from future
Git tracking.

Runtime data remains only in the open page's memory. There is no upload,
browser storage, database, tracking, dataset write, or automatic report export.
Only clicking **Bericht herunterladen (PDF)** requests a report download.
Already-downloaded reports remain on the device after discarding session data.
Local hints need no AI. Optional OpenAI/Gemini hints transmit only the separately
approved filtered summary; no raw records are uploaded. Settings default to
empty. The private key file is plaintext and browser-readable; Git exclusion
does not protect against copying or cloud synchronization. Discard cannot delete
provider copies or edit the key file. Verified benchmark feeds are not implemented.
See [optional-ai.md](optional-ai.md).
Application reference removal is not a guarantee of physical memory zeroization;
browser garbage collection and OS memory behavior remain outside its control.

The following existing materials remain separate and unchanged:

- `prototypes/index.html`: original single-file click dummy with example data.
- `docs/wireframes/`: original nine-screen PDF.
- `docs/presentations/`: AI process and prompts presentation.
- `assets/branding/`: original Illustrator source and PNG logo.
- `media/pitches/`: three two-minute landscape videos.
- `media/promo/`: the 30-second vertical video.

The old nine-page prototype and ZIP remain removed. Root `AGENTS.md` continues
to govern local prompt logging; prototype-specific instructions do not define
the application architecture.

## Remaining limitations

- Only documented export structures are supported. Selecting a file extension
  is not proof of compatibility; PDF import is unsupported (PDF report download
  is supported).
- Missing metrics cannot be reconstructed. Views, impressions, reach, attributed
  followers, and different click definitions must not be conflated.
- Content publication dates select cumulative post metrics, not all activity
  occurring during that date interval.
- Different content IDs can prevent complete overlap detection between Facebook
  post and video exports. An explicit warning is shown.
- No invented department assignments or unsupported prior-period comparisons.
- No raw dataset export or automatic report storage; PDF downloads are explicit.
- Legal/operator information still needs review before public distribution.
- This project is not a Git repository; `.gitignore` is not a backup or protection
  from iCloud synchronization of the original project folder.

## Verification

The synthetic regression suite covers platform naming, schema matching, CSV
syntax/encodings, numeric/null/date handling, binary XLS/XLSX, workbook date
systems, table-scope separation, source limits, duplicate snapshots, real
filtering, coverage-aware sums/rates, escaping, local assets, and absence of
application dataset persistence and unintended network calls.
Report tests additionally verify selected-metric snapshots, missing/partial
values, warnings, aggregate-only content, actual compressed PDF text, pagination,
German punctuation, and the pinned PDF-writer checksum.
Insight tests cover fractional means, median/range, weighted rates,
percentage-point changes, calendar/DST boundaries, zero baselines, partial/missing
metrics, changed cohorts, LinkedIn identity limitations, overflow, tiny values,
and shared PDF/UI explanations without raw identifiers.

All five supplied files were additionally parsed and analyzed together in a
local in-memory check, without copying their records into tests or emitting
their calculated values.

Browser checks use synthetic files for real import, errors, filtering, results,
reset, and layout validation. PDF checks confirmed a completed browser download,
result/feedback download controls, generation and handoff failure recovery,
temporary URL cleanup on discard, empty-range exports, and layouts at 320, 375,
768, and 1280 pixels. Native PDFKit independently parsed and rendered the
downloaded synthetic report, confirming German text and aggregate totals.
The enriched report was also downloaded, independently parsed and rendered;
its means/medians, percentage and percentage-point comparisons, and page margins
were checked. Expanded hint layouts fit the tested widths, and changing
period/metrics or reloading does not retain stale comparisons.
The AI review added regressions for JSON-escaped key echoes and ambiguous-source
suppression. Browser checks use dummy settings and mocked replies: no automatic
requests, exact preview/consent, escaped output, optional PDF annex, failure
fallback, abort/late-result guards, and responsive consent dialogs. Expanded local
explanations and focus survive AI updates; navigation clears pending consent.
No live paid provider call was made.
All **85 automated tests pass**. Native PDFKit also verified the final appendix
layout: complete short hints stay together on a separate page, measured totals
are unchanged, text remains within margins, and source identifiers/credentials
are absent from the synthetic report.

These are targeted checks, not a complete security,
accessibility, or production-readiness certification. OpenCode's local-file
preview is used because the separate Chrome CLI runner blocks `file://`.

Video metadata was previously inspected; the videos were not watched or
transcribed. Their editorial claims have not been independently validated.
