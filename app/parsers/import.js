(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const C = node ? require("./common.js") : root.XamineParsing;
  const parsers = node ? { ig: require("./instagram.js"), fb: require("./facebook.js"), li: require("./linkedin.js") } : root.XamineParsers;
  const spreadsheet = node ? require("../vendor/sheetjs/xlsx.full.min.js") : root.XLSX;
  function checkZipSize(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) C.fail("Die XLSX-Datei ist beschädigt.");
    const count = view.getUint16(end + 10, true);
    let offset = view.getUint32(end + 16, true), total = 0;
    if (count > 2000) C.fail("Die Arbeitsmappe enthält zu viele Bestandteile.");
    for (let i = 0; i < count; i++) {
      if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) C.fail("Die XLSX-Datei ist beschädigt.");
      total += view.getUint32(offset + 24, true);
      if (total > 40 * 1024 * 1024) C.fail("Die entpackte Arbeitsmappe ist zu groß. Bitte exportiere einen kleineren Zeitraum.");
      offset += 46 + view.getUint16(offset + 28, true) + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
    }
  }
  function readTables(name, bytes) {
    if (/\.csv$/i.test(name)) return { tables: [{ name: "CSV", rows: C.csvRows(C.decode(bytes)) }], date1904: false };
    if (/\.xls$/i.test(name) && !(bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0)) C.fail("Die XLS-Datei ist keine unterstützte binäre Excel-Arbeitsmappe. Bitte als CSV oder XLSX exportieren.");
    if (/\.xlsx$/i.test(name)) {
      if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) C.fail("Die XLSX-Datei besitzt kein gültiges Excel-Format.");
      checkZipSize(bytes);
    }
    if (!spreadsheet) C.fail("Der lokale Excel-Leser fehlt. Bitte kopiere den gesamten app-Ordner.");
    let book;
    try {
      const metadata = spreadsheet.read(bytes, { type: "array", bookSheets: true, cellHTML: false, bookVBA: false });
      if (!metadata.SheetNames.length || metadata.SheetNames.length > 10) C.fail("Es werden Arbeitsmappen mit 1 bis 10 Tabellenblättern unterstützt.");
      book = spreadsheet.read(bytes, { type: "array", raw: true, cellFormula: false, cellHTML: false, cellText: false, cellStyles: false, bookVBA: false, sheetRows: C.MAX_ROWS + 31 });
    } catch (error) {
      if (error instanceof C.ImportError) throw error;
      C.fail("Die Excel-Datei ist beschädigt, verschlüsselt oder nicht lesbar.");
    }
    const tables = book.SheetNames.map(sheetName => {
      const sheet = book.Sheets[sheetName];
      if (!sheet || !sheet["!ref"]) return { name: sheetName, rows: [] };
      const range = spreadsheet.utils.decode_range(sheet["!fullref"] || sheet["!ref"]);
      if (range.e.r >= C.MAX_ROWS + 30 || range.e.c >= C.MAX_COLUMNS || (range.e.r + 1) * (range.e.c + 1) > 2000000) C.fail("Die Tabelle ist zu groß. Bitte exportiere einen kleineren Zeitraum.");
      return { name: sheetName, rows: spreadsheet.utils.sheet_to_json(sheet, { header: 1, defval: null, blankrows: true, raw: true }) };
    });
    return { tables, date1904: Boolean(book.Workbook?.WBProps?.date1904) };
  }
  function parseBytes(name, buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const platform = C.validateFile({ name, size: bytes.byteLength });
    const { tables, date1904 } = readTables(name, bytes);
    const account = name.match(/linkedin[_ -](.+?)[_ -](?:content|inhalt|analytics|kennzahlen)[_ -]/i)?.[1]?.toLowerCase();
    const result = parsers[platform](tables, { name, date1904, spreadsheet, account });
    if (!result.records.length) C.fail("Keine auswertbaren Datensätze gefunden.");
    if (result.records.length > C.MAX_ROWS) C.fail(`Mehr als ${C.MAX_ROWS} Datensätze.`);
    return { platform, records: result.records, warnings: result.warnings };
  }
  async function parseFile(file, canContinue = () => true) {
    C.validateFile(file);
    // Neither the File nor its raw bytes are kept in application state.
    const buffer = await file.arrayBuffer();
    if (!canContinue()) C.fail("Der Import wurde abgebrochen.");
    return parseBytes(file.name, buffer);
  }
  const api = { parseFile, parseBytes, validateFile: C.validateFile, platformFromName: C.platformFromName, ImportError: C.ImportError };
  if (node) module.exports = api; else root.XamineImport = api;
})(globalThis);
