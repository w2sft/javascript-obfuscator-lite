#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const { obfuscate, obfuscateWithSourceMap, version } = require('../lib');

const WEBSITE = 'https://js-obfuscator.github.io/';

/**
 * CLI flag -> API option mapping.
 */
const BOOLEAN_FLAGS = Object.freeze({
  'string-array': 'stringArray',
  'string-reverse': 'stringReverse',
  'string-unicode': 'stringUnicode',
  'member-expression': 'memberExpression',
  'numeric-literal': 'numericLiteral',
  'binary-expression': 'binaryExpression',
  'boolean-literal': 'booleanLiteral',
  'assignment-junk': 'assignmentJunk',
  'zombie-code': 'zombieCode',
  'control-flow': 'controlFlow',
  'rename-globals': 'renameGlobals',
  'rename-locals': 'renameLocals',
  eval: 'eval',
  compact: 'compact',
  comments: 'comments',
});

const STRING_FLAGS = Object.freeze({
  output: true,
  'parser-plugins': true,
});

const SHORT_FLAGS = Object.freeze({
  o: 'output',
  c: 'compact',
  k: 'comments',
  q: 'quiet',
  h: 'help',
  v: 'version',
});

const GLOBAL_BOOLEAN_FLAGS = [
  'quiet',
  'verbose',
  'help',
  'version',
  'source-map',
  'source-map-inline',
];

function isBooleanFlag(name) {
  return (
    Object.prototype.hasOwnProperty.call(BOOLEAN_FLAGS, name) ||
    GLOBAL_BOOLEAN_FLAGS.indexOf(name) !== -1
  );
}

function isStringFlag(name) {
  return Object.prototype.hasOwnProperty.call(STRING_FLAGS, name);
}

const HELP = `
Usage: javascript-obfuscator-lite [options] <input> [output]

Obfuscate a JavaScript file. Use "-" for stdin or stdout.

Arguments:
  input                     Input file, or "-" for stdin
  output                    Output file, or "-" for stdout (default: "-")

Options:
  -o, --output <file>       Write output to <file>
  -c, --compact             Emit compact code
  -k, --comments            Preserve comments
      --parser-plugins <p>  Comma-separated Babel parser plugins (e.g. jsx)
      --eval                Enable eval-based expression encoding
      --no-string-array     Disable the string array transform
      --no-string-reverse   Disable string reversal
      --no-string-unicode   Disable unicode string escaping
      --no-member-expression
                            Disable computed property encoding
      --no-numeric-literal  Disable numeric literal encoding
      --no-binary-expression
                            Disable binary expression wrapping
      --no-boolean-literal  Disable boolean literal encoding
      --no-assignment-junk  Disable assignment junk code
      --no-zombie-code      Disable zombie code injection
      --no-control-flow     Disable control-flow flattening
      --no-rename-globals   Keep top-level variable/function names
      --no-rename-locals    Keep function-scoped names
      --source-map          Write a .map file next to the output file
      --source-map-inline   Embed the source map as a data URI
  -q, --quiet               Suppress banner and status messages
      --verbose             Print diagnostic details to stderr
  -h, --help                Show this help
  -v, --version             Show the version

Examples:
  javascript-obfuscator-lite input.js -o output.js
  javascript-obfuscator-lite --no-eval --no-control-flow input.js
  javascript-obfuscator-lite input.js -o dist/app.js --source-map
  javascript-obfuscator-lite input.js --source-map-inline -o dist/app.js
  cat input.js | javascript-obfuscator-lite - > output.js
  javascript-obfuscator-lite --parser-plugins jsx src/App.jsx -o dist/App.js

Website: https://js-obfuscator.github.io/
`.trimStart();

function printHelp(stream = process.stdout) {
  stream.write(HELP);
}

function parseCli(argv) {
  const values = {};
  const positionals = [];
  let endOfOptions = false;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (endOfOptions) {
      positionals.push(argument);
      continue;
    }

    if (argument === '--') {
      endOfOptions = true;
      continue;
    }

    if (argument === '-') {
      positionals.push(argument);
      continue;
    }

    if (argument.slice(0, 2) === '--') {
      const equalsIndex = argument.indexOf('=');
      const name =
        equalsIndex === -1
          ? argument.slice(2)
          : argument.slice(2, equalsIndex);
      let value = equalsIndex === -1 ? null : argument.slice(equalsIndex + 1);

      if (name.slice(0, 3) === 'no-' && isBooleanFlag(name.slice(3))) {
        if (value !== null) {
          throw new Error(`Option '--${name}' does not take an argument`);
        }
        values[name.slice(3)] = false;
        continue;
      }

      if (isBooleanFlag(name)) {
        if (value !== null) {
          throw new Error(`Option '--${name}' does not take an argument`);
        }
        values[name] = true;
        continue;
      }

      if (isStringFlag(name)) {
        if (value === null) {
          if (index + 1 >= argv.length) {
            throw new Error(`Option '--${name}' requires a value`);
          }
          index += 1;
          value = argv[index];
        }
        values[name] = value;
        continue;
      }

      throw new Error(`Unknown option '--${name}'`);
    }

    if (argument.charAt(0) === '-') {
      let shortIndex = 1;

      while (shortIndex < argument.length) {
        const shortName = argument.charAt(shortIndex);
        const longName = SHORT_FLAGS[shortName];

        if (!longName) {
          throw new Error(`Unknown option '-${shortName}'`);
        }

        if (longName === 'output') {
          let value;
          if (shortIndex + 1 < argument.length) {
            value = argument.slice(shortIndex + 1);
          } else {
            if (index + 1 >= argv.length) {
              throw new Error("Option '-o' requires a value");
            }
            index += 1;
            value = argv[index];
          }
          values.output = value;
          break;
        }

        values[longName] = true;
        shortIndex += 1;
      }
      continue;
    }

    positionals.push(argument);
  }

  return { values, positionals };
}

function showBanner() {
  process.stderr.write(`javascript-obfuscator-lite v${version}\n`);
  process.stderr.write(`Website: ${WEBSITE}\n`);
}

function readInput(input) {
  if (input === '-') {
    return fs.readFileSync(0, 'utf8');
  }
  return fs.readFileSync(path.resolve(input), 'utf8');
}

function writeOutput(output, code) {
  const text = code.endsWith('\n') ? code : `${code}\n`;
  if (output === '-') {
    process.stdout.write(text);
    return;
  }

  const resolved = path.resolve(output);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, text, 'utf8');
}

function appendSourceMapComment(code, comment) {
  return `${code}${code.endsWith('\n') ? '' : '\n'}${comment}`;
}

function buildOptions(values) {
  const options = {};
  for (const [flag, key] of Object.entries(BOOLEAN_FLAGS)) {
    if (values[flag] !== undefined) {
      options[key] = values[flag];
    }
  }

  if (values['parser-plugins']) {
    options.parserPlugins = values['parser-plugins']
      .split(',')
      .map((plugin) => plugin.trim())
      .filter(Boolean);
  }

  return options;
}

function main(argv = process.argv.slice(2)) {
  let parsed;
  try {
    parsed = parseCli(argv);
  } catch (error) {
    process.stderr.write(`error: ${error.message}\n\n`);
    printHelp(process.stderr);
    process.exitCode = 1;
    return;
  }

  const { values, positionals } = parsed;

  if (values.help) {
    printHelp(process.stdout);
    return;
  }
  if (values.version) {
    process.stdout.write(`${version}\n`);
    return;
  }

  if (positionals.length > 2) {
    process.stderr.write('error: too many arguments\n\n');
    printHelp(process.stderr);
    process.exitCode = 1;
    return;
  }

  const input = positionals[0] || (process.stdin.isTTY ? null : '-');
  if (!input) {
    printHelp(process.stderr);
    process.exitCode = 1;
    return;
  }

  if (values.output && positionals[1]) {
    process.stderr.write('error: specify the output either with -o or as a positional argument, not both\n');
    process.exitCode = 1;
    return;
  }

  const output = values.output || positionals[1] || '-';
  const quiet = Boolean(values.quiet);
  const sourceMap = Boolean(values['source-map']);
  const sourceMapInline = Boolean(values['source-map-inline']);

  if (sourceMap && sourceMapInline) {
    process.stderr.write('error: use either --source-map or --source-map-inline, not both\n');
    process.exitCode = 1;
    return;
  }
  if (sourceMap && output === '-') {
    process.stderr.write('error: --source-map requires a file output; use --source-map-inline for stdout\n');
    process.exitCode = 1;
    return;
  }

  if (!quiet) {
    showBanner();
    if (values.verbose) {
      process.stderr.write(`Options: ${JSON.stringify(buildOptions(values), null, 2)}\n`);
    }
  }

  try {
    const source = readInput(input);
    const options = buildOptions(values);
    const wantsSourceMap = sourceMap || sourceMapInline;
    let code;

    if (wantsSourceMap) {
      const generated = obfuscateWithSourceMap(source, options, {
        sourceFileName: input === '-' ? 'stdin.js' : path.basename(input),
        file: output === '-' ? 'output.js' : path.basename(output),
      });
      code = generated.code;

      if (sourceMapInline) {
        const encoded = Buffer.from(JSON.stringify(generated.map), 'utf8').toString('base64');
        code = appendSourceMapComment(
          code,
          `//# sourceMappingURL=data:application/json;charset=utf-8;base64,${encoded}`
        );
      } else {
        const mapPath = path.resolve(output) + '.map';
        const mapName = path.basename(mapPath);
        code = appendSourceMapComment(code, `//# sourceMappingURL=${mapName}`);
        fs.mkdirSync(path.dirname(mapPath), { recursive: true });
        fs.writeFileSync(mapPath, JSON.stringify(generated.map), 'utf8');
      }
    } else {
      code = obfuscate(source, options);
    }

    writeOutput(output, code);

    if (!quiet) {
      const inputLabel = input === '-' ? '<stdin>' : input;
      const outputLabel = output === '-' ? '<stdout>' : output;
      process.stderr.write(
        `Obfuscated ${inputLabel} -> ${outputLabel} (${source.length} -> ${code.length} bytes)\n`
      );
    }
  } catch (error) {
    process.stderr.write(`error: ${error.message}\n`);
    if (values.verbose && error.stack) {
      process.stderr.write(`${error.stack}\n`);
    }
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main();
}

module.exports = { main, printHelp };
