'use strict';

const traverse = require('@babel/traverse').default;
const generate = require('@babel/generator').default;
const t = require('@babel/types');

const utils = require('./utils');

/** Return a random integer in [0, max). */
function randomInt(max) {
  return Math.floor(Math.random() * max);
}

/** Return true when a name is bound in the local scope chain (not a global). */
function hasLocalBinding(scope, name) {
  let current = scope;
  while (current) {
    if (current.hasOwnBinding(name)) {
      return true;
    }
    current = current.parent;
  }
  return false;
}

/**
 * Replace string literals with a reverse/split/join expression.
 *
 * Strings containing surrogate pairs are skipped: reversing UTF-16 code units
 * would corrupt emoji and other non-BMP characters.
 */
function stringReverse(ast) {
  traverse(ast, {
    StringLiteral(path) {
      if (!utils.isSafeStringExpression(path)) {
        return;
      }

      const value = path.node.value;
      if (value.length === 0 || value.length === 1 || value.length >= 512) {
        return;
      }
      if (/[\uD800-\uDFFF]/.test(value)) {
        return;
      }

      const reversed = value.split('').reverse().join('');
      const split = t.callExpression(
        t.memberExpression(t.stringLiteral(reversed), t.identifier('split')),
        [t.stringLiteral('')]
      );
      const reverse = t.callExpression(
        t.memberExpression(split, t.identifier('reverse')),
        []
      );
      const join = t.callExpression(
        t.memberExpression(reverse, t.identifier('join')),
        [t.stringLiteral('')]
      );

      path.replaceWith(join);
      path.skip();
    },
  });
}

/** Return a harmless literal/expression used as zombie-code filler. */
function zombieValue(zombieName) {
  const roll = randomInt(3);
  if (roll === 0) {
    return t.stringLiteral(zombieName);
  }
  if (roll === 1) {
    return t.numericLiteral(randomInt(10));
  }
  return t.binaryExpression(
    '+',
    t.numericLiteral(randomInt(10)),
    t.numericLiteral(randomInt(10))
  );
}

/**
 * Insert dead variable declarations before and assignments after existing
 * variable declarations. Only declarations in statement-list positions are
 * touched, so the AST stays valid.
 */
function zombieCode(ast, options, context = {}) {
  if (context.hasWith) {
    // A `with` object can shadow injected variable names.
    return;
  }
  traverse(ast, {
    VariableDeclaration(path) {
      if (!['var', 'let', 'const'].includes(path.node.kind)) {
        return;
      }
      if (path.node.declarations.length !== 1) {
        return;
      }

      const parent = path.parentPath;
      if (
        !parent ||
        !(
          parent.isBlockStatement() ||
          parent.isProgram() ||
          parent.isSwitchCase() ||
          (typeof parent.isStaticBlock === 'function' && parent.isStaticBlock())
        )
      ) {
        return;
      }

      const declarator = path.node.declarations[0];
      if (!t.isIdentifier(declarator.id)) {
        return;
      }
      const originalName = declarator.id.name;
      if (!originalName || originalName.startsWith('_')) {
        return;
      }

      const zombieName = path.scope.generateUidIdentifier('_').name;
      const declaration = t.variableDeclaration('var', [
        t.variableDeclarator(
          utils.markGenerated(t.identifier(zombieName)),
          zombieValue(zombieName)
        ),
      ]);
      const assignment = t.expressionStatement(
        t.assignmentExpression(
          '=',
          utils.markGenerated(t.identifier(zombieName)),
          zombieValue(zombieName)
        )
      );

      try {
        path.insertBefore(declaration);
        path.insertAfter(assignment);
        path.skip();
      } catch {
        // Some unusual statement positions cannot accept sibling nodes.
        // The declaration is simply left untouched in that case.
      }
    },
  });
}

/**
 * Convert dot property access into computed, hexadecimal string access:
 * `console.log` -> `console['\x6c\x6f\x67']`.
 */
function memberExpression(ast) {
  traverse(ast, {
    'MemberExpression|OptionalMemberExpression'(path) {
      if (path.node.computed) {
        return;
      }
      const property = path.node.property;
      if (!t.isIdentifier(property) || !property.name) {
        return;
      }

      const encoded = utils.encodePropertyName(property.name);
      path.node.property = utils.stringLiteralWithRaw(
        property.name,
        `'${encoded}'`
      );
      path.node.computed = true;
    },
  });
}

/**
 * Wrap literal right-hand sides of assignments in an immediately invoked
 * function: `a = "x"` -> `a = function () { return "x"; }()`.
 */
function assignmentJunk(ast) {
  traverse(ast, {
    AssignmentExpression(path) {
      const right = path.node.right;
      let value;
      if (t.isStringLiteral(right)) {
        value = t.stringLiteral(right.value);
      } else if (t.isNumericLiteral(right)) {
        value = t.numericLiteral(right.value);
      } else if (t.isBooleanLiteral(right)) {
        value = t.booleanLiteral(right.value);
      } else {
        return;
      }

      const fn = t.functionExpression(
        null,
        [],
        t.blockStatement([t.returnStatement(value)])
      );
      path.get('right').replaceWith(t.callExpression(fn, []));
    },
  });
}

/**
 * Replace small integer literals with XOR expressions:
 * `123` -> `(cipher ^ key)`.
 */
function numericLiteral(ast) {
  traverse(ast, {
    NumericLiteral(path) {
      if (!utils.isSafeNumericExpression(path)) {
        return;
      }

      const value = path.node.value;
      if (!Number.isInteger(value) || Math.abs(value) > 0xffff) {
        return;
      }

      const key = randomInt(900000) + 100000;
      const cipher = value ^ key;
      path.replaceWith(
        t.binaryExpression('^', t.numericLiteral(cipher), t.numericLiteral(key))
      );
      path.skip();
    },
  });
}

/**
 * Wrap binary expressions used as variable initializers in a call expression:
 * `var x = a + b` -> `var x = function (s, h) { return s + h; }(a, b)`.
 */
function binaryExpression(ast) {
  traverse(ast, {
    VariableDeclarator(path) {
      const init = path.get('init');
      if (!init.isBinaryExpression()) {
        return;
      }

      const { operator, left, right } = init.node;
      const first = t.identifier('s');
      const second = t.identifier('h');
      const fn = t.functionExpression(
        null,
        [first, second],
        t.blockStatement([
          t.returnStatement(t.binaryExpression(operator, first, second)),
        ])
      );

      init.replaceWith(t.callExpression(fn, [left, right]));
      init.skip();
    },
  });
}

/** Replace boolean literals with `!![]` / `![]`. */
function booleanLiteral(ast) {
  traverse(ast, {
    BooleanLiteral(path) {
      if (!utils.isSafeBooleanExpression(path)) {
        return;
      }

      const array = t.arrayExpression();
      const replacement = path.node.value
        ? t.unaryExpression('!', t.unaryExpression('!', array))
        : t.unaryExpression('!', array);
      path.replaceWith(replacement);
      path.skip();
    },
  });
}

/**
 * Rewrite string literals using \uXXXX escapes. Non-BMP characters are
 * emitted as surrogate pairs so the generated code remains valid.
 */
function stringUnicode(ast) {
  traverse(ast, {
    StringLiteral(path) {
      const node = path.node;

      // JSX attribute strings are raw text: escape sequences are not
      // interpreted by JSX, so rewriting the raw value would change it.
      const parent = path.parentPath && path.parentPath.node;
      if (parent && parent.type === 'JSXAttribute' && path.key === 'value') {
        return;
      }

      if (node.value.length >= 512) {
        return;
      }
      if (!node.extra || !node.extra.raw || /\\[ux]/i.test(node.extra.raw)) {
        return;
      }

      const encoded = utils.unicodeEscape(node.value);
      node.extra.raw = `'${encoded}'`;
      node.extra.rawValue = node.value;
    },
  });
}

function isFlattenableStatement(statement) {
  if (statement.type === 'VariableDeclaration' && statement.kind !== 'var') {
    return false;
  }
  if (
    statement.type === 'FunctionDeclaration' ||
    statement.type === 'ClassDeclaration' ||
    statement.type === 'ImportDeclaration' ||
    statement.type.startsWith('Export')
  ) {
    return false;
  }
  return !utils.hasUnsafeDeclaration(statement);
}

/**
 * Flatten a function body into a switch-based dispatcher.
 *
 * The original statement order is preserved at runtime; only the physical
 * layout changes. Functions containing lexical declarations, classes, or
 * nested function declarations are skipped because moving those declarations
 * can change scoping/hoisting behavior.
 */
function controlFlow(ast, options, context = {}) {
  if (context.hasWith) {
    // Generated dispatcher names could be shadowed by a `with` object.
    return;
  }
  traverse(ast, {
    'FunctionDeclaration|FunctionExpression|ArrowFunctionExpression'(path) {
      const body = path.node.body;
      if (!t.isBlockStatement(body)) {
        return;
      }
      if (body.directives && body.directives.length) {
        return;
      }
      if (body.body.length <= 1) {
        return;
      }
      if (!body.body.every(isFlattenableStatement)) {
        return;
      }

      const statements = body.body.map((statement, index) => ({
        statement,
        index,
      }));
      for (let i = statements.length - 1; i > 0; i -= 1) {
        const j = randomInt(i + 1);
        [statements[i], statements[j]] = [statements[j], statements[i]];
      }

      const order = new Array(statements.length);
      const cases = statements.map((entry, caseIndex) => {
        order[entry.index] = caseIndex;
        return t.switchCase(t.numericLiteral(caseIndex), [
          entry.statement,
          t.continueStatement(),
        ]);
      });

      const arrayName = path.scope.generateUidIdentifier('_').name;
      const indexName = path.scope.generateUidIdentifier('_').name;

      const dispatcher = t.variableDeclaration('var', [
        t.variableDeclarator(
          utils.markGenerated(t.identifier(arrayName)),
          t.callExpression(
            t.memberExpression(
              t.stringLiteral(order.join('|')),
              t.identifier('split')
            ),
            [t.stringLiteral('|')]
          )
        ),
        t.variableDeclarator(
          utils.markGenerated(t.identifier(indexName)),
          t.numericLiteral(0)
        ),
      ]);

      const discriminant = t.unaryExpression(
        '+',
        t.memberExpression(
          t.identifier(arrayName),
          t.updateExpression('++', t.identifier(indexName)),
          true
        )
      );
      const switchStatement = t.switchStatement(discriminant, cases);
      const condition = t.unaryExpression(
        '!',
        t.unaryExpression('!', t.arrayExpression())
      );
      const whileStatement = t.whileStatement(
        condition,
        t.blockStatement([switchStatement, t.breakStatement()])
      );

      path.get('body').replaceWith(
        t.blockStatement([dispatcher, whileStatement])
      );
    },
  });
}

/**
 * Move eligible string literals into a single file-level array and replace
 * each occurrence with an indexed lookup.
 */
function stringArray(ast, options, context = {}) {
  if (context.hasWith) {
    // The file-level array name could be shadowed by a `with` object.
    return;
  }
  const candidates = [];
  traverse(ast, {
    StringLiteral(path) {
      if (!utils.isSafeStringExpression(path)) {
        return;
      }
      candidates.push({ path, value: path.node.value });
    },
  });

  if (candidates.length === 0) {
    return;
  }

  const indexByValue = new Map();
  const values = [];
  for (const candidate of candidates) {
    if (!indexByValue.has(candidate.value)) {
      indexByValue.set(candidate.value, values.length);
      values.push(candidate.value);
    }
  }

  const nameGenerator = utils.createNameGenerator(ast);
  const arrayName = nameGenerator.next();

  for (const candidate of candidates) {
    const index = indexByValue.get(candidate.value);
    candidate.path.replaceWith(
      t.memberExpression(
        t.identifier(arrayName),
        t.numericLiteral(index),
        true
      )
    );
    candidate.path.skip();
  }

  const declaration = t.variableDeclaration('var', [
    t.variableDeclarator(
      utils.markGenerated(t.identifier(arrayName)),
      t.arrayExpression(values.map((value) => t.stringLiteral(value)))
    ),
  ]);
  ast.program.body.unshift(declaration);
}

/**
 * Rename variable and function bindings to short, globally unique names.
 *
 * File-wide uniqueness is important: renaming a global to a name that already
 * exists in a nested scope would capture references in that scope.
 */
function rename(ast, options, context = {}) {
  if (context.hasWith) {
    // `with` enables dynamic name resolution; renaming bindings could change
    // which property is read or written.
    return;
  }
  const exportedNames =
    context.exportedNames || utils.collectExportedNames(ast);
  const commonJsExports =
    context.commonJsExports !== undefined
      ? context.commonJsExports
      : utils.hasCommonJsExports(ast);
  const allowGlobals = options.renameGlobals && !commonJsExports;

  // Refresh binding information after structural transforms have inserted
  // declarations that the original scopes did not know about.
  traverse(ast, {
    Program(path) {
      path.scope.crawl();
    },
  });

  const nameGenerator = utils.createNameGenerator(ast);
  const mappings = new Map();
  const declarationNodes = new Map();

  function nextShorterName(oldName) {
    if (oldName.length <= 2) {
      return null;
    }
    for (let attempt = 0; attempt < 64; attempt += 1) {
      const candidate = nameGenerator.next();
      if (candidate.length < oldName.length) {
        return candidate;
      }
    }
    return null;
  }

  function plan(binding, oldName, declarationNode) {
    if (!binding) {
      return;
    }

    let newName = mappings.get(binding);
    if (!newName) {
      const isGlobal = binding.scope.path.isProgram();
      if (isGlobal) {
        if (!allowGlobals || exportedNames.has(oldName)) {
          return;
        }
      } else if (!options.renameLocals) {
        return;
      }

      newName = nextShorterName(oldName);
      if (!newName) {
        return;
      }
      mappings.set(binding, newName);
    }

    if (declarationNode) {
      declarationNodes.set(declarationNode, newName);
    }
    if (binding.identifier) {
      declarationNodes.set(binding.identifier, newName);
    }
  }

  traverse(ast, {
    VariableDeclarator(path) {
      const id = path.node.id;
      if (!t.isIdentifier(id) || utils.isGenerated(id)) {
        return;
      }
      plan(path.scope.getBinding(id.name), id.name, id);
    },
  });

  traverse(ast, {
    FunctionDeclaration(path) {
      const id = path.node.id;
      if (!t.isIdentifier(id)) {
        return;
      }

      // Block-level function declarations have Annex B hoisting rules in
      // sloppy mode. Renaming one can leave outer references pointing at the
      // old name, so only rename declarations directly in a program or a
      // function body.
      const parent = path.parentPath;
      const directInProgram = parent.isProgram();
      const directInFunctionBody =
        parent.isBlockStatement() &&
        parent.parentPath &&
        parent.parentPath.isFunction();
      if (!directInProgram && !directInFunctionBody) {
        return;
      }

      const parentScope = path.scope.parent || path.scope;
      plan(parentScope.getBinding(id.name), id.name, id);
    },
  });

  if (mappings.size === 0) {
    return;
  }

  // A binding can be declared by several nodes (for example, a plain `var`
  // plus a later destructuring declaration). Collect every declaration
  // identifier that belongs to a renamed binding so all of them are updated.
  traverse(ast, {
    VariableDeclarator(path) {
      const identifiers = path.getBindingIdentifiers();
      for (const name of Object.keys(identifiers)) {
        const binding = path.scope.getBinding(name);
        const newName = binding && mappings.get(binding);
        if (!newName) {
          continue;
        }
        const nodes = Array.isArray(identifiers[name])
          ? identifiers[name]
          : [identifiers[name]];
        for (const node of nodes) {
          if (node) {
            declarationNodes.set(node, newName);
          }
        }
      }
    },
  });

  function renameIdentifier(path) {
    const binding = path.scope.getBinding(path.node.name);
    const newName = binding && mappings.get(binding);
    if (newName) {
      path.node.name = newName;
    }
  }

  function renameOuterBindingIdentifiers(path) {
    const identifiers = path.getOuterBindingIdentifiers();
    for (const name of Object.keys(identifiers)) {
      const binding = path.scope.getBinding(name);
      const newName = binding && mappings.get(binding);
      if (!newName) {
        continue;
      }

      const nodes = Array.isArray(identifiers[name])
        ? identifiers[name]
        : [identifiers[name]];
      for (const node of nodes) {
        if (node) {
          node.name = newName;
        }
      }
    }
  }

  // Apply all renames in one pass. Babel's Scope#rename rescans the entire
  // program for each global binding, which is quadratic; a single
  // binding-aware pass is dramatically faster for large files.
  traverse(ast, {
    ObjectProperty(path) {
      const node = path.node;
      if (!node.shorthand) {
        return;
      }

      const value = node.value;
      let identifier = null;
      if (t.isIdentifier(value)) {
        identifier = value;
      } else if (t.isAssignmentPattern(value) && t.isIdentifier(value.left)) {
        identifier = value.left;
      }
      if (!identifier) {
        return;
      }

      const binding = path.scope.getBinding(identifier.name);
      if (!binding || !mappings.has(binding)) {
        return;
      }

      // Preserve the property key while renaming the shorthand value:
      // { longName } -> { longName: _0 }.
      node.shorthand = false;
      if (node.extra) {
        node.extra.shorthand = false;
      }
      if (node.key === identifier) {
        node.key = t.identifier(identifier.name);
      }
    },
    BindingIdentifier(path) {
      // Declaration identifiers must be matched by node identity. Looking up
      // the name through the scope can resolve a shadowing inner binding (for
      // example, a function name shadowed by a var declaration in its body).
      const direct = declarationNodes.get(path.node);
      if (direct) {
        path.node.name = direct;
      }
    },
    ReferencedIdentifier: renameIdentifier,
    AssignmentExpression: {
      exit: renameOuterBindingIdentifiers,
    },
    'ForInStatement|ForOfStatement': {
      exit: renameOuterBindingIdentifiers,
    },
  });
}

/**
 * Encode expressions as `eval(String.fromCharCode(...))`.
 *
 * This transform is opt-in and is skipped in strict-mode/module contexts,
 * around syntax that cannot appear in eval code, and when eval/String are
 * shadowed by local bindings.
 */
function evalEncode(ast) {
  traverse(ast, {
    'UpdateExpression|BinaryExpression'(path) {
      if (utils.isStrictContext(path)) {
        return;
      }
      if (path.findParent((parent) => parent.isWithStatement())) {
        // A `with` object can shadow eval/String dynamically.
        return;
      }
      if (utils.containsForbiddenEvalNode(path.node)) {
        return;
      }
      if (hasLocalBinding(path.scope, 'eval') || hasLocalBinding(path.scope, 'String')) {
        return;
      }

      const code = generate(path.node, {
        compact: true,
        comments: false,
      }).code;
      if (code.length > 1024) {
        return;
      }

      // Use UTF-16 code units so astral characters round-trip correctly.
      const characters = [];
      for (let index = 0; index < code.length; index += 1) {
        characters.push(t.numericLiteral(code.charCodeAt(index)));
      }

      const decrypt = t.callExpression(
        t.memberExpression(t.identifier('String'), t.identifier('fromCharCode')),
        characters
      );
      path.replaceWith(
        t.callExpression(t.identifier('eval'), [decrypt])
      );
      path.skip();
    },
  });
}

module.exports = {
  stringReverse,
  zombieCode,
  memberExpression,
  assignmentJunk,
  numericLiteral,
  binaryExpression,
  booleanLiteral,
  stringUnicode,
  controlFlow,
  stringArray,
  rename,
  evalEncode,
};
