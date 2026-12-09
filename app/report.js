(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const M = node ? require("./model.js") : root.XamineModel;
  const I = node ? require("./insights.js") : root.XamineInsights;
  const AI = node ? require("./ai.js") : root.XamineAI;
  const PDF = node ? require("./vendor/jspdf/jspdf.umd.min.js") : root.jspdf;

  function caption(stats) {
    if (stats.value === null) return stats.reason || "Nicht berechenbar.";
    return `${stats.partial ? "Teilwert: " : ""}${stats.known} von ${stats.total} Datensätzen mit verfügbarem Wert.`;
  }
  function metricRows(result, values, insights) {
    return result.metrics.map(key => {
      const insight = insights?.find(item => item.key === key);
      return {
        label: M.metrics[key].label,
        value: M.formatMetric(key, values[key].value),
        note: caption(values[key]),
        ...(insight ? { insights: [insight.summary, insight.comparison, insight.guidance] } : {})
      };
    });
  }
  function period(range) { return `${M.formatDate(range.from)} – ${M.formatDate(range.to)}`; }
  function buildContent(result, createdAt = new Date(), ai = null) {
    if (!result || !M.validDate(result.from) || !M.validDate(result.to) ||
        !result.platforms?.length || !result.metrics?.length ||
        result.platforms.some(key => !Object.hasOwn(M.platforms, key)) ||
        result.metrics.some(key => !Object.hasOwn(M.metrics, key))) {
      throw new Error("Für den Bericht ist eine abgeschlossene Auswertung erforderlich.");
    }
    // Whitelist aggregate fields. Never serialize the result, datasets, or user profile.
    const insights = I.build(result);
    const sections = [{
      title: "01 / Ergebnisübersicht",
      paragraphs: [
        `Ausgewählter Zeitraum: ${period(result)}`,
        `Plattformen: ${result.platforms.map(key => M.platforms[key].name).join(", ")}`,
        `${result.count} Datensätze im Filter; ${result.importedCount} eindeutige Datensätze vor dem Datumsfilter aus ${result.sources.length} importierten Dateien.`,
        `Datumsbereich des Imports: ${period(result.importedRange)}`,
        ...(!result.count ? ["Keine Daten im gewählten Zeitraum. Alle Kennzahlen bleiben nicht verfügbar; es werden keine Beispielwerte eingesetzt."] : [])
      ],
      rows: metricRows(result, result.totals)
    }];
    sections.push({ title: "Analyse / Hinweise & Vergleichsbasis", paragraphs: insights.introduction });
    for (const key of result.platforms) {
      const platform = result.byPlatform[key];
      const explanation = insights.platforms.find(item => item.key === key);
      sections.push({
        title: `02 / ${M.platforms[key].name}`,
        paragraphs: [
          platform.count ? `${platform.count} ${platform.scope.includes("day") ? platform.count === 1 ? "Tagesdatensatz (Aktivitätstag)" : "Tagesdatensätze (Aktivitätstage)" : platform.count === 1 ? "Beitragsdatensatz (Veröffentlichungsdatum)" : "Beitragsdatensätze (Veröffentlichungsdatum)"} im Filter. Daten vom ${period(platform)}.` : "Keine Datensätze im gewählten Zeitraum.",
          explanation.context,
          ...(result.metrics.includes("engagement") ? Object.entries(M.rateDefinitions).filter(([id]) => id.startsWith(`${key}-`)).map(([, text]) => text) : [])
        ],
        rows: metricRows(result, platform.metrics, explanation.items)
      });
    }
    const warnings = result.warnings.map(message => {
      // Parser warnings are prefixed with a filename in the UI, not in the report.
      const index = result.sources.map((name, index) => ({ name, index }))
        .sort((a, b) => b.name.length - a.name.length)
        .find(source => message.startsWith(`${source.name}: `))?.index ?? -1;
      return index < 0 ? message : `Quelle ${index + 1}: ${message.slice(result.sources[index].length + 2)}`;
    });
    sections.push({
      title: "03 / Datenqualität",
      paragraphs: [
        ...warnings,
        ...(!warnings.length ? ["Keine zusätzlichen Import- oder Zusammenführungswarnungen. Fehlende Werte und Teilwerte sind bei jeder Kennzahl gekennzeichnet."] : []),
        "Ein Strich (—) bedeutet fehlend oder nicht berechenbar, nicht null. Teilwerte summieren nur vorhandene Werte; die Abdeckung steht jeweils darunter.",
        "Identische Schlüssel werden einmal gezählt. Bei widersprüchlichen Exporten gilt die zuletzt ausgewählte Datei. Unterschiedliche Facebook-Beitrags- und Video-IDs können trotz gleichen Inhalts eine sichere Dublettenerkennung verhindern."
      ]
    }, {
      title: "04 / Berechnung & Einordnung",
      paragraphs: [
        "Beitragsdaten werden nach Veröffentlichungsdatum gefiltert, LinkedIn-Tagesdaten nach Aktivitätstag. Beitragskennzahlen sind kumulierte Exportwerte, nicht zwingend nur im ausgewählten Zeitraum entstandene Aktivitäten.",
        "Reichweite wird pro Datensatz addiert, nicht als eindeutige Personen. Aufrufe stammen nur aus der Spalte „Aufrufe“, nicht aus 3-Sekunden-Videoaufrufen oder Impressions.",
        "Interaktionen: Facebook-Reaktionen, Kommentare und geteilte Inhalte; Instagram zusätzlich gespeicherte Inhalte bzw. Story-Antworten; LinkedIn Likes/Reaktionen, Kommentare und direkt geteilte Beiträge. Klicks werden separat geführt.",
        "Neue Follower sind beitragsbezogene Zugänge, kein Gesamtbestand oder Netto-Wachstum. Instagram-Link-Klicks und LinkedIn-Inhaltsklicks sind nicht gleichbedeutend.",
        "Raten werden aus der Summe der verfügbaren Zähler und Nenner berechnet, nicht als Mittelwert einzelner Prozentsätze. Verschiedene Berechnungsgrundlagen ergeben keine gemeinsame Interaktionsrate.",
        "Die Plattformwerte sind keine Rangliste. Vorperiodenabweichungen werden nur bei passenden importierten Vergleichsdaten gezeigt. Beste Postingzeiten, Formatwirkungen und Department-Zuordnungen werden nicht aus diesen Zahlen abgeleitet.",
        `Die PDF wird lokal erzeugt. ${ai ? "Für die separat gekennzeichnete KI-Ergänzung wurde eine gefilterte Zusammenfassung nach ausdrücklicher Freigabe an den angegebenen Anbieter gesendet." : "Dieser Bericht enthält ausschließlich lokal berechnete Hinweise."} Er enthält keine Rohdatensätze, IDs, Beitragslinks oder Quelldateinamen. Die PDF bleibt nach „Daten verwerfen“ auf deinem Gerät bestehen; lösche oder teile sie selbst bewusst.`
      ]
    });
    if (ai) {
      if (!AI.isResultFor(ai, result)) throw new Error("Die KI-Hinweise gehören nicht zur aktuellen Auswertung.");
      sections.push({
        title: "05 / Zusätzliche KI-Hinweise (ungeprüft)",
        startOnNewPage: true,
        paragraphs: [
          `Anbieter: ${ai.provider}. Modell: ${ai.model}.`,
          "Diese Ergänzung wurde von KI aus einer ausdrücklich freigegebenen, gefilterten Zusammenfassung erzeugt, nicht aus den Rohdatensätzen. Gruppenzahlen wurden in Größenklassen übermittelt, Mittelwerte/Raten auf zwei signifikante Stellen gerundet. Kleine Gruppen und Teilwerte wurden nicht übermittelt.",
          "Ungeprüfte Interpretation, keine geprüften Benchmarks oder nachgewiesenen Wirkungen. Die KI kann trotz Formatprüfung falsche Behauptungen enthalten. Prüfe jede Aussage vor der Weitergabe. Die lokal berechneten Kennzahlen werden durch KI nicht verändert."
        ],
        blocks: ai.hints.map(hint => ({
          title: `${M.platforms[hint.platform].name} / ${M.metrics[hint.metric].label}`,
          paragraphs: [
            `Beobachtung: ${hint.observation}`,
            `Prüfhinweis: ${hint.suggestion}`,
            `Grenze: ${hint.caution}`
          ]
        }))
      });
    }
    return {
      title: "Social-Media-Bericht",
      period: period(result),
      created: new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(createdAt),
      filename: `Xamine-Bericht_${result.from}_${result.to}.pdf`,
      sections
    };
  }

  function createPdf(result, createdAt = new Date(), ai = null) {
    if (!PDF?.jsPDF) throw new Error("Die lokale PDF-Bibliothek konnte nicht geladen werden.");
    const content = buildContent(result, createdAt, ai);
    const doc = new PDF.jsPDF({ unit: "mm", format: "a4", putOnlyUsedFonts: true, compress: true });
    doc.setProperties({ title: "Xamine – Social-Media-Bericht", author: "Xamine", creator: "Xamine (lokal)", subject: content.period });
    doc.setCreationDate(createdAt);
    doc.setLanguage("de-DE");
    const left = 20, width = 170, bottom = 274;
    let y = 0, currentSection = "";
    function font(size, bold = false, muted = false) {
      doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
      doc.setTextColor(...(muted ? [101, 96, 76] : [43, 43, 43]));
    }
    function page(first = false) {
      if (!first) doc.addPage();
      doc.setFillColor(255, 224, 27).rect(0, 0, 210, first ? 60 : 27, "F");
      font(first ? 26 : 15, true);
      doc.text("Xamine", left, first ? 23 : 17);
      if (first) {
        font(19, true); doc.text(content.title, left, 36);
        font(10); doc.text(content.period, left, 47);
        font(8); doc.text(`Erstellt am ${content.created} · Lokal ausgewertet`, left, 54);
      } else {
        font(9); doc.text(content.period, 190, 17, { align: "right" });
        font(8); doc.text(currentSection, left, 24);
      }
      y = first ? 74 : 40;
    }
    function room(height) { if (y + height > bottom) page(); }
    function linesFor(value, size, bold) {
      font(size, bold);
      // Built-in PDF fonts are WinAnsi. Keep untrusted AI Unicode from making
      // a whole line switch to an incompatible encoding; unsupported glyphs
      // become explicit '?' placeholders rather than corrupting adjacent text.
      const text = String(value).normalize("NFC").replace(/\u2212/g, "-").replace(/→/g, "->")
        .replace(/[^\x20-\x7e\u00a0-\u00ff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ\s]/gu, "?")
        .replace(/\s+/g, " ").trim();
      return doc.splitTextToSize(text, width);
    }
    // Standard PDF fonts cover the German UI and WinAnsi punctuation. Normalize
    // whitespace before measuring so wrapping and drawn text use the same widths.
    function text(value, size = 10, bold = false, muted = false, gap = 3) {
      const lines = linesFor(value, size, bold);
      const lineHeight = size * 0.352778 * 1.4;
      for (const line of lines) {
        room(lineHeight);
        font(size, bold, muted); // A page header changes font state.
        doc.text(line, left, y);
        y += lineHeight;
      }
      y += gap;
    }
    function rowBlocks(row) {
      return [
        { value: `${row.label}: ${row.value}`, size: 12, bold: true, gap: 1 },
        { value: row.note, size: 9, muted: true, gap: 4 },
        ...(row.insights || []).map(value => ({ value, size: 9, gap: 3 }))
      ];
    }
    function blockHeight(block) { return linesFor(block.value, block.size, block.bold).length * block.size * 0.352778 * 1.4 + block.gap; }
    function rowHeight(row) { return 7 + rowBlocks(row).reduce((sum, block) => sum + blockHeight(block), 0); }
    function noteHeight(note) {
      return blockHeight({ value: note.title, size: 12, bold: true, gap: 3 }) +
        note.paragraphs.reduce((sum, value) => sum + blockHeight({ value, size: 10, gap: 3 }), 0);
    }
    page(true);
    for (const section of content.sections) {
      currentSection = section.title;
      if (section.startOnNewPage) page();
      // Keep a platform's context and first metric together when they fit on a
      // page, rather than leaving an orphan heading at the end of the last one.
      const openerHeight = section.rows?.length ? blockHeight({ value: section.title, size: 15, bold: true, gap: 5 }) +
        section.paragraphs.reduce((sum, value) => sum + blockHeight({ value, size: 10, gap: 3 }), 0) + rowHeight(section.rows[0]) : 28;
      room(Math.min(bottom - 40, openerHeight)); text(section.title, 15, true, false, 5);
      for (const paragraph of section.paragraphs) text(paragraph);
      for (const row of section.rows || []) {
        const blocks = rowBlocks(row);
        room(Math.min(bottom - 40, rowHeight(row)));
        doc.setDrawColor(222, 218, 199).setLineWidth(0.25).line(left, y, 190, y);
        y += 7;
        for (const block of blocks) text(block.value, block.size, block.bold, block.muted, block.gap);
      }
      for (const note of section.blocks || []) {
        room(Math.min(bottom - 40, noteHeight(note)));
        text(note.title, 12, true);
        for (const paragraph of note.paragraphs) text(paragraph);
        y += 3;
      }
      y += 7;
    }
    const pages = doc.getNumberOfPages();
    for (let index = 1; index <= pages; index++) {
      doc.setPage(index);
      doc.setDrawColor(222, 218, 199).line(left, 282, 190, 282);
      font(8, false, true);
      doc.text("Xamine · Aggregierte Auswertung · Keine Rohdatensätze", left, 288);
      doc.text(`${index} / ${pages}`, 190, 288, { align: "right" });
    }
    return { bytes: doc.output("arraybuffer"), filename: content.filename };
  }
  const report = { buildContent, createPdf };
  if (node) module.exports = report; else root.XamineReport = report;
})(globalThis);
