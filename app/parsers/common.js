/* Shared, in-memory-only import helpers. Never retain report text or descriptions. */
(function (root) {
  "use strict";
  const MAX_ROWS = 50000, MAX_COLUMNS = 512, MAX_BYTES = 10 * 1024 * 1024;
  const norm = value => String(value ?? "").normalize("NFKC").replace(/[\u2018\u2019\u201c\u201d„“”"'«»]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  class ImportError extends Error {
    constructor(message) { super(message); this.name = "ImportError"; }
  }
  function fail(message) { throw new ImportError(message); }
  function platformFromName(name) {
    const matches = ["instagram", "facebook", "linkedin"].filter(platform => String(name).toLowerCase().includes(platform));
    if (matches.length !== 1) fail(matches.length ? "Der Dateiname enthält mehrere Plattformnamen. Bitte benenne die Datei eindeutig." : "Der Dateiname muss Instagram, Facebook oder LinkedIn enthalten.");
    return { instagram: "ig", facebook: "fb", linkedin: "li" }[matches[0]];
  }
  function validateFile(file) {
    const platform = platformFromName(file.name);
    if (!/\.(csv|xls|xlsx)$/i.test(file.name)) fail("Unterstützt werden CSV, XLS und XLSX. PDF-Dateien können nicht ausgewertet werden.");
    if (!Number.isFinite(file.size) || file.size <= 0) fail("Die Datei ist leer.");
    if (file.size > MAX_BYTES) fail("Die Datei ist größer als 10 MB. Bitte exportiere einen kleineren Zeitraum.");
    return platform;
  }
  function decode(bytes) {
    let encoding = "utf-8";
    if (bytes[0] === 255 && bytes[1] === 254) encoding = "utf-16le";
    else if (bytes[0] === 254 && bytes[1] === 255) encoding = "utf-16be";
    try { return new TextDecoder(encoding, { fatal: true }).decode(bytes).replace(/^\uFEFF/, ""); }
    catch {
      if (encoding !== "utf-8") fail("Die Zeichenkodierung ist beschädigt.");
      return new TextDecoder("windows-1252").decode(bytes);
    }
  }
  function csvRows(text) {
    text = text.replace(/^\uFEFF/, "");
    let delimiter = "";
    if (/^sep=[,;\t]\r?\n/i.test(text)) {
      delimiter = text[4]; text = text.replace(/^sep=[,;\t]\r?\n/i, "");
    }
    if (!delimiter) {
      const counts = { ",": 0, ";": 0, "\t": 0 };
      let quoted = false;
      for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (char === '"') {
          if (quoted && text[i + 1] === '"') i++; else quoted = !quoted;
        } else if (!quoted && /[\r\n]/.test(char)) break;
        else if (!quoted && Object.hasOwn(counts, char)) counts[char]++;
      }
      delimiter = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
      if (!counts[delimiter]) fail("Keine CSV-Kopfzeile mit Spaltentrenner gefunden.");
    }
    const rows = [];
    let row = [], field = "", quoted = false, closed = false, line = 1;
    function pushField() {
      row.push(field); field = ""; closed = false;
      if (row.length > MAX_COLUMNS) fail(`Mehr als ${MAX_COLUMNS} Spalten in der CSV-Datei.`);
    }
    function pushRow() {
      pushField();
      if (row.some(value => value.trim())) rows.push(row);
      row = [];
      if (rows.length > MAX_ROWS + 30) fail(`Mehr als ${MAX_ROWS} Datensätze. Bitte exportiere einen kleineren Zeitraum.`);
    }
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (quoted) {
        if (char === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else { quoted = false; closed = true; }
        } else {
          field += char;
          if (char === "\n") line++;
        }
      } else if (char === delimiter) pushField();
      else if (char === "\r" || char === "\n") {
        if (char === "\r" && text[i + 1] === "\n") i++;
        pushRow(); line++;
      } else if (char === '"' && !field && !closed) quoted = true;
      else if (closed && !/\s/.test(char)) fail(`Ungültige CSV-Anführungszeichen in Zeile ${line}. Bitte exportiere die Datei erneut.`);
      else if (!closed) field += char;
    }
    if (quoted) fail("Ein CSV-Textfeld wurde nicht mit einem Anführungszeichen geschlossen.");
    if (field || row.length || closed) pushRow();
    if (rows.length < 2) fail("Die Datei enthält keine Datenzeilen.");
    return rows;
  }
  function indexOf(header, aliases) {
    return header.findIndex(value => aliases.map(norm).includes(norm(value)));
  }
  function has(header, aliases) { return indexOf(header, aliases) >= 0; }
  function findTables(tables, predicate) {
    const found = [];
    for (const table of tables) {
      const index = table.rows.slice(0, 30).findIndex(row => predicate(row));
      if (index >= 0) found.push({ name: table.name, header: table.rows[index], rows: table.rows.slice(index + 1), offset: index + 2 });
    }
    return found;
  }
  function value(row, header, aliases) {
    const index = indexOf(header, aliases);
    return index < 0 ? null : row[index];
  }
  function count(raw, label, rowNumber) {
    if (raw === null || raw === undefined || String(raw).trim() === "" || /^(?:[-–—]|n\/a|na|null)$/i.test(String(raw).trim())) return null;
    let number = raw;
    if (typeof raw !== "number") {
      let text = String(raw).trim().replace(/[\s\u00a0\u202f']/g, "");
      // Counts may contain grouped thousands, never fractional people/clicks.
      if (/^\d{1,3}(?:[.,]\d{3})+$/.test(text)) text = text.replace(/[.,]/g, "");
      else if (/^\d+[.,]0+$/.test(text)) text = text.replace(/[.,]0+$/, "");
      if (!/^\d+$/.test(text)) fail(`Zeile ${rowNumber}: „${label}“ enthält keine gültige nichtnegative Ganzzahl.`);
      number = Number(text);
    }
    if (!Number.isSafeInteger(number) || number < 0) fail(`Zeile ${rowNumber}: „${label}“ enthält keine gültige nichtnegative Ganzzahl.`);
    return number;
  }
  function numeric(row, header, aliases, rowNumber) {
    return count(value(row, header, aliases), aliases[0], rowNumber);
  }
  function sumParts(parts) { return parts.every(value => value !== null) ? parts.reduce((sum, value) => sum + value, 0) : null; }
  function date(raw, rowNumber, date1904 = false, spreadsheet) {
    let year, month, day;
    if (typeof raw === "number" && spreadsheet) {
      const parts = spreadsheet.SSF.parse_date_code(raw, { date1904 });
      if (parts) ({ y: year, m: month, d: day } = parts);
    } else {
      const text = String(raw ?? "").trim();
      let match;
      if ((match = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/))) [, year, month, day] = match;
      else if ((match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s.*)?$/))) [, month, day, year] = match;
      else if ((match = text.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s.*)?$/))) [, day, month, year] = match;
    }
    year = Number(year); month = Number(month); day = Number(day);
    const check = new Date(Date.UTC(year, month - 1, day));
    if (year < 1900 || year > 9999 || check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) fail(`Zeile ${rowNumber}: Das Datum fehlt oder ist ungültig.`);
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  function requiredId(raw, rowNumber) {
    const id = String(raw ?? "").trim();
    if (!id) fail(`Zeile ${rowNumber}: Die Beitrags-ID fehlt.`);
    return id;
  }
  function kind(raw, fallback = "post") {
    const text = norm(raw);
    if (/stor/.test(text)) return "story";
    if (/reel/.test(text)) return "reel";
    if (/video/.test(text)) return "video";
    if (/karussell|carousel/.test(text)) return "carousel";
    if (/foto|photo|bild/.test(text)) return "photo";
    return fallback;
  }
  function checkRows(table) {
    if (table.rows.length > MAX_ROWS) fail(`Mehr als ${MAX_ROWS} Datensätze.`);
    return table.rows.map((row, index) => ({ row, number: table.offset + index })).filter(item => item.row.some(cell => cell !== null && cell !== undefined && String(cell).trim())).map(({ row, number }) => {
      if (row.length !== table.header.length) fail(`Zeile ${number}: Die Anzahl der Spalten stimmt nicht mit der Kopfzeile überein.`);
      return { row, number };
    });
  }
  function metrics() { return { posts: 1, reach: null, views: null, impressions: null, interactions: null, engagement: null, followers: null, clicks: null }; }
  function rate(record, definition, numerator, denominator) {
    record.rateDefinition = definition;
    record.rateNumerator = numerator;
    record.rateDenominator = denominator;
    record.metrics.engagement = numerator !== null && denominator !== null && denominator > 0 ? numerator / denominator * 100 : null;
    return record;
  }
  const common = { MAX_ROWS, MAX_COLUMNS, MAX_BYTES, ImportError, fail, norm, platformFromName, validateFile, decode, csvRows, indexOf, has, findTables, value, count, numeric, sumParts, date, requiredId, kind, checkRows, metrics, rate };
  if (typeof module !== "undefined" && module.exports) module.exports = common;
  else { root.XamineParsing = common; root.XamineParsers = {}; }
})(globalThis);
