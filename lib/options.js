'use strict';

/**
 * Default configuration for all transformations.
 *
 * The defaults are intentionally aggressive, with two safety exceptions:
 * - `eval` is disabled because it can break Content Security Policy and is
 *   significantly slower at runtime.
 * - Exported bindings and projects that use CommonJS exports are detected and
 *   protected from global renaming by the renamer itself.
 */
const defaultOptions = Object.freeze({
  // String transformations
  stringArray: true,
  stringReverse: true,
  stringUnicode: true,

  // Expression transformations
  memberExpression: true,
  numericLiteral: true,
  binaryExpression: true,
  booleanLiteral: true,
  assignmentJunk: true,

  // Code-shape transformations
  zombieCode: true,
  controlFlow: true,

  // Optional runtime-evaluated encoding (disabled by default)
  eval: false,

  // Identifier renaming
  renameGlobals: true,
  renameLocals: true,

  // Output
  compact: false,
  comments: false,

  // Parser
  parserPlugins: Object.freeze([]),
});

/**
 * Snake_case option aliases mapped to their camelCase equivalents.
 */
const aliases = Object.freeze({
  private_variable_obfuscate: 'renameLocals',
  global_variable_obfuscate: 'renameGlobals',
  private_function_obfuscate: 'renameLocals',
  global_function_obfuscate: 'renameGlobals',
  member_expression_encode: 'memberExpression',
  member_expression: 'memberExpression',
  numberic_literal_encode: 'numericLiteral',
  numeric_literal_encode: 'numericLiteral',
  numeric_literal: 'numericLiteral',
  binary_express_obfuscate: 'binaryExpression',
  binary_expression: 'binaryExpression',
  boolean_encode: 'booleanLiteral',
  boolean_literal: 'booleanLiteral',
  string_unicode_encode: 'stringUnicode',
  string_unicode: 'stringUnicode',
  assignment_junk_code: 'assignmentJunk',
  assignment_junk: 'assignmentJunk',
  zombie_code: 'zombieCode',
  eval_encode: 'eval',
  control_flow: 'controlFlow',
  controlFlowFlattening: 'controlFlow',
  string_reverse: 'stringReverse',
  string_array: 'stringArray',
  rename_globals: 'renameGlobals',
  rename_locals: 'renameLocals',
  parser_plugins: 'parserPlugins',
  compress: 'compact',
  minify: 'compact',
});

const booleanOptions = new Set([
  'stringArray',
  'stringReverse',
  'stringUnicode',
  'memberExpression',
  'numericLiteral',
  'binaryExpression',
  'booleanLiteral',
  'assignmentJunk',
  'zombieCode',
  'controlFlow',
  'eval',
  'renameGlobals',
  'renameLocals',
  'compact',
  'comments',
]);

const validOptions = new Set(Object.keys(defaultOptions));

/**
 * Validate and normalize user-supplied options.
 *
 * @param {object|null|undefined} input
 * @returns {object} A complete option object.
 */
function normalizeOptions(input) {
  if (input == null) {
    input = {};
  }
  if (typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError('Options must be a plain object.');
  }

  const result = {
    ...defaultOptions,
    parserPlugins: [...defaultOptions.parserPlugins],
  };

  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) {
      continue;
    }

    const canonical = aliases[key] || key;
    if (!validOptions.has(canonical)) {
      throw new TypeError(
        `Unknown option "${key}". Valid options are: ${[...validOptions].sort().join(', ')}.`
      );
    }

    if (booleanOptions.has(canonical)) {
      if (typeof value !== 'boolean') {
        throw new TypeError(`Option "${key}" must be a boolean.`);
      }
    } else if (canonical === 'parserPlugins') {
      if (!Array.isArray(value) || value.some((plugin) => typeof plugin !== 'string')) {
        throw new TypeError('Option "parserPlugins" must be an array of strings.');
      }
      result.parserPlugins = [...value];
      continue;
    }

    result[canonical] = value;
  }

  for (const plugin of result.parserPlugins) {
    if (plugin === 'typescript' || plugin === 'flow' || plugin === 'estree') {
      throw new Error(
        `Parser plugin "${plugin}" is not supported. Transpile TypeScript/Flow to JavaScript first.`
      );
    }
  }

  return result;
}

module.exports = {
  defaultOptions,
  aliases,
  normalizeOptions,
};
