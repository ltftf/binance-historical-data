# Changelog

## [1.2.0] - 2026-09-09

### Added

- unzip and merge after downloading

## [2.0.0] - 2026-12-16

### Added

- a merging method that streams the data directly into the CSV files
- the size of the loaded data is printed next to the file name
- the time it took to finish is printed
- any accidental duplicates in symbols or intervals are ignored
- unpadded dates are accepted (e.g., 2026-1-1)
- more thorough tests to make sure the generated date range is always correct
- integrity test that checks large merged files for data sanity

### Changed

- moved to TypeScript and esbuild