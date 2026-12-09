# Vendored spreadsheet reader

- SheetJS Community Edition **0.20.3**, copyright SheetJS LLC.
- Upstream: https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js
- Documentation: https://docs.sheetjs.com/docs/getting-started/installation/standalone/
- License: [Apache 2.0](LICENSE).
- SHA-256 of `xlsx.full.min.js`:
  `cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41`.

The script was retrieved from the authoritative SheetJS CDN through the fetch
tool and copied locally. It is not downloaded at runtime. No original export
data is included here.

Xamine calls the in-memory `read` and `sheet_to_json` APIs only. It does not use
file-writing APIs or execute spreadsheet formulae/macros. Keep this dependency
under review when distributing the application; its local presence is not a
security certification of arbitrary Excel inputs.
