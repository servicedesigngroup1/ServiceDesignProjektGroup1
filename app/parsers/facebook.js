(function (root) {
  "use strict";
  const C = typeof module !== "undefined" && module.exports ? require("./common.js") : root.XamineParsing;
  function parseFacebook(tables, context = {}) {
    const matches = C.findTables(tables, header => C.has(header, ["Beitrags-ID", "ID des Videoelements", "Post ID", "Video ID"]) && C.has(header, ["Seiten-ID", "Page ID"]) && C.has(header, ["Veröffentlichungszeit", "Publish time"]) && C.has(header, ["Reaktionen, Kommentare und geteilte Inhalte", "Reactions, comments and shares"]));
    if (!matches.length) C.fail("Facebook-Struktur nicht erkannt. Benötigt werden Beitrags-/Video-ID, Seiten-ID, Veröffentlichungszeit und Interaktionen.");
    const records = [], warnings = [];
    for (const table of matches) {
      const h = table.header, video = C.has(h, ["ID des Videoelements", "Video ID"]);
      for (const { row, number } of C.checkRows(table)) {
        const n = aliases => C.numeric(row, h, aliases, number);
        const m = C.metrics();
        m.views = n(["Aufrufe", "Views"]);
        m.reach = n(["Reichweite", "Reach"]);
        m.interactions = n(["Reaktionen, Kommentare und geteilte Inhalte", "Reactions, comments and shares"]);
        m.clicks = n(["Link-Klicks", "Link clicks"]);
        const record = {
          platform: "fb", sourceType: video ? "facebook-videos" : "facebook-posts", scope: "post",
          id: C.requiredId(C.value(row, h, ["Beitrags-ID", "ID des Videoelements", "Post ID", "Video ID"]), number),
          account: C.requiredId(C.value(row, h, ["Seiten-ID", "Page ID"]), number),
          date: C.date(C.value(row, h, ["Veröffentlichungszeit", "Publish time"]), number, context.date1904, context.spreadsheet),
          kind: C.kind(C.value(row, h, ["Beitragsart", "Post type"]), video ? "video" : "post"), metrics: m
        };
        records.push(C.rate(record, "fb-views", m.interactions, m.views));
      }
      if (video && !C.has(h, ["Aufrufe", "Views"])) warnings.push("Der Facebook-Videoexport enthält 3-Sekunden-Videoaufrufe, aber keine allgemeinen Aufrufe. Diese werden nicht als Reichweite oder Gesamtaufrufe ausgegeben.");
    }
    return { records, warnings };
  }
  if (typeof module !== "undefined" && module.exports) module.exports = parseFacebook;
  else root.XamineParsers.fb = parseFacebook;
})(globalThis);
