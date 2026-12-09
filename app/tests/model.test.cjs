"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const M = require("../model.js"), P = require("../parsers/import.js"), F = require("./synthetic.cjs");
const source = (name = "Instagram_synthetic.csv", rows = [F.igHeader, F.igRow]) => ({ name, ...P.parseBytes(name, F.bytes(rows)) });
const selection = (overrides = {}) => ({ from: "2027-02-01", to: "2027-02-28", platforms: ["ig"], metrics: ["posts", "interactions", "reach"], ...overrides });

test("fresh state has no sample dataset, result, fake scenario, or invented dates", () => {
  const a = M.createState(), b = M.createState();
  a.selection.platforms.push("ig");
  assert.deepEqual(b.selection.platforms, []);
  assert.equal(b.selection.from, "");
  assert.equal(b.result, null);
  assert.equal(Object.hasOwn(b, "scenario"), false);
  assert.equal(Object.hasOwn(b, "mode"), false);
  assert.ok(Object.values(M.platforms).every(p => Object.keys(p).join() === "name,short"));
});
test("period shortcuts use local calendar dates and the previous complete quarter", () => {
  const today = new Date(2027, 3, 8);
  assert.deepEqual(M.periodDates("quarter", today), { from: "2027-01-01", to: "2027-03-31" });
  assert.deepEqual(M.periodDates("week", today), { from: "2027-04-02", to: "2027-04-08" });
});
test("invalid dates, zero platforms and zero metrics cannot start analysis", () => {
  const state = M.createState();
  state.selection.metrics = [];
  assert.ok(M.selectionErrors(state).length >= 3);
  state.files = [{ platform: "ig", status: "ready" }];
  state.selection = selection();
  assert.deepEqual(M.selectionErrors(state), []);
  state.selection.to = "2027-01-01";
  assert.match(M.selectionErrors(state).join(), /Enddatum/);
  assert.equal(M.validDate("2027-02-29"), false);
  assert.equal(M.validDate("2028-02-29"), true);
});
test("platform availability comes only from successful actual imports", () => {
  const state = M.createState();
  state.files = [{ platform: "ig", status: "reading" }, { platform: "fb", status: "failed" }, { platform: "li", status: "ready" }];
  assert.deepEqual(M.availablePlatforms(state), ["li"]);
});
test("selection requires named files and limits the batch without retaining File objects in metadata", () => {
  const file = { name: "Instagram_synthetic.csv", size: 12, lastModified: 1 };
  const result = M.describeFiles([file, file, { ...file, name: "report.csv" }, { ...file, name: "Facebook.pdf" }], [], 1);
  assert.equal(result.files.length, 1);
  assert.equal(result.messages.length, 3);
  assert.equal(result.accepted[0].file, file);
  assert.equal(Object.hasOwn(result.files[0], "file"), false);
  assert.equal(result.files[0].status, "reading");
  const many = M.describeFiles(Array.from({ length: 25 }, (_, i) => ({ ...file, name: `Facebook_${i}.csv` })), [], 1);
  assert.equal(many.files.length, 20);
});
test("real-record summaries contain range and metric availability, not rows or source text", () => {
  const parsed = source(), summary = M.summarize(parsed);
  assert.deepEqual({ from: summary.from, to: summary.to }, { from: "2027-02-03", to: "2027-02-03" });
  assert.ok(summary.available.includes("reach"));
  assert.ok(!summary.available.includes("impressions"));
  assert.equal(Object.hasOwn(summary, "records"), false);
  assert.ok(!JSON.stringify(parsed.records).includes("Invented text"));
});
test("date filters affect actual data; empty ranges have no substitute values", () => {
  const imported = source();
  const result = M.analyze([imported], selection());
  assert.equal(result.count, 1);
  assert.equal(result.totals.reach.value, 12);
  const empty = M.analyze([imported], selection({ from: "2027-03-01", to: "2027-03-31" }));
  assert.equal(empty.count, 0);
  assert.equal(empty.totals.reach.value, null);
  assert.match(empty.totals.reach.reason, /Keine Datensätze/);
});
test("platform filter excludes other data and the result contains no raw records", () => {
  const result = M.analyze([source(), source("Facebook_synthetic.csv", [F.fbHeader, F.fbRow])], selection());
  assert.deepEqual(Object.keys(result.byPlatform), ["ig"]);
  assert.equal(result.sources.length, 1);
  assert.equal(Object.hasOwn(result, "records"), false);
  assert.ok(!JSON.stringify(result).includes("test-account"));
});
test("duplicate IDs are counted once; conflicting snapshots use the last selected source with a warning", () => {
  const first = source(), row = [...F.igRow]; row[6] = 15;
  const result = M.analyze([first, source("Instagram_later.csv", [F.igHeader, row])], selection());
  assert.equal(result.count, 1);
  assert.equal(result.totals.reach.value, 15);
  assert.match(result.warnings.join(" "), /zuletzt ausgewählten/);
});
test("absent values are not zero and incomplete aggregates are labeled as partial", () => {
  const result = M.analyze([source(), source("Facebook_synthetic.csv", [F.fbHeader, F.fbRow])], selection({ platforms: ["ig", "fb"] }));
  assert.equal(result.totals.reach.value, 12);
  assert.equal(result.totals.reach.partial, true);
  assert.equal(result.totals.reach.known, 1);
  assert.equal(result.totals.reach.total, 2);
  assert.equal(result.byPlatform.fb.metrics.reach.value, null);
});
test("rates are weighted by their actual denominator, not averaged", () => {
  const row = [...F.igRow]; row[0] = "invented-b"; row[6] = 6; row[7] = 0; row[8] = 0; row[10] = 0; row[11] = 0;
  const result = M.analyze([source("Instagram_synthetic.csv", [F.igHeader, F.igRow, row])], selection());
  assert.equal(result.totals.engagement.value, 6 / 18 * 100);
});
test("different rate definitions do not become a single cross-platform percentage", () => {
  const result = M.analyze([source(), source("Facebook_synthetic.csv", [F.fbHeader, F.fbRow])], selection({ platforms: ["ig", "fb"] }));
  assert.equal(result.totals.engagement.value, null);
  assert.match(result.totals.engagement.reason, /Unterschiedliche/);
  assert.equal(result.byPlatform.fb.metrics.engagement.value, 20);
});
test("daily and content LinkedIn files cannot be added together", () => {
  const a = source("LinkedIn_content.csv", [F.liHeader, F.liRow]);
  const b = source("LinkedIn_daily.csv", [F.dailyHeader, F.dailyRow]);
  assert.throws(() => M.analyze([a, b], selection({ platforms: ["li"] })), /dürfen nicht addiert/);
});
test("Facebook post/video ambiguity is disclosed rather than heuristically merging different IDs", () => {
  const a = source("Facebook_posts.csv", [F.fbHeader, F.fbRow]), b = source("Facebook_videos.csv", [F.videoHeader, F.videoRow]);
  const result = M.analyze([a, b], selection({ platforms: ["fb"] }));
  assert.equal(result.count, 2);
  assert.match(result.warnings.join(), /Überschneidungen/);
});
test("real zeros remain zero, missing metrics remain a dash, and names are escaped", () => {
  assert.equal(M.formatMetric("reach", 0), "0");
  assert.equal(M.formatMetric("reach", null), "—");
  assert.equal(M.formatMetric("engagement", 2.5), "2,5 %");
  assert.equal(M.escape('<img src=x onerror="x">'), "&lt;img src=x onerror=&quot;x&quot;&gt;");
});
test("the app loads local scripts/assets and restricts optional AI networking to its isolated adapter", () => {
  const root = path.resolve(__dirname, ".."), html = fs.readFileSync(path.join(root, "index.html"), "utf8"), css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.ok(!/https?:\/\//.test(css));
  assert.ok(!/type=["']module/.test(html));
  assert.match(html, /connect-src https:\/\/api\.openai\.com\/v1\/responses https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\//);
  assert.ok(!/connect-src[^;]*\*/.test(html));
  for (const match of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
    assert.ok(!/^https?:/.test(match[1]));
    assert.ok(fs.existsSync(path.join(root, match[1])), match[1]);
  }
  for (const match of css.matchAll(/url\("([^"]+)"\)/g)) assert.ok(fs.existsSync(path.join(root, match[1])), match[1]);
  const own = ["app.js", "model.js", "auth.js", "insights.js", "report.js", ...fs.readdirSync(path.join(root, "parsers")).filter(n => n.endsWith(".js")).map(n => `parsers/${n}`)].map(name => fs.readFileSync(path.join(root, name), "utf8")).join("\n");
  assert.ok(!/\b(?:localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|sendBeacon|writeFile|showSaveFilePicker)\s*[.(]/.test(own));
  assert.ok(!own.includes("Weiter mit Beispieldaten"));
  assert.ok(!own.includes("scenario"));
});
