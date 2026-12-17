# Changelog

All notable changes to this project are documented in this file.

## 1.0.4 — 2026-11-30

### Added

- `obfuscateWithSourceMap(source, options?, mapOptions?)` API returning
  `{ code, map }`.
- Standard source map v3 output with `sourcesContent`.
- CLI flags `--source-map` and `--source-map-inline`.
- `sourceMap` option for the Webpack, Rollup, and Vite plugins.
- Source map tests for the API, CLI, and all three bundler plugins.

### Changed

- The Webpack plugin runs after minification so its source map comment and map
  asset survive the production pipeline.
- README now documents source map usage instead of stating that maps do not
  exist.

### Notes

- Source maps are opt-in and expose the original source code.
- Bundler plugin maps point to the chunk/asset received by the plugin, not the
  bundler's original module graph.
- No breaking API changes.

## 1.0.3 — 2026-11-24

### Changed

- Clarified `parserPlugins` in the README: it is a Babel parser setting, not an
  obfuscation switch.
- Documented `[]` for standard JavaScript, `['jsx']` for JSX, and
  `['importAttributes']` for import attributes.
- Documented that TypeScript and Flow must be transpiled before obfuscation.
- Added the same explanation to the plugin sections of both project websites.

### Notes

- No runtime or public API changes.

## 1.0.2 — 2026-11-20

### Added

- Webpack 5 plugin at `javascript-obfuscator-lite/webpack`.
- Rollup plugin at `javascript-obfuscator-lite/rollup`.
- Vite build plugin at `javascript-obfuscator-lite/vite`.
- Subpath exports and TypeScript declarations for all three plugins.
- README documentation with the complete obfuscator option set and plugin
  examples.
- Integration tests covering Webpack, Rollup, and Vite output, including source
  map removal.

### Changed

- README feature list and package description now mention bundler support.

### Notes

- Plugins obfuscate emitted JavaScript chunks/assets; CSS and other assets are
  untouched.
- Source maps are removed for obfuscated JavaScript.
- The Vite plugin skips SSR output unless `ssr: true` is set.
- No public API breaking changes.

## 1.0.1 — 2026-11-19

### Added

- Website link in the README, CLI banner/help, and npm `homepage` metadata.
- Five capability examples and a runner that executes both the original and
  obfuscated programs, compares their output, and keeps the obfuscated files and
  before/after result logs.
- Windows token-based npm publish helper in the repository.

### Changed

- Node.js 12 is supported by the runtime and CLI.
- Replaced the Node 14+ argument parser with a Node 12-compatible CLI parser.
- Removed the `figlet` dependency; the CLI uses a lightweight text banner.
- The CLI and help output now display the project website.

### Notes

- No public API breaking changes.
- `eval` remains disabled by default.

## 1.0.0 — 2026-11-18

Initial release.

### Added

- Public npm package name, package metadata, MIT license, and English
  documentation.
- `javascript-obfuscator-lite` and `jso-lite` CLI binaries with file,
  stdin/stdout, flag, and error handling support.
- Programmatic API: `obfuscate()`, `obfuscateFile()`, `normalizeOptions()`,
  `defaultOptions`, and `version`.
- TypeScript declarations in `lib/index.d.ts`.
- Behavioral test suite covering every transform, CLI behavior, module exports,
  CommonJS, JSX, async functions, and regression cases.
- GitHub Actions CI workflow for Node.js 12, 18, 20, and 22.
- Batched, binding-aware identifier renaming. Renaming is now roughly linear
  instead of quadratic for global bindings.
- Automatic protection for exported ES module bindings and CommonJS modules.
- Detection of `with` statements; risky transforms are skipped to preserve
  dynamic-scope semantics.
- Clear rejection of TypeScript, Flow, and ESTree parser plugins.
- `--parser-plugins` support for JSX and import attributes.
- Website link in the README and CLI output.

### Changed

- Node.js 12 is now the minimum supported runtime.
- `eval` encoding is disabled by default and must be enabled with `--eval` /
  `eval: true`.
- Removed unused runtime dependencies (`express`, `sync-request`, and
  `@babel/code-frame` as a direct dependency).
- Removed the `figlet` dependency; the CLI uses a lightweight text banner.
- `obfuscateFile()` creates missing output directories.
- Errors produce a non-zero exit code in the CLI.

### Fixed

- **String transforms corrupted module syntax.** Strings in `import`/`export`
  sources and import/export specifiers could be replaced with expressions,
  producing invalid modules. These positions are now preserved.
- **String reversal corrupted non-BMP characters.** Emoji and other surrogate
  pairs are no longer reversed by UTF-16 code unit.
- **Unicode escaping produced invalid escapes for non-BMP characters.**
  Astral characters are now emitted as valid surrogate pairs.
- **JSX attribute strings were rewritten as JavaScript escapes.** JSX attribute
  values are raw text, so they are now left untouched.
- **Hex property encoding could produce invalid escapes.** Hex escapes are now
  padded to two digits, and non-Latin-1 identifiers use `\u`/surrogate escapes.
- **Class and object numeric keys were replaced with expressions.** Numeric
  and boolean transforms now skip property-key positions.
- **`eval` encoding replaced expressions with statements.** This produced
  invalid ASTs and broken output. Expressions are now replaced with call
  expressions, and UTF-16 code units are used for astral characters.
- **`eval` encoding broke on shadowed `eval`/`String` bindings.** Shadowed
  scopes are skipped, as are strict-mode classes, modules, and `with` blocks.
- **Renaming crashed on destructuring declarations and anonymous default
  exports.** Non-identifier bindings and anonymous functions are now handled.
- **Renaming could capture references across scopes.** New names are unique
  across the whole file, preventing shadowing/capture.
- **Renaming broke exported and CommonJS APIs.** Exported bindings are skipped
  and CommonJS modules disable global renaming.
- **Renaming broke block-level function declarations.** Only declarations
  directly in a program or function body are renamed.
- **Renaming mis-resolved function names shadowed by parameters, local `var`
  declarations, or duplicate declarations.** Declaration identifiers are
  matched by node identity, and all declaration nodes for a binding are
  updated.
- **Renaming missed destructuring assignment, `for-in`/`for-of`, and
  shorthand-property targets.** These positions are now renamed while
  preserving object property keys.
- **Control-flow flattening checked the wrong body length and moved unsafe
  declarations.** It now skips empty/single-statement bodies, lexical
  declarations, classes, nested function declarations, imports/exports, and
  files containing `with`.
- **String array name collisions with nested scopes.** The array name is now
  chosen from a file-wide identifier set.
- **Zombie code could be inserted into invalid statement positions.** Insertion
  is limited to statement-list positions.
- **Assignment junk mutated AST nodes in place.** Nodes are rebuilt safely.
- **The CLI keeps the process alive with per-character timers.** Output is
  written directly instead.
- **Parse errors and I/O errors were swallowed.** They now surface with a
  non-zero exit code.
