'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { test } = require('node:test');

const webpack = require('webpack');
const { rollup } = require('rollup');

const WebpackPlugin = require('../lib/plugins/webpack');
const rollupPlugin = require('../lib/plugins/rollup');
const vitePlugin = require('../lib/plugins/vite');
const { createFilter, stripSourceMapComment } = require('../lib/plugins/shared');

const FIXTURE = [
  'function greet(name) {',
  '  const prefix = "Hello, ";',
  '  return prefix + name;',
  '}',
  'console.log(greet("world"));',
  'console.log([1, 2, 3].map(function (n) { return n * 2; }).join(","));',
  '',
].join('\n');

const PLUGIN_OPTIONS = {
  stringArray: true,
  stringReverse: true,
  stringUnicode: true,
  memberExpression: true,
  numericLiteral: true,
  booleanLiteral: true,
  zombieCode: true,
  renameLocals: true,
};

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'jso-plugin-'));
}

function run(file) {
  const result = spawnSync(process.execPath, [file], {
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.ifError(result.error);
  assert.strictEqual(result.status, 0, result.stderr);
  return result.stdout.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

function writeFixture(dir) {
  const file = path.join(dir, 'fixture.js');
  fs.writeFileSync(file, FIXTURE, 'utf8');
  return file;
}

function findJsFile(dir) {
  const files = fs.readdirSync(dir).filter((name) => /\.(?:m?js|cjs)$/i.test(name));
  assert.ok(files.length > 0, 'expected a JavaScript output file');
  return path.join(dir, files[0]);
}

test('plugin filters and source map comment stripping', () => {
  const filter = createFilter(/\.js$/, /vendor/);
  assert.strictEqual(filter('app.js'), true);
  assert.strictEqual(filter('app.css'), false);
  assert.strictEqual(filter('vendor/app.js'), false);

  const filterByString = createFilter('app', 'legacy');
  assert.strictEqual(filterByString('app.js'), true);
  assert.strictEqual(filterByString('legacy-app.js'), false);

  assert.strictEqual(
    stripSourceMapComment('var a = 1;\n//# sourceMappingURL=app.js.map'),
    'var a = 1;'
  );
  assert.strictEqual(
    stripSourceMapComment('var a = 1;\n/*# sourceMappingURL=app.js.map */'),
    'var a = 1;'
  );
});

test('webpack plugin obfuscates emitted assets and removes source maps', async () => {
  const dir = makeTempDir();
  try {
    const fixture = writeFixture(dir);
    const expected = run(fixture);
    const outDir = path.join(dir, 'webpack');
    const compiler = webpack({
      mode: 'production',
      target: 'node',
      devtool: 'source-map',
      entry: fixture,
      output: {
        path: outDir,
        filename: 'bundle.js',
      },
      optimization: { minimize: true },
      plugins: [new WebpackPlugin({ options: PLUGIN_OPTIONS })],
    });

    await new Promise((resolve, reject) => {
      compiler.run((error, stats) => {
        compiler.close(() => {});
        if (error) return reject(error);
        if (stats.hasErrors()) {
          return reject(new Error(stats.toString({ all: false, errors: true })));
        }
        resolve();
      });
    });

    const output = path.join(outDir, 'bundle.js');
    const code = fs.readFileSync(output, 'utf8');
    assert.notStrictEqual(code, FIXTURE);
    assert.strictEqual(fs.existsSync(output + '.map'), false);
    assert.strictEqual(code.indexOf('sourceMappingURL'), -1);
    assert.strictEqual(run(output), expected);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('webpack plugin can emit source maps', async () => {
  const dir = makeTempDir();
  try {
    const fixture = writeFixture(dir);
    const expected = run(fixture);
    const outDir = path.join(dir, 'webpack-map');
    const compiler = webpack({
      mode: 'production',
      target: 'node',
      devtool: 'source-map',
      entry: fixture,
      output: {
        path: outDir,
        filename: 'bundle.js',
      },
      optimization: { minimize: true },
      plugins: [new WebpackPlugin({ sourceMap: true, options: PLUGIN_OPTIONS })],
    });

    await new Promise((resolve, reject) => {
      compiler.run((error, stats) => {
        compiler.close(() => {});
        if (error) return reject(error);
        if (stats.hasErrors()) {
          return reject(new Error(stats.toString({ all: false, errors: true })));
        }
        resolve();
      });
    });

    const output = path.join(outDir, 'bundle.js');
    const code = fs.readFileSync(output, 'utf8');
    const map = JSON.parse(fs.readFileSync(output + '.map', 'utf8'));
    assert.match(code, /sourceMappingURL=bundle\.js\.map/);
    assert.equal(map.version, 3);
    assert.equal(map.file, 'bundle.js');
    assert.deepEqual(map.sources, ['bundle.js']);
    assert.ok(map.mappings.length > 0);
    assert.strictEqual(run(output), expected);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('rollup plugin obfuscates generated chunks', async () => {
  const dir = makeTempDir();
  try {
    const fixture = writeFixture(dir);
    const expected = run(fixture);
    const bundle = await rollup({
      input: fixture,
      plugins: [rollupPlugin({ options: PLUGIN_OPTIONS })],
    });
    try {
      const result = await bundle.generate({ format: 'cjs', sourcemap: true });
      const chunk = result.output.find((item) => item.type === 'chunk');
      assert.ok(chunk);
      assert.strictEqual(chunk.map, null);
      assert.strictEqual(chunk.code.indexOf('sourceMappingURL'), -1);

      const output = path.join(dir, 'rollup.cjs');
      fs.writeFileSync(output, chunk.code, 'utf8');
      assert.notStrictEqual(chunk.code, FIXTURE);
      assert.strictEqual(run(output), expected);
    } finally {
      await bundle.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('rollup plugin can emit source maps', async () => {
  const dir = makeTempDir();
  try {
    const fixture = writeFixture(dir);
    const expected = run(fixture);
    const bundle = await rollup({
      input: fixture,
      plugins: [rollupPlugin({ sourceMap: true, options: PLUGIN_OPTIONS })],
    });
    try {
      const result = await bundle.generate({ format: 'cjs', sourcemap: true });
      const chunk = result.output.find((item) => item.type === 'chunk');
      assert.ok(chunk);
      assert.ok(chunk.map);
      assert.equal(chunk.map.version, 3);
      assert.deepEqual(chunk.map.sources, [chunk.fileName]);
      assert.ok(chunk.map.mappings.length > 0);

      const output = path.join(dir, 'rollup-map.cjs');
      fs.writeFileSync(output, chunk.code, 'utf8');
      assert.strictEqual(run(output), expected);
    } finally {
      await bundle.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('vite plugin obfuscates production output', async () => {
  const dir = makeTempDir();
  try {
    const { build: viteBuild } = await import('vite');
    const fixture = writeFixture(dir);
    const expected = run(fixture);
    await viteBuild({
      root: dir,
      logLevel: 'silent',
      build: {
        outDir: 'vite-out',
        emptyOutDir: true,
        minify: false,
        sourcemap: true,
        lib: {
          entry: fixture,
          formats: ['cjs'],
          fileName: 'bundle',
          name: 'Fixture',
        },
      },
      plugins: [vitePlugin({ options: PLUGIN_OPTIONS })],
    });

    const output = findJsFile(path.join(dir, 'vite-out'));
    const code = fs.readFileSync(output, 'utf8');
    assert.notStrictEqual(code, FIXTURE);
    assert.strictEqual(code.indexOf('sourceMappingURL'), -1);
    assert.strictEqual(
      fs.readdirSync(path.dirname(output)).some((name) => name.endsWith('.map')),
      false
    );
    assert.strictEqual(run(output), expected);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('vite plugin can emit source maps', async () => {
  const dir = makeTempDir();
  try {
    const { build: viteBuild } = await import('vite');
    const fixture = writeFixture(dir);
    const expected = run(fixture);
    await viteBuild({
      root: dir,
      logLevel: 'silent',
      build: {
        outDir: 'vite-map-out',
        emptyOutDir: true,
        minify: false,
        sourcemap: true,
        lib: {
          entry: fixture,
          formats: ['cjs'],
          fileName: 'bundle',
          name: 'Fixture',
        },
      },
      plugins: [vitePlugin({ sourceMap: true, options: PLUGIN_OPTIONS })],
    });

    const output = findJsFile(path.join(dir, 'vite-map-out'));
    const mapFile = fs
      .readdirSync(path.dirname(output))
      .find((name) => name.endsWith('.map'));
    assert.ok(mapFile, 'expected a Vite source map');
    const map = JSON.parse(fs.readFileSync(path.join(path.dirname(output), mapFile), 'utf8'));
    assert.equal(map.version, 3);
    assert.equal(map.file, path.basename(output));
    assert.ok(map.mappings.length > 0);
    assert.strictEqual(run(output), expected);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
