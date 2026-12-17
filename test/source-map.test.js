'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

const { obfuscateWithSourceMap } = require('../lib');
const { execute } = require('../test-support/helpers');

const SOURCE = [
  'function add(a, b) {',
  '  return a + b;',
  '}',
  'console.log(add(2, 3));',
  '',
].join('\n');

test('obfuscateWithSourceMap returns executable code and a source map', () => {
  const result = obfuscateWithSourceMap(SOURCE, { compact: true }, {
    sourceFileName: 'src/input.js',
    sourceRoot: '/src',
    file: 'dist/output.js',
  });

  assert.equal(typeof result.code, 'string');
  assert.equal(result.code.indexOf('sourceMappingURL'), -1);
  assert.equal(execute(result.code).logs.join('\n'), '5');

  assert.equal(result.map.version, 3);
  assert.equal(result.map.file, 'dist/output.js');
  assert.equal(result.map.sourceRoot, '/src');
  assert.deepEqual(result.map.sources, ['src/input.js']);
  assert.equal(result.map.sourcesContent[0], SOURCE);
  assert.ok(result.map.names.length >= 0);
  assert.ok(result.map.mappings.length > 0);
  assert.doesNotThrow(() => JSON.stringify(result.map));
});

test('obfuscateWithSourceMap validates source map options', () => {
  assert.throws(
    () => obfuscateWithSourceMap(SOURCE, {}, []),
    /Source map options must be an object/
  );
});
