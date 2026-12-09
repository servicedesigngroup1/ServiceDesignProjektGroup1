"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const P = require("../parsers/import.js"), C = require("../parsers/common.js"), F = require("./synthetic.cjs");
const parse = (name, rows, delimiter) => P.parseBytes(name, F.bytes(rows, delimiter));

test("platform names are compulsory and case insensitive; ambiguous names are rejected", () => {
  assert.equal(P.platformFromName("INSTAGRAM_Report.csv"), "ig");
  assert.equal(P.platformFromName("report-Facebook.csv"), "fb");
  assert.equal(P.platformFromName("LinkedIn_synthetic.xls"), "li");
  assert.throws(() => P.platformFromName("report.csv"), /muss Instagram/);
  assert.throws(() => P.platformFromName("Facebook_Instagram.csv"), /mehrere/);
});
test("filename validation happens before any file bytes are read", async () => {
  let read = false;
  const file = { name: "report.csv", size: 12, async arrayBuffer() { read = true; return new ArrayBuffer(12); } };
  await assert.rejects(() => P.parseFile(file), /Dateiname/);
  assert.equal(read, false);
  assert.throws(() => P.validateFile({ name: "Facebook.pdf", size: 10 }), /PDF/);
  assert.throws(() => P.validateFile({ name: "Instagram.csv", size: 0 }), /leer/);
  assert.throws(() => P.validateFile({ name: "LinkedIn.xls", size: C.MAX_BYTES + 1 }), /10 MB/);
});
test("a discarded import stops after the pending read, before parsing its buffer", async () => {
  const file = { name: "Instagram_synthetic.csv", size: 12, async arrayBuffer() { return new ArrayBuffer(12); } };
  await assert.rejects(() => P.parseFile(file, () => false), /abgebrochen/);
});
test("CSV handles quoted commas, newlines, doubled quotes, BOM, semicolons and tabs", () => {
  const plain = parse("Instagram_synthetic.csv", [F.igHeader, F.igRow]);
  assert.equal(plain.records.length, 1);
  for (const delimiter of [";", "\t"]) assert.equal(parse("Instagram_synthetic.csv", [F.igHeader, F.igRow], delimiter).records[0].metrics.reach, 12);
  const bom = new TextEncoder().encode("\uFEFF" + F.csv([F.igHeader, F.igRow]));
  assert.equal(P.parseBytes("Instagram_synthetic.csv", bom).records.length, 1);
});
test("UTF-16 Excel-style CSV is decoded without losing column names", () => {
  const text = "\uFEFF" + F.csv([F.igHeader, F.igRow], ";"), bytes = Buffer.from(text, "utf16le");
  assert.equal(P.parseBytes("Instagram_synthetic.csv", bytes).records.length, 1);
});
test("malformed CSV and mismatched row widths produce errors, not guessed values", () => {
  assert.throws(() => C.csvRows('a,b\n"unfinished,2'), /nicht.*geschlossen/);
  assert.throws(() => C.csvRows('a,b\n"x"junk,2'), /Anführungszeichen/);
  assert.throws(() => parse("Instagram_synthetic.csv", [F.igHeader, F.igRow.slice(0, -1)]), /Anzahl der Spalten/);
});
test("Instagram post parser uses publication date and real exported counts", () => {
  const r = parse("Instagram_synthetic.csv", [F.igHeader, F.igRow]).records[0];
  assert.equal(r.date, "2027-02-03");
  assert.equal(r.metrics.reach, 12);
  assert.equal(r.metrics.views, 18);
  assert.equal(r.metrics.interactions, 6);
  assert.equal(r.metrics.engagement, 50);
  assert.equal(r.metrics.followers, 2);
  assert.equal(r.metrics.clicks, null);
  assert.equal(Object.hasOwn(r, "description"), false);
  assert.ok(!JSON.stringify(r).includes("Invented text"));
});
test("Instagram story replies are interactions; missing clicks stay missing", () => {
  const r = parse("Instagram_stories.csv", [F.storyHeader, F.storyRow]).records[0];
  assert.equal(r.kind, "story");
  assert.equal(r.metrics.interactions, 2);
  assert.equal(r.metrics.clicks, null);
  assert.equal(r.metrics.followers, null);
});
test("Facebook does not invent reach or reinterpret video views as generic views", () => {
  const post = parse("Facebook_posts.csv", [F.fbHeader, F.fbRow]).records[0];
  assert.equal(post.metrics.views, 20);
  assert.equal(post.metrics.reach, null);
  assert.equal(post.metrics.engagement, 20);
  const video = parse("Facebook_videos.csv", [F.videoHeader, F.videoRow]);
  assert.equal(video.records[0].metrics.views, null);
  assert.equal(video.records[0].metrics.engagement, null);
  assert.ok(video.warnings.length);
});
test("LinkedIn CSV maps impressions, content clicks and interactions without fake reach", () => {
  const r = parse("LinkedIn_synthetic.csv", [F.liHeader, F.liRow]).records[0];
  assert.equal(r.metrics.impressions, 40);
  assert.equal(r.metrics.interactions, 3);
  assert.equal(r.metrics.engagement, 15);
  assert.equal(r.metrics.clicks, 3);
  assert.equal(r.metrics.reach, null);
  assert.equal(r.metrics.followers, null);
  assert.ok(!JSON.stringify(r).includes("Invented LinkedIn title"));
});
test("binary XLS workbook supports preambles and uses posts rather than adding daily totals", () => {
  const book = F.workbook([["Kennzahlen", [["Synthetic export"], F.dailyHeader, F.dailyRow]], ["Alle Beiträge", [["Synthetic export"], F.liHeader, F.liRow]]]);
  const parsed = P.parseBytes("LinkedIn_synthetic.xls", book);
  assert.equal(parsed.records.length, 1);
  assert.equal(parsed.records[0].sourceType, "linkedin-posts");
  assert.equal(parsed.records[0].metrics.impressions, 40);
  assert.match(parsed.warnings.join(), /nicht hinzuaddiert/);
});
test("XLSX uses the same typed parser without a server", () => {
  const book = F.workbook([["Alle Beiträge", [F.liHeader, F.liRow]]], "xlsx");
  assert.equal(P.parseBytes("LinkedIn_synthetic.xlsx", book).records[0].metrics.clicks, 3);
});
test("Excel numeric dates respect the workbook's 1904 date system", () => {
  const row = [...F.liRow]; row[2] = 45000;
  const book = F.workbook([["Alle Beiträge", [F.liHeader, row]]], "xlsx", { date1904: true });
  const parsed = P.parseBytes("LinkedIn_synthetic.xlsx", book);
  const expected = F.X.SSF.parse_date_code(45000, { date1904: true });
  assert.equal(parsed.records[0].date, `${expected.y}-${String(expected.m).padStart(2, "0")}-${String(expected.d).padStart(2, "0")}`);
});
test("daily-only LinkedIn exports retain day scope and do not claim a post count", () => {
  const r = parse("LinkedIn_test_content_daily.csv", [F.dailyHeader, F.dailyRow]).records[0];
  assert.equal(r.scope, "day");
  assert.equal(r.metrics.posts, null);
  assert.equal(r.metrics.impressions, 50);
});
test("zero counts are valid; blank, dashes and zero denominators are not fabricated rates", () => {
  const row = [...F.igRow]; row[6] = 0; row[7] = 0; row[8] = 0; row[10] = 0; row[11] = 0;
  const r = parse("Instagram_synthetic.csv", [F.igHeader, row]).records[0];
  assert.equal(r.metrics.interactions, 0);
  assert.equal(r.metrics.engagement, null);
  assert.equal(C.count("", "Count", 2), null);
  assert.equal(C.count("—", "Count", 2), null);
  assert.equal(C.count("1.234", "Count", 2), 1234);
});
test("invalid numbers, dates and missing identities are rejected with structural errors", () => {
  for (const bad of ["oops", "-1", "1.5", Infinity]) assert.throws(() => C.count(bad, "Count", 3), /Ganzzahl/);
  const row = [...F.igRow]; row[3] = "02/31/2027 09:00";
  assert.throws(() => parse("Instagram_synthetic.csv", [F.igHeader, row]), /Datum/);
  row[3] = F.igRow[3]; row[0] = "";
  assert.throws(() => parse("Instagram_synthetic.csv", [F.igHeader, row]), /ID fehlt/);
});
test("renaming a foreign schema does not bypass platform validation", () => {
  assert.throws(() => parse("Instagram_renamed.csv", [F.fbHeader, F.fbRow]), /Instagram-Struktur/);
  assert.throws(() => parse("LinkedIn_renamed.csv", [F.igHeader, F.igRow]), /LinkedIn-Struktur/);
});
test("unreadable XLS and XLSX are rejected rather than parsed as arbitrary text", () => {
  assert.throws(() => P.parseBytes("LinkedIn.xls", F.bytes([F.liHeader, F.liRow])), /binäre Excel/);
  assert.throws(() => P.parseBytes("LinkedIn.xlsx", new Uint8Array([0x50, 0x4b, 1, 2])), /beschädigt/);
});
test("declared oversized XLSX contents are rejected before decompression", () => {
  const bytes = Buffer.from(F.workbook([["Alle Beiträge", [F.liHeader, F.liRow]]], "xlsx"));
  for (let i = 0; i + 46 < bytes.length; i++) if (bytes.readUInt32LE(i) === 0x02014b50) { bytes.writeUInt32LE(50 * 1024 * 1024, i + 24); break; }
  assert.throws(() => P.parseBytes("LinkedIn.xlsx", bytes), /entpackte.*zu groß/);
});
test("large identifiers remain strings and are not rounded through Number", () => {
  const row = [...F.igRow]; row[0] = "90071992547409931234";
  assert.equal(parse("Instagram_synthetic.csv", [F.igHeader, row]).records[0].id, row[0]);
});
