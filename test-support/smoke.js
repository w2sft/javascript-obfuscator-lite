'use strict';

const assert = require('assert');
const vm = require('vm');

const { obfuscate, version } = require('../lib');

const source =
  'function add(a, b) { var total = a + b; return total; } ' +
  'console.log(add(2, 3));';
const output = obfuscate(source, { compact: true });

assert.ok(output.length > 0);
assert.strictEqual(typeof version, 'string');

const logs = [];
vm.runInNewContext(output, {
  console: {
    log: function () {
      logs.push(Array.prototype.join.call(arguments, ' '));
    },
  },
});

assert.strictEqual(logs.join('\n'), '5');
console.log('smoke ok (' + process.version + ')');
