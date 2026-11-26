# Changelog

All notable changes to SQLient are documented here.

## [0.3.0] - 2026-11-27

### Added

- Hovering any cell in the Results panel shows a copy icon in its top-right corner; clicking
  it copies the full cell value to the clipboard and briefly shows a "Copied" toast.

### Changed

- Generated SQL no longer quotes identifiers: object and column names are inserted as-is,
  assuming names that are safe to use unquoted.

### Removed

- Double-click-to-open for cell values, including JSON detection and opening JSON values in
  an editor tab.

## [0.2.0] - 2026-11-16

### First version