(function (root) {
  "use strict";
  const C = typeof module !== "undefined" && module.exports ? require("./parsers/common.js") : root.XamineParsing;
  const platforms = { fb: { name: "Facebook", short: "f" }, ig: { name: "Instagram", short: "ig" }, li: { name: "LinkedIn", short: "in" } };
  const metrics = {
    posts: { label: "Beiträge", description: "Eindeutige Beitragsdatensätze", icon: "file" },
    interactions: { label: "Interaktionen", description: "Reaktionen, Kommentare, geteilte Inhalte", icon: "heart" },
    views: { label: "Aufrufe", description: "Nur die exportierte Spalte „Aufrufe“", icon: "eye" },
    impressions: { label: "Impressions", description: "Aus dem LinkedIn-Export", icon: "chart" },
    reach: { label: "Reichweite", description: "Summe der verfügbaren Beitragsreichweiten", icon: "people" },
    engagement: { label: "Interaktionsrate", description: "Berechnungsgrundlage je Plattform", icon: "chart" },
    followers: { label: "Neue Follower", description: "Beiträgen zugerechnet, kein Gesamtbestand", icon: "people" },
    clicks: { label: "Klicks", description: "Instagram-Link-/LinkedIn-Inhaltsklicks", icon: "cursor" }
  };
  const periods = { all: "Gesamter Import", week: "Letzte 7 Tage", month: "Letzte 30 Tage", quarter: "Letztes Quartal", custom: "Individuell" };
  const rateDefinitions = {
    "ig-reach": "Instagram: (Likes + geteilte Inhalte + Kommentare + gespeicherte Inhalte; bei Stories Antworten statt Kommentare/Speichern) ÷ Reichweite × 100.",
    "fb-views": "Facebook: (Reaktionen + Kommentare + geteilte Inhalte) ÷ Aufrufe × 100. Ohne exportierte Gesamtaufrufe ist keine Rate verfügbar.",
    "li-impressions": "LinkedIn: (Likes/Reaktionen + Kommentare + direkt geteilte Beiträge + Inhaltsklicks) ÷ Impressions × 100."
  };
  const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
  const integer = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
  function iso(date) { return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-"); }
  function periodDates(period, today = new Date()) {
    const end = new Date(today.getFullYear(), today.getMonth(), today.getDate()), start = new Date(end);
    if (period === "quarter") {
      const quarter = Math.floor(end.getMonth() / 3) * 3;
      return { from: iso(new Date(end.getFullYear(), quarter - 3, 1)), to: iso(new Date(end.getFullYear(), quarter, 0)) };
    }
    start.setDate(start.getDate() - (period === "week" ? 6 : 29));
    return { from: iso(start), to: iso(end) };
  }
  function createState() {
    return { name: "", files: [], rejections: [], nextFileId: 1, selection: { period: "all", from: "", to: "", platforms: [], metrics: ["posts", "interactions", "views", "impressions"] }, processing: null, result: null, chartMetric: "interactions" };
  }
  function availablePlatforms(state) {
    return Object.keys(platforms).filter(key => state.files.some(file => file.platform === key && file.status === "ready"));
  }
  function describeFiles(incoming, existing, nextId) {
    const files = existing.map(file => ({ ...file })), messages = [], accepted = [];
    for (const file of Array.from(incoming)) {
      let platform;
      try { platform = C.validateFile(file); }
      catch (error) { messages.push(`${file.name}: ${error.message}`); continue; }
      if (files.some(item => item.name === file.name && item.size === file.size && item.modified === file.lastModified)) {
        messages.push(`${file.name}: Diese Datei ist bereits ausgewählt. Entferne sie vor einem erneuten Import.`); continue;
      }
      if (files.length >= 20) { messages.push("Bitte wähle höchstens 20 Dateien."); break; }
      const id = String(nextId++);
      files.push({ id, name: file.name, size: file.size, modified: file.lastModified, platform, status: "reading", error: "", summary: null });
      accepted.push({ id, file });
    }
    return { files, messages, accepted, nextId };
  }
  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number(value.slice(0, 4)) < 1900) return false;
    const date = new Date(`${value}T12:00:00`);
    return !Number.isNaN(date.getTime()) && iso(date) === value;
  }
  function selectionErrors(state) {
    const errors = [], s = state.selection;
    if (state.files.some(file => file.status === "reading")) errors.push("Bitte warte, bis die Dateien eingelesen sind.");
    if (!s.platforms.length) errors.push("Wähle mindestens eine eingelesene Plattform.");
    if (s.platforms.some(key => !availablePlatforms(state).includes(key))) errors.push("Für eine Plattform fehlen gültige Daten.");
    if (!s.metrics.length) errors.push("Wähle mindestens eine Kennzahl.");
    if (!validDate(s.from) || !validDate(s.to)) errors.push("Gib ein gültiges Start- und Enddatum ein.");
    else if (s.from > s.to) errors.push("Das Enddatum muss am oder nach dem Startdatum liegen.");
    return errors;
  }
  function rangeOf(records) {
    let from = "", to = "";
    for (const record of records) {
      if (!from || record.date < from) from = record.date;
      if (!to || record.date > to) to = record.date;
    }
    return { from, to };
  }
  function previousPeriod(selection) {
    if (!validDate(selection.from) || !validDate(selection.to) || selection.from > selection.to) throw new Error("Für den Vorperiodenvergleich ist ein gültiger Zeitraum erforderlich.");
    // UTC calendar arithmetic, independent of DST and the browser's timezone.
    const start = Date.parse(`${selection.from}T00:00:00Z`), end = Date.parse(`${selection.to}T00:00:00Z`);
    const days = Math.round((end - start) / 86400000) + 1;
    const from = new Date(start - days * 86400000).toISOString().slice(0, 10);
    const to = new Date(start - 86400000).toISOString().slice(0, 10);
    return { from, to, days, valid: validDate(from) && validDate(to) };
  }
  function safeSum(values) {
    const sum = values.reduce((total, value) => total + value, 0);
    if (!Number.isSafeInteger(sum)) throw new Error("Die Summe überschreitet den sicher berechenbaren Zahlenbereich.");
    return sum;
  }
  function metricStats(records, key) {
    const present = records.filter(record => record.metrics[key] !== null && record.metrics[key] !== undefined);
    const base = { value: null, known: present.length, total: records.length, partial: present.length > 0 && present.length < records.length, reason: "", definitions: [], mean: null, median: null, min: null, max: null };
    if (!records.length) return { ...base, reason: "Keine Datensätze im gewählten Zeitraum." };
    if (!present.length) return { ...base, reason: "In diesen Exporten nicht enthalten oder nicht berechenbar." };
    if (key === "engagement") {
      const definitions = [...new Set(present.map(record => record.rateDefinition))];
      if (definitions.length !== 1) return { ...base, definitions, reason: "Unterschiedliche Berechnungsgrundlagen. Siehe die einzelnen Plattformen." };
      const denominator = safeSum(present.map(record => record.rateDenominator));
      const numerator = safeSum(present.map(record => record.rateNumerator));
      return { ...base, definitions, value: denominator > 0 ? numerator / denominator * 100 : null };
    }
    const values = present.map(record => record.metrics[key]).sort((a, b) => a - b);
    const value = safeSum(values), middle = Math.floor(values.length / 2);
    return {
      ...base, value, mean: value / values.length,
      median: values.length % 2 ? values[middle] : values[middle - 1] / 2 + values[middle] / 2,
      min: values[0], max: values.at(-1)
    };
  }
  function platformSummary(records, allowUnavailable = false) {
    return {
      count: records.length, ...rangeOf(records), scope: [...new Set(records.map(record => record.scope))],
      metrics: Object.fromEntries(Object.keys(metrics).map(metric => {
        try { return [metric, metricStats(records, metric)]; }
        catch (error) {
          if (!allowUnavailable || !error.message.includes("sicher berechenbaren Zahlenbereich")) throw error;
          const known = records.filter(record => record.metrics[metric] !== null && record.metrics[metric] !== undefined).length;
          return [metric, { ...metricStats([], metric), known, total: records.length, partial: known > 0 && known < records.length, reason: "Die Summe der Vergleichswerte überschreitet den sicher berechenbaren Zahlenbereich." }];
        }
      })),
      sourceTypes: [...new Set(records.map(record => record.sourceType))]
    };
  }
  function summarize(parsed) {
    return {
      count: parsed.records.length, ...rangeOf(parsed.records),
      types: [...new Set(parsed.records.map(record => record.sourceType))],
      available: Object.keys(metrics).filter(key => parsed.records.some(record => record.metrics[key] !== null)),
      warnings: [...parsed.warnings]
    };
  }
  function analyze(sources, selection) {
    if (!validDate(selection.from) || !validDate(selection.to) || selection.from > selection.to ||
        !selection.platforms.length || selection.platforms.some(key => !Object.hasOwn(platforms, key)) ||
        !selection.metrics.length || selection.metrics.some(key => !Object.hasOwn(metrics, key))) {
      throw new Error("Die Auswahl enthält einen ungültigen Zeitraum, Plattformen oder Kennzahlen.");
    }
    const deduplicated = new Map(), warnings = [], conflictPlatforms = new Set(), origins = new WeakMap();
    let duplicates = 0, conflicts = 0;
    for (const [sourceIndex, source] of sources.entries()) {
      if (!selection.platforms.includes(source.platform)) continue;
      warnings.push(...source.warnings.map(message => `${source.name}: ${message}`));
      for (const record of source.records) {
        const key = JSON.stringify([record.platform, record.account, record.scope, record.id]);
        const previous = deduplicated.get(key);
        if (previous) {
          duplicates++;
          if (previous.date !== record.date || JSON.stringify(previous.metrics) !== JSON.stringify(record.metrics)) { conflicts++; conflictPlatforms.add(record.platform); }
        }
        deduplicated.set(key, record);
        origins.set(record, sourceIndex);
      }
    }
    const imported = [...deduplicated.values()];
    const li = imported.filter(record => record.platform === "li");
    if (li.some(record => record.scope === "day") && li.some(record => record.scope === "post")) throw new Error("LinkedIn-Tagesdaten und Beitragsdaten aus getrennten Dateien dürfen nicht addiert werden. Bitte entferne eine der beiden Quellen.");
    if (duplicates) warnings.push(`${duplicates} doppelte Datensätze wurden anhand von Plattform, Konto und Beitrags-ID/Datum nur einmal gezählt.`);
    if (conflicts) warnings.push(`${conflicts} doppelte Datensätze hatten unterschiedliche Werte. Verwendet wurden die Werte der zuletzt ausgewählten Datei; entferne ältere Exporte für eine eindeutige Grundlage.`);
    const fbTypes = new Set(imported.filter(record => record.platform === "fb").map(record => record.sourceType));
    if (fbTypes.has("facebook-posts") && fbTypes.has("facebook-videos")) warnings.push("Facebook-Beitrags- und Videoexporte können denselben Inhalt unter unterschiedlichen IDs enthalten. Solche Überschneidungen sind nicht sicher erkennbar. Prüfe die Quellen oder verwende nur einen Exporttyp.");
    const rows = imported.filter(record => record.date >= selection.from && record.date <= selection.to);
    const byPlatform = {}, previous = { ...previousPeriod(selection), byPlatform: {} };
    for (const key of selection.platforms) {
      const subset = rows.filter(record => record.platform === key);
      byPlatform[key] = {
        ...platformSummary(subset),
        quality: {
          conflictingSnapshots: conflictPlatforms.has(key),
          unresolvedOverlap: key === "fb" && fbTypes.has("facebook-posts") && fbTypes.has("facebook-videos")
        }
      };
      const all = imported.filter(record => record.platform === key), range = rangeOf(all);
      const before = previous.valid ? all.filter(record => record.date >= previous.from && record.date <= previous.to) : [];
      // Check identity/type mix privately. No IDs, account keys, or origin names
      // leave this function in the comparison aggregates.
      const cohort = record => JSON.stringify([record.account || `source:${origins.get(record)}`, record.scope, record.sourceType, record.kind]);
      const currentCohorts = new Set(subset.map(cohort)), priorCohorts = new Set(before.map(cohort));
      let reason = "";
      if (!previous.valid) reason = "Für diese Datumsgrenze lässt sich keine unterstützte Vorperiode bilden.";
      else if (!subset.length) reason = "Keine aktuellen Datensätze für einen Vergleich.";
      else if (!before.length) reason = "Keine Datensätze in der gleich langen Vorperiode importiert. Importiere frühere Daten und grenze den aktuellen Zeitraum ein.";
      else if (range.from > previous.from || range.to < selection.to) reason = "Der beobachtete Datumsbereich dieser Plattform umspannt nicht beide vollständigen Zeitfenster. Ergänze die Quellen oder grenze den Zeitraum ein.";
      else if (currentCohorts.size !== priorCohorts.size || [...currentCohorts].some(value => !priorCohorts.has(value))) reason = "Konten, Quelltypen oder Inhaltskategorien unterscheiden sich zwischen den Zeitfenstern. Bei LinkedIn ohne Konto-ID muss zudem dieselbe Quelldatei vorliegen.";
      else if (conflictPlatforms.has(key)) reason = "Widersprüchliche Exportsnapshots: Prüfe die Quellen vor einem Vorperiodenvergleich.";
      else if (key === "fb" && fbTypes.has("facebook-posts") && fbTypes.has("facebook-videos")) reason = "Mögliche Überschneidungen zwischen Facebook-Beitrags- und Videoexporten verhindern einen verlässlichen Vorperiodenvergleich.";
      previous.byPlatform[key] = { ...platformSummary(before, true), eligible: !reason, reason };
    }
    return {
      from: selection.from, to: selection.to, platforms: [...selection.platforms], metrics: [...selection.metrics],
      count: rows.length, importedCount: imported.length, importedRange: rangeOf(imported),
      totals: Object.fromEntries(Object.keys(metrics).map(metric => [metric, metricStats(rows, metric)])),
      byPlatform, previous, warnings: [...new Set(warnings)], sources: sources.filter(source => selection.platforms.includes(source.platform)).map(source => source.name)
    };
  }
  function formatMetric(key, value) {
    if (value === null || value === undefined || !Number.isFinite(value)) return "—";
    return key === "engagement" ? `${number.format(value)} %` : integer.format(value);
  }
  function formatDate(value) { return validDate(value) ? value.split("-").reverse().join(".") : "–"; }
  function escape(value) { return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char])); }
  const model = { platforms, metrics, periods, rateDefinitions, createState, availablePlatforms, describeFiles, detectPlatform: C.platformFromName, selectionErrors, periodDates, previousPeriod, validDate, rangeOf, metricStats, summarize, analyze, formatMetric, formatDate, escape };
  if (typeof module !== "undefined" && module.exports) module.exports = model; else root.XamineModel = model;
})(globalThis);
