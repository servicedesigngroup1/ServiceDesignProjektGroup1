(function () {
  "use strict";
  const M = window.XamineModel, Import = window.XamineImport;
  const auth = window.XamineAuth.createClient();
  const $ = id => document.getElementById(id), esc = M.escape;
  const routes = ["start", "upload", "auswahl", "verarbeitung", "ergebnis", "feedback", "hilfe", "impressum", "fehler"];
  const steps = [["upload", "Import"], ["auswahl", "Auswahl"], ["verarbeitung", "Auswertung"], ["ergebnis", "Ergebnis"], ["feedback", "Feedback"]];
  const datasets = new Map(); // Only normalized, needed fields; memory only. Never browser/disk storage.
  const reportDownloads = new Map(); // Temporary Blob URLs; release after handoff or discard.
  const freshAI = () => ({ enabled: false, status: "idle", result: null, error: "", controller: null, preview: null });
  let ai = freshAI(), aiGeneration = 0;
  let state = M.createState(), route = "", lastWorkRoute = "start", pendingNotice = "";
  let importGeneration = 0, analysisGeneration = 0, analysisTimer = null;
  let loginGeneration = 0, loginController = null, passwordVisible = false;
  const paths = {
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>', back: '<path d="M19 12H5m6-6-6 6 6 6"/>',
    upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/>', file: '<path d="M14 3H6v18h12V7Zm0 0v5h4M9 13h6m-6 4h6"/>',
    check: '<path d="m5 12 4 4L19 6"/>', close: '<path d="m6 6 12 12M6 18 18 6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    "eye-off": '<path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2C5.2 6.3 2 12 2 12s3 7 10 7a10 10 0 0 0 4.1-.9M14.1 5.2C18.8 6.3 22 12 22 12a19 19 0 0 1-3.1 4.1"/>',
    heart: '<path d="M20 5c-3-3-6-1-8 1-2-2-5-4-8-1-4 4 1 9 8 15 7-6 12-11 8-15Z"/>',
    people: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m2-16a3 3 0 0 1 0 6m4 10v-3a6 6 0 0 0-3-5"/>',
    cursor: '<path d="m5 3 14 10-7 1-3 7Z"/>', shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8 12 3 3 5-6"/>',
    chart: '<path d="M4 3v18h17M8 16v-5m5 5V6m5 10V9"/>',
    spark: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/>',
    warning: '<path d="m12 3 10 18H2Z"/><path d="M12 9v5m0 3h.01"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
  };
  function icon(name, cls = "") { return `<svg viewBox="0 0 24 24" aria-hidden="true" class="${cls}">${paths[name] || paths.info}</svg>`; }
  function mark(key) { return `<span class="platform-mark" aria-hidden="true">${M.platforms[key].short}</span>`; }
  function link(target, label, style = "button button-light", symbol = "") { return `<a class="${style}" href="#${target}">${symbol ? icon(symbol) : ""}${label}</a>`; }
  function note(text) { return `<div class="inline-note">${icon("info")}<p>${text}</p></div>`; }
  function heading(title, description = "", back = "") { return `<div class="page-heading">${back ? link(back, "Zurück", "back-link", "back") : ""}<h1>${title}</h1>${description ? `<p>${description}</p>` : ""}</div>`; }
  function selectedNames(keys) { return keys.map(key => M.platforms[key].name).join(", "); }
  function dateLabel(selection) { return `${M.formatDate(selection.from)} – ${M.formatDate(selection.to)}`; }
  function fileSize(bytes) { return bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB`; }
  function readyFiles() { return state.files.filter(file => file.status === "ready" && datasets.has(file.id)); }
  function announce(message) { $("notice").textContent = message; }
  function invalidateAnalysis() {
    resetAI();
    analysisGeneration++;
    window.clearTimeout(analysisTimer); analysisTimer = null;
    state.processing = null; state.result = null;
  }
  function closeAIPreview() {
    ai.preview = null;
    const dialog = $("ai-dialog");
    if (dialog?.open) dialog.close();
    dialog?.replaceChildren();
  }
  function resetAI() {
    aiGeneration++; ai.controller?.abort();
    closeAIPreview(); ai = freshAI();
  }
  function discardData() {
    importGeneration++; invalidateAnalysis(); datasets.clear();
    for (const [url, timer] of reportDownloads) { window.clearTimeout(timer); URL.revokeObjectURL(url); }
    reportDownloads.clear();
    const name = state.name;
    state = M.createState(); state.name = name;
  }
  function canUseFiles() { return readyFiles().length > 0 && !state.files.some(file => file.status === "reading"); }
  function canVisit(target) {
    if (!["start", "hilfe", "impressum"].includes(target) && !auth.getSession()) return false;
    if (target === "auswahl") return canUseFiles();
    if (target === "verarbeitung") return Boolean(state.processing);
    if (["ergebnis", "feedback"].includes(target)) return Boolean(state.result);
    if (target === "fehler") return state.files.some(file => file.status === "failed") || state.processing?.status === "failed";
    return true;
  }
  function navigate(target, replace = false) {
    if (!routes.includes(target)) return;
    if (replace) { window.history.replaceState(null, "", `#${target}`); render(); }
    else if (location.hash === `#${target}`) render();
    else location.hash = target;
  }
  function renderProgress() {
    const active = route === "fehler" ? 0 : steps.findIndex(step => step[0] === route);
    $("progress").hidden = active < 0;
    if (active < 0) return;
    $("progress").innerHTML = `<ol>${steps.map(([target, label], index) => `<li class="${index < active ? "done" : ""}"><button type="button" class="step" data-route="${target}" ${canVisit(target) ? "" : "disabled"} ${index === active ? 'aria-current="step"' : ""}><span class="step-number">${index < active ? icon("check") : index + 1}</span><span>${label}</span></button></li>`).join("")}</ol>`;
  }
  function loginView() {
    passwordVisible = false;
    return `<section class="login-screen" aria-labelledby="login-title"><div class="login-heading">
      <img src="assets/xamine.png" alt="" width="96" height="96">
      <h1 id="login-title">Willkommen!</h1><p>Deine Social-Media-Daten,<br>verständlich analysiert.</p><span class="tag tag-sample login-mode">Demo-Anmeldung</span></div>
      <form id="login-form" class="panel login-form" autocomplete="off" novalidate aria-describedby="login-demo-note login-privacy-note">
        <div><label for="login-username" class="field-label">Benutzername</label>
        <input id="login-username" type="text" value="demo.user" maxlength="120" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="login-demo-note"></div>
        <div><label for="login-password" class="field-label">Passwort</label><div class="password-field">
        <input id="login-password" type="password" value="demo-passwort" autocomplete="off" aria-describedby="login-privacy-note">
        <button type="button" class="icon-button password-toggle" data-action="toggle-password" aria-label="Passwort anzeigen" aria-controls="login-password" aria-pressed="false">${icon("eye")}</button></div></div>
        <button id="login-submit" class="button button-dark button-wide" type="submit">Weiter ${icon("arrow")}</button>
        <div class="login-demo-note"><strong>Demo-Anmeldung – noch nicht angebunden</strong>
        <p id="login-demo-note">Noch nicht mit einer Datenbank oder einer Active-Directory-Gruppe verbunden. Beliebige Eingaben werden akzeptiert – auch leere Felder. Aktuell kein echter Zugriffsschutz.</p>
        <p id="login-privacy-note">Bitte keine echten Zugangsdaten eingeben. Das Passwort wird nicht geprüft, gespeichert oder übertragen. Der Benutzername dient nur zur Anzeige in dieser Sitzung.</p></div>
        <p id="login-error" class="error-text" role="alert"></p>
      </form><p class="login-legal">${link("impressum", "Impressum & Datenschutz", "text-link")}</p></section>`;
  }
  function cancelLogin() {
    loginGeneration++; loginController?.abort(); loginController = null;
    passwordVisible = false;
    auth.clear();
    if ($("login-password")) $("login-password").value = "";
  }
  async function signIn() {
    if (loginController || route !== "start") return;
    const generation = ++loginGeneration;
    loginController = new AbortController();
    const signal = loginController.signal, usernameHint = $("login-username").value;
    $("login-password").value = ""; // Do not read or forward this demo-only value.
    $("login-submit").disabled = true; $("login-submit").textContent = "Anmeldung läuft …";
    $("login-form").setAttribute("aria-busy", "true"); $("login-error").textContent = "";
    try {
      const session = await auth.signIn({ usernameHint }, { signal });
      if (generation !== loginGeneration || signal.aborted || route !== "start") return;
      if (!session) throw new Error("Keine Sitzung.");
      loginController = null;
      discardData(); state.name = session.displayName;
      pendingNotice = "Demo-Anmeldung erfolgreich. Deine Eingaben wurden nicht geprüft; Datenbank und AD-Gruppe sind noch nicht angebunden.";
      navigate("upload", true);
    } catch {
      if (generation !== loginGeneration || signal.aborted || route !== "start") return;
      $("login-error").textContent = "Die Anmeldung konnte nicht abgeschlossen werden. Bitte versuche es erneut. Diese Version verwendet nur eine lokale Demo-Anmeldung.";
    } finally {
      if (generation === loginGeneration) {
        loginController = null;
        if ($("login-submit")) { $("login-submit").disabled = false; $("login-submit").innerHTML = `Weiter ${icon("arrow")}`; $("login-form").removeAttribute("aria-busy"); }
      }
    }
  }
  async function signOut() {
    cancelLogin(); discardData(); state.name = ""; lastWorkRoute = "start";
    // signOut clears locally before awaiting the future provider.
    const operation = auth.signOut();
    pendingNotice = "Abgemeldet. Eingelesene Daten, Ergebnisse und KI-Hinweise wurden aus der Anwendung entfernt.";
    navigate("start", true);
    try { await operation; }
    catch { if (!auth.getSession()) announce("Lokal abgemeldet. Eine zentrale Abmeldung konnte nicht abgeschlossen werden."); }
  }
  function fileRows() {
    return state.files.map(file => `<li class="file-row">
      ${icon("file")}<div><p class="file-name">${esc(file.name)}</p><p class="file-detail">${fileSize(file.size)} · ${M.platforms[file.platform].name}</p>
      <div class="space-top">${file.status === "reading" ? `<span class="tag">${icon("clock", "spinner")} Wird lokal eingelesen</span>` : file.status === "failed" ? `<span class="tag tag-error">Import fehlgeschlagen</span><p class="error-text">${esc(file.error)}</p>` : `<span class="tag tag-success">${file.summary.count} ${file.summary.count === 1 ? "Datensatz" : "Datensätze"} eingelesen</span><p class="file-detail">${dateLabel(file.summary)}</p>`}</div>
      </div><button type="button" class="icon-button" data-action="remove-file" data-id="${file.id}" aria-label="${esc(file.name)} entfernen">${icon("close")}</button>
    </li>`).join("");
  }
  function rejectedView() {
    return state.rejections?.length ? `<div class="callout-error" role="alert"><h2>Diese Dateien wurden abgelehnt.</h2><ul class="import-errors">${state.rejections.map(item => `<li>${item.name ? `<strong>${esc(item.name)}</strong>` : ""}<p>${esc(item.error)}</p></li>`).join("")}</ul></div>` : "";
  }
  function uploadView() {
    const reading = state.files.some(file => file.status === "reading"), failed = state.files.filter(file => file.status === "failed").length;
    return `${heading("Deine Reports. Ein Überblick.", "Importiere deine Exporte. Der Plattformname im Dateinamen ist verpflichtend.")}
      <div class="workspace"><div><section class="panel panel-pad offset-panel" aria-label="Dateiimport">
        <div id="drop-zone" class="drop-zone"><span class="upload-icon">${icon("upload")}</span><h2>Reports hier ablegen</h2>
        <p class="small muted">CSV, XLS oder XLSX · höchstens 10 MB je Datei</p>
        <button type="button" class="button button-dark" data-action="choose-files">Dateien auswählen</button>
        <input type="file" id="report-files" multiple accept=".csv,.xls,.xlsx" hidden>
        <p class="small muted">Dateiname mit Instagram, Facebook oder LinkedIn.<br>Beispiel für einen Namen: Instagram_Report.csv</p></div>
        ${rejectedView()}
        ${state.files.length ? `<div class="files-heading"><h2>Deine Quellen</h2><span class="tag">${readyFiles().length} bereit</span></div><ul class="file-list">${fileRows()}</ul>` : ""}
        ${failed ? `<p class="error-text">${failed} ${failed === 1 ? "Datei ist" : "Dateien sind"} nicht auswertbar. ${link("fehler", "Fehlerdetails", "text-link")}</p>` : ""}
        <div class="button-row spread"><button class="button button-quiet" type="button" data-action="logout">${icon("back")} Abmelden</button><button class="button button-dark" type="button" data-action="use-files" ${canUseFiles() ? "" : "disabled"}>${reading ? "Dateien werden eingelesen" : failed ? "Mit gültigen Dateien weiter" : "Weiter zur Auswahl"} ${icon("arrow")}</button></div>
      </section><div class="space-top">${note("Die Datensätze werden ausschließlich im Arbeitsspeicher verarbeitet. Es gibt keinen Beispielmodus und keine dauerhafte Ablage. Die Originaldateien bleiben unverändert.")}</div></div>
      <aside class="side-note"><h2>Klare Regeln für den Import.</h2><ul>
        <li>${icon("file")}<div><strong>Eindeutiger Dateiname</strong><span>Genau einer der drei Plattformnamen muss enthalten sein. Keine manuelle Umzuordnung.</span></div></li>
        <li>${icon("check")}<div><strong>Passende Spalten</strong><span>Plattform und tatsächliche Exportstruktur werden gemeinsam geprüft.</span></div></li>
        <li>${icon("chart")}<div><strong>Nur verfügbare Werte</strong><span>Fehlende Kennzahlen bleiben fehlend. Sie werden nicht durch Nullen ersetzt.</span></div></li></ul></aside></div>`;
  }
  function availableMetrics() { return Object.keys(M.metrics).filter(key => readyFiles().some(file => file.summary.available.includes(key))); }
  function selectionView() {
    const s = state.selection, available = M.availablePlatforms(state), supported = availableMetrics();
    return `${heading("Was möchtest du auswerten?", "Zeitraum und Plattformen filtern die tatsächlich eingelesenen Datensätze.", "upload")}
      <div class="selection-note">${note("<strong>Datumsbasis:</strong> Bei Beitragsdaten gilt das Veröffentlichungsdatum. Die exportierten Beitragswerte sind meist kumulierte Werte, keine ausschließlich im gewählten Zeitraum entstandenen Aktivitäten. LinkedIn-Tagesdaten verwenden dagegen den Aktivitätstag.")}</div>
      <div class="workspace"><form id="selection-form" class="panel panel-pad" novalidate>
      <fieldset class="form-section"><legend>Zeitraum</legend><div class="option-row">${Object.entries(M.periods).map(([key, label]) => `<label class="pill"><input type="radio" name="period" value="${key}" ${s.period === key ? "checked" : ""}><span>${label}</span></label>`).join("")}</div>
      <div class="date-range" id="custom-dates" ${s.period === "custom" ? "" : "hidden"}><div><label class="field-label" for="date-from">Von</label><input id="date-from" type="date" value="${s.from}" aria-describedby="selection-error"></div><div><label class="field-label" for="date-to">Bis</label><input id="date-to" type="date" value="${s.to}" aria-describedby="selection-error"></div></div></fieldset>
      <fieldset class="form-section"><legend>Plattformen</legend><div class="platform-options">${Object.entries(M.platforms).map(([key, p]) => `<label class="choice">${mark(key)}<span class="choice-copy">${p.name}${available.includes(key) ? "" : "<small>Keine gültige Datei</small>"}</span><input type="checkbox" name="platform" value="${key}" ${s.platforms.includes(key) ? "checked" : ""} ${available.includes(key) ? "" : "disabled"}></label>`).join("")}</div></fieldset>
      <fieldset class="form-section"><legend>Kennzahlen</legend><div class="metric-options">${Object.entries(M.metrics).map(([key, metric]) => `<label class="choice">${icon(metric.icon)}<span class="choice-copy">${metric.label}<small>${supported.includes(key) ? metric.description : "In keinem Import verfügbar"}</small></span><input type="checkbox" name="metric" value="${key}" ${s.metrics.includes(key) ? "checked" : ""} ${supported.includes(key) ? "" : "disabled"}></label>`).join("")}</div></fieldset>
      <p class="small muted space-top">Departments werden nicht gefiltert: Die vorliegenden Exportstrukturen enthalten keine verlässliche Department-Zuordnung.</p><p id="selection-error" class="error-text" aria-live="polite">${M.selectionErrors(state).join(" ")}</p></form>
      <aside class="accent-panel summary"><h2>Deine Auswertung</h2><dl><div><dt>Zeitraum</dt><dd id="summary-period">${dateLabel(s)}</dd></div><div><dt>Plattformen</dt><dd id="summary-platforms">${selectedNames(s.platforms) || "Noch keine ausgewählt"}</dd></div><div><dt>Kennzahlen</dt><dd id="summary-metrics">${s.metrics.map(key => M.metrics[key].label).join(", ") || "Noch keine ausgewählt"}</dd></div><div><dt>Datenquellen</dt><dd>${readyFiles().length} lokal eingelesene Dateien</dd></div></dl>
      <button type="submit" form="selection-form" id="start-analysis" class="button button-dark button-wide" ${M.selectionErrors(state).length ? "disabled" : ""}>Daten auswerten ${icon("arrow")}</button><p class="summary-footnote">Die Berechnung verwendet ausschließlich deine Importe. Teilwerte und unterschiedliche Definitionen werden gekennzeichnet.</p></aside></div>`;
  }
  function updateSummary() {
    if (route !== "auswahl") return;
    const s = state.selection, errors = M.selectionErrors(state);
    $("summary-period").textContent = dateLabel(s);
    $("summary-platforms").textContent = selectedNames(s.platforms) || "Noch keine ausgewählt";
    $("summary-metrics").textContent = s.metrics.map(key => M.metrics[key].label).join(", ") || "Noch keine ausgewählt";
    $("selection-error").textContent = errors.join(" "); $("start-analysis").disabled = errors.length > 0;
    const invalid = !M.validDate(s.from) || !M.validDate(s.to) || s.from > s.to;
    $("date-from").setAttribute("aria-invalid", invalid); $("date-to").setAttribute("aria-invalid", invalid);
  }
  function processingView() {
    const job = state.processing, done = job.status !== "running";
    return `${heading("Deine Daten werden ausgewertet.", "Datumsfilter, doppelte Datensätze und verfügbare Kennzahlen werden geprüft.", "auswahl")}
      <div class="workspace"><div><div class="progress-track" role="progressbar" aria-label="Auswertungsfortschritt" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${done ? 100 : 0}"><span style="width:${done ? 100 : 0}%"></span></div>
      <section class="panel processing-panel"><div class="processing-heading"><h2>Deine Datenquellen</h2><span>${done ? "Auswertung beendet" : "Berechnung läuft"}</span></div>
      <ul class="processing-list">${readyFiles().filter(file => state.selection.platforms.includes(file.platform)).map(file => `<li class="processing-row"><div><span class="small muted">${M.platforms[file.platform].name}</span><p class="file-name">${esc(file.name)}</p></div><span class="tag tag-success">${file.summary.count} eingelesen</span></li>`).join("")}</ul></section>
      ${job.status === "ready" ? `<div class="button-row spread"><span class="tag tag-success">Auswertung fertig</span>${link("ergebnis", "Ergebnis ansehen", "button button-dark")}</div>` : job.status === "failed" ? `<div class="callout-error" role="alert"><h2>Auswertung nicht möglich</h2><p>${esc(job.error)}</p></div><div class="button-row">${link("upload", "Dateiquellen prüfen")}</div>` : `<p class="small muted space-top">${icon("clock", "spinner")} Datensätze werden lokal zusammengeführt.</p>`}
      </div><aside class="side-note"><h2>Keine Simulation.</h2><p>Diese Anzeige folgt dem tatsächlichen Berechnungsstatus. Es gibt keine künstliche Wartezeit und kein eingebautes Fehlerszenario.</p><p>Deine Daten werden weder übertragen noch dauerhaft gespeichert.</p></aside></div>`;
  }
  function startAnalysis() {
    if (M.selectionErrors(state).length) return;
    invalidateAnalysis();
    const generation = analysisGeneration, selection = { ...state.selection, platforms: [...state.selection.platforms], metrics: [...state.selection.metrics] };
    state.processing = { status: "running", error: "" };
    navigate("verarbeitung");
    analysisTimer = window.setTimeout(() => {
      if (generation !== analysisGeneration) return;
      try {
        const sources = readyFiles().map(file => ({ ...datasets.get(file.id), name: file.name }));
        state.result = M.analyze(sources, selection);
        state.chartMetric = state.result.metrics.find(key => state.result.platforms.some(p => state.result.byPlatform[p].metrics[key].value !== null)) || state.result.metrics[0];
        state.processing = { status: "ready", error: "" };
      } catch (error) { state.result = null; state.processing = { status: "failed", error: error.message }; }
      analysisTimer = null;
      if (route === "verarbeitung") render(false);
    }, 0);
  }
  function resultMeta() { return `<div class="result-meta"><span class="tag tag-success">Aus importierten Dateien</span><span>${dateLabel(state.result)}</span><span>${state.result.count} ${state.result.count === 1 ? "Datensatz" : "Datensätze"} im Filter</span></div>`; }
  function metricCaption(stats) {
    if (stats.value === null) return stats.reason;
    return stats.partial ? `Teilwert: in ${stats.known} von ${stats.total} Datensätzen verfügbar.` : stats.total === 1 ? "Im Datensatz verfügbar." : `In allen ${stats.total} Datensätzen verfügbar.`;
  }
  function chartView() {
    const r = state.result, key = state.chartMetric;
    const max = Math.max(0, ...r.platforms.map(p => r.byPlatform[p].metrics[key].value || 0));
    return `<div class="chart-header"><h2 id="chart-heading">${r.platforms.length === 1 ? "Deine Plattform im Blick" : "Plattformwerte im Vergleich"}</h2><label><span class="field-label small">Kennzahl im Diagramm</span><select id="chart-metric">${r.metrics.map(metric => `<option value="${metric}" ${metric === key ? "selected" : ""}>${M.metrics[metric].label}</option>`).join("")}</select></label></div>
      <ul class="chart-list">${r.platforms.map(p => {
        const stats = r.byPlatform[p].metrics[key], value = stats.value;
        return `<li class="chart-row"><span class="chart-label">${mark(p)}${M.platforms[p].name}</span><div class="bar-track" aria-hidden="true"><div class="bar-fill" ${value === null || value === 0 ? "hidden" : ""} style="width:${max ? value / max * 100 : 0}%"></div></div><span class="chart-value">${M.formatMetric(key, value)}${stats.partial && value !== null ? '<small class="partial-label">Teilwert</small>' : ""}${value === null ? '<small class="partial-label">Nicht verfügbar</small>' : ""}</span></li>`;
      }).join("")}</ul>
      <p class="chart-footnote">${key === "engagement" ? "Die Raten verwenden unterschiedliche plattformspezifische Grundlagen. Sie dürfen nicht als direkt gleichwertig interpretiert werden." : key === "clicks" ? "Instagram enthält Link-Klicks, LinkedIn dagegen Inhaltsklicks. Diese sind nicht gleichbedeutend." : "Ein Strich bedeutet fehlende Daten, nicht null. Teilwerte enthalten ausschließlich vorhandene Werte."}</p>`;
  }
  function warningsView(messages) { return messages.length ? `<section class="callout-error selection-note" aria-label="Hinweise zur Datenqualität"><h2>Bitte bei der Interpretation beachten</h2><ul class="import-errors">${messages.map(message => `<li>${esc(message)}</li>`).join("")}</ul></section>` : ""; }
  function resultsView() {
    const r = state.result;
    return `<div class="page-heading">${link("auswahl", "Auswahl bearbeiten", "back-link", "back")}<h1>Deine Ergebnisse im Überblick.</h1>${resultMeta()}</div>
      ${!r.count ? `<div class="callout-error selection-note"><h2>Keine Daten in diesem Zeitraum.</h2><p>Der Import enthält Daten vom ${dateLabel(r.importedRange)}. Passe den Filter an. Es werden keine Beispielwerte eingesetzt.</p></div>` : ""}
      ${warningsView(r.warnings)}
      <section class="metric-grid" aria-label="Kennzahlen aus importierten Daten">${r.metrics.map(key => {
        const stats = r.totals[key];
        return `<article class="metric-card"><h2 class="metric-label">${icon(M.metrics[key].icon)}${M.metrics[key].label}</h2><p class="metric-value">${M.formatMetric(key, stats.value)}</p>${stats.partial && stats.value !== null ? '<span class="tag tag-error">Teilwert</span>' : ""}<p class="small muted space-top">${esc(metricCaption(stats))}</p></article>`;
      }).join("")}</section>
      <div class="workspace"><section class="panel panel-pad offset-panel" id="chart" aria-labelledby="chart-heading">${chartView()}</section>
      <aside class="accent-panel result-side"><h2>Deine Datengrundlage</h2><dl class="report-meta"><div><dt>Plattformen</dt><dd>${selectedNames(r.platforms)}</dd></div><div><dt>Quelle</dt><dd>${r.sources.length} importierte Dateien</dd></div><div><dt>Nach Zusammenführung</dt><dd>${r.importedCount} eindeutige Datensätze vor dem Datumsfilter</dd></div></dl>
      <div class="button-row">${link("feedback", "Daten einordnen", "button button-dark button-wide", "arrow")}</div>${reportButton()}</aside></div>
      <section class="panel panel-pad space-top calculation-notes"><h2>So werden die Zahlen berechnet.</h2>
      <p>Beiträge werden nach Veröffentlichungsdatum gefiltert; ihre Werte sind meist kumulierte Exportwerte. LinkedIn-Tageskennzahlen werden nach Aktivitätstag gefiltert. Ein Zeitraumfilter ist daher kein Nachweis ausschließlich in diesem Zeitraum entstandener Interaktionen.</p>
      <p>Reichweiten werden je Datensatz addiert, nicht als eindeutige Personen. Aufrufe sind nur Werte der Spalte „Aufrufe“, keine 3-Sekunden-Videoaufrufe und keine Impressions. Neue Follower sind beitragsbezogene Zugänge, kein Gesamtbestand oder Netto-Wachstum. Leere Felder bleiben fehlend.</p>
      <p>Interaktionen: Facebook-Reaktionen/Kommentare/geteilte Inhalte; Instagram zusätzlich gespeicherte Inhalte bzw. Story-Antworten; LinkedIn Likes/Kommentare/direkt geteilte Beiträge. Klicks werden separat geführt.</p>
      <details><summary>Definitionen der Interaktionsraten</summary>${Object.values(M.rateDefinitions).map(definition => `<p>${definition}</p>`).join("")}<p>Die Gesamtrate ist die Summe der jeweiligen Zähler geteilt durch die Summe der Nenner, keine einfache Mittelung. Verschiedene Grundlagen werden nicht zu einer gemeinsamen Rate verrechnet.</p></details>
      <p>Unter „Daten einordnen“ findest du Durchschnitte, Median und Hinweise zu jeder gewählten Kennzahl. Vorperiodenvergleiche verwenden nur passende importierte Vergleichsdaten; Branchenbenchmarks oder Department-Zuordnungen werden nicht erfunden.</p></section>`;
  }
  function feedbackView() {
    const r = state.result, insights = window.XamineInsights.build(r);
    return `<div class="page-heading">${link("ergebnis", "Zurück zum Ergebnis", "back-link", "back")}<h1>Was deine Daten tatsächlich zeigen.</h1>${resultMeta()}<p>Durchschnitte, Verteilungen und interne Vergleiche zu jeder ausgewählten Kennzahl – dieselben Hinweise stehen auch im PDF.</p></div>
      ${warningsView(r.warnings)}
      <section class="panel panel-pad faq"><h2>So entsteht die Einordnung.</h2><p class="space-top">${esc(insights.introduction[0])}</p><details class="space-top"><summary>Vergleichsregeln und Grenzen</summary>${insights.introduction.slice(1).map(text => `<p>${esc(text)}</p>`).join("")}</details></section>
      ${insights.platforms.map(platform => `<section class="panel panel-pad space-top faq" aria-label="${esc(platform.title)}: Kennzahlen einordnen"><h2>${mark(platform.key)} ${esc(platform.title)}</h2><p class="space-top small muted">${esc(platform.context)}</p>${platform.items.map((item, index) => `<details ${index === 0 ? "open" : ""}><summary>${esc(item.title)}</summary><p>${esc(item.summary)}</p><p>${esc(item.comparison)}</p><p class="small muted">${esc(item.guidance)}</p></details>`).join("")}</section>`).join("")}
      <section class="panel panel-pad space-top"><h2>Deinen Bericht mitnehmen.</h2>${reportButton()}</section>
      <div class="button-row spread">${link("upload", "Datenquellen prüfen")}<button type="button" class="button button-dark" data-action="new-analysis">Daten verwerfen ${icon("close")}</button></div>`;
  }
  function reportButton() {
    return `<div id="report-controls">${aiView()}<button class="button button-light button-wide space-top" data-action="download-report" aria-describedby="report-export-note" type="button">Bericht herunterladen (PDF)</button><p class="export-note" id="report-export-note">Speichert die aktuelle Auswertung mit Kennzahlen, Durchschnitten, internen Vergleichen und Datenhinweisen als PDF auf deinem Gerät. ${activeAIResult() ? "Die separat gekennzeichneten KI-Hinweise werden aufgenommen." : "Ohne fertig erzeugte KI-Hinweise enthält die PDF nur die lokalen Hinweise."} Keine Rohdatensätze oder Quelldateinamen. Bereits heruntergeladene Berichte werden durch „Daten verwerfen“ nicht gelöscht.</p></div>`;
  }
  function activeAIResult() {
    const config = window.XamineAI.configuration(window.XamineSettings);
    return ai.enabled && ai.status === "ready" && config.ready && ai.result?.provider === config.name && ai.result?.model === config.model &&
      window.XamineAI.isResultFor(ai.result, state.result) ? ai.result : null;
  }
  function refreshAIControls(focusCheckbox = false) {
    const controls = $("report-controls");
    if (!controls) return;
    const active = document.activeElement, within = controls.contains(active);
    const action = within ? active.dataset.action : "";
    const id = within ? active.id : "";
    controls.outerHTML = reportButton();
    if (focusCheckbox || within) {
      const target = id ? $(id) : action ? $("report-controls").querySelector(`[data-action="${action}"]`) : null;
      (target || $("ai-enabled"))?.focus({ preventScroll: true });
    }
  }
  function aiView() {
    const config = window.XamineAI.configuration(window.XamineSettings);
    const available = window.XamineAI.summary(state.result).groups.length > 0;
    return `<div class="ai-option space-top"><label class="ai-check" for="ai-enabled"><input type="checkbox" id="ai-enabled" ${ai.enabled && config.ready ? "checked" : ""} ${config.ready ? "" : "disabled"} aria-describedby="ai-setting-info"><span>Zusätzliche KI-Hinweise in den Bericht aufnehmen</span></label>
      <p class="small muted" id="ai-setting-info">${esc(config.message)}</p>
      ${ai.enabled && config.ready ? `<div class="ai-controls"><p class="small">Keine automatische Übertragung. Vorschau und Freigabe gelten nur für diese Auswertung. Nur gerundete Gruppenkennzahlen mit mindestens 10 vollständigen Datensätzen werden angeboten; keine IDs, Quelldateinamen, Texte, Links, exakten Termine, Einzelwerte oder Minima/Maxima.</p>
      <p class="small muted">Das garantiert keine Anonymität. Gib keine vertraulichen Gruppenwerte frei. Anbieter können Anfragen speichern; bei jeder Anfrage entstehen möglicherweise Kosten. Der Schlüssel in settings.js ist Klartext und im Browser lesbar – diese Kopie niemals veröffentlichen.</p>
      ${!available ? `<p class="small error-text">Keine freigabefähigen Gruppenwerte: Mindestens 10 Datensätze je Kennzahl mit vollständigen Werten und eindeutigen Quellen erforderlich. Kleine Gruppen, Teilwerte sowie widersprüchliche oder möglicherweise überlappende Quellen bleiben lokal.</p>` : ""}
      ${ai.status === "loading" ? `<p class="small" role="status">KI-Hinweise werden angefordert … Der lokale PDF-Bericht bleibt verfügbar.</p><button class="button button-light button-small" type="button" data-action="cancel-ai">Anfrage abbrechen</button>` : `<button class="button button-light button-small" type="button" data-action="preview-ai" ${available ? "" : "disabled"}>${ai.status === "ready" ? "Neue KI-Anfrage prüfen" : "KI-Anfrage prüfen"}</button>`}
      ${ai.error ? `<p class="small error-text" role="alert">${esc(ai.error)} Die lokale Auswertung und der normale PDF-Bericht bleiben verfügbar.</p>` : ""}
      ${activeAIResult() ? aiHintsView() : ""}</div>` : ""}</div>`;
  }
  function aiHintsView() {
    return `<section class="ai-hints" aria-label="Zusätzliche KI-Hinweise"><h3>KI-Hinweise · ungeprüfte Ergänzung</h3><p class="small muted">${esc(ai.result.provider)} · ${esc(ai.result.model)}. Aus gefilterten, gerundeten Gruppenwerten erzeugt, keine geprüften Benchmarks. Aussagen vor einer Weitergabe selbst prüfen. Berechnete Kennzahlen bleiben unverändert.</p><ul>${ai.result.hints.map(hint => `<li><strong>${esc(M.platforms[hint.platform].name)} · ${esc(M.metrics[hint.metric].label)}</strong><p>${esc(hint.observation)}</p><p>${esc(hint.suggestion)}</p><p class="small muted">${esc(hint.caution)}</p></li>`).join("")}</ul></section>`;
  }
  function previewAI() {
    if (!ai.enabled || !state.result || ai.status === "loading") return;
    try {
      const request = window.XamineAI.prepare(state.result, window.XamineSettings);
      ai.preview = { request, result: state.result, generation: analysisGeneration };
      const payload = JSON.parse(request.provider === "openai" ? request.body.input : request.body.contents[0].parts[0].text);
      $("ai-dialog").innerHTML = `<h2 id="ai-title">KI-Anfrage prüfen und freigeben</h2><p><strong>${esc(request.name)} · ${esc(request.model)}</strong></p><p class="small muted">Ziel: ${esc(request.endpoint)}. Der API-Schlüssel wird nur zur Anmeldung übermittelt und hier nicht angezeigt.</p>
        <p class="space-top">Nur die folgende gefilterte Zusammenfassung und die unten sichtbaren Anweisungen/Parameter verlassen dein Gerät. Es werden keine Rohdaten hochgeladen. Die Vorschau ist nicht bearbeitbar; Änderungen an der Auswertung erfordern eine neue Freigabe.</p>
        <details class="space-top" open><summary>Gefilterte Gruppenkennzahlen</summary><pre class="ai-preview">${esc(JSON.stringify(payload, null, 2))}</pre></details>
        <details class="space-top"><summary>Vollständiger Anfrageinhalt (ohne Anmeldung)</summary><pre class="ai-preview">${esc(JSON.stringify(request.body, null, 2))}</pre></details>
        <p class="space-top"><strong>Datenschutz:</strong> Rundung und Gruppengröße garantieren keine Anonymität. Gib nur nicht vertrauliche Werte frei. Der Anbieter erhält außerdem Verbindungsdaten wie deine IP-Adresse; seine Speicher- und Datenschutzregeln gelten. „Daten verwerfen“ kann bereits übermittelte Daten nicht zurückholen oder beim Anbieter löschen.</p>
        <p class="space-top"><strong>Kosten:</strong> Abrechnung nach dem Tarif deines Anbieter-Kontos. Kein fester Preis oder garantierter Maximalbetrag; die Ausgabe ist auf 3.000 Tokens begrenzt. Auch ein Abbruch kann Kosten verursachen. Prüfe Tarif, Kontolimits und Datenschutzbedingungen vor der Freigabe.</p>
        <label class="ai-check space-top" for="ai-consent"><input type="checkbox" id="ai-consent"><span>Ich habe die Vorschau geprüft, bestätige, dass diese Gruppenwerte für die externe Verarbeitung freigegeben sind, und stimme der Übermittlung sowie möglichen API-Kosten zu.</span></label>
        <div class="button-row"><button type="button" class="button button-light" data-action="cancel-ai-preview" autofocus>Abbrechen</button><button type="button" class="button button-dark" data-action="confirm-ai" disabled>Freigeben und KI anfordern</button></div>`;
      $("ai-dialog").showModal();
    } catch (error) {
      ai.error = error.message; closeAIPreview(); refreshAIControls(true);
    }
  }
  async function generateAI() {
    const pending = ai.preview;
    if (!$("ai-consent")?.checked || !ai.enabled || !pending || pending.result !== state.result || pending.generation !== analysisGeneration) return;
    const generation = ++aiGeneration, result = state.result;
    closeAIPreview();
    ai.controller = new AbortController(); ai.status = "loading"; ai.error = ""; ai.result = null;
    const signal = ai.controller.signal;
    let notice = "";
    refreshAIControls(true);
    try {
      const response = await window.XamineAI.generate(pending.request, { consented: true, signal });
      if (generation !== aiGeneration || result !== state.result || !ai.enabled) return;
      ai.result = response; ai.status = "ready";
      notice = "KI-Hinweise sind als ungeprüfte Ergänzung verfügbar und werden bei aktivierter Option in die PDF aufgenommen.";
    } catch (error) {
      if (generation !== aiGeneration || result !== state.result || !ai.enabled) return;
      ai.status = "failed"; ai.error = error.message;
      notice = "Keine KI-Hinweise verfügbar. Der lokale Bericht bleibt unverändert nutzbar.";
    } finally {
      if (generation === aiGeneration) {
        ai.controller = null;
        if (["ergebnis", "feedback"].includes(route)) refreshAIControls();
        if (notice) announce(notice);
      }
    }
  }
  function downloadReport(button) {
    if (!state.result || !["ergebnis", "feedback"].includes(route)) return;
    button.disabled = true;
    let url = "", anchor;
    try {
      const report = window.XamineReport.createPdf(state.result, new Date(), activeAIResult());
      url = URL.createObjectURL(new Blob([report.bytes], { type: "application/pdf" }));
      // Keep the URL alive while the browser accepts the download, but never
      // retain the PDF bytes or a raw source dataset in UI state.
      reportDownloads.set(url, window.setTimeout(() => { URL.revokeObjectURL(url); reportDownloads.delete(url); }, 60000));
      anchor = document.createElement("a");
      anchor.href = url; anchor.download = report.filename; anchor.hidden = true;
      document.body.appendChild(anchor); anchor.click();
      announce(`PDF-Download angefordert. ${activeAIResult() ? "Die KI-Ergänzung ist separat gekennzeichnet." : "Der Bericht enthält nur lokale Hinweise."} Die Datei bleibt nach dem Verwerfen auf deinem Gerät.`);
    } catch (error) {
      if (url) { window.clearTimeout(reportDownloads.get(url)); reportDownloads.delete(url); URL.revokeObjectURL(url); }
      announce("Der PDF-Bericht konnte nicht erstellt werden. Deine Auswertung bleibt erhalten. Versuche es erneut oder lade die vollständige lokale Anwendung neu.");
    } finally { anchor?.remove(); button.disabled = false; }
  }
  function errorView() {
    const failed = state.files.filter(file => file.status === "failed");
    return `${heading("Diese Daten konnten nicht ausgewertet werden.", "Fehler werden nicht durch Beispieldaten überdeckt.", "upload")}<section class="panel panel-pad">
      <ul class="import-errors">${failed.map(file => `<li><strong>${esc(file.name)}</strong><p>${esc(file.error)}</p></li>`).join("")}</ul>
      ${state.processing?.status === "failed" ? `<p class="error-text">${esc(state.processing.error)}</p>` : ""}
      <p class="space-top">Prüfe Dateiname, Exportformat und die im Fehler genannten Spalten oder Zeilen. Entferne die betroffene Datei und importiere einen korrigierten Export. Andere eingelesene Dateien bleiben im Arbeitsspeicher erhalten.</p><div class="button-row">${link("upload", "Dateiquellen prüfen", "button button-dark")}</div></section>`;
  }
  function helpView() {
    const questions = [
      ["Welche Dateinamen werden angenommen?", "Der Dateiname muss genau einen der Begriffe Instagram, Facebook oder LinkedIn enthalten. Groß-/Kleinschreibung ist egal. Ohne eindeutigen Plattformnamen wird die Datei abgelehnt, auch wenn ihre Spalten passend aussehen."],
      ["Wie funktioniert die Anmeldung?", "Aktuell nur als Demo wie im Prototyp: Datenbank und AD-Gruppe sind noch nicht angebunden. Die vorausgefüllten Felder können geändert oder geleert werden; alle Eingaben werden akzeptiert. Bitte keine echten Zugangsdaten verwenden. Das Passwort wird nicht gelesen, gespeichert oder übertragen. Der Anzeigename bleibt nur für diese Sitzung im Arbeitsspeicher. Die spätere Anbindung an einen Identitätsanbieter und eine AD-Gruppenprüfung ist noch nicht implementiert."],
      ["Was macht „Abmelden“?", "Es beendet die lokale Demo-Sitzung, verwirft eingelesene Datensätze und Ergebnisse und bricht laufende Importe/KI-Anfragen ab. Bereits heruntergeladene PDFs und die lokale settings.js bleiben unverändert. Schon an einen KI-Anbieter übermittelte Daten werden dadurch nicht zurückgeholt. Nach Neuladen oder Verlassen ist eine neue Demo-Anmeldung erforderlich."],
      ["Welche Exporte kann ich verwenden?", "Instagram-Beitrags- und Story-CSV, Facebook-Beitrags- und Video-CSV sowie LinkedIn-Excel/CSV in den dokumentierten Spaltenstrukturen. XLS und XLSX werden lokal gelesen. PDF und anders aufgebaute Berichte werden nicht stillschweigend umgedeutet."],
      ["Werden Daten gespeichert oder übertragen?", "Die Rohdatensätze bleiben im Arbeitsspeicher. Kein Tracking, Browser-Speicher oder Datenbank. Ein angeforderter PDF-Bericht wird lokal gespeichert. Nur für die optionale KI wird nach Vorschau und ausdrücklicher Freigabe eine gefilterte Zusammenfassung an den konfigurierten Anbieter übertragen. Anbieter können die Zusammenfassung und Verbindungsdaten speichern; „Daten verwerfen“ löscht sie dort nicht. Der API-Schlüssel bleibt zusätzlich im Klartext in deiner lokalen settings.js, bis du ihn selbst entfernst."],
      ["Wie lade ich einen Bericht herunter?", "Nach der Auswertung über „Bericht herunterladen (PDF)“ im Ergebnis oder Feedback. Die PDF wird lokal erzeugt und enthält den aktuellen Zeitraum, ausgewählte Kennzahlen, Plattformwerte und Datenhinweise, keine Rohdatensätze oder Quelldateinamen. Nur dieser ausdrücklich angeforderte Bericht wird als Datei gespeichert. „Daten verwerfen“ löscht bereits heruntergeladene PDFs nicht."],
      ["Was macht der Datumsfilter?", "Er filtert Beitragsdaten nach Veröffentlichungsdatum, LinkedIn-Tagesdaten nach Aktivitätstag. Beitragskennzahlen sind kumulierte Werte aus dem Export und nicht notwendigerweise nur im Filterzeitraum entstanden."],
      ["Warum sehe ich einen Strich oder einen Teilwert?", "Ein Strich bedeutet, dass die Kennzahl fehlt oder nicht sinnvoll berechenbar ist. Ein Teilwert summiert nur vorhandene Werte und nennt die Abdeckung. Fehlende Werte werden niemals als null ergänzt."],
      ["Was ist mit Departments und Vorperioden?", "Die Referenzstrukturen liefern keine verlässliche Department-Zuordnung. Auch Vorperiodenveränderungen werden nicht ohne passende Datengrundlage behauptet."],
      ["Wie entstehen Durchschnitte und Vergleiche?", "Durchschnitte, Median und Spannen verwenden nur vorhandene Werte je importiertem Beitrag oder Tagesdatensatz. Raten bleiben gewichtet. Die Vorperiode ist das unmittelbar vorhergehende, gleich lange Zeitfenster; beide Datumsbereiche müssen vom Plattformimport umspannt sein und Konten/Quelltypen/Kategorien übereinstimmen. Fehlende Werte, widersprüchliche Quellen oder unpassende Definitionen verhindern den Vergleich. Die Vollständigkeit des Exports ist damit nicht bewiesen; kumulierte Beitragswerte sind keine Aktivitätstrends."],
      ["Wie aktiviere ich optionale KI-Hinweise?", "Trage provider (openai oder google), apiKey und model in app/settings.js ein und lade die Anwendung neu. Alle Werte sind standardmäßig leer; ohne vollständige gültige Einstellungen bleibt die Checkbox deaktiviert. Setze sie im Ergebnis oder Feedback, prüfe die Anfragevorschau und bestätige die externe Verarbeitung sowie mögliche API-Kosten. Erst „Freigeben und KI anfordern“ sendet die Zusammenfassung. Die normalen lokalen Hinweise und der PDF-Download funktionieren ohne KI."],
      ["Was erfährt die KI?", "Nur die angezeigte gefilterte Zusammenfassung und feste Anweisungen. Es werden nur vollständige Kennzahlen aus Gruppen mit mindestens 10 Datensätzen und eindeutigen Quellen angeboten, auf zwei signifikante Stellen gerundet und mit Größenklassen statt exakten Gruppenzahlen. Widersprüchliche oder möglicherweise überlappende Plattformquellen werden zurückgehalten. Keine Rohdatensätze, IDs, Dateinamen, Texte, Links, exakten Termine, Mediane oder Einzelwert-Spannen. Das ist keine Garantie für Anonymität. Gib keine vertraulichen Gruppenwerte frei. Externe Branchenbenchmarks oder Quellen werden nicht automatisch abgerufen; KI-Aussagen sind ungeprüft."],
      ["Ist der API-Schlüssel sicher in settings.js?", "Die Datei ist Klartext und im Browser lesbar. Sie ist nur für deine private lokale Kopie gedacht, nicht zum Hosten, Teilen oder Veröffentlichen. Nutze einen eigenen eingeschränkten Schlüssel mit Kontolimits. .gitignore schützt nicht vor Dateifreigaben, Backups oder Cloud-Synchronisierung. Für eine öffentliche Anwendung braucht es einen sicheren serverseitigen Zugang. Lösche den Schlüssel selbst aus der Datei; „Daten verwerfen“ ändert sie nicht."],
      ["Wie werden doppelte Daten behandelt?", "Gleiche Plattform/Konto/Beitrags-ID oder Tagesdatums-Schlüssel werden einmal gezählt. Bei verschiedenen Werten gilt die zuletzt ausgewählte Datei und es erscheint ein Hinweis. Video- und Beitrags-IDs können trotz gleichen Inhalts abweichen; prüfe solche Quellen auf Überschneidungen."],
      ["Wie entferne ich die Daten?", "Mit „Daten verwerfen“ wird der Arbeitsspeicher-Zustand der Anwendung geleert. Auch Neuladen, Verlassen oder Schließen entfernt ihn. Die Originaldateien auf deinem Gerät bleiben unberührt."]
    ];
    return `${heading("Einfach weiterkommen.", "Hilfe zum lokalen Import und zur Auswertung.", lastWorkRoute)}<div class="workspace"><section class="panel panel-pad faq">${questions.map(([question, answer]) => `<details><summary>${question}</summary><p>${answer}</p></details>`).join("")}</section><aside class="accent-panel"><h2>Nur deine Daten.</h2><p class="space-top">Es gibt keinen Beispielmodus und keine versteckten Ersatzwerte. Nicht passende Dateien erzeugen echte Importfehler.</p><p class="space-top small">Grenzen: 20 Dateien, je 10 MB und höchstens 50.000 Zeilen pro Datei; insgesamt 100.000 normalisierte Datensätze.</p></aside></div>`;
  }
  function legalView() {
    return `${heading("Impressum &amp; Datenschutz", "Informationen zur lokalen Entwicklungsfassung.", lastWorkRoute)}<article class="panel panel-pad legal">
      <h2>Das Projekt</h2><p>Xamine ist ein Studienprojekt im Kurs Service Design and Innovation, KID M2, Gruppe 1.</p>
      <h2>Demo-Anmeldung, kein Zugriffsschutz</h2><p>Die Login-Oberfläche ist noch nicht mit einer Datenbank oder Active Directory verbunden und akzeptiert beliebige, auch leere Eingaben. Bitte keine echten Zugangsdaten eingeben. Die Anwendung liest, prüft oder überträgt das Passwort nicht. Nur der Anzeigename wird für die offene Demo-Sitzung im Arbeitsspeicher gehalten. Dies ist keine Sicherheits- oder AD-Gruppenprüfung.</p>
      <h2>Lokale Verarbeitung, keine dauerhafte Ablage</h2><p>Die Anwendung liest nur von dir ausgewählte Dateien. Rohinhalte werden zum Parsen vorübergehend im Arbeitsspeicher verwendet. Danach werden nur notwendige Schlüssel, Datumsfelder und Kennzahlen für die aktuelle Auswertung gehalten. Es werden keine Datensätze in Cookies, Browser-Speicher, Datenbanken oder neue Dateien geschrieben.</p>
      <p>„Daten verwerfen“, Neuladen, Verlassen oder Schließen entfernt die Anwendungsreferenzen auf die Datensätze. Die technische Speicherfreigabe übernimmt der Browser. Ein nachweisbares Überschreiben des physischen Arbeitsspeichers oder Schutz vor Betriebssystem-Auslagerung kann eine Browser-Anwendung nicht garantieren.</p>
      <p>Es gibt keinen Server, kein Tracking und keine extern geladenen Schriftarten oder Bibliotheken. Die Originaldateien werden nicht verändert oder gelöscht. Die Referenzdateien des Projekts werden niemals automatisch geladen oder eingebettet.</p>
      <h2>Freiwillige externe KI-Ergänzung</h2><p>Die Option ist standardmäßig ausgeschaltet und ohne vollständige Einstellungen in app/settings.js deaktiviert. Erst eine gesondert bestätigte Anfrage sendet die angezeigte gefilterte Gruppen-Zusammenfassung und feste Anweisungen an OpenAI oder Google. Der Anbieter erhält den API-Schlüssel zur Anmeldung und Verbindungsdaten wie die IP-Adresse. Seine Vertrags-, Kosten- und Speicherregeln gelten. Rundung und Mindestgruppengröße garantieren keine Anonymität; keine vertraulichen Gruppenwerte freigeben. Bereits gesendete Daten werden durch „Daten verwerfen“ nicht beim Anbieter gelöscht. KI-Hinweise werden ungeprüft und separat gekennzeichnet.</p>
      <p>Der API-Schlüssel steht auf deinen Wunsch im Klartext in settings.js und ist im Browser lesbar. Diese Datei wird durch „Daten verwerfen“ nicht verändert. Diese Kopie nicht veröffentlichen oder teilen. Für einen öffentlichen Betrieb ist eine sichere serverseitige Anmeldung erforderlich.</p>
      <h2>Freiwilliger PDF-Download</h2><p>Nur wenn du „Bericht herunterladen (PDF)“ auswählst, wird ein Bericht mit aggregierten Ergebnissen lokal erzeugt und zum Speichern übergeben. Er enthält keine Rohdatensätze, IDs, Beitragslinks oder Quelldateinamen. Die heruntergeladene PDF bleibt auch nach dem Verwerfen der Anwendungsdaten auf deinem Gerät. Du entscheidest selbst über Löschung und Weitergabe.</p>
      <h2>Vor einer Veröffentlichung</h2><p>Verantwortliche Stelle, gültige Kontaktangaben und rechtliche Informationen müssen noch abschließend geklärt werden. Dies ist keine abschließend geprüfte Datenschutzerklärung.</p></article>`;
  }
  const views = { start: loginView, upload: uploadView, auswahl: selectionView, verarbeitung: processingView, ergebnis: resultsView, feedback: feedbackView, hilfe: helpView, impressum: legalView, fehler: errorView };
  function render(focus = true) {
    const requested = location.hash.slice(1) || "start", target = routes.includes(requested) ? requested : "start";
    if (target !== requested) { pendingNotice = "Diese Ansicht gibt es nicht."; navigate(target, true); return; }
    if (route === "start" && target !== "start" && loginController) cancelLogin();
    if (!["start", "hilfe", "impressum"].includes(target) && !auth.getSession()) { pendingNotice = "Bitte zuerst die Demo-Anmeldung öffnen. Beliebige Eingaben werden akzeptiert; nach Abmelden oder Neuladen ist eine neue Anmeldung nötig."; navigate("start", true); return; }
    if (target === "start" && auth.getSession()) { navigate("upload", true); return; }
    if (!canVisit(target)) { pendingNotice = "Importiere zunächst gültige Dateien. Nach Neuladen oder Verwerfen sind keine Daten mehr vorhanden."; navigate("upload", true); return; }
    if (route !== target && ai.preview) closeAIPreview();
    route = target;
    document.body.dataset.route = route;
    if (!["hilfe", "impressum"].includes(route)) lastWorkRoute = route;
    const session = auth.getSession();
    $("greeting").textContent = session ? `Hallo, ${session.displayName}` : "";
    $("brand-home").href = session ? "#upload" : "#start";
    $("logout").hidden = !session;
    $("clear-data").hidden = !session;
    $("notice").textContent = pendingNotice; pendingNotice = "";
    renderProgress(); $("main").innerHTML = views[route]();
    $("clear-data").disabled = !state.files.length && !state.result;
    const titles = { start: "Anmeldung", upload: "Dateiimport", auswahl: "Auswahl", verarbeitung: "Auswertung", ergebnis: "Ergebnis", feedback: "Feedback", hilfe: "Hilfe", impressum: "Impressum", fehler: "Importfehler" };
    document.title = `Xamine – ${titles[route]}`;
    if (focus) { $("main").focus({ preventScroll: true }); window.scrollTo(0, 0); }
  }
  function updateImportRange() {
    const ready = readyFiles();
    if (state.selection.period === "all") {
      const ranges = ready.map(file => file.summary);
      state.selection.from = ranges.length ? ranges.map(r => r.from).sort()[0] : "";
      state.selection.to = ranges.length ? ranges.map(r => r.to).sort().at(-1) : "";
    }
  }
  function syncImports(previousAvailable = []) {
    const available = M.availablePlatforms(state);
    state.selection.platforms = [...new Set([...state.selection.platforms.filter(key => available.includes(key)), ...available.filter(key => !previousAvailable.includes(key))])];
    updateImportRange();
    const supported = availableMetrics();
    state.selection.metrics = state.selection.metrics.filter(key => supported.includes(key));
    if (!state.selection.metrics.length) state.selection.metrics = supported.slice(0, 4);
  }
  async function receiveFiles(incoming) {
    const generation = importGeneration, described = M.describeFiles(incoming, state.files, state.nextFileId);
    state.rejections = described.messages.map(message => ({ name: "", error: message }));
    state.files = described.files; state.nextFileId = described.nextId;
    if (described.accepted.length) invalidateAnalysis();
    if (route === "upload") render(false);
    for (const { id, file } of described.accepted) {
      if (generation !== importGeneration || !state.files.some(item => item.id === id)) continue;
      const previousAvailable = M.availablePlatforms(state);
      try {
        const parsed = await Import.parseFile(file, () => generation === importGeneration && state.files.some(item => item.id === id));
        if (generation !== importGeneration || !state.files.some(item => item.id === id)) continue;
        const total = [...datasets.values()].reduce((sum, dataset) => sum + dataset.records.length, 0) + parsed.records.length;
        if (total > 100000) throw new Import.ImportError("Insgesamt mehr als 100.000 Datensätze. Bitte entferne Dateien oder verwende einen kleineren Zeitraum.");
        datasets.set(id, parsed);
        const meta = state.files.find(item => item.id === id);
        meta.status = "ready"; meta.summary = M.summarize(parsed);
      } catch (error) {
        if (generation !== importGeneration) continue;
        const meta = state.files.find(item => item.id === id);
        if (meta) { meta.status = "failed"; meta.error = error instanceof Import.ImportError ? error.message : "Die Datei konnte nicht sicher gelesen werden. Bitte prüfe Format, Struktur und Größe."; }
        datasets.delete(id);
      }
      if (generation !== importGeneration) return;
      syncImports(previousAvailable);
      if (route === "upload") render(false); else renderProgress();
    }
    if (generation === importGeneration) announce(state.files.some(file => file.status === "reading") ? "Dateien werden eingelesen." : `${readyFiles().length} Dateien erfolgreich eingelesen. Abgelehnte oder fehlerhafte Dateien werden nicht ausgewertet.`);
  }
  document.addEventListener("submit", event => {
    if (event.target.id === "login-form") { event.preventDefault(); void signIn(); }
    if (event.target.id === "selection-form") { event.preventDefault(); updateSummary(); if (!M.selectionErrors(state).length) startAnalysis(); }
  });
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-action]");
    if (button && !button.disabled) {
      const action = button.dataset.action;
      if (action === "logout") void signOut();
      if (action === "toggle-password" && $("login-password")) {
        passwordVisible = !passwordVisible;
        const password = $("login-password"), visible = passwordVisible;
        password.type = visible ? "text" : "password";
        button.setAttribute("aria-label", visible ? "Passwort verbergen" : "Passwort anzeigen");
        button.setAttribute("aria-pressed", String(visible)); button.innerHTML = icon(visible ? "eye-off" : "eye");
      }
      if (action === "choose-files") $("report-files").click();
      if (action === "use-files" && canUseFiles()) navigate("auswahl");
      if (action === "download-report") downloadReport(button);
      if (action === "preview-ai") previewAI();
      if (action === "cancel-ai-preview") closeAIPreview();
      if (action === "confirm-ai") void generateAI();
      if (action === "cancel-ai") { resetAI(); refreshAIControls(true); announce("KI-Anfrage abgebrochen. Bereits übermittelte Daten lassen sich dadurch nicht zurückholen; Kosten können dennoch entstehen."); }
      if (action === "remove-file") {
        const previousAvailable = M.availablePlatforms(state);
        datasets.delete(button.dataset.id); state.files = state.files.filter(file => file.id !== button.dataset.id);
        invalidateAnalysis(); syncImports(previousAvailable); render();
        $("main").querySelector('[data-action="choose-files"]').focus();
        announce("Datei und eingelesene Datensätze aus der Anwendung entfernt. Das Original bleibt unverändert.");
      }
      if (action === "new-analysis") $("reset-dialog").showModal();
      if (action === "cancel-reset") $("reset-dialog").close();
      if (action === "confirm-reset") { discardData(); $("reset-dialog").close(); pendingNotice = "Alle eingelesenen Datensätze und Ergebnisse wurden aus der Anwendung entfernt."; navigate("upload"); }
    }
    const step = event.target.closest("button[data-route]");
    if (step && !step.disabled) navigate(step.dataset.route);
    const anchor = event.target.closest('a[href^="#"]');
    if (anchor?.getAttribute("href") === "#main") { event.preventDefault(); $("main").focus({ preventScroll: true }); $("main").scrollIntoView({ block: "start" }); return; }
    if (anchor && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      const target = anchor.getAttribute("href").slice(1);
      if (routes.includes(target)) { event.preventDefault(); navigate(target); }
    }
  });
  document.addEventListener("input", event => {
    if (["date-from", "date-to"].includes(event.target.id)) {
      state.selection[event.target.id === "date-from" ? "from" : "to"] = event.target.value;
      invalidateAnalysis(); updateSummary(); renderProgress();
    }
  });
  document.addEventListener("change", event => {
    const input = event.target;
    if (input.id === "ai-enabled") {
      const enabled = input.checked && window.XamineAI.configuration(window.XamineSettings).ready;
      resetAI(); ai.enabled = enabled; refreshAIControls(true);
    }
    if (input.id === "ai-consent") {
      const button = $("ai-dialog").querySelector('[data-action="confirm-ai"]');
      if (button) button.disabled = !input.checked;
    }
    if (input.id === "report-files") {
      const files = Array.from(input.files); input.value = "";
      void receiveFiles(files);
    }
    if (input.name === "period") {
      state.selection.period = input.value;
      if (input.value === "all") updateImportRange();
      else if (input.value !== "custom") Object.assign(state.selection, M.periodDates(input.value));
      $("custom-dates").hidden = input.value !== "custom";
      $("date-from").value = state.selection.from; $("date-to").value = state.selection.to;
      invalidateAnalysis(); updateSummary(); renderProgress();
    }
    if (["platform", "metric"].includes(input.name)) {
      state.selection[input.name === "platform" ? "platforms" : "metrics"] = Array.from(document.querySelectorAll(`input[name="${input.name}"]:checked`), item => item.value);
      invalidateAnalysis(); updateSummary(); renderProgress();
    }
    if (input.id === "chart-metric" && state.result?.metrics.includes(input.value)) { state.chartMetric = input.value; $("chart").innerHTML = chartView(); $("chart-metric").focus(); }
  });
  document.addEventListener("dragover", event => {
    if (!Array.from(event.dataTransfer?.types || []).includes("Files")) return;
    event.preventDefault(); event.target.closest("#drop-zone")?.classList.add("is-over");
  });
  document.addEventListener("dragleave", event => { const zone = event.target.closest("#drop-zone"); if (zone && !zone.contains(event.relatedTarget)) zone.classList.remove("is-over"); });
  document.addEventListener("drop", event => {
    if (!event.dataTransfer?.files.length) return;
    event.preventDefault();
    if (event.target.closest("#drop-zone") && route === "upload") void receiveFiles(Array.from(event.dataTransfer.files));
    else announce("Lege Dateien im Import-Feld ab.");
  });
  window.addEventListener("hashchange", () => render());
  window.addEventListener("pagehide", () => { cancelLogin(); discardData(); state.name = ""; $("greeting").textContent = ""; $("logout").hidden = true; $("clear-data").hidden = true; $("main").replaceChildren(); $("notice").textContent = ""; });
  window.addEventListener("pageshow", event => { if (event.persisted) navigate("start", true); });
  $("ai-dialog").addEventListener("cancel", () => closeAIPreview());
  render();
})();
