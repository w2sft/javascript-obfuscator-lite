'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { execute } = require('../test-support/helpers');
const pkg = require('../package.json');

const cli = path.join(__dirname, '..', 'bin', 'cli.js');

function runCli(args, input) {
  return spawnSync(process.execPath, [cli, ...args], {
    encoding: 'utf8',
    input,
  });
}

describe('CLI', () => {
  it('prints the version', () => {
    const result = runCli(['--version']);
    assert.equal(result.status, 0);
    assert.equal(result.stdout.trim(), pkg.version);
  });

  it('prints help', () => {
    const result = runCli(['--help']);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /Usage: javascript-obfuscator-lite/);
    assert.match(result.stdout, /--no-control-flow/);
    assert.match(result.stdout, /--source-map/);
    assert.match(result.stdout, /--source-map-inline/);
    assert.match(result.stdout, /Website: https:\/\/js-obfuscator\.github\.io\//);
  });

  it('shows the website on normal runs', () => {
    const result = runCli(['-'], 'console.log("banner");');
    assert.equal(result.status, 0, result.stderr);
    assert.match(
      result.stderr,
      /Website: https:\/\/js-obfuscator\.github\.io\//
    );
    assert.equal(execute(result.stdout).logs.join('\n'), 'banner');
  });

  it('lets the last compact flag win', () => {
    const result = runCli(
      ['-', '-q', '--no-compact', '-c'],
      'var longName = 1; console.log(longName);'
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim().split('\n').length, 1);
  });

  it('obfuscates a file and writes to an output file', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'jso-cli-'));
    const input = path.join(directory, 'input.js');
    const output = path.join(directory, 'dist', 'output.js');
    fs.writeFileSync(input, 'console.log("cli", 1 + 2);', 'utf8');

    try {
      const result = runCli([input, '-o', output, '--quiet']);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, '');
      assert.equal(
        execute(fs.readFileSync(output, 'utf8')).logs.join('\n'),
        'cli 3'
      );
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  it('reads stdin and writes stdout', () => {
    const result = runCli(['-', '--quiet'], 'console.log("stdin", 2 + 3);');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(execute(result.stdout).logs.join('\n'), 'stdin 5');
  });

  it('supports negated transform flags', () => {
    const result = runCli(
      [
        '-',
        '--quiet',
        '--no-string-array',
        '--no-string-reverse',
        '--no-string-unicode',
        '--no-member-expression',
        '--no-numeric-literal',
        '--no-binary-expression',
        '--no-boolean-literal',
        '--no-assignment-junk',
        '--no-zombie-code',
        '--no-control-flow',
        '--no-rename-globals',
        '--no-rename-locals',
      ],
      'function f() { var a = "hello"; return a; } console.log(f());'
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /"hello"/);
  });

  it('supports short flags', () => {
    const result = runCli(
      ['-', '-c', '-q'],
      'var longName = 1; console.log(longName);'
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim().split('\n').length, 1);
  });

  it('keeps comments with -k', () => {
    const result = runCli(
      ['-', '-k', '-q'],
      '/*! license MIT */\nconsole.log("x");'
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /license MIT/);
  });

  it('enables eval with --eval', () => {
    const result = runCli(
      ['-', '--eval', '-q'],
      'var x = 1 + 2; console.log(x);'
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /String\.fromCharCode/);
    assert.equal(execute(result.stdout).logs.join('\n'), '3');
  });

  it('supports JSX parser plugins', () => {
    const result = runCli(
      ['-', '--quiet', '--parser-plugins', 'jsx'],
      'var el = <div title="x" />;'
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /title="x"/);
  });

  it('reports missing input files', () => {
    const result = runCli(['definitely-not-a-file.js', '--quiet']);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /error:/);
  });

  it('reports syntax errors', () => {
    const result = runCli(['-', '--quiet'], 'var =');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Failed to parse input/);
  });

  it('rejects two output destinations', () => {
    const result = runCli(['input.js', 'output.js', '-o', 'other.js']);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /specify the output either with -o/);
  });

  it('rejects unknown flags', () => {
    const result = runCli(['--not-a-real-flag']);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Unknown option/);
  });

  it('writes an external source map and sourceMappingURL comment', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'jso-cli-map-'));
    const input = path.join(directory, 'input.js');
    const output = path.join(directory, 'dist', 'output.js');
    fs.writeFileSync(input, 'function add(a, b) { return a + b; }\nconsole.log(add(2, 3));\n', 'utf8');

    try {
      const result = runCli([input, '-o', output, '--source-map', '--quiet']);
      assert.equal(result.status, 0, result.stderr);

      const code = fs.readFileSync(output, 'utf8');
      const map = JSON.parse(fs.readFileSync(output + '.map', 'utf8'));
      assert.match(code, /\/\/# sourceMappingURL=output\.js\.map/);
      assert.equal(map.version, 3);
      assert.equal(map.file, 'output.js');
      assert.deepEqual(map.sources, ['input.js']);
      assert.equal(map.sourcesContent.length, 1);
      assert.ok(map.mappings.length > 0);
      assert.equal(execute(code).logs.join('\n'), '5');
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  it('embeds an inline source map on stdout', () => {
    const result = runCli(
      ['-', '--source-map-inline', '--quiet'],
      'console.log("inline map", 2 + 3);'
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /sourceMappingURL=data:application\/json;charset=utf-8;base64,/);

    const encoded = result.stdout.match(/base64,([A-Za-z0-9+/=]+)/)[1];
    const map = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
    assert.equal(map.version, 3);
    assert.equal(map.file, 'output.js');
    assert.deepEqual(map.sources, ['stdin.js']);
    assert.equal(execute(result.stdout).logs.join('\n'), 'inline map 5');
  });

  it('rejects conflicting or impossible source map options', () => {
    const both = runCli(['-', '--source-map', '--source-map-inline', '--quiet'], '');
    assert.equal(both.status, 1);
    assert.match(both.stderr, /use either --source-map or --source-map-inline/);

    const noFile = runCli(['-', '--source-map', '--quiet'], '');
    assert.equal(noFile.status, 1);
    assert.match(noFile.stderr, /--source-map requires a file output/);
  });
});
