# Optional AI hints — private local use

The app remains plain HTML/CSS/JavaScript, opened directly in the browser.
**No application server, installation, or background service is added.**
Normal analysis, local hints, and PDF generation still work offline.

## Settings

Edit `app/settings.js` in your private copy:

```js
window.XamineSettings = Object.freeze({
  provider: "",
  apiKey: "",
  model: ""
});
```

All fields are empty by default. Supported providers are `openai` (Responses
API) and `google` (Gemini `generateContent`). Supply your own key and exact
text-model ID; the model must support structured JSON output. There is no
default model, automatic model lookup, key test, or request during setup.

Reload after editing. Reload discards imported data, so import it again.
If the file is absent, copy `settings.example.js` to `settings.js`.
Missing/blank/invalid settings leave the checkbox disabled with a German
explanation. Valid syntax does not prove that a key/model/account will work.

**The key is plaintext and browser-readable.** This is only for a private local
copy: do not host, publish, package, or share a populated settings file.
Use a restricted personal key with appropriate account limits.
`.gitignore` excludes `app/settings.js`, not the empty example. This does not
prevent manual copying, backups, extensions, or iCloud/cloud synchronization.
The project is not currently a Git repository.
**Daten verwerfen does not edit the settings file or delete the key.**

## Approval flow

1. Complete a normal analysis.
2. Optionally select **Zusätzliche KI-Hinweise in den Bericht aufnehmen**.
   Selecting it alone sends nothing.
3. Select **KI-Anfrage prüfen**.
4. Review the provider, model, destination, filtered summary, instructions,
   complete request body (without the authentication secret), and warnings.
5. Explicitly approve external processing of these non-confidential group
   values and acknowledge possible API costs.
6. Only **Freigeben und KI anfordern** sends one request.
7. Review the separately labeled, unverified hints before downloading a PDF.

The exact frozen body reviewed is sent with the provider/credential snapshot
from that preview. Each preview is single-use; retries require new approval.
Authentication uses a header, never a URL parameter, preview, report, or log.
The selected provider necessarily receives the key for authentication.

Checking the option or downloading a PDF never initiates an AI request.
During a request or failure, the normal PDF remains available without AI text.
Once hints are ready, the checked option includes their separate appendix.
Opting out clears the appendix. Editing the analysis invalidates AI hints;
navigation closes a pending consent preview. Late responses cannot attach to
a changed/discarded result.

Opting out, discarding, reloading, or leaving aborts pending requests.
This **does not retract sent data, delete provider copies, or guarantee no
charges**. Already-downloaded PDFs also remain on the device.

## Outbound data contract

The adapter constructs a new allowlisted summary, never a serialization of
the whole result, file, records, UI state, or local hint text.

Only selected platform/metric combinations qualify:

- At least **10** observations in the group and for the metric, complete coverage,
  and a single post/day scope.
- No conflicting snapshots or unresolved Facebook post/video overlap for that
  platform. These groups are withheld, not exported with their warnings removed.
- Observation **ranges** rather than exact counts (e.g. 20–29).
- Count metrics' means and weighted rates rounded to **two significant figures**.
- Curated platform/metric names, units, and rate definitions.
- Prior-period figures only when the local comparison checks pass and the prior
  metric separately meets size, completeness, and definition requirements.

Never included: raw records, post/account IDs, source filenames or counts,
names, captions, titles, links, exact dates or interval length, numeric totals,
medians, minima/maxima, individual values, arbitrary warnings, or withheld
small-group values derived by subtracting an overall total.

If nothing qualifies, the request button is disabled with an explanation.
Local results and PDF remain available.

These are disclosure-reduction rules, **not an anonymity or statistical
significance guarantee**. Rare groups, other knowledge, and repeated queries
can identify information. Do not approve confidential aggregates.
The provider also receives account/connection metadata such as an IP address,
and its retention/training/data-processing terms apply.

## Transport and output

Only these fixed HTTPS endpoints are allowed by the adapter and CSP:

- `https://api.openai.com/v1/responses`
- `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`

No automatic request, SDK, remote library, telemetry, arbitrary endpoint,
cookies, referrer, redirects, file upload, web-search tool, unsafe proxy, or
provider fallback. CORS/account/model failures show an error, not a bypass.
Requests have a 60-second timeout, 128 KiB response limit, and 3,000-output-token
cap. No fixed monetary ceiling is promised; costs depend on the account/model.
OpenAI uses `store: false`; this does **not** guarantee zero provider retention.

Responses must be complete JSON with up to eight short hints for approved
platform/metric pairs. Malformed/partial/refused/oversized output, unsupported
pairs, extra fields, credential echoes (including JSON-escaped ones), and
links/contact addresses are rejected. Raw provider error bodies are not shown.
Text is escaped, never executed as HTML. Unsupported PDF glyphs become `?`
without corrupting surrounding text.

The appendix states provider/model and **unverified interpretation**.
Format checks do not prove truth. There is no externally verified industry
benchmark feed, and prompts prohibit inventing benchmarks. Measured values and
local comparisons are unchanged; review AI claims yourself before sharing.

## Verification

Automated tests and browser checks use invented cohorts, dummy keys, and mocked
provider responses. No real key, dataset transmission, or billable live call
was used. Live provider/model availability and browser CORS compatibility have
not been established by these checks.

Official references:

- [OpenAI Responses API](https://platform.openai.com/docs/api-reference/responses/create)
- [OpenAI data controls](https://platform.openai.com/docs/guides/your-data)
- [Gemini generation](https://ai.google.dev/api/generate-content)
- [Gemini API key security](https://ai.google.dev/gemini-api/docs/api-key)

Review current provider terms and pricing before enabling a real account.
