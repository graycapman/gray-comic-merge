# README additions (paste into your own README.md)

## Formats and limits

- Input: CBZ/ZIP, CBR/RAR (v4 and v5), CB7/7z and CBT/TAR. The real format is detected from the file's bytes, so a `.cbr` that is really a zip still opens. Password-protected entries are reported and skipped; password-protected RAR/7z archives are refused with a message.
- RAR, 7z and TAR are read by libarchive compiled to WebAssembly (`vendor/libarchive/`, MIT, shipped with the app so it works offline). That reader loads the whole archive into memory and unpacks it on first use, so these files are limited to 1 GB each; larger ones show an error asking you to convert to CBZ. CBZ/ZIP has no such limit. Output is always CBZ.
- Not supported: ComicInfo.xml and other metadata files are listed as skipped, not carried over. `.gz`, `.bz2`, `.xz` are not supported.

## Themes

Two colour themes, Modern (default) and Noir, selectable from the toolbar. The choice is remembered in the browser.

## Third-party code

`vendor/libarchive/` is [libarchive.js](https://github.com/nika-begiashvili/libarchivejs) 2.0.2 (MIT, see `vendor/libarchive/LICENSE`), which bundles libarchive as WebAssembly. Test fixtures `tests/fixtures/rar*.rar` come from the [rarfile](https://github.com/markokr/rarfile) test suite (ISC licence, `tests/fixtures/rarfile-LICENSE.txt`).
