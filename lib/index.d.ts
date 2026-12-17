export interface ObfuscatorOptions {
  /** Move string literals into a file-level array and look them up by index. */
  stringArray?: boolean;
  /** Replace string literals with reverse/split/join expressions. */
  stringReverse?: boolean;
  /** Escape string literals with \uXXXX sequences. */
  stringUnicode?: boolean;
  /** Convert dot property access to computed hexadecimal string access. */
  memberExpression?: boolean;
  /** Replace small integer literals with XOR expressions. */
  numericLiteral?: boolean;
  /** Wrap binary variable initializers in an IIFE. */
  binaryExpression?: boolean;
  /** Replace boolean literals with `!![]` / `![]`. */
  booleanLiteral?: boolean;
  /** Wrap literal assignment right-hand sides in an IIFE. */
  assignmentJunk?: boolean;
  /** Insert dead variable declarations and assignments. */
  zombieCode?: boolean;
  /** Flatten function bodies into switch-based dispatchers. */
  controlFlow?: boolean;
  /** Encode expressions with `eval(String.fromCharCode(...))`. */
  eval?: boolean;
  /** Rename top-level variables and functions. */
  renameGlobals?: boolean;
  /** Rename function-scoped variables and functions. */
  renameLocals?: boolean;
  /** Emit compact output. */
  compact?: boolean;
  /** Preserve comments. */
  comments?: boolean;
  /** Additional Babel parser plugins, for example `["jsx"]`. */
  parserPlugins?: string[];
}

export interface SourceMapOptions {
  /** Original source name recorded in the map. Defaults to "input.js". */
  sourceFileName?: string;
  /** Optional sourceRoot written to the map. */
  sourceRoot?: string;
  /** Generated file name recorded in the map. */
  file?: string;
}

export interface ObfuscationResult {
  code: string;
  map: Record<string, unknown>;
}

export declare const defaultOptions: Readonly<Required<ObfuscatorOptions>>;
export declare const version: string;

export declare function normalizeOptions(
  options?: ObfuscatorOptions | null
): Required<ObfuscatorOptions>;

export declare function obfuscate(
  source: string,
  options?: ObfuscatorOptions
): string;

export declare function obfuscateWithSourceMap(
  source: string,
  options?: ObfuscatorOptions,
  mapOptions?: SourceMapOptions
): ObfuscationResult;

export declare function obfuscateFile(
  inputPath: string,
  outputPath?: string | null,
  options?: ObfuscatorOptions
): string;

export declare function obfuscateFile(
  inputPath: string,
  options?: ObfuscatorOptions
): string;
