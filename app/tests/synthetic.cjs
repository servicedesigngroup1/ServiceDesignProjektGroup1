"use strict";
// Entirely invented test records. No values or text copied from reference exports.
const X = require("../vendor/sheetjs/xlsx.full.min.js");
const igHeader = ["Beitrags-ID", "Konto-ID", "Beschreibung", "Veröffentlichungszeit", "Datum", "Aufrufe", "Reichweite", "„Gefällt mir“-Angaben", "Geteilte Inhalte", "Neue Follower", "Kommentare", "Gespeicherte Inhalte"];
const igRow = ["invented-a", "test-account", 'Invented text, with "quotes"\nand a line break.', "02/03/2027 09:00", "Gesamtlaufzeit", 18, 12, 3, 1, 2, 1, 1];
const storyHeader = ["Beitrags-ID", "Konto-ID", "Veröffentlichungszeit", "Aufrufe", "Reichweite", "„Gefällt mir“-Angaben", "Geteilte Inhalte", "Antworten", "Navigation", "Link-Klicks"];
const storyRow = ["invented-story", "test-account", "02/04/2027 12:00", 10, 8, 1, 0, 1, 4, ""];
const fbHeader = ["Beitrags-ID", "Seiten-ID", "Veröffentlichungszeit", "Aufrufe", "Reaktionen, Kommentare und geteilte Inhalte", "Beitragsart"];
const fbRow = ["invented-fb", "test-page", "02/03/2027 10:00", 20, 4, "Fotos"];
const videoHeader = ["ID des Videoelements", "Seiten-ID", "Veröffentlichungszeit", "3-sekündige Videoaufrufe", "Reaktionen, Kommentare und geteilte Inhalte"];
const videoRow = ["invented-video", "test-page", "02/04/2027 10:00", 9, 2];
const liHeader = ["Titel des Beitrags", "Link veröffentlichen", "Erstellt am", "Impressions", "Aufrufe", "Klicks", "Likes", "Kommentare", "Direkt geteilte Beiträge", "Follower:innen"];
const liRow = ["Invented LinkedIn title", "https://example.invalid/invented/a", "02/03/2027", 40, "", 3, 2, 1, 0, ""];
const dailyHeader = ["Datum", "Impressions (insgesamt)", "Klicks (insgesamt)", "Reaktionen (insgesamt)", "Kommentare (insgesamt)", "Direkt geteilte Beiträge (insgesamt)"];
const dailyRow = ["02/03/2027", 50, 5, 2, 1, 1];
function csv(rows, delimiter = ",") {
  return rows.map(row => row.map(cell => {
    const text = String(cell ?? "");
    return text.includes(delimiter) || /["\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }).join(delimiter)).join("\r\n");
}
function bytes(rows, delimiter) { return new TextEncoder().encode(csv(rows, delimiter)); }
function workbook(tables, bookType = "biff8", properties) {
  const book = X.utils.book_new();
  for (const [name, rows] of tables) X.utils.book_append_sheet(book, X.utils.aoa_to_sheet(rows), name);
  if (properties) book.Workbook = { WBProps: properties };
  return X.write(book, { type: "buffer", bookType });
}
module.exports = { X, igHeader, igRow, storyHeader, storyRow, fbHeader, fbRow, videoHeader, videoRow, liHeader, liRow, dailyHeader, dailyRow, csv, bytes, workbook };
