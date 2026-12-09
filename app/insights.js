(function (root) {
  "use strict";
  const M = typeof module !== "undefined" && module.exports ? require("./model.js") : root.XamineModel;
  const decimal = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });
  const percentage = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
  const guidance = {
    posts: "Beitragsmenge beschreibt Veröffentlichungsaktivität, nicht Qualität oder Wirkung. Prüfe zusätzlich die Werte je Beitrag.",
    interactions: "Interaktionen zeigen erfasste Reaktionen, nicht deren Stimmung. Prüfe Menge und Interaktionsrate gemeinsam; die Definitionen unterscheiden sich je Plattform.",
    views: "Aufrufe sind keine eindeutigen Personen und können Wiederholungen enthalten. 3-Sekunden-Videoaufrufe und Impressions werden nicht eingesetzt.",
    impressions: "Impressions zählen Einblendungen, nicht eindeutige Personen. Prüfe die Werte je Beitrag bzw. Aktivitätstag statt nur die Gesamtsumme.",
    reach: "Die Reichweitensumme ist keine deduplizierte Zielgruppe. Auch der Mittelwert je Beitrag erlaubt keine Aussage über insgesamt eindeutig erreichte Personen.",
    engagement: "Die Rate wird aus summierten Zählern und Nennern gewichtet, nicht aus gemittelten Einzelraten. Verschiedene Nenner sind nicht direkt vergleichbar.",
    followers: "Dies sind zugerechnete neue Follower, kein Gesamtbestand und kein Netto-Wachstum. Ohne Abgänge ist keine Aussage über das Kontowachstum möglich.",
    clicks: "Klicks sind nicht gleichbedeutend mit Conversions. Instagram/Facebook verwenden Link-Klicks, LinkedIn Inhaltsklicks; daraus wird keine plattformübergreifende Rangliste gebildet."
  };
  function display(value) {
    return value !== 0 && Math.abs(value) < 0.01 ? "< 0,01" : decimal.format(value);
  }
  function difference(current, before, rate) {
    const delta = current - before;
    if (delta === 0) return "Unverändert gegenüber der Vorperiode.";
    const direction = delta > 0 ? "+" : "-";
    if (rate) return `Abweichung: ${direction}${display(Math.abs(delta))} Prozentpunkte (keine relative Prozentänderung).`;
    if (before === 0) return `Vorwert 0: absolute Abweichung ${direction}${display(Math.abs(delta))}; keine Prozentänderung berechenbar.`;
    const relative = Math.abs(delta / before * 100);
    return `Abweichung: ${direction}${relative < 0.1 ? "< 0,1" : percentage.format(relative)} % gegenüber der Vorperiode.`;
  }
  function metricInsight(result, key, platformKey) {
    const platform = result.byPlatform[platformKey], stats = platform.metrics[key], previous = result.previous;
    const prior = previous?.byPlatform[platformKey], baseline = prior?.metrics[key];
    const days = previous?.days || M.previousPeriod(result).days;
    const daily = platform.scope.length === 1 && platform.scope[0] === "day";
    const mixed = platform.scope.length !== 1;
    const unit = daily ? "importiertem Tagesdatensatz" : "importiertem Beitrag";
    let summary;
    if (stats.value === null) {
      summary = `Keine Auswertung möglich: ${stats.reason || "Die Kennzahl ist nicht berechenbar."} Fehlend ist nicht null.`;
    } else if (key === "posts") {
      summary = `Veröffentlichungsdichte: ${display(stats.value / days)} importierte Beiträge je Kalendertag im ${days}-Tage-Filter. Nicht belegte Tage sind kein Nachweis fehlender Veröffentlichungen.`;
    } else if (key === "engagement") {
      summary = `Gewichtete Rate: ${display(stats.value)} %; ${stats.known} von ${stats.total} Datensätzen mit berechenbarer Rate.`;
    } else if (mixed) {
      summary = "Unterschiedliche Datensatzarten: kein gemeinsamer Durchschnitt je Beitrag oder Tag.";
    } else {
      summary = `Durchschnitt: ${display(stats.mean)} je ${unit}. Median: ${display(stats.median)}; Spanne: ${display(stats.min)} bis ${display(stats.max)}. Grundlage: ${stats.known} von ${stats.total} Datensätzen.`;
      if (daily) summary += " Das ist kein Durchschnitt über alle Kalendertage; fehlende Tage werden nicht als null ergänzt.";
      if (stats.known > 1 && stats.mean > stats.median && display(stats.mean) !== display(stats.median)) summary += " Der Mittelwert liegt über dem Median. Einzelne hohe Werte können ihn anheben; prüfe deren Verteilung lokal.";
    }
    if (stats.partial && stats.value !== null) summary += " Teilwert: Fehlende Datensätze sind aus der Berechnung ausgeschlossen; der Durchschnitt kann dadurch verzerrt sein.";
    if (stats.value !== null && stats.known === 1) summary += " Nur ein verfügbarer Datensatz: keine belastbare Aussage über einen typischen Wert.";

    let comparison;
    if (stats.value === null) comparison = "Kein Vorperiodenvergleich ohne aktuelle berechenbare Werte.";
    else if (!prior?.eligible) comparison = `Kein Vorperiodenvergleich: ${prior?.reason || "Es fehlen passende Vergleichsdaten."}`;
    else if (baseline?.value === null || baseline?.value === undefined) comparison = "Kein Vorperiodenvergleich: Die Kennzahl fehlt in der Vorperiode oder ist dort nicht berechenbar.";
    else if (stats.partial || baseline.partial) comparison = `Kein Vorperiodenvergleich wegen unvollständiger Kennzahlabdeckung (aktuell ${stats.known}/${stats.total}, zuvor ${baseline.known}/${baseline.total}). Fehlende Werte werden nicht gleichgesetzt.`;
    else if (key === "engagement" && (stats.definitions.length !== 1 || baseline.definitions.length !== 1 || stats.definitions[0] !== baseline.definitions[0])) comparison = "Kein Vorperiodenvergleich: Die Ratendefinitionen stimmen nicht überein.";
    else {
      const current = key === "posts" || key === "engagement" ? stats.value : stats.mean;
      const before = key === "posts" || key === "engagement" ? baseline.value : baseline.mean;
      comparison = `Vorperiode: ${key === "posts" ? `${M.formatMetric(key, before)} importierte Beiträge` : key === "engagement" ? `${display(before)} %` : `Durchschnitt ${display(before)} je ${unit}`} (${baseline.known} verfügbare Datensätze). ${difference(current, before, key === "engagement")}`;
      if (Math.min(stats.known, baseline.known) === 1) comparison += " Mindestens ein Zeitfenster enthält nur einen Datensatz; keine stabile Trendaussage.";
    }
    return { key, title: M.metrics[key].label, summary, comparison, guidance: guidance[key] };
  }
  function build(result) {
    return {
      introduction: [
        "Die folgenden lokalen Hinweise werden regelbasiert aus den importierten Kennzahlen berechnet. Für diese Berechnung wird keine KI oder externer Dienst aufgerufen. Eine optionale KI-Ergänzung ist davon getrennt und übermittelt nur nach Vorschau und ausdrücklicher Freigabe eine gefilterte Zusammenfassung.",
        "Verglichen wird je Plattform mit dem unmittelbar vorhergehenden, gleich langen Kalenderzeitraum. Für Mengenkennzahlen werden Durchschnitte je Beitrag/Tagesdatensatz verglichen, für Beiträge die Anzahl und für Raten Prozentpunkte.",
        "Das ist ein interner Vergleich, kein Branchenbenchmark und kein statistischer Signifikanztest. Exportvollständigkeit ist aus beobachteten Datumswerten nicht beweisbar; ein veränderter Formatmix oder andere Konten können Vergleiche verzerren.",
        "Bei Beitragsdaten werden Veröffentlichungskohorten mit kumulierten Kennzahlen verglichen: ältere Beiträge hatten mehr Zeit, Werte zu sammeln. Abweichungen sind keine Aktivitätstrends und kein Beweis besserer oder schlechterer Inhalte."
      ],
      platforms: result.platforms.map(key => ({
        key, title: M.platforms[key].name,
        context: result.previous?.valid ? `Interne Vorperiode: ${M.formatDate(result.previous.from)} – ${M.formatDate(result.previous.to)} (${result.previous.days} Kalendertage).` : "Kein unterstützter Vorperiodenzeitraum.",
        items: result.metrics.map(metric => metricInsight(result, metric, key))
      }))
    };
  }
  const insights = { build };
  if (typeof module !== "undefined" && module.exports) module.exports = insights; else root.XamineInsights = insights;
})(globalThis);
