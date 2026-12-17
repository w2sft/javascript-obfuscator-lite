'use strict';

const parser = require('@babel/parser');
const generate = require('@babel/generator').default;

const transforms = require('./transforms');
const utils = require('./utils');
const { normalizeOptions } = require('./options');

/**
 * Parse source code into a Babel AST.
 *
 * @param {string} source
 * @param {object} options
 * @returns {import('@babel/types').File}
 */
function parse(source, options) {
  try {
    return parser.parse(source, {
      sourceType: 'unambiguous',
      plugins: options.parserPlugins,
      allowReturnOutsideFunction: false,
      errorRecovery: false,
    });
  } catch (error) {
    const location = error.loc
      ? ` (${error.loc.line}:${error.loc.column})`
      : '';
    const wrapped = new SyntaxError(`Failed to parse input${location}: ${error.message}`);
    wrapped.cause = error;
    throw wrapped;
  }
}

/**
 * Run the full transform pipeline and return the AST plus normalized input.
 *
 * @param {string} source
 * @param {object} [options]
 * @returns {{ ast: import('@babel/types').File, input: string, opts: object }}
 */
function runPipeline(source, options) {
  if (typeof source !== 'string') {
    throw new TypeError('Source must be a string.');
  }

  const opts = normalizeOptions(options);
  const input = source.replace(/^\uFEFF/, '');
  const ast = parse(input, opts);

  // Detect export conventions before structural transforms obscure member
  // expressions (for example, `module.exports` becoming `module["exports"]`).
  const context = {
    commonJsExports: utils.hasCommonJsExports(ast),
    exportedNames: utils.collectExportedNames(ast),
    hasWith: utils.hasWithStatement(ast),
  };

  if (opts.stringReverse) {
    transforms.stringReverse(ast, opts);
  }
  if (opts.zombieCode) {
    transforms.zombieCode(ast, opts, context);
  }
  if (opts.memberExpression) {
    transforms.memberExpression(ast, opts);
  }
  if (opts.assignmentJunk) {
    transforms.assignmentJunk(ast, opts);
  }
  if (opts.numericLiteral) {
    transforms.numericLiteral(ast, opts);
  }
  if (opts.binaryExpression) {
    transforms.binaryExpression(ast, opts);
  }
  if (opts.booleanLiteral) {
    transforms.booleanLiteral(ast, opts);
  }
  if (opts.stringUnicode) {
    transforms.stringUnicode(ast, opts);
  }
  if (opts.controlFlow) {
    transforms.controlFlow(ast, opts, context);
  }
  if (opts.stringArray) {
    transforms.stringArray(ast, opts, context);
  }
  if (opts.renameGlobals || opts.renameLocals) {
    transforms.rename(ast, opts, context);
  }
  if (opts.eval) {
    transforms.evalEncode(ast, opts);
  }

  return { ast, input, opts };
}

/**
 * Obfuscate JavaScript source code.
 *
 * @param {string} source JavaScript source code.
 * @param {object} [options] Obfuscation options.
 * @returns {string} Obfuscated JavaScript code.
 */
function obfuscate(source, options) {
  const result = runPipeline(source, options);
  return generate(result.ast, {
    comments: result.opts.comments,
    compact: result.opts.compact,
    importAttributesKeyword: 'with',
  }).code;
}

/**
 * Obfuscate source code and return a source map.
 *
 * @param {string} source JavaScript source code.
 * @param {object} [options] Obfuscation options.
 * @param {object} [mapOptions] Source map options.
 * @returns {{ code: string, map: object }} Obfuscated code and source map.
 */
function obfuscateWithSourceMap(source, options, mapOptions) {
  if (mapOptions == null) mapOptions = {};
  if (typeof mapOptions !== 'object' || Array.isArray(mapOptions)) {
    throw new TypeError('Source map options must be an object.');
  }

  const sourceFileName =
    typeof mapOptions.sourceFileName === 'string' && mapOptions.sourceFileName
      ? mapOptions.sourceFileName
      : 'input.js';
  const file =
    typeof mapOptions.file === 'string' && mapOptions.file
      ? mapOptions.file
      : undefined;

  const result = runPipeline(source, options);
  const generated = generate(
    result.ast,
    {
      comments: result.opts.comments,
      compact: result.opts.compact,
      importAttributesKeyword: 'with',
      sourceMaps: true,
      sourceFileName,
      sourceRoot: mapOptions.sourceRoot,
    },
    result.input
  );

  const map = generated.map || {
    version: 3,
    sources: [sourceFileName],
    names: [],
    mappings: '',
  };

  map.sources = map.sources || [sourceFileName];
  if (!Array.isArray(map.sourcesContent) || map.sourcesContent.length === 0) {
    map.sourcesContent = [result.input];
  }
  if (file) {
    map.file = file;
  }
  if (mapOptions.sourceRoot) {
    map.sourceRoot = mapOptions.sourceRoot;
  }

  return { code: generated.code, map };
}

module.exports = {
  obfuscate,
  obfuscateWithSourceMap,
};
