"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), zlib = require("node:zlib");
const M = require("../model.js"), I = require("../insights.js"), R = require("../report.js"), P = require("../parsers/import.js"), F = require("./synthetic.cjs");
// Wholly invented comparison cohorts; never read the project's reference exports.
const row = (day, interactions, views = 40, id = `synthetic-${day}`) => [id, "synthetic-private-account", `02/${String(day).padStart(2, "0")}/2027 10:00`, views, interactions, "Fotos"];
const source = (rows = [row(1, 2, 10), row(2, 6, 30), row(3, 10), row(4, 14)], name = "Facebook_private-source.csv", header = F.fbHeader) => ({ name, ...P.parseBytes(name, F.bytes([header, ...rows])) });
const selection = (overrides = {}) => ({ from: "2027-02-03", to: "2027-02-04", platforms: ["fb"], metrics: Object.keys(M.metrics), ...overrides });
const analyze = (s = source(), options) => M.analyze([s], selection(options));
const item = (r, key) => I.build(r).platforms[0].items.find(item => item.key === key);
function pdfStreams(bytes) {
  const raw = Buffer.from(bytes).toString("latin1");
  return [...raw.matchAll(/<<(.*?)>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/gs)].map(match => {
    const data = Buffer.from(match[2], "latin1");
    return new TextDecoder("windows-1252").decode(/\/FlateDecode/.test(match[1]) ? zlib.inflateSync(data) : data);
  }).join("\n");
}

test("previous windows are adjacent, inclusive and equal in length across leap days, year boundaries and DST", () => {
  assert.deepEqual(M.previousPeriod({ from: "2027-02-03", to: "2027-02-04" }), { from: "2027-02-01", to: "2027-02-02", days: 2, valid: true });
  assert.deepEqual(M.previousPeriod({ from: "2028-03-01", to: "2028-03-02" }), { from: "2028-02-28", to: "2028-02-29", days: 2, valid: true });
  assert.deepEqual(M.previousPeriod({ from: "2027-01-01", to: "2027-01-07" }), { from: "2026-12-25", to: "2026-12-31", days: 7, valid: true });
  assert.deepEqual(M.previousPeriod({ from: "2027-03-28", to: "2027-04-03" }), { from: "2027-03-21", to: "2027-03-27", days: 7, valid: true });
  assert.equal(M.previousPeriod({ from: "1900-01-01", to: "1900-01-01" }).valid, false);
  assert.throws(() => M.previousPeriod({ from: "invalid", to: "2027-02-04" }), /gültiger Zeitraum/);
});
test("averages, medians and ranges use actual present values and keep fractional means", () => {
  const r = analyze(), stats = r.byPlatform.fb.metrics.interactions;
  assert.equal(stats.mean, 12); assert.equal(stats.median, 12);
  assert.equal(stats.min, 10); assert.equal(stats.max, 14);
  const fractional = analyze(source([row(3, 0), row(4, 1)]));
  assert.equal(fractional.byPlatform.fb.metrics.interactions.mean, 0.5);
  assert.equal(fractional.byPlatform.fb.metrics.interactions.median, 0.5);
  assert.match(item(fractional, "interactions").summary, /Durchschnitt: 0,5/);
});
test("median and skew explanation are descriptive, with no universal performance threshold", () => {
  const r = analyze(source([row(1, 2), row(2, 6), row(3, 0), row(3, 2, 40, "synthetic-extra"), row(4, 100)]));
  assert.equal(r.byPlatform.fb.metrics.interactions.mean, 34);
  assert.equal(r.byPlatform.fb.metrics.interactions.median, 2);
  assert.match(item(r, "interactions").summary, /Mittelwert liegt über dem Median/);
  assert.match(item(r, "interactions").summary, /können/);
});
test("every selected metric has a local explanation, comparison result and metric-specific guidance", () => {
  const r = analyze(), hints = I.build(r);
  assert.equal(hints.platforms[0].items.length, Object.keys(M.metrics).length);
  for (const hint of hints.platforms[0].items) for (const key of ["summary", "comparison", "guidance"]) assert.ok(hint[key].length, `${hint.key}: ${key}`);
  assert.match(item(r, "reach").summary, /Keine Auswertung möglich/);
  assert.match(item(r, "reach").guidance, /keine deduplizierte Zielgruppe/);
  assert.match(item(r, "followers").guidance, /kein Netto-Wachstum/);
  assert.match(item(r, "clicks").guidance, /Conversions/);
  const subset = I.build(analyze(source(), { metrics: ["posts", "interactions"] }));
  assert.deepEqual(subset.platforms[0].items.map(item => item.key), ["posts", "interactions"]);
});
test("matched periods compare per-record averages, not totals with different post volumes", () => {
  const r = analyze();
  assert.equal(r.previous.byPlatform.fb.eligible, true);
  assert.equal(r.previous.byPlatform.fb.metrics.interactions.mean, 4);
  assert.match(item(r, "interactions").comparison, /Durchschnitt 4/);
  assert.match(item(r, "interactions").comparison, /\+200 %/);
  const morePosts = analyze(source([row(1, 4), row(2, 4), row(3, 4), row(3, 4, 40, "synthetic-extra"), row(4, 4)]));
  assert.match(item(morePosts, "interactions").comparison, /Unverändert/);
  assert.match(item(morePosts, "posts").comparison, /\+50 %/);
  assert.match(item(morePosts, "posts").summary, /1,5 importierte Beiträge je Kalendertag/);
});
test("rates stay weighted and changes are percentage points, never a mean of row rates", () => {
  const r = analyze();
  assert.equal(r.previous.byPlatform.fb.metrics.engagement.value, 20);
  assert.equal(r.byPlatform.fb.metrics.engagement.value, 30);
  assert.equal(r.byPlatform.fb.metrics.engagement.mean, null);
  assert.match(item(r, "engagement").summary, /Gewichtete Rate: 30 %/);
  assert.match(item(r, "engagement").comparison, /\+10 Prozentpunkte/);
  const weighted = analyze(source([row(1, 2), row(2, 2), row(3, 1, 10), row(4, 9, 30)]));
  assert.equal(weighted.byPlatform.fb.metrics.engagement.value, 25); // Row-rate mean would be 20.
  const changedDefinition = source(); changedDefinition.records.slice(0, 2).forEach(record => { record.rateDefinition = "other-definition"; });
  assert.match(item(analyze(changedDefinition), "engagement").comparison, /Ratendefinitionen stimmen nicht überein/);
});
test("zero baselines yield absolute changes without infinity or invented percentage gains", () => {
  const r = analyze(source([row(1, 0), row(2, 0), row(3, 1), row(4, 3)]));
  const comparison = item(r, "interactions").comparison;
  assert.match(comparison, /Vorwert 0: absolute Abweichung \+2/);
  assert.match(comparison, /keine Prozentänderung/);
  assert.ok(!/Infinity|NaN/.test(JSON.stringify(I.build(r))));
  const zero = analyze(source([row(1, 0), row(2, 0), row(3, 0), row(4, 0)]));
  assert.match(item(zero, "interactions").summary, /Durchschnitt: 0 /);
  assert.match(item(zero, "interactions").comparison, /Unverändert/);
});
test("negative changes are not framed as a quality verdict", () => {
  const r = analyze(source([row(1, 10), row(2, 10), row(3, 5), row(4, 5)]));
  assert.match(item(r, "interactions").comparison, /-50 %/);
  assert.match(pdfStreams(R.createPdf(r).bytes), /-50 %/);
  assert.ok(!/schlechte|erfolgreich|signifikante Verbesserung/.test(item(r, "interactions").comparison));
});
test("small nonzero averages, rates and changes are not presented as zero", () => {
  const rows = Array.from({ length: 1000 }, (_, index) => row(index % 2 + 3, index === 0 ? 1 : 0, 40, `synthetic-tiny-${index}`));
  const r = analyze(source(rows));
  assert.match(item(r, "interactions").summary, /Durchschnitt: < 0,01/);
  assert.match(item(r, "engagement").summary, /Gewichtete Rate: < 0,01 %/);
  const subtle = analyze(source([row(1, 1000000), row(2, 1000000), row(3, 1000001), row(4, 1000001)]));
  assert.match(item(subtle, "interactions").comparison, /\+< 0,1 %/);
});
test("missing metrics are excluded from averages and partial periods cannot generate change claims", () => {
  const r = analyze(source([row(1, 2), row(2, 6), row(3, ""), row(4, 14)]));
  assert.equal(r.byPlatform.fb.metrics.interactions.mean, 14);
  assert.match(item(r, "interactions").summary, /Teilwert/);
  assert.match(item(r, "interactions").summary, /Nur ein verfügbarer Datensatz/);
  assert.match(item(r, "interactions").comparison, /unvollständiger Kennzahlabdeckung/);
  assert.ok(!item(r, "interactions").comparison.includes("Abweichung:"));
  const baselineMissing = analyze(source([row(1, ""), row(2, ""), row(3, 10), row(4, 14)]));
  assert.match(item(baselineMissing, "interactions").comparison, /fehlt in der Vorperiode/);
});
test("missing or insufficient date coverage never becomes an invented prior-period value", () => {
  const noPrior = analyze(source([row(3, 10), row(4, 14)]));
  assert.equal(noPrior.previous.byPlatform.fb.eligible, false);
  assert.match(item(noPrior, "interactions").comparison, /Keine Datensätze in der gleich langen Vorperiode/);
  assert.equal(noPrior.previous.byPlatform.fb.metrics.interactions.value, null);
  const clipped = analyze(source([row(2, 6), row(3, 10), row(4, 14)]));
  assert.match(clipped.previous.byPlatform.fb.reason, /nicht beide vollständigen Zeitfenster/);
  const longer = analyze(source(), { to: "2027-02-05" });
  assert.equal(longer.previous.byPlatform.fb.eligible, false);
  const empty = analyze(source(), { from: "2027-03-01", to: "2027-03-02" });
  assert.match(item(empty, "interactions").summary, /Keine Auswertung möglich/);
});
test("changed account or format cohorts suppress comparison and do not leak identifiers", () => {
  for (const field of ["account", "kind", "sourceType"]) {
    const s = source(); s.records.slice(2).forEach(record => { record[field] = "private-changed-cohort"; });
    const r = analyze(s), text = JSON.stringify(I.build(r));
    assert.equal(r.previous.byPlatform.fb.eligible, false, field);
    assert.match(r.previous.byPlatform.fb.reason, /Konten, Quelltypen oder Inhaltskategorien/);
    assert.ok(!text.includes("private-changed-cohort"));
  }
});
test("unknown LinkedIn account identity requires the same source, not a join across different files", () => {
  const rows = [1, 2, 3, 4].map(day => { const r = [...F.liRow]; r[1] = `https://example.invalid/secret/${day}`; r[2] = `02/0${day}/2027`; return r; });
  const s = source(rows, "LinkedIn_private.csv", F.liHeader);
  const together = M.analyze([s], selection({ platforms: ["li"] }));
  assert.equal(together.previous.byPlatform.li.eligible, true);
  const before = source(rows.slice(0, 2), "LinkedIn_prior.csv", F.liHeader), after = source(rows.slice(2), "LinkedIn_current.csv", F.liHeader);
  const separate = M.analyze([before, after], selection({ platforms: ["li"] }));
  assert.equal(separate.previous.byPlatform.li.eligible, false);
});
test("conflicting snapshots and ambiguous Facebook post/video overlap suppress period comparisons", () => {
  const first = source(), changed = source(); changed.records[0].metrics.interactions = 3;
  const conflict = M.analyze([first, changed], selection());
  assert.match(conflict.previous.byPlatform.fb.reason, /Widersprüchliche Exportsnapshots/);
  const videoRows = [1, 2, 3, 4].map(day => [`synthetic-video-${day}`, "synthetic-private-account", `02/0${day}/2027 10:00`, 9, 2]);
  const videos = source(videoRows, "Facebook_videos.csv", F.videoHeader);
  const mixed = M.analyze([source(), videos], selection());
  assert.match(mixed.previous.byPlatform.fb.reason, /Mögliche Überschneidungen/);
});
test("daily averages explicitly use observed day records and never silently fill missing calendar days", () => {
  const rows = [1, 3, 4].map(day => { const r = [...F.dailyRow]; r[0] = `02/0${day}/2027`; r[1] = day * 10; return r; });
  const s = source(rows, "LinkedIn_daily.csv", F.dailyHeader);
  const r = M.analyze([s], selection({ from: "2027-02-01", to: "2027-02-04", platforms: ["li"] }));
  assert.equal(r.byPlatform.li.metrics.impressions.mean, 80 / 3);
  assert.match(item(r, "impressions").summary, /je importiertem Tagesdatensatz/);
  assert.match(item(r, "impressions").summary, /kein Durchschnitt über alle Kalendertage/);
  assert.match(item(r, "posts").summary, /Keine Auswertung möglich/);
});
test("overflowing comparison sums cannot break an otherwise valid current-period analysis", () => {
  const r = analyze(source([row(1, Number.MAX_SAFE_INTEGER), row(2, Number.MAX_SAFE_INTEGER), row(3, 10), row(4, 14)]));
  assert.equal(r.byPlatform.fb.metrics.interactions.value, 24);
  assert.equal(r.previous.byPlatform.fb.metrics.interactions.value, null);
  assert.match(r.previous.byPlatform.fb.metrics.interactions.reason, /sicher berechenbaren/);
  assert.ok(!/Infinity|NaN/.test(JSON.stringify(I.build(r))));
});
test("comparison output consists solely of aggregates, curated explanations and numeric values", () => {
  const r = analyze(), previous = JSON.stringify(r.previous), hints = JSON.stringify(I.build(r));
  for (const secret of ["synthetic-private-account", "Facebook_private-source.csv", "synthetic-1", "records", "https://"]) {
    assert.ok(!previous.includes(secret), secret); assert.ok(!hints.includes(secret), secret);
  }
  assert.match(hints, /keine KI oder externer Dienst/);
  assert.match(hints, /kein Branchenbenchmark/);
  assert.match(hints, /kein statistischer Signifikanztest/);
  assert.match(hints, /ältere Beiträge hatten mehr Zeit/);
});
test("UI and real PDF share the same selected-metric hints and current comparison snapshot", () => {
  const r = analyze(source(), { metrics: ["interactions", "engagement"] });
  const hints = I.build(r), content = R.buildContent(r), platform = content.sections.find(section => section.title === "02 / Facebook");
  assert.deepEqual(platform.rows[0].insights, [hints.platforms[0].items[0].summary, hints.platforms[0].items[0].comparison, hints.platforms[0].items[0].guidance]);
  const pdf = R.createPdf(r), text = pdfStreams(pdf.bytes);
  assert.match(text, /Durchschnitt: 12/); assert.match(text, /Median: 12/);
  assert.match(text, /\+200 %/); assert.match(text, /\+10 Prozentpunkte/);
  assert.match(text, /keine KI oder externer/);
  assert.ok(!text.includes("synthetic-private-account"));
  assert.ok(!text.includes("Facebook_private-source.csv"));
  const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  assert.ok(html.indexOf('src="insights.js"') < html.indexOf('src="report.js"'));
  const app = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");
  assert.match(app, /window\.XamineInsights\.build\(r\)/);
});
