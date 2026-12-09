# Xamine — local import and analysis

Open **[index.html](index.html)** directly in a modern browser. No server,
installation, build step, or internet connection is required. Keep this folder
together when copying it.
AI is optional and requires internet access plus a private configured API account.
Do not share a copy containing a real key in `settings.js`.

## Use your own data

1. On the prototype-style demo login, select **Weiter**. The prefilled fields
   can be changed or emptied; all inputs are accepted. No database or AD group
   is connected. **Do not enter real credentials.** Then select your export files.
2. Each filename **must contain exactly one** of `Instagram`, `Facebook`, or
   `LinkedIn`, case-insensitively. A missing or ambiguous name is an error.
3. Files are parsed locally. Errors identify the affected file and structural
   problem; invalid files are not included in results.
4. Continue with successfully imported files, select dates, platforms, and
   available metrics, then select **Daten auswerten**.
5. View results and **Daten einordnen** for evidence-based summaries and data
   limitations, with an explanation for every selected metric.
6. Select **Bericht herunterladen (PDF)** from results or feedback to save the
   current aggregate analysis locally.
7. Use **Daten verwerfen** to clear imported records and results from the app.
   PDFs you already downloaded remain on your device.

There is **no sample-data mode, manual platform override, artificial processing
delay, or simulated error scenario**. Dates and platform choices filter actual
records. A filter with no matching records shows an empty result, not example
values.

## Supported structures

| Platform | Supported reference structure |
| --- | --- |
| Instagram | Meta post and story CSV: post/account IDs, publication time, reach, likes, shares, and format-specific comments/saves or replies. |
| Facebook | Meta post and video CSV: post/video and page IDs, publication time, reported views and/or interactions. |
| LinkedIn | Binary XLS, XLSX, or CSV with post metrics or daily metrics. When a workbook includes both, the post sheet is used without adding the daily totals. |

The parsers recognize column structures rather than trusting filenames alone.
Renaming a different platform's file does not make its contents valid.

See [the import specification](../docs/import-formats.md) for columns, date and
number handling, exact metric definitions, deduplication rules, and limits.
PDF is not supported. Other export layouts require explicit parser support.

## Reading the results

- Missing fields remain missing and appear as **—**, never invented zeros.
- Aggregates with incomplete coverage are prominently labeled **Teilwert** and
  state how many records provide the metric.
- Reach is summed per record; it is **not** a deduplicated audience.
- Generic views, video-specific views, and LinkedIn impressions are not
  interchangeable.
- Clicks mean Instagram link clicks or LinkedIn content clicks, not one uniform
  cross-platform event.
- Interaction-rate formulas are shown in the UI. Different denominators are
  **not** combined into a single cross-platform rate.
- The publication-date filter selects posts with cumulative exported values.
  It does not claim that all their engagement happened during the filter period.
  LinkedIn daily tables instead use activity dates.
- No invented department assignments, follower totals, growth comparisons,
  posting-time claims, or prewritten success recommendations are shown.

Exact duplicate record keys are counted once. Conflicting snapshots use the
last-selected file with a warning. Different Facebook post/video IDs can describe
the same content; this cannot be resolved safely by guessing, so mixed source
types produce an explicit overlap warning.

## No dataset storage

The project-root sample files are **structure references only**. They are never
automatically loaded, bundled, copied into fixtures, or used to prepopulate the
application. Original files remain untouched.

During an explicit import, raw file contents are read temporarily in memory.
After parsing, the app retains only the necessary record identifiers, dates,
content categories, and numeric metrics for the open session. Descriptions,
titles, profile names, and report text are not retained as content.
LinkedIn post links are used only as in-memory deduplication keys.

There are no raw dataset uploads, analytics, cookies, browser storage, database,
or automatic dataset exports. Optional AI makes a network request only after
approval of its filtered-summary preview; no other network feature is used.
Reset, removal, navigation away, reload,
and close release application references to the respective data. Pending imports
cannot restore a discarded session. Browser garbage collection handles actual
memory reclamation; secure physical zeroization or OS swap behavior cannot be
guaranteed by a web application.

## PDF reports

**Bericht herunterladen (PDF)** creates a real, selectable-text A4 PDF entirely
locally, with no print dialog, server, or internet dependency. It contains:

- Selected period and platforms, export time, source count, and record counts.
- Only the selected metrics, overall and for each selected platform.
- Missing-value explanations and partial-value coverage, including in an empty range.
- Import/deduplication warnings, calculation rules, and interpretation limits.
- Per-platform means, medians, ranges, and metric-specific hints; weighted
  rates are not averaged.
- Internal previous-period comparisons when the imports pass date, cohort,
  definition, and coverage checks; otherwise a reason, never an invented baseline.
- Page numbers and continuation headings for longer reports.

The report uses the completed analysis, not an edited-but-not-yet-run selection
or the chart's current display metric. It includes no raw records, IDs, account
names, post links, captions, profile name, or source filenames. It is an aggregate
report, **not an export of the imported dataset**. Do not treat aggregates as
automatically anonymous; decide consciously before sharing.

Only clicking the report button requests a download. The browser controls its
final save location and may ask for confirmation. Temporary PDF Blob URLs expire
after a minute or when data is discarded/the page is left. A generation failure
shows a retry message without clearing the analysis.

The downloaded file is named `Xamine-Bericht_YYYY-MM-DD_YYYY-MM-DD.pdf`.
Discarding data, reloading, and closing do not delete copies already downloaded.
No automatic report storage or raw dataset export is implemented.

## Demo login

The centered login form includes a username, password visibility toggle,
prefilled demo values, and German notices about the missing database/AD
connection. It is not access protection. The password is never read, stored, or
transmitted; the adapter receives only a username hint. The display name remains
in page memory, never in the report or AI summary.

**Abmelden** clears both the demo session and imported analysis data. **Daten
verwerfen** clears data without signing out. Reload/leaving requires a new demo
sign-in. Help/legal information remains public.

`auth.js` separates sign-in, access authorization, session display metadata, and
sign-out so a future provider and AD-group policy can replace the demo adapter.
No actual directory integration is implemented.
See [demo login and extension contract](../docs/demo-login.md).

See [local insights and comparison rules](../docs/local-insights.md).
These calculations remain local. The optional AI appendix is separate and
unverified; it cannot change measured values or create a verified benchmark.

## Optional AI

Edit **`settings.js`**: `provider` (`openai` or `google`), `apiKey`, and `model`.
All are empty by default. Without complete valid settings, the checkbox stays
disabled with a German explanation. The normal PDF still works. If missing,
copy the empty `settings.example.js` to `settings.js`.

The checkbox alone sends nothing. Select **KI-Anfrage prüfen**, review the
filtered group summary and complete request body, explicitly approve external
processing/costs, then select **Freigeben und KI anfordern**.
Only complete, unambiguous groups of at least 10 records qualify, with rounded
averages/rates and count ranges. No raw identifiers, filenames, texts, dates,
medians, or individual-value ranges are sent.

The key is **plaintext and browser-readable**, excluded from Git but not from
manual copying or cloud backups. Keep this copy private and unhosted. Discarding
data does not edit the key file, retract requests, or delete provider copies.
Aggregation is not guaranteed anonymity; approve only non-confidential values.
Read [the full AI contract and limitations](../docs/optional-ai.md).

## Files and maintenance

```text
index.html         Local document shell and deferred scripts
styles.css         Prototype-inspired styling and responsive layouts
model.js           Selection validation and aggregation; no dataset fixtures
auth.js            In-memory demo sign-in and future provider/authorization interface
insights.js        Local metric explanations, distributions and period comparisons
ai.js              Filtered summaries, explicit consent and provider adapters
settings.js        Private provider/API key/model; empty by default
settings.example.js Shareable empty settings template
app.js             Views, in-memory lifecycle, import and analysis actions
report.js          Aggregate-only PDF content and paginated rendering
parsers/
  common.js        Filename validation, CSV decoding, dates, numeric fields
  instagram.js     Instagram post/story parser
  facebook.js      Facebook post/video parser
  linkedin.js      LinkedIn content/daily parser
  import.js        File/byte import and Excel adapter
vendor/sheetjs/    Pinned local Excel reader, license, source and checksum
vendor/jspdf/      Pinned local PDF writer, license, source and checksum
assets/            Original branding and locally bundled licensed fonts
tests/             Entirely synthetic regression tests; not loaded by the UI
```

Scripts are ordinary deferred scripts, not modules, so there is no development
server. SheetJS CE 0.20.3 is vendored locally solely for Excel reading, jsPDF
4.2.1 for report generation. No runtime CDN, package manager, or framework is
required.

Optional developer tests, using an existing Node installation from project root:

```sh
node --test app/tests/*.test.cjs
```

Tests generate invented records and Excel workbooks in memory. They do not read,
snapshot, or copy the project's reference datasets.

Font license: [Inter and Oswald, SIL OFL](assets/fonts/OFL.txt).
Excel reader: [SheetJS source, version and license](vendor/sheetjs/README.md).
PDF writer: [jsPDF source, version and license](vendor/jspdf/README.md).
The original `../prototypes/index.html` remains an unchanged design reference.
