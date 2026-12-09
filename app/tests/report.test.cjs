"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), zlib = require("node:zlib"), crypto = require("node:crypto");
const M = require("../model.js"), P = require("../parsers/import.js"), R = require("../report.js"), F = require("./synthetic.cjs");
const created = new Date("2027-03-01T10:00:00Z");
const selection = (overrides = {}) => ({ from: "2027-02-01", to: "2027-02-28", platforms: ["ig", "fb", "li"], metrics: Object.keys(M.metrics), ...overrides });
const source = (name, rows) => ({ name, ...P.parseBytes(name, F.bytes(rows)) });
function result(overrides) {
  return M.analyze([
    source("Instagram_private-name.csv", [F.igHeader, F.igRow]),
    source("Facebook_private-name.csv", [F.fbHeader, F.fbRow]),
    source("LinkedIn_private-name.csv", [F.liHeader, F.liRow])
  ], selection(overrides));
}
const contentText = content => JSON.stringify(content);
// Inspect the compressed text streams from the real vendored PDF writer, not a mock.
function streams(bytes) {
  const raw = Buffer.from(bytes).toString("latin1"), parts = [];
  for (const match of raw.matchAll(/<<(.*?)>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/gs)) {
    const data = Buffer.from(match[2], "latin1");
    const decoded = /\/FlateDecode/.test(match[1]) ? zlib.inflateSync(data) : data;
    parts.push(new TextDecoder("windows-1252").decode(decoded));
  }
  return parts.join("\n");
}
test("report uses actual selected aggregates and keeps partial/missing metrics distinct", () => {
  const report = R.buildContent(result(), created), overview = report.sections[0];
  assert.equal(overview.rows.find(row => row.label === "Beiträge").value, "3");
  assert.equal(overview.rows.find(row => row.label === "Interaktionen").value, "13");
  assert.deepEqual(overview.rows.find(row => row.label === "Reichweite"), {
    label: "Reichweite", value: "12", note: "Teilwert: 1 von 3 Datensätzen mit verfügbarem Wert."
  });
  const rate = overview.rows.find(row => row.label === "Interaktionsrate");
  assert.equal(rate.value, "—"); assert.match(rate.note, /Unterschiedliche/);
  assert.match(contentText(report), /nicht als Mittelwert/);
  assert.match(contentText(report), /Instagram-Link-Klicks und LinkedIn-Inhaltsklicks/);
});
test("report follows result snapshot, not mutable selection or chart choices", () => {
  const r = result({ platforms: ["ig"], metrics: ["posts", "reach"] });
  r.chartMetric = "interactions";
  const report = R.buildContent(r, created);
  assert.deepEqual(report.sections[0].rows.map(row => row.label), ["Beiträge", "Reichweite"]);
  assert.deepEqual(report.sections.filter(s => s.title.startsWith("02 /")).map(s => s.title), ["02 / Instagram"]);
  assert.equal(report.filename, "Xamine-Bericht_2027-02-01_2027-02-28.pdf");
});
test("report removes source filenames and excludes raw records, profile, links and arbitrary extra fields", () => {
  const r = result();
  r.warnings.push("Instagram_private-name.csv: Synthetischer Importhinweis.");
  r.records = [{ id: "secret-id", caption: "secret-caption", url: "https://example.invalid/secret" }];
  r.name = "secret-person";
  const text = contentText(R.buildContent(r, created));
  for (const secret of [...r.sources, "secret-id", "secret-caption", "example.invalid", "secret-person", "invented-a", "test-account", "Invented LinkedIn title"]) assert.ok(!text.includes(secret), secret);
  assert.match(text, /Quelle 1: Synthetischer Importhinweis/);
  r.sources.push("Instagram_private-name.csv: confidential.csv");
  r.warnings.push("Instagram_private-name.csv: confidential.csv: Zweiter Hinweis.");
  const second = contentText(R.buildContent(r, created));
  assert.ok(!second.includes("confidential.csv"));
  assert.match(second, /Quelle 4: Zweiter Hinweis/);
});
test("report preserves duplicate/conflict/overlap and parser warnings without source filenames", () => {
  const a = source("Facebook_posts.csv", [F.fbHeader, F.fbRow]);
  const changed = [...F.fbRow]; changed[4] = 9;
  const b = source("Facebook_new.csv", [F.fbHeader, changed]);
  const v = source("Facebook_videos.csv", [F.videoHeader, F.videoRow]);
  const r = M.analyze([a, b, v], selection({ platforms: ["fb"] }));
  const text = contentText(R.buildContent(r, created));
  assert.match(text, /unterschiedliche Werte/); assert.match(text, /Überschneidungen/);
  assert.match(text, /3-Sekunden-Videoaufrufe/);
  assert.ok(!text.includes("Facebook_videos.csv"));
});
test("empty filters and explicit zeros export honestly", () => {
  const empty = R.buildContent(result({ from: "2027-04-01", to: "2027-04-30" }), created);
  assert.ok(empty.sections[0].rows.every(row => row.value === "—"));
  assert.match(contentText(empty), /Keine Daten im gewählten Zeitraum/);
  const zero = [...F.fbRow]; zero[4] = 0;
  const r = M.analyze([source("Facebook_zero.csv", [F.fbHeader, zero])], selection({ platforms: ["fb"], metrics: ["interactions", "reach"] }));
  assert.equal(R.buildContent(r, created).sections[0].rows[0].value, "0");
  assert.equal(R.buildContent(r, created).sections[0].rows[1].value, "—");
});
test("daily tables are labeled as activity days and do not invent a post count", () => {
  const r = M.analyze([source("LinkedIn_daily.csv", [F.dailyHeader, F.dailyRow])], selection({ platforms: ["li"] }));
  const report = R.buildContent(r, created);
  assert.equal(report.sections[0].rows[0].value, "—");
  assert.match(contentText(report), /Tagesdatensatz \(Aktivitätstag\)/);
});
test("real PDF output contains German text, page numbers and no raw source information", () => {
  const pdf = R.createPdf(result(), created), raw = Buffer.from(pdf.bytes).toString("latin1"), text = streams(pdf.bytes);
  assert.ok(raw.startsWith("%PDF-1.")); assert.match(raw, /startxref/);
  assert.match(text, /Social-Media-Bericht/); assert.match(text, /Beiträge: 3/);
  assert.match(text, /Interaktionen: 13/); assert.match(text, /Teilwert/);
  assert.match(text, /Reichweite: 12/); assert.match(text, /Interaktionsrate: —/);
  assert.match(text, /Keine Rohdatensätze/); assert.match(raw, /\/Lang \(de-DE\)/);
  for (const name of result().sources) assert.ok(!raw.includes(name) && !text.includes(name));
  assert.ok(!/\/(?:JavaScript|EmbeddedFiles|URI)\b/.test(raw));
  const pages = (raw.match(/\/Type \/Page\b/g) || []).length;
  assert.ok(pages >= 3); assert.ok(text.includes(`${pages} / ${pages}`));
});
test("long warnings paginate fully without dropping their end or corrupting output", () => {
  const r = result({ platforms: ["ig"], metrics: ["posts"] });
  r.warnings.push(Array(800).fill("Synthetische Warnung zur Datenqualität.").join(" ") + " WARNUNGSENDE");
  const pdf = R.createPdf(r, created), text = streams(pdf.bytes);
  assert.match(text, /WARNUNGSENDE/); assert.match(text, /Berechnung & Einordnung/);
  assert.ok((Buffer.from(pdf.bytes).toString("latin1").match(/\/Type \/Page\b/g) || []).length > 8);
});
test("unavailable or invalid results cannot produce a PDF", () => {
  for (const invalid of [null, {}, { ...result(), metrics: ["invalid"] }, { ...result(), from: "../bad" }]) assert.throws(() => R.createPdf(invalid), /abgeschlossene Auswertung/);
});
test("local writer is pinned and report dependency loads before the UI without network/persistence calls", () => {
  const root = path.resolve(__dirname, ".."), html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const lib = fs.readFileSync(path.join(root, "vendor/jspdf/jspdf.umd.min.js"));
  assert.equal(crypto.createHash("sha256").update(lib).digest("hex"), "e6551fcdc32f09d6853b2c5126d18d01d9447e0da618a41a11ebeee0f6c20d54");
  assert.ok(html.indexOf('src="report.js"') < html.indexOf('src="app.js"'));
  const own = fs.readFileSync(path.join(root, "report.js"), "utf8");
  assert.ok(!/\b(?:localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|sendBeacon|writeFile)\s*[.(]/.test(own));
  assert.ok(!/\.html\s*\(|addJS\s*\(/.test(own));
});
