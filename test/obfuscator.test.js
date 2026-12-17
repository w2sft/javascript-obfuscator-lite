'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const t = require('@babel/types');

const {
  obfuscate,
  obfuscateFile,
  defaultOptions,
  normalizeOptions,
  version,
} = require('../lib');
const {
  assertRoundTrip,
  assertAsyncRoundTrip,
  execute,
  parse,
} = require('../test-support/helpers');

const disabled = Object.freeze({
  stringArray: false,
  stringReverse: false,
  stringUnicode: false,
  memberExpression: false,
  numericLiteral: false,
  binaryExpression: false,
  booleanLiteral: false,
  assignmentJunk: false,
  zombieCode: false,
  controlFlow: false,
  eval: false,
  renameGlobals: false,
  renameLocals: false,
  compact: false,
  comments: false,
});

function only(option) {
  return { ...disabled, [option]: true };
}

describe('obfuscate()', () => {
  it('preserves semantics with all default transforms enabled', () => {
    const source = `
      function fib(n) {
        if (n < 2) return n;
        return fib(n - 1) + fib(n - 2);
      }
      var message = "hello";
      var object = { value: 1, "key": 2 };
      class Counter {
        constructor() { this.value = 0; }
        inc() { this.value += 1; return this.value; }
      }
      for (var i = 0; i < 3; i += 1) {
        object.value += i;
      }
      console.log(fib(6), message, object.value, object.key, new Counter().inc());
    `;

    const output = assertRoundTrip(source);
    assert.match(output, /var _0 = \[/);
  });

  it('preserves strings with non-BMP characters', () => {
    const source = 'console.log("hello", "a😀b", "😀", "", "x");';
    const output = assertRoundTrip(source, only('stringReverse'));
    assert.ok(!output.includes('b😀a'));
    assert.ok(!output.includes('\\ude00\\ud83d'));
  });

  it('escapes non-BMP characters as surrogate pairs', () => {
    const source = 'console.log("😀", "𐐀");';
    const output = assertRoundTrip(source, only('stringUnicode'));
    assert.match(output, /\\ud83d\\ude00/);
    assert.match(output, /\\ud801\\udc00/);
  });

  it('encodes non-BMP property names without corrupting them', () => {
    const source = 'var o = {}; o.𐐀 = 1; o.é = 2; console.log(o.𐐀, o.é);';
    const output = assertRoundTrip(source, only('memberExpression'));
    assert.match(output, /\\ud801\\udc00/);
  });

  it('keeps class and object numeric keys valid', () => {
    const source = `
      class A { 1() { return "one"; } 2 = "two"; }
      var o = { 1: "a", 2: "b" };
      console.log(new A()[1](), new A()[2], o[1], o[2]);
    `;
    assertRoundTrip(source, only('numericLiteral'));
  });

  it('keeps class and object string keys valid', () => {
    const source = `
      class A { "foo"() { return 1; } }
      var o = { "bar": 2 };
      console.log(new A().foo(), o.bar);
    `;
    assertRoundTrip(source, only('stringReverse'));
    assertRoundTrip(source, only('stringArray'));
  });

  it('reverses strings without changing them', () => {
    const source = 'console.log("abcdefg", "with spaces", "quote\\"inside");';
    const output = assertRoundTrip(source, only('stringReverse'));
    assert.match(output, /split/);
  });

  it('moves strings into an array', () => {
    const source = 'console.log("repeat-me", "repeat-me", "other");';
    const output = assertRoundTrip(source, {
      ...only('stringArray'),
      stringReverse: false,
      stringUnicode: false,
    });
    assert.equal(output.split('repeat-me').length - 1, 1);
    assert.match(output, /var _0 = \[/);
  });

  it('encodes member expressions as hexadecimal strings', () => {
    const source = 'var o = { value: 1 }; console.log(o.value);';
    const output = assertRoundTrip(source, only('memberExpression'));
    assert.match(output, /\\x76\\x61\\x6c\\x75\\x65/);
  });

  it('encodes numeric literals with XOR', () => {
    const output = assertRoundTrip('console.log(12345, -7, 0.5);', only('numericLiteral'));
    assert.match(output, /\^/);
  });

  it('wraps binary expressions in variable initializers', () => {
    const output = assertRoundTrip('var x = 1 + 2; console.log(x);', only('binaryExpression'));
    assert.match(output, /function \(s, h\)/);
  });

  it('encodes boolean literals', () => {
    const output = assertRoundTrip('console.log(true, false);', only('booleanLiteral'));
    assert.match(output, /!!\[\]/);
    assert.match(output, /!\[\]/);
  });

  it('wraps literal assignments in IIFEs', () => {
    const source = 'var a; a = "x"; var b = 1; b = 2; console.log(a, b);';
    const output = assertRoundTrip(source, only('assignmentJunk'));
    assert.match(output, /function \(\)/);
  });

  it('injects zombie declarations', () => {
    const source = 'var value = 1; console.log(value);';
    const output = assertRoundTrip(source, only('zombieCode'));
    assert.match(output, /var _/);
  });

  it('flattens var-only function bodies', () => {
    const source = 'function f() { var a = 1; var b = 2; return a + b; } console.log(f());';
    const output = assertRoundTrip(source, only('controlFlow'));
    assert.match(output, /while \(!!\[\]\)/);
    assert.match(output, /switch/);
  });

  it('skips control-flow flattening for lexical declarations and classes', () => {
    const source = `
      function f() {
        let a = 1;
        const b = 2;
        class C { m() { return 3; } }
        return a + b + new C().m();
      }
      console.log(f());
    `;
    const output = assertRoundTrip(source, only('controlFlow'));
    assert.ok(!output.includes('while (!![])'));
  });

  it('skips control-flow flattening for nested declarations', () => {
    const source = `
      function outer() {
        if (true) { function inner() { return 1; } }
        return inner();
      }
      console.log(outer());
    `;
    const output = assertRoundTrip(source, only('controlFlow'));
    assert.ok(!output.includes('while (!![])'));
    assert.match(output, /function inner/);
  });

  it('renames globals without capturing locals', () => {
    const source = `
      var longGlobalName = 1;
      function longFunctionName(longParameter) {
        var longLocalName = 2;
        return longGlobalName + longLocalName + longParameter;
      }
      console.log(longFunctionName(3));
    `;
    const output = assertRoundTrip(source, only('renameGlobals'));
    assert.ok(!output.includes('longGlobalName'));
    assert.ok(!output.includes('longFunctionName'));
    assert.ok(output.includes('longLocalName'));
  });

  it('renames locals while preserving global names', () => {
    const source = `
      var globalName = 1;
      function f() { var longLocalName = 2; return globalName + longLocalName; }
      console.log(f());
    `;
    const output = assertRoundTrip(source, only('renameLocals'));
    assert.ok(!output.includes('longLocalName'));
    assert.ok(output.includes('globalName'));
  });

  it('preserves exported names and module specifiers', () => {
    const source = `
      import value from "my-package";
      export function exportedFunction() { return value; }
      export const exportedConstant = "constant";
      var localOnly = 1;
      export { localOnly as renamedLocal };
    `;
    const output = obfuscate(source);
    const ast = parse(output);

    const importDeclaration = ast.program.body.find(
      (node) => node.type === 'ImportDeclaration'
    );
    assert.equal(importDeclaration.source.value, 'my-package');

    const exportedFunction = ast.program.body.find(
      (node) =>
        node.type === 'ExportNamedDeclaration' &&
        node.declaration &&
        node.declaration.type === 'FunctionDeclaration'
    );
    assert.equal(exportedFunction.declaration.id.name, 'exportedFunction');

    const exportedConstant = ast.program.body.find(
      (node) =>
        node.type === 'ExportNamedDeclaration' &&
        node.declaration &&
        node.declaration.type === 'VariableDeclaration'
    );
    assert.equal(exportedConstant.declaration.declarations[0].id.name, 'exportedConstant');

    const specifierExport = ast.program.body.find(
      (node) => node.type === 'ExportNamedDeclaration' && node.specifiers.length > 0
    );
    assert.equal(specifierExport.specifiers[0].local.name, 'localOnly');
  });

  it('does not rename globals in CommonJS modules', () => {
    const source = `
      var internal = 1;
      function helper() { return internal; }
      module.exports = { helper: helper };
      console.log(helper());
    `;
    const output = assertRoundTrip(source, undefined, { commonjs: true });
    assert.match(output, /var internal/);
    assert.match(output, /function helper/);
    const { sandbox } = execute(output, { commonjs: true });
    assert.equal(sandbox.module.exports.helper(), 1);
  });

  it('does not rename block-scoped function declarations', () => {
    const source = `
      function outer() {
        if (true) { function inner() { return 1; } }
        return inner();
      }
      console.log(outer());
    `;
    const output = assertRoundTrip(source);
    assert.match(output, /function inner/);
    assert.match(output, /return inner\(\)/);
  });

  it('keeps with statements working', () => {
    const source = `
      var obj = { x: 1, y: 2 };
      with (obj) {
        var label = "hello";
        console.log(x, y, label);
      }
    `;
    assertRoundTrip(source);
  });

  it('does not mis-resolve shadowed function names', () => {
    const sources = [
      'function longFunction(longFunction) { return longFunction; } console.log(longFunction(5));',
      'function longFunction() { var longFunction = 2; return longFunction; } console.log(longFunction());',
      'function longFunction(longFunction) { var longFunction = 3; return longFunction; } console.log(longFunction(4));',
    ];
    for (const source of sources) {
      assertRoundTrip(source);
    }
  });

  it('renames destructuring assignment and for-of targets', () => {
    const source = `
      var longA = 1;
      var longB = 2;
      ({ longA, longB } = { longA: 3, longB: 4 });
      [longA, longB] = [longB, longA];
      var longC;
      for ({ longC } of [{ longC: 5 }]) { console.log(longC); }
      var longD;
      for ([longD] of [[6]]) { console.log(longD); }
      console.log(longA, longB);
    `;
    assertRoundTrip(source);
  });

  it('renames duplicate declarations across patterns', () => {
    const source = `
      var longName;
      var { longName } = { longName: 1 };
      console.log(longName);
    `;
    assertRoundTrip(source);
  });

  it('handles destructuring declarations', () => {
    const source = `
      var { a, b: c } = { a: 1, b: 2 };
      const [x, y] = [3, 4];
      console.log(a, c, x, y);
    `;
    assertRoundTrip(source);
  });

  it('handles anonymous default exports', () => {
    const source = 'export default function() { return 1 + 2; }';
    assert.doesNotThrow(() => obfuscate(source));
    parse(obfuscate(source));
  });

  it('offsets the eval transform by default and enables it explicitly', () => {
    const source = 'var x = 1 + 2; console.log(x);';
    const normal = obfuscate(source);
    assert.ok(!normal.includes('String.fromCharCode'));

    const evaluated = obfuscate(source, { eval: true });
    assert.match(evaluated, /String\.fromCharCode/);
    assert.equal(execute(evaluated).logs.join('\n'), execute(source).logs.join('\n'));
  });

  it('skips eval in strict mode and modules', () => {
    const strict = obfuscate('"use strict"; var x = 1 + 2; console.log(x);', {
      eval: true,
    });
    assert.ok(!strict.includes('String.fromCharCode'));
    assert.equal(execute(strict).logs.join('\n'), '3');

    const moduleSource = 'import value from "pkg"; var x = 1 + 2; console.log(x);';
    const moduleOutput = obfuscate(moduleSource, { eval: true });
    assert.ok(!moduleOutput.includes('String.fromCharCode'));
    parse(moduleOutput);
  });

  it('skips eval when eval or String are shadowed', () => {
    const source = `
      function f() {
        var String = { fromCharCode: function () { return "x"; } };
        var eval = function () { return 9; };
        var a = 1 + 2;
        return a;
      }
      console.log(f());
    `;
    const output = obfuscate(source, {
      eval: true,
      renameLocals: false,
      renameGlobals: false,
      zombieCode: false,
      numericLiteral: false,
      binaryExpression: false,
      assignmentJunk: false,
    });
    assert.ok(!output.includes('String.fromCharCode'));
    assert.equal(execute(output).logs.join('\n'), '3');
  });

  it('preserves optional chaining and nullish coalescing', () => {
    const source = `
      var o = { a: { b: 1 } };
      console.log(o?.a?.b, o?.x?.y, null ?? 5, 0 ?? 6);
    `;
    assertRoundTrip(source);
  });

  it('preserves JSX attribute strings', () => {
    const source = 'var el = <div title="x">{1 + 2}</div>;';
    const output = obfuscate(source, { parserPlugins: ['jsx'] });
    const ast = parse(output, { plugins: ['jsx'] });
    let attribute;
    t.traverseFast(ast, (node) => {
      if (node.type === 'JSXAttribute') {
        attribute = node;
      }
    });
    assert.ok(attribute);
    assert.equal(attribute.value.value, 'x');
  });

  it('preserves comments only when requested', () => {
    const source = '/*! license MIT */\nvar longName = 1;\nconsole.log(longName);\n';
    const withComments = obfuscate(source, { comments: true });
    assert.match(withComments, /license MIT/);

    const withoutComments = obfuscate(source);
    assert.ok(!withoutComments.includes('license MIT'));
  });

  it('emits compact output when requested', () => {
    const output = obfuscate('var longName = 1; console.log(longName);', {
      compact: true,
    });
    assert.equal(output.split('\n').length, 1);
  });

  it('supports legacy snake_case option aliases', () => {
    const output = obfuscate('var a = "hello"; console.log(a);', {
      string_array: false,
      string_reverse: false,
      string_unicode: false,
      member_expression_encode: false,
      numberic_literal_encode: false,
      binary_express_obfuscate: false,
      boolean_encode: false,
      assignment_junk_code: false,
      zombie_code: false,
      control_flow: false,
      eval_encode: false,
      global_variable_obfuscate: false,
      private_variable_obfuscate: false,
    });
    assert.match(output, /hello/);
  });

  it('is stable enough to obfuscate its own output', () => {
    const source = `
      function add(a, b) { var total = a + b; return total; }
      console.log(add(2, 3));
    `;
    const expected = execute(source).logs.join('\n');
    const once = obfuscate(source);
    const twice = obfuscate(once);
    assert.equal(execute(twice).logs.join('\n'), expected);
  });

  it('supports async functions', async () => {
    const source = `
      async function f() {
        var a = await Promise.resolve(1);
        var b = a + 2;
        return b;
      }
      f().then(function (value) { console.log(value); });
    `;
    await assertAsyncRoundTrip(source);
  });
});

describe('options', () => {
  it('exposes frozen defaults', () => {
    assert.ok(Object.isFrozen(defaultOptions));
    assert.equal(defaultOptions.eval, false);
    assert.equal(defaultOptions.stringArray, true);
  });

  it('normalizes aliases and fills defaults', () => {
    const options = normalizeOptions({ string_array: false, eval: true });
    assert.equal(options.stringArray, false);
    assert.equal(options.eval, true);
    assert.equal(options.controlFlow, true);
  });

  it('rejects unknown options', () => {
    assert.throws(() => normalizeOptions({ notAnOption: true }), /Unknown option/);
  });

  it('rejects non-boolean flags', () => {
    assert.throws(() => normalizeOptions({ stringArray: 'yes' }), /must be a boolean/);
  });

  it('rejects unsupported parser plugins', () => {
    assert.throws(
      () => normalizeOptions({ parserPlugins: ['typescript'] }),
      /not supported/
    );
    assert.throws(() => normalizeOptions({ parserPlugins: ['flow'] }), /not supported/);
  });

  it('rejects non-string source', () => {
    assert.throws(() => obfuscate(null), /Source must be a string/);
  });

  it('reports syntax errors with a location', () => {
    assert.throws(
      () => obfuscate('var ='),
      (error) => error instanceof SyntaxError && /Failed to parse input/.test(error.message)
    );
  });

  it('exposes the package version', () => {
    assert.match(version, /^\d+\.\d+\.\d+$/);
  });
});

describe('obfuscateFile()', () => {
  it('reads, obfuscates, and writes a file', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'jso-lite-'));
    const input = path.join(directory, 'input.js');
    const output = path.join(directory, 'nested', 'output.js');
    fs.writeFileSync(input, 'console.log("file", 1 + 2);', 'utf8');

    try {
      const code = obfuscateFile(input, output, { eval: false });
      assert.equal(fs.readFileSync(output, 'utf8').trim(), code.trim());
      assert.equal(execute(fs.readFileSync(output, 'utf8')).logs.join('\n'), 'file 3');

      const returned = obfuscateFile(input, {
        stringArray: false,
        stringReverse: false,
        stringUnicode: false,
      });
      assert.equal(typeof returned, 'string');
      assert.ok(returned.includes('file'));
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});
