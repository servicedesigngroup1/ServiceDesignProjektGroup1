(function (root) {
  "use strict";
  const C = typeof module !== "undefined" && module.exports ? require("./common.js") : root.XamineParsing;
  function parseLinkedIn(tables, context = {}) {
    const posts = C.findTables(tables, header => C.has(header, ["Erstellt am", "Created date"]) && C.has(header, ["Impressions"]) && C.has(header, ["Link veröffentlichen", "Post link"]));
    const daily = C.findTables(tables, header => C.has(header, ["Datum", "Date"]) && C.has(header, ["Impressions (insgesamt)", "Impressions (total)"]));
    const matches = posts.length ? posts : daily;
    if (!matches.length) C.fail("LinkedIn-Struktur nicht erkannt. Erwartet wird „Alle Beiträge“ mit Erstellt am, Link veröffentlichen und Impressions oder eine Tageskennzahlen-Tabelle.");
    const records = [], warnings = [];
    if (posts.length && daily.length) warnings.push("LinkedIn: „Alle Beiträge“ wird ausgewertet. Das zusätzliche Tagesblatt „Kennzahlen“ wird nicht hinzuaddiert, damit dieselben Aktivitäten nicht doppelt gezählt werden.");
    for (const table of matches) {
      const h = table.header, isDaily = !posts.length;
      const columns = isDaily ? {
        date: ["Datum", "Date"], impressions: ["Impressions (insgesamt)", "Impressions (total)"],
        clicks: ["Klicks (insgesamt)", "Clicks (total)"], likes: ["Reaktionen (insgesamt)", "Reactions (total)"],
        comments: ["Kommentare (insgesamt)", "Comments (total)"], shares: ["Direkt geteilte Beiträge (insgesamt)", "Reposts (total)"]
      } : {
        date: ["Erstellt am", "Created date"], impressions: ["Impressions"], clicks: ["Klicks", "Clicks"],
        likes: ["Likes"], comments: ["Kommentare", "Comments"], shares: ["Direkt geteilte Beiträge", "Reposts"]
      };
      for (const key of ["clicks", "likes", "comments", "shares"]) if (!C.has(h, columns[key])) C.fail(`LinkedIn: Die Spalte „${columns[key][0]}“ fehlt.`);
      for (const { row, number } of C.checkRows(table)) {
        const n = aliases => C.numeric(row, h, aliases, number);
        const date = C.date(C.value(row, h, columns.date), number, context.date1904, context.spreadsheet);
        const m = C.metrics();
        m.posts = isDaily ? null : 1;
        m.impressions = n(columns.impressions);
        m.views = isDaily ? null : n(["Aufrufe", "Views"]);
        m.interactions = C.sumParts([n(columns.likes), n(columns.comments), n(columns.shares)]);
        m.clicks = n(columns.clicks);
        m.followers = isDaily ? null : n(["Follower:innen", "Follows"]);
        const url = isDaily ? null : C.value(row, h, ["Link veröffentlichen", "Post link"]);
        const record = {
          platform: "li", sourceType: isDaily ? "linkedin-daily" : "linkedin-posts", scope: isDaily ? "day" : "post",
          id: isDaily ? date : C.requiredId(url, number),
          account: isDaily ? context.account || context.name || "" : "",
          date, kind: isDaily ? "day" : C.kind(C.value(row, h, ["Art des Inhalts", "Content type"])),
          metrics: m
        };
        const numerator = C.sumParts([m.interactions, m.clicks]);
        records.push(C.rate(record, "li-impressions", numerator, m.impressions));
      }
    }
    if (!posts.length) warnings.push("LinkedIn-Tageskennzahlen: Der Datumsfilter bezieht sich auf den Aktivitätstag, nicht auf das Veröffentlichungsdatum. Eine Beitragsanzahl ist daraus nicht ableitbar.");
    return { records, warnings };
  }
  if (typeof module !== "undefined" && module.exports) module.exports = parseLinkedIn;
  else root.XamineParsers.li = parseLinkedIn;
})(globalThis);
