(function (root) {
  "use strict";
  const C = typeof module !== "undefined" && module.exports ? require("./common.js") : root.XamineParsing;
  function parseInstagram(tables, context = {}) {
    const matches = C.findTables(tables, header => C.has(header, ["Beitrags-ID", "Post ID"]) && C.has(header, ["Konto-ID", "Account ID"]) && C.has(header, ["Veröffentlichungszeit", "Publish time"]) && C.has(header, ["Reichweite", "Reach"]));
    if (!matches.length) C.fail("Instagram-Struktur nicht erkannt. Benötigt werden Beitrags-ID, Konto-ID, Veröffentlichungszeit und Reichweite.");
    const records = [];
    for (const table of matches) {
      const h = table.header;
      const story = C.has(h, ["Antworten", "Replies"]) && !C.has(h, ["Kommentare", "Comments"]);
      if (!C.has(h, ["„Gefällt mir“-Angaben", "Likes"]) || !C.has(h, ["Geteilte Inhalte", "Shares"])) C.fail("Instagram: Spalten für Likes und geteilte Inhalte fehlen.");
      for (const { row, number } of C.checkRows(table)) {
        const n = aliases => C.numeric(row, h, aliases, number);
        const m = C.metrics();
        m.reach = n(["Reichweite", "Reach"]);
        m.views = n(["Aufrufe", "Views"]);
        const parts = [n(["„Gefällt mir“-Angaben", "Likes"]), n(["Geteilte Inhalte", "Shares"]), story ? n(["Antworten", "Replies"]) : n(["Kommentare", "Comments"])];
        if (!story) parts.push(n(["Gespeicherte Inhalte", "Saves"]));
        m.interactions = C.sumParts(parts);
        m.followers = n(["Neue Follower", "New followers"]);
        m.clicks = n(["Link-Klicks", "Link clicks"]);
        const record = {
          platform: "ig", sourceType: story ? "instagram-stories" : "instagram-posts", scope: "post",
          id: C.requiredId(C.value(row, h, ["Beitrags-ID", "Post ID"]), number),
          account: C.requiredId(C.value(row, h, ["Konto-ID", "Account ID"]), number),
          date: C.date(C.value(row, h, ["Veröffentlichungszeit", "Publish time"]), number, context.date1904, context.spreadsheet),
          kind: C.kind(C.value(row, h, ["Beitragsart", "Post type"]), story ? "story" : "post"), metrics: m
        };
        records.push(C.rate(record, "ig-reach", m.interactions, m.reach));
      }
    }
    return { records, warnings: [] };
  }
  if (typeof module !== "undefined" && module.exports) module.exports = parseInstagram;
  else root.XamineParsers.ig = parseInstagram;
})(globalThis);
