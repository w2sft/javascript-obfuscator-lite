'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const { obfuscate } = require('../../lib');

const examplesDir = __dirname;
const defaultOutputDir = path.join(examplesDir, 'output');
const timeout = 20000;

const allOff = {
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
  comments: false
};

const allOn = Object.assign({}, allOff, {
  stringArray: true,
  stringReverse: true,
  stringUnicode: true,
  memberExpression: true,
  numericLiteral: true,
  binaryExpression: true,
  booleanLiteral: true,
  assignmentJunk: true,
  zombieCode: true,
  controlFlow: true,
  eval: true,
  renameGlobals: true,
  renameLocals: true
});

function withOptions(overrides) {
  return Object.assign({}, allOff, overrides);
}

const profiles = {
  strings: withOptions({
    stringArray: true,
    stringReverse: true,
    stringUnicode: true,
    memberExpression: true
  }),
  expressions: withOptions({
    numericLiteral: true,
    binaryExpression: true,
    booleanLiteral: true,
    assignmentJunk: true
  }),
  structure: withOptions({
    zombieCode: true,
    controlFlow: true
  }),
  rename: withOptions({
    renameGlobals: true,
    renameLocals: true
  }),
  defaults: {},
  'all-eval': allOn,
  'all-compact': Object.assign({}, allOn, { compact: true }),
  'all-comments': Object.assign({}, allOn, { comments: true })
};

function normalizeOutput(value) {
  return String(value || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
}

function runFile(file) {
  const result = spawnSync(process.execPath, [file], {
    encoding: 'utf8',
    timeout: timeout,
    windowsHide: true
  });

  return {
    status: result.status,
    signal: result.signal,
    stdout: normalizeOutput(result.stdout),
    stderr: normalizeOutput(result.stderr),
    error: result.error
  };
}

function removeTree(target) {
  let stat;
  try {
    stat = fs.lstatSync(target);
  } catch (error) {
    return;
  }

  if (stat.isDirectory()) {
    for (const name of fs.readdirSync(target)) {
      removeTree(path.join(target, name));
    }
    try {
      fs.rmdirSync(target);
    } catch (error) {
      // Best effort cleanup.
    }
  } else {
    try {
      fs.unlinkSync(target);
    } catch (error) {
      // Best effort cleanup.
    }
  }
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function describeFailure(expected, actual) {
  const lines = [];
  lines.push('  expected exit: ' + expected.status);
  lines.push('  actual exit:   ' + actual.status);
  if (expected.signal || actual.signal) {
    lines.push('  signals:       ' + expected.signal + ' / ' + actual.signal);
  }
  if (expected.stdout !== actual.stdout) {
    lines.push('  expected stdout: ' + JSON.stringify(expected.stdout));
    lines.push('  actual stdout:   ' + JSON.stringify(actual.stdout));
  }
  if (actual.stderr) {
    lines.push('  actual stderr:   ' + JSON.stringify(actual.stderr.slice(0, 2000)));
  }
  if (actual.error) {
    lines.push('  execution error: ' + actual.error.message);
  }
  return lines.join('\n');
}

function buildResultLog(name, profileName, expected, actual) {
  return [
    'Example: ' + name,
    'Profile: ' + profileName,
    'Before exit: ' + expected.status,
    'After exit:  ' + actual.status,
    'Output match: ' + (expected.stdout === actual.stdout ? 'yes' : 'no'),
    '',
    '--- before stdout ---',
    expected.stdout,
    '--- after stdout ---',
    actual.stdout,
    '--- before stderr ---',
    expected.stderr,
    '--- after stderr ---',
    actual.stderr
  ].join('\n');
}

function printOutputBlocks(expected, actual) {
  console.log('  --- before stdout ---');
  console.log(expected.stdout ? expected.stdout.replace(/\n$/, '') : '(no output)');
  console.log('  --- after stdout ---');
  console.log(actual.stdout ? actual.stdout.replace(/\n$/, '') : '(no output)');
}

function main() {
  const args = process.argv.slice(2);
  const requested = [];
  let outputDir = defaultOutputDir;
  let showList = false;
  let showOutput = false;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    if (argument === '--list') {
      showList = true;
    } else if (argument === '--show-output') {
      showOutput = true;
    } else if (argument === '--out') {
      if (index + 1 >= args.length) {
        console.error('Option --out requires a directory');
        process.exitCode = 1;
        return;
      }
      index += 1;
      outputDir = path.resolve(args[index]);
    } else if (argument.indexOf('--out=') === 0) {
      const value = argument.slice('--out='.length);
      if (!value) {
        console.error('Option --out requires a directory');
        process.exitCode = 1;
        return;
      }
      outputDir = path.resolve(value);
    } else {
      requested.push(argument);
    }
  }

  const exampleFiles = fs
    .readdirSync(examplesDir)
    .filter(function (name) {
      return /^\d{2}-.*\.js$/.test(name);
    })
    .sort();

  if (showList) {
    console.log('Examples:');
    for (const name of exampleFiles) {
      console.log('  ' + name);
    }
    console.log('Profiles:');
    for (const name of Object.keys(profiles)) {
      console.log('  ' + name);
    }
    return;
  }

  if (exampleFiles.length === 0) {
    console.error('No capability examples found in ' + examplesDir);
    process.exitCode = 1;
    return;
  }

  const profileNames = requested.length ? requested : Object.keys(profiles);
  for (const name of profileNames) {
    if (!Object.prototype.hasOwnProperty.call(profiles, name)) {
      console.error('Unknown profile: ' + name);
      console.error('Available profiles: ' + Object.keys(profiles).join(', '));
      process.exitCode = 1;
      return;
    }
  }

  if (outputDir === defaultOutputDir) {
    removeTree(defaultOutputDir);
  }
  ensureDir(outputDir);

  const failures = [];
  let total = 0;
  let passed = 0;

  console.log('Capability examples');
  console.log('Examples: ' + exampleFiles.length);
  console.log('Profiles: ' + profileNames.join(', '));
  console.log('Output:   ' + outputDir);
  console.log('');

  for (const name of exampleFiles) {
    const examplePath = path.join(examplesDir, name);
    const source = fs.readFileSync(examplePath, 'utf8');
    const expected = runFile(examplePath);

    if (expected.status !== 0) {
      console.log('[BASE-FAIL] ' + name);
      console.log('  example failed before obfuscation');
      console.log(describeFailure(expected, expected));
      failures.push(name + ' (original)');
      continue;
    }

    for (const profileName of profileNames) {
      total += 1;
      const options = profiles[profileName];
      let code;

      try {
        code = obfuscate(source, options);
      } catch (error) {
        console.log('[FAIL] ' + name + ' :: ' + profileName);
        console.log('  obfuscation error: ' + error.message);
        failures.push(name + ' :: ' + profileName);
        continue;
      }

      if (profileName === 'all-comments' && code.indexOf('Capability example') === -1) {
        console.log('[FAIL] ' + name + ' :: ' + profileName);
        console.log('  expected comments to be preserved');
        failures.push(name + ' :: ' + profileName);
        continue;
      }

      if (
        (profileName === 'all-eval' || profileName === 'all-compact') &&
        code.indexOf('String.fromCharCode') === -1
      ) {
        console.log('[FAIL] ' + name + ' :: ' + profileName);
        console.log('  expected eval encoding to be present');
        failures.push(name + ' :: ' + profileName);
        continue;
      }

      if (profileName === 'all-compact' && code.indexOf('\n') !== -1) {
        console.log('[FAIL] ' + name + ' :: ' + profileName);
        console.log('  expected compact single-line output');
        failures.push(name + ' :: ' + profileName);
        continue;
      }

      const profileDir = path.join(outputDir, profileName);
      ensureDir(profileDir);
      const generatedPath = path.join(profileDir, name);
      fs.writeFileSync(generatedPath, code, 'utf8');
      const actual = runFile(generatedPath);

      const resultPath = path.join(
        profileDir,
        name.replace(/\.js$/, '.result.txt')
      );
      fs.writeFileSync(
        resultPath,
        buildResultLog(name, profileName, expected, actual),
        'utf8'
      );

      if (
        showOutput ||
        actual.status !== 0 ||
        actual.stdout !== expected.stdout
      ) {
        printOutputBlocks(expected, actual);
      }

      if (actual.status === 0 && actual.stdout === expected.stdout) {
        console.log(
          '[PASS] ' +
            name.padEnd(24) +
            ' :: ' +
            profileName.padEnd(12) +
            ' (' +
            code.length +
            ' bytes) -> ' +
            path.join(profileName, name)
        );
        passed += 1;
      } else {
        console.log('[FAIL] ' + name + ' :: ' + profileName);
        console.log(describeFailure(expected, actual));
        console.log('  generated file: ' + generatedPath);
        console.log('  result log:     ' + resultPath);
        failures.push(name + ' :: ' + profileName);
      }
    }
  }

  console.log('');
  console.log('Passed: ' + passed + '/' + total);
  console.log('Obfuscated files: ' + outputDir);
  console.log('Result logs:      ' + path.join(outputDir, '<profile>', '*.result.txt'));

  if (failures.length > 0) {
    console.log('Failed cases:');
    for (const failure of failures) {
      console.log('  - ' + failure);
    }
    process.exitCode = 1;
  } else {
    console.log('All capability cases passed.');
  }
}

main();
