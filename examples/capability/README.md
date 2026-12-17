# Capability test examples

Five deterministic programs for checking the obfuscator against individual
option groups and the full option set. Each case runs the original program,
obfuscates it, runs the generated program, compares stdout and exit status, and
keeps the generated file for inspection.

## Examples

| File | Focus |
| --- | --- |
| `01-expressions.js` | Strings, numbers, booleans, operators, member access, assignments |
| `02-control-flow.js` | `if`, loops, `switch`, `try`/`catch`/`finally`, labels, recursion |
| `03-scopes.js` | Closures, local/global shadowing, destructuring, `for-in`/`for-of`, renaming |
| `04-objects-classes.js` | Objects, classes, inheritance, getters/setters, numeric/string/computed keys, `Map`/`Set` |
| `05-modern.js` | Generators, async/await, Unicode, regular expressions, BigInt, CommonJS |

The programs print deterministic output only. They do not use `Math.random()`,
the current date, network access, or external files.

## Profiles

| Profile | Options enabled |
| --- | --- |
| `strings` | `stringArray`, `stringReverse`, `stringUnicode`, `memberExpression` |
| `expressions` | `numericLiteral`, `binaryExpression`, `booleanLiteral`, `assignmentJunk` |
| `structure` | `zombieCode`, `controlFlow` |
| `rename` | `renameGlobals`, `renameLocals` |
| `defaults` | Library defaults (all transforms except `eval`) |
| `all-eval` | Every transform, including `eval` |
| `all-compact` | Every transform, including `eval`, plus `compact` |
| `all-comments` | Every transform, including `eval`, plus `comments` |

`all-comments` additionally checks that the leading comment in each example is
preserved.

## Run

From the project root:

```bash
node examples/capability/run-tests.js
```

Obfuscated files are written to:

```text
examples/capability/output/<profile>/<example>.js
```

For example:

```text
examples/capability/output/all-eval/01-expressions.js
examples/capability/output/all-eval/01-expressions.result.txt
examples/capability/output/defaults/03-scopes.js
examples/capability/output/defaults/03-scopes.result.txt
examples/capability/output/all-compact/05-modern.js
```

Every generated program has a `.result.txt` log next to it. The log contains:

- before/after exit codes;
- whether stdout matched;
- before stdout;
- after stdout;
- stderr from both runs.

This makes it possible to confirm both that the obfuscated program runs and that
it produces the same functional output as the original.

Run selected profiles only:

```bash
node examples/capability/run-tests.js strings rename all-eval
```

Print the before/after output directly in the terminal:

```bash
node examples/capability/run-tests.js defaults --show-output
```

Choose a different output directory:

```bash
node examples/capability/run-tests.js --out build/capability-output
```

The default output directory is cleared before each run. A custom `--out`
directory is created if missing, but its existing files are not deleted.

List available examples and profiles:

```bash
node examples/capability/run-tests.js --list
```

Example output:

```text
[PASS] 01-expressions.js        :: strings      (2211 bytes) -> strings\01-expressions.js
[PASS] 01-expressions.js        :: expressions  (1841 bytes) -> expressions\01-expressions.js
...
Passed: 40/40
Obfuscated files: C:\...\examples\capability\output
Result logs:      C:\...\examples\capability\output\<profile>\*.result.txt
All capability cases passed.
```

## Notes

- Requires Node.js 12 or newer.
- `all-eval` generates direct `eval` calls. Node.js allows this by default.
- The default output directory (`examples/capability/output/`) is ignored by
  git and is not included in the npm package.
- Every case writes a `.result.txt` log; use `--show-output` to also print the
  before/after output in the terminal.
- A failure prints the expected/actual stdout and the generated file path; all
  generated files remain available for debugging.
- These examples demonstrate option behavior; the main test suite in `test/`
  covers additional edge cases.
