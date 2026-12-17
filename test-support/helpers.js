'use strict';

const assert = require('node:assert/strict');
const vm = require('node:vm');
const parser = require('@babel/parser');

const { obfuscate } = require('../lib');

function format(value) {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'object' && value !== null) {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function createSandbox(logs) {
  return {
    console: {
      log: (...args) => logs.push(args.map(format).join(' ')),
      error: (...args) => logs.push(args.map(format).join(' ')),
    },
  };
}

function execute(code, { timeout = 5000, commonjs = false } = {}) {
  const logs = [];
  const sandbox = createSandbox(logs);
  if (commonjs) {
    sandbox.module = { exports: {} };
    sandbox.exports = sandbox.module.exports;
  }
  vm.runInNewContext(code, sandbox, {
    timeout,
    filename: 'test-output.js',
  });
  return { logs, sandbox };
}

async function executeAsync(code, { timeout = 5000, delay = 50 } = {}) {
  const logs = [];
  const sandbox = createSandbox(logs);
  sandbox.setTimeout = setTimeout;
  sandbox.clearTimeout = clearTimeout;
  vm.runInNewContext(code, sandbox, {
    timeout,
    filename: 'test-output.js',
  });
  await new Promise((resolve) => setTimeout(resolve, delay));
  return { logs, sandbox };
}

function parse(code, { plugins = [] } = {}) {
  return parser.parse(code, {
    sourceType: 'unambiguous',
    plugins,
  });
}

function assertRoundTrip(source, options, { commonjs = false, timeout = 5000 } = {}) {
  const expected = execute(source, { commonjs, timeout }).logs.join('\n');
  const output = obfuscate(source, options);
  parse(output);
  const actual = execute(output, { commonjs, timeout }).logs.join('\n');
  assert.equal(actual, expected);
  return output;
}

async function assertAsyncRoundTrip(source, options, { delay = 50 } = {}) {
  const expected = (await executeAsync(source, { delay })).logs.join('\n');
  const output = obfuscate(source, options);
  parse(output);
  const actual = (await executeAsync(output, { delay })).logs.join('\n');
  assert.equal(actual, expected);
  return output;
}

module.exports = {
  assertRoundTrip,
  assertAsyncRoundTrip,
  execute,
  executeAsync,
  parse,
};
