# Xamine

**Social-media reporting for university teams — Service Design and Innovation,
Group 1.**

Xamine demonstrates how university social-media teams could bring Facebook,
Instagram, and LinkedIn reports together, understand their performance, and
receive practical recommendations.

**Current stage:** `app/` performs local parsing and analysis of supported
Instagram, Facebook, and LinkedIn exports. It uses only explicitly imported real
data, with no sample-data fallback or permanent dataset storage. The preserved
prototype remains a separate demonstration reference.

## Open the application

Open **[app/index.html](app/index.html)** directly in a modern browser.
No server, installation, build step, or internet connection is required.
Keep the `app/` folder together when copying it.
Optional AI hints require internet access and your own configured API account;
the normal analysis and PDF remain offline.

The application follows the prototype's visual identity and journey, with
maintainable HTML, CSS, and plain JavaScript. It adds real platform parsers,
preserved selections, actual date/platform filtering, data-quality warnings,
and browser Back/Forward navigation. The Excel reader is bundled locally.

Start with the prototype-style **demo login** and select **Weiter**. Username
and password are prefilled; any input, even empty fields, is accepted. German
hints explain that database and AD-group connections are not implemented.
**Do not enter real credentials.** The app never reads/stores/transmits the
password; only a display name stays in page memory.

Choose your exports, continue to selection, and
select **Daten auswerten**. Each filename must contain exactly one of
**Instagram**, **Facebook**, or **LinkedIn**; missing/ambiguous names are rejected
with an error before contents are read. Unsupported structures are also errors.
No real account or password is needed. **Abmelden** clears the local demo
session and analysis data. A small authentication/authorization adapter is ready
for a future provider; actual AD group verification is not implemented.
See [the demo login contract](docs/demo-login.md).

Missing metrics are not invented. Partial aggregates and different rate
definitions are labeled. **Daten verwerfen** releases the session's imported
records and results. **Bericht herunterladen (PDF)** saves a local report with
the current period, selected metrics, platform values, and data-quality notes.
It contains no raw records or source filenames. Downloaded reports remain on
your device after discarding the application data.

The report and **Daten einordnen** include means, medians, ranges, and
interpretation hints for every selected metric. Previous-period comparisons use
matching imported data only; missing/partial/incompatible data produces an
explanation instead of a fabricated comparison. These calculations are local.
Optional AI hints are separate: configure `provider`, `apiKey`, and `model` in
**`app/settings.js`** (all empty by default). Until configured, the checkbox is
disabled with a German explanation. Only confirmation of a filtered-summary
preview sends an API request. OpenAI and Google Gemini are supported; there is
no industry benchmark feed.
See [local insight rules](docs/local-insights.md).
See [optional AI setup and privacy](docs/optional-ai.md) before configuring a key.
**Keys are plaintext and browser-readable: never share/host a populated copy.**
Git ignore rules do not prevent copying, backups, or cloud synchronization.

See [app/README.md](app/README.md) for functionality, limitations, and optional
developer checks.

See [docs/import-formats.md](docs/import-formats.md) for supported structures,
calculation rules, interpretation limits, and memory-only data handling.

## Open the original prototype

Open **[prototypes/index.html](prototypes/index.html)** in a modern web browser.
No installation, server, or build step is required.

The entire prototype is in this one HTML file, including its nine screens,
styling, fonts, icons, and logo. It can be copied on its own and used offline.
The former nine-page version and its ZIP have been removed. This single-file
prototype remains a design reference, separate from the application.

### Try the demonstration

1. Select **Weiter** on the login screen. Dummy or empty inputs work; do not
   enter real credentials.
2. Select **Weiter ohne Upload** to explore the sample-data journey.
3. Choose platforms and at least one KPI. Period and department controls
   demonstrate the intended selection experience.
4. For a direct success journey, choose one or two platforms and select
   **Weiter → Zur Analyse**.
5. View the example results, then select **Feedback ansehen** for recommendations.
6. Select **Neue Analyse** to return to the upload screen.

**Error and retry demonstration:** without an upload, selecting all three
platforms deliberately shows one failed example file. Follow
**Details ansehen → Zurück zum Upload → Weiter ohne Upload**, then continue
through selection and processing. The retry scenario succeeds.

**File-selection demonstration:** choose or drop dummy files whose names contain
`Facebook`, `Instagram`, or `LinkedIn`, for example `Instagram_Demo.csv`.
Only recognized platforms are available for selection. One platform is enough.
The picker accepts PDF, Excel, and CSV filenames, but file contents are not
parsed or sent to a service. A mixed selection with an unrecognized filename
demonstrates a failed file alongside the recognized platforms.

## Original prototype: what works—and what is simulated

| Feature | Current behavior |
| --- | --- |
| Navigation | Nine screens inside a single HTML file; no separate screen files are needed. |
| Login | Demonstration only; no accounts, authentication, or sessions. |
| File selection | Displays filenames and recognizes platform names; no real upload or content validation. |
| Progress and errors | Timed demonstration states, including failure and retry scenarios. |
| Results | Totals calculated from built-in example values for the selected platforms—not from uploaded reports. |
| Filters | Platform selection affects the demo. Dates, department, and KPI choices do not drive a complete real analysis. |
| Recommendations | Prewritten examples filtered by platform; no AI service is connected. |
| Downloads | Show a confirmation message only; no PDF or other file is generated. |
| Saved work | No persistent files, analysis history, or retained selections across a fresh start. |
| Help and legal information | Demonstration content, not verified support arrangements or a production privacy policy. |

These limitations describe the original prototype only. The separate
application now analyzes supported local files, without a backend or database.

## Project structure

```text
Xamine/
├── README.md
├── AGENTS.md                         Local project instructions
├── prompts.txt                       Local user-prompt history
├── .gitignore
├── app/
│   ├── index.html                    Open this for local import and analysis
│   ├── styles.css                    Brand styling and responsive layouts
│   ├── model.js                      Validation and real-data aggregation
│   ├── auth.js                       Demo session and future identity-provider seam
│   ├── insights.js                   Local averages, hints and internal comparisons
│   ├── ai.js                         Optional filtered, consent-gated AI requests
│   ├── settings.js                   Private AI provider/key/model; initially empty
│   ├── settings.example.js           Empty shareable settings template
│   ├── app.js                        Views and memory-only data lifecycle
│   ├── parsers/                      Instagram, Facebook, LinkedIn and import helpers
│   ├── report.js                     Local aggregate-only PDF report writer
│   ├── vendor/                       Local licensed Excel reader and PDF writer
│   ├── assets/                       Local logo, fonts, and font license
│   ├── tests/                        Optional developer checks
│   └── README.md
├── prototypes/
│   ├── index.html                    The single-file prototype
│   └── AGENTS.md                     Original prototyping brief
├── assets/
│   └── branding/
│       ├── Xamine.ai                 Editable Illustrator source
│       └── Xamine.png                Logo export
├── docs/
│   ├── project-analysis.md           Current assessment and maintenance notes
│   ├── implementation-roadmap.md     Next steps for local analysis
│   ├── import-formats.md             Supported schemas and calculation rules
│   ├── local-insights.md             Insight, comparison and privacy rules
│   ├── optional-ai.md                Optional AI setup and outbound data contract
│   ├── demo-login.md                 Demo behavior and future AD extension contract
│   ├── presentations/
│   │   └── Xamine_Prozess_und_Prompts.pptx
│   └── wireframes/                   Original nine-screen journey PDF
├── media/
│   ├── pitches/                      Three two-minute landscape videos
│   └── promo/                        30-second vertical social-media video
└── sample data files/                Private structure references; never bundled or auto-loaded
```

### Design and process materials

- [Wireframe PDF](<docs/wireframes/Wireframe_SoMe-Analyse-Tool_28-11-2026-KID M2 - Gruppe 1_area.pdf>) —
  the original nine-screen journey.
- [Process and prompts presentation](docs/presentations/Xamine_Prozess_und_Prompts.pptx) —
  nine slides on the AI-assisted creation process, prompts, and feedback.
- [Illustrator logo source](assets/branding/Xamine.ai) and
  [PNG export](assets/branding/Xamine.png).

### Videos

| File | Format |
| --- | --- |
| [Xamine_Pitch_SocialMedia_v2.mp4](media/pitches/Xamine_Pitch_SocialMedia_v2.mp4) | 2 minutes, 1920 × 1080 |
| [Xamine_Pitch_Xami.mp4](media/pitches/Xamine_Pitch_Xami.mp4) | 2 minutes, 1920 × 1080 |
| [Xamine_Pitch_Serioes.mp4](media/pitches/Xamine_Pitch_Serioes.mp4) | 2 minutes, 1920 × 1080 |
| [Xamine_Social_30s_9x16.mp4](media/promo/Xamine_Social_30s_9x16.mp4) | 30 seconds, 1080 × 1920 |

Filenames identify the variants; they do not establish which version has been
approved. Durations and dimensions were checked from the video containers, not
through an editorial or audio review.

## Sample exports and privacy

The [sample data files folder](<sample data files/>) contains four Facebook/
Instagram CSV exports and one LinkedIn XLS export. These files are reference
material for column structures and value types. They are not bundled, copied
into fixtures, saved as a dataset, or automatically loaded by the application.
To analyze a file, the user must explicitly select it. These files have not been
verified as anonymized; keep the originals private. The folder is excluded from
future Git tracking.

The application holds normalized data only in the open session's memory.
Removal, **Daten verwerfen**, reload, navigation away, and close discard the
respective application references. No raw dataset upload, database, browser
storage, or dataset write is performed. The optional AI can transmit only a
separately approved filtered summary; discard cannot delete provider copies.
Only an explicitly requested aggregate PDF report
is downloaded; it is not deleted by the app's discard action. Browser garbage
collection handles memory release.
The prototype's older help text is not the application's privacy implementation.

## Future implementation

See the [current project analysis](docs/project-analysis.md) and
[implementation roadmap](docs/implementation-roadmap.md).

The chosen architecture is a local browser application using HTML, CSS, and
plain JavaScript, with no server. The first real parsers and transparent metric
calculations are implemented. The prototype remains unchanged as a reference.

Next steps are to validate more export variants and review interpretation with
the intended users. Local aggregate PDF export is implemented; permanent dataset
storage is not. Real records must not be used as committed test fixtures.

## Local maintenance

- Develop the application in `app/`. Keep `prototypes/index.html` as the original
  reference; do not recreate the retired nine-page version.
- The project currently has no Git repository. `.gitignore` does not create
  version history, backups, or protection from iCloud synchronization.
- `prompts.txt` was restarted at the user's request with the restructuring
  request as **Prompt 1**. Append subsequent user-authored prompts verbatim in
  numbered order, following the root `AGENTS.md`.
- Prompt history and project instructions stay local. `prompts.txt` is excluded
  from future Git tracking; do not publish it or private sample exports.
