# Local import contract

Only the **column structures and value types** of the reference exports are
implemented here. No reference records, identifiers, captions, account names,
metric values, or copied datasets are included in the application or fixtures.

## Admission and lifecycle

- Filename must contain exactly one platform name: Instagram, Facebook, or
  LinkedIn. Matching is case-insensitive. Missing or ambiguous names are rejected
  **before reading contents**; there is no manual override.
- Accepted extensions: CSV, XLS, XLSX. XLS must be a binary OLE/BIFF workbook;
  XLSX must be a valid ZIP-based workbook. HTML renamed to XLS and PDF are not
  supported.
- The content must also match the named platform's known schema.
- Limits: 20 files, 10 MB per file, 50,000 records per file, 512 columns, and
  100,000 normalized records per session. Excel is limited to 10 sheets and
  bounded worksheet dimensions; declared decompressed XLSX contents above 40 MB
  are rejected.
- Files are read in memory, then reduced to IDs, account keys, date, content
  category, scope, source type, and necessary numeric metrics. Raw tables and
  workbook objects are not stored in application state.
- No dataset writes, uploads, browser storage, or fixture snapshots.
  An explicitly requested PDF download contains aggregate results only, no raw
  records or source filenames. Already-downloaded PDFs are not deleted by reset.
  Reference originals are not modified or deleted.

## Common decoding

CSV supports comma, semicolon, and tab delimiters, `sep=` declarations, UTF-8
with/without BOM, UTF-16 BOMs, and a Windows-1252 fallback. Quoted commas,
multiline fields, escaped double quotes, CRLF, and LF are handled explicitly.
Malformed quoting or incompatible row widths fail the file.

Column labels are matched after Unicode/whitespace/quotation normalization.
German reference labels are primary; selected explicit English aliases are
supported. A header can follow up to 29 preamble rows. Unknown structures are
not guessed from arbitrary row text.

Dates:

- Meta `Veröffentlichungszeit` and LinkedIn `Erstellt am`: month/day/year,
  optionally with time. These are export calendar dates, not dates guessed by
  the browser's locale.
- ISO year-month-day and German day.month.year are also recognized.
- Excel numeric dates use the workbook's 1900/1904 date system.
- Meta's `Datum` field can say `Gesamtlaufzeit`; it is **not** the publication
  date and is not used as a filter date.
- Impossible dates fail the file.

Counts must be finite, nonnegative, safe integers. Explicit zero is zero.
Blank, dash, and N/A cells remain null. Grouped thousands are accepted; invalid
numbers fail with a row/column error rather than becoming zero. IDs remain
strings and are not rounded through numeric conversion.

## Instagram

Required identity/date/reach fields:

- `Beitrags-ID`
- `Konto-ID`
- `Veröffentlichungszeit`
- `Reichweite`

Likes and shares must have known columns. Post and story layouts are distinguished
by their actual fields, not by whether the filename happens to say “Stories”.

| Metric | Mapping |
| --- | --- |
| Posts | One per unique imported post record |
| Reach | `Reichweite` |
| Views | `Aufrufe` |
| Post interactions | `„Gefällt mir“-Angaben` + `Geteilte Inhalte` + `Kommentare` + `Gespeicherte Inhalte` |
| Story interactions | `„Gefällt mir“-Angaben` + `Geteilte Inhalte` + `Antworten` |
| New followers | `Neue Follower`, if present |
| Clicks | `Link-Klicks`, if present |
| Rate | Complete interaction numerator ÷ reach × 100 |

If a required interaction component is missing or blank, that record's
interaction sum/rate remains missing. Navigation, sticker taps, and profile
views are not silently reclassified as link clicks.

## Facebook

Recognized fields:

- `Beitrags-ID` for posts or `ID des Videoelements` for video exports
- `Seiten-ID`
- `Veröffentlichungszeit`
- `Reaktionen, Kommentare und geteilte Inhalte`

| Metric | Mapping |
| --- | --- |
| Posts | One per unique imported post/video record |
| Views | Only `Aufrufe`, if present |
| Reach | Only an explicit `Reichweite` column; not invented from views |
| Interactions | Exported combined reactions/comments/shares |
| Clicks | Only explicit `Link-Klicks`, if present |
| Rate | Combined interactions ÷ generic views × 100 |

A video export with only `3-sekündige Videoaufrufe` does **not** supply generic
views, reach, or a views-based rate. Its post count and exported interactions can
still be used. No follower count is inferred.

## LinkedIn

The referenced XLS workbook contains `Kennzahlen` and `Alle Beiträge`, each with
a preamble before the header. Matching is by columns, not hard-coded sheet
position.

### Post table (preferred)

Expected columns:

- `Erstellt am`, `Link veröffentlichen`, `Impressions`
- `Klicks`, `Likes`, `Kommentare`, `Direkt geteilte Beiträge`
- Optional: `Aufrufe`, `Follower:innen`

The post link is the temporary record key, not rendered report content.
Interactions exclude clicks: likes + comments + directly shared posts.
The engagement numerator additionally includes LinkedIn content clicks, divided
by impressions. Empty follower/view values remain missing. Impressions are not
reported as reach.

### Daily table (fallback only)

Expected columns:

- `Datum`
- `Impressions (insgesamt)`, `Klicks (insgesamt)`
- `Reaktionen (insgesamt)`, `Kommentare (insgesamt)`
- `Direkt geteilte Beiträge (insgesamt)`

Use exported **total** columns once, not organic + sponsored + total together.
Scope is a day, not a post; post count remains unavailable.

If a workbook has both tables, use posts and report that the daily table was
not added. Separate daily and post files cannot be combined for LinkedIn in one
analysis; this would mix incompatible scopes and double count activities.

## Aggregation, gaps, and interpretation

- Apply selected platforms and inclusive dates to actual normalized records.
  Default to the full imported date range, not a hard-coded sample quarter.
- Content records use publication dates with cumulative export metrics. Daily
  records use activity dates. The UI explains the distinction.
- Deduplicate by platform + account key + scope + post ID (or day). A conflicting
  later-selected snapshot replaces the earlier snapshot, with a warning.
- Different Facebook post/video IDs cannot safely be assumed to identify the
  same content. Mixed source types produce an overlap warning, not speculative
  merging.
- Sum only present values. Incomplete sums are labeled “Teilwert” with known/
  total record coverage. A fully missing metric displays a dash, not zero.
- For a common rate definition, divide the summed numerators by the summed
  denominators; do not average row percentages. Mixed rate definitions have no
  combined percentage.
- Instagram reach, Facebook views, and LinkedIn impressions are different
  denominators. Their rates are labeled and are not directly comparable.
- Reported clicks also have platform-dependent meanings.
- Summed reach is not a deduplicated audience. Attributed new followers are not
  the follower total or net growth.
- No fake previous-period changes, department filtering, or unsupported local
  content-performance recommendations. Optional unverified AI output is a
  separate, explicitly authorized appendix; see [optional-ai.md](optional-ai.md).

Local insights now include per-platform means, medians, ranges, and guarded
comparisons to an immediately preceding, equally long imported interval.
These are descriptive publication-cohort comparisons, not activity trends or
industry benchmarks. See [local-insights.md](local-insights.md) for admission
checks, denominators, missing-value handling, and privacy boundaries.

## Verification without retaining source datasets

Regression fixtures are entirely invented and generated in memory, including
binary XLS/XLSX. The supplied reference files were additionally parsed together
in a local, in-memory check, without copying their records into tests or the app.

Browser tests use synthetic files rather than storing screenshots or snapshots
of real source records. Memory cleanup removes application references; browser
garbage collection and OS memory handling are outside the application's control.
