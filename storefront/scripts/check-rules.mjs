#!/usr/bin/env node
// pnpm check:rules [root] [--partial] [--json]
//
// The rules of spec 00 section 4 that oxlint cannot express. Source is parsed with oxc-parser;
// regular expressions are used only on the text of string literals (rules 22 and 28), of comments
// (rule 24), of .env.example and of spec 09's firewall bypass list (rule 28).
//
// root       the directory to scan (default: the storefront). The failing fixtures under
//            tests/fixtures/rules/<rule>/ are checked by passing their directory here.
// --partial  the root is not a whole app (a fixture): skip checks that a file exists.
// --json     print the violations as JSON (used by scripts/check-rule-fixtures.mjs).

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync } from "oxc-parser";

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const rootArg = args.find((a) => !a.startsWith("--"));
const ROOT = path.resolve(rootArg ?? path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
const PARTIAL = flags.has("--partial");
const JSON_OUT = flags.has("--json");

const SCANNED = ["app", "lib", "components", "blocks", "proxy.ts"];
const SOURCE_EXT = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];
const RESOLVE_EXT = [".ts", ".tsx", ".mts", ".js", ".jsx", ".mjs"];

const CACHE_PROFILES = new Set(["catalog", "price", "cms", "config", "stock"]);
// Rule 4's per-entry tag budget (#138): the most distinct tags one call of each helper of
// lib/cache/tags.ts adds to an entry, magento:all included. A list helper collapses to its bare tag
// above TAG_BUDGET. tests/unit/cache-tags.test.ts checks these numbers against the helpers.
const TAG_BUDGET = 100;
const MAX_TAGS_PER_ENTRY = 128;
const TAG_HELPERS = new Map([
  ["tagProduct", 3],
  ["tagProducts", TAG_BUDGET],
  ["tagSkus", TAG_BUDGET],
  ["tagCategory", 3],
  ["tagCategories", TAG_BUDGET],
  ["tagCategoryListing", 3],
  ["tagCmsPage", 3],
  ["tagCmsBlock", 4],
  ["tagConfig", 2],
  ["tagNav", 2],
  ["tagAllProducts", 2],
  ["tagAllCategories", 2],
  ["tagAllCmsPages", 2],
]);
const DANGEROUS_HTML_ALLOWED = new Set([
  "lib/html/sanitized-html.tsx",
  "components/seo/json-ld.tsx",
]);
const MODULE_STATE_ALLOWED = [
  (f) => f === "lib/catalog/request.ts",
  (f) => f === "lib/magento/magento.ts",
  (f) => f.startsWith("lib/platform/"),
];
const ZOD_MODULES = new Set(["zod", "zod/v4", "zod/mini"]);
const PARSE_METHODS = new Set(["parse", "safeParse", "parseAsync", "safeParseAsync"]);

const violations = [];

// ---------------------------------------------------------------------------------------------
// Files and parsing

function listFiles() {
  const out = [];
  const visit = (abs) => {
    const st = statSync(abs);
    if (st.isDirectory()) {
      for (const name of readdirSync(abs)) {
        if (name === "node_modules" || name === ".next") continue;
        visit(path.join(abs, name));
      }
    } else if (SOURCE_EXT.includes(path.extname(abs)) && !abs.endsWith(".d.ts")) {
      out.push(toRel(abs));
    }
  };
  for (const entry of SCANNED) {
    const abs = path.join(ROOT, entry);
    if (existsSync(abs)) visit(abs);
  }
  return out.sort();
}

function toRel(abs) {
  return path.relative(ROOT, abs).split(path.sep).join("/");
}

const moduleCache = new Map();

function loadModule(rel) {
  if (moduleCache.has(rel)) return moduleCache.get(rel);
  const text = readFileSync(path.join(ROOT, rel), "utf8");
  const result = parseSync(rel, text, { astType: "ts" });
  const mod = {
    rel,
    text,
    program: result.program,
    comments: result.comments ?? [],
    errors: result.errors,
    imports: null,
    lineStarts: null,
    sources: null,
  };
  mod.imports = importMap(mod.program);
  moduleCache.set(rel, mod);
  return mod;
}

function lineOf(mod, node) {
  if (!mod.lineStarts) {
    mod.lineStarts = [0];
    for (let i = 0; i < mod.text.length; i++)
      if (mod.text.charCodeAt(i) === 10) mod.lineStarts.push(i + 1);
  }
  const offset = Math.min(node.start ?? 0, mod.text.length);
  let lo = 0;
  let hi = mod.lineStarts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (mod.lineStarts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

function report(rule, mod, node, message) {
  violations.push({ rule, file: mod.rel, line: node ? lineOf(mod, node) : 1, message });
}

// ---------------------------------------------------------------------------------------------
// AST helpers

const FUNCTION_TYPES = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
]);

// Depth-first walk. `enter(node, parents)` may return false to skip the node's children.
function walk(node, enter, parents = []) {
  if (!node || typeof node.type !== "string") return;
  if (enter(node, parents) === false) return;
  parents.push(node);
  for (const key of Object.keys(node)) {
    if (key === "parent") continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const child of value)
        if (child && typeof child.type === "string") walk(child, enter, parents);
    } else if (value && typeof value.type === "string") {
      walk(value, enter, parents);
    }
  }
  parents.pop();
}

function unwrap(node) {
  while (
    node &&
    (node.type === "ParenthesizedExpression" || TS_EXPRESSION_WRAPPERS.has(node.type))
  ) {
    node = node.expression;
  }
  return node;
}

function directivesOf(statements) {
  const out = [];
  for (const s of statements ?? []) {
    if (s.type === "ExpressionStatement" && typeof s.directive === "string") out.push(s);
    else break;
  }
  return out;
}

function hasFileDirective(mod, value) {
  return directivesOf(mod.program.body).some((d) => d.directive === value);
}

function propName(node, computed) {
  if (!node) return null;
  if (!computed && node.type === "Identifier") return node.name;
  if (node.type === "Literal" && typeof node.value === "string") return node.value;
  return null;
}

function memberName(node) {
  return node?.type === "MemberExpression" ? propName(node.property, node.computed) : null;
}

// `<object>[Symbol.for("...")]`: a registered-symbol key, which can never name `process`.
function isSymbolForMember(node) {
  const key = node?.type === "MemberExpression" && node.computed ? node.property : null;
  return (
    key?.type === "CallExpression" &&
    key.callee?.type === "MemberExpression" &&
    !key.callee.computed &&
    key.callee.object?.type === "Identifier" &&
    key.callee.object.name === "Symbol" &&
    memberName(key.callee) === "for" &&
    key.arguments.length === 1 &&
    key.arguments[0].type === "Literal" &&
    typeof key.arguments[0].value === "string"
  );
}

// Resolves "@/x" and relative specifiers to a root-relative path. Returns null for packages.
function resolveSpecifier(fromRel, spec) {
  let base;
  if (spec.startsWith("@/")) base = path.posix.normalize(spec.slice(2));
  else if (spec.startsWith("./") || spec.startsWith("../")) {
    base = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec));
  } else return null;
  return base;
}

function resolveFile(fromRel, spec) {
  const base = resolveSpecifier(fromRel, spec);
  if (base === null) return null;
  // `./x.js` may name x.ts under moduleResolution "bundler".
  const jsStem = /\.(m?js|jsx)$/.exec(base);
  const tsSpellings = jsStem
    ? { js: [".ts", ".tsx"], mjs: [".mts"], jsx: [".tsx"] }[jsStem[1]].map(
        (e) => base.slice(0, -jsStem[0].length) + e,
      )
    : [];
  const candidates = [
    base,
    ...tsSpellings,
    ...RESOLVE_EXT.map((e) => base + e),
    ...RESOLVE_EXT.map((e) => `${base}/index${e}`),
  ];
  for (const c of candidates) {
    const abs = path.join(ROOT, c);
    if (existsSync(abs) && statSync(abs).isFile()) return c;
  }
  return null;
}

// resolveFile, limited to JavaScript and TypeScript sources (not .css, .json or images).
function resolveSourceFile(fromRel, spec) {
  const file = resolveFile(fromRel, spec);
  return file && SOURCE_EXT.includes(path.posix.extname(file)) && !file.endsWith(".d.ts")
    ? file
    : null;
}

function stripExt(p) {
  const ext = path.posix.extname(p);
  return RESOLVE_EXT.includes(ext) ? p.slice(0, -ext.length) : p;
}

// local name -> { source, imported } for every static import.
function importMap(program) {
  const map = new Map();
  for (const s of program.body) {
    if (s.type !== "ImportDeclaration") continue;
    for (const spec of s.specifiers) {
      const imported =
        spec.type === "ImportSpecifier"
          ? propName(spec.imported, false)
          : spec.type === "ImportDefaultSpecifier"
            ? "default"
            : "*";
      map.set(spec.local.name, { source: s.source.value, imported });
    }
  }
  return map;
}

// True when an import or re-export loads only types (erased at build time).
function isTypeOnly(node) {
  if (node.importKind === "type" || node.exportKind === "type") return true;
  const specs = node.specifiers ?? [];
  return specs.length > 0 && specs.every((s) => s.importKind === "type" || s.exportKind === "type");
}

// The value of a string literal, or of a template literal with no expressions (`\`./x\``).
function literalString(node) {
  if (node?.type === "Literal" && typeof node.value === "string") return node.value;
  if (node?.type === "TemplateLiteral" && node.expressions.length === 0)
    return node.quasis[0].value.cooked ?? node.quasis[0].value.raw;
  return null;
}

// Every module specifier the file loads: static imports, re-exports and literal dynamic imports.
// Cached on the module: the transitive rule 12 walk asks for it repeatedly.
function moduleSources(mod) {
  if (mod.sources) return mod.sources;
  const out = [];
  mod.sources = out;
  walk(mod.program, (node) => {
    if (
      (node.type === "ImportDeclaration" ||
        node.type === "ExportNamedDeclaration" ||
        node.type === "ExportAllDeclaration") &&
      node.source
    ) {
      out.push({ node, spec: node.source.value, typeOnly: isTypeOnly(node) });
    } else if (node.type === "ImportExpression" && literalString(node.source) !== null) {
      out.push({ node, spec: literalString(node.source), typeOnly: false });
    } else if (
      node.type === "CallExpression" &&
      unwrap(node.callee)?.type === "Identifier" &&
      unwrap(node.callee).name === "require" &&
      literalString(node.arguments[0]) !== null
    ) {
      out.push({ node, spec: literalString(node.arguments[0]), typeOnly: false });
    } else if (
      node.type === "TSImportEqualsDeclaration" &&
      node.moduleReference?.type === "TSExternalModuleReference"
    ) {
      out.push({
        node,
        spec: node.moduleReference.expression.value,
        typeOnly: node.importKind === "type",
      });
    }
  });
  return out;
}

function topLevelDeclarations(program) {
  const fns = new Map();
  const consts = new Map();
  const add = (decl) => {
    if (!decl) return;
    if (decl.type === "FunctionDeclaration" && decl.id) fns.set(decl.id.name, decl);
    if (decl.type === "VariableDeclaration") {
      for (const d of decl.declarations) {
        if (d.id.type !== "Identifier") continue;
        const init = unwrap(d.init);
        if (init && FUNCTION_TYPES.has(init.type)) fns.set(d.id.name, init);
        consts.set(d.id.name, d.init);
      }
    }
  };
  for (const s of program.body) {
    if (s.type === "ExportNamedDeclaration" || s.type === "ExportDefaultDeclaration")
      add(s.declaration);
    else add(s);
  }
  return { fns, consts };
}

// [{ name, fn, node }] for every exported function (declarations, consts, `export { x }`, default).
function exportedFunctions(program) {
  const { fns } = topLevelDeclarations(program);
  const out = [];
  for (const s of program.body) {
    if (s.type === "ExportNamedDeclaration") {
      const d = s.declaration;
      if (d?.type === "FunctionDeclaration" && d.id) out.push({ name: d.id.name, fn: d, node: d });
      if (d?.type === "VariableDeclaration") {
        for (const v of d.declarations) {
          const init = unwrap(v.init);
          if (v.id.type === "Identifier" && init && FUNCTION_TYPES.has(init.type)) {
            out.push({ name: v.id.name, fn: init, node: v });
          }
        }
      }
      if (!d && !s.source) {
        for (const spec of s.specifiers) {
          const local = propName(spec.local, false);
          if (fns.has(local))
            out.push({ name: propName(spec.exported, false), fn: fns.get(local), node: spec });
        }
      }
    } else if (s.type === "ExportDefaultDeclaration") {
      const d = unwrap(s.declaration);
      if (d && FUNCTION_TYPES.has(d.type)) out.push({ name: "default", fn: d, node: s });
      if (d?.type === "Identifier" && fns.has(d.name))
        out.push({ name: "default", fn: fns.get(d.name), node: s });
    }
  }
  return out;
}

// Walks a function body without entering nested functions.
function walkOwnBody(fn, enter) {
  walk(fn.body, (node, parents) => {
    if (parents.length > 0 && FUNCTION_TYPES.has(node.type)) return false;
    return enter(node, parents);
  });
}

function paramType(param) {
  const p = param.type === "AssignmentPattern" ? param.left : param;
  return p.typeAnnotation?.typeAnnotation ?? null;
}

function paramBindings(param) {
  const names = [];
  const visit = (p) => {
    if (!p) return;
    if (p.type === "Identifier") names.push(p.name);
    else if (p.type === "AssignmentPattern") visit(p.left);
    else if (p.type === "RestElement") visit(p.argument);
    else if (p.type === "ArrayPattern") p.elements.forEach(visit);
    else if (p.type === "ObjectPattern") {
      for (const prop of p.properties)
        visit(prop.type === "RestElement" ? prop.argument : prop.value);
    } else if (p.type === "TSParameterProperty") visit(p.parameter);
  };
  visit(param);
  return names;
}

const TS_EXPRESSION_WRAPPERS = new Set([
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "TSTypeAssertion",
  "TSInstantiationExpression",
]);

// The nearest ancestor that is not a parenthesis or TS expression wrapper around `node`, with the
// node it wraps: `(process as any).env` is still a member access on process.
function climbWrappers(node, parents, from = parents.length - 1) {
  let subject = node;
  let i = from;
  while (
    parents[i] &&
    (parents[i].type === "ParenthesizedExpression" ||
      TS_EXPRESSION_WRAPPERS.has(parents[i].type)) &&
    parents[i].expression === subject
  ) {
    subject = parents[i];
    i--;
  }
  return { subject, user: parents[i], index: i };
}

// True when an Identifier node is a read of a variable (not a property key or member name).
function isReference(node, parent) {
  if (!parent) return true;
  if (parent.type === "MemberExpression" && parent.property === node && !parent.computed)
    return false;
  if (parent.type === "Property" && parent.key === node && !parent.computed && !parent.shorthand)
    return false;
  if (
    parent.type === "Property" &&
    parent.key === node &&
    parent.shorthand &&
    parent.value !== node
  )
    return false;
  if (
    (parent.type === "MethodDefinition" || parent.type === "PropertyDefinition") &&
    parent.key === node &&
    !parent.computed
  ) {
    return false;
  }
  if (
    parent.type === "LabeledStatement" ||
    parent.type === "BreakStatement" ||
    parent.type === "ContinueStatement"
  )
    return false;
  // `x as T`, `x satisfies T`, `x!`, `<T>x` still use x; only type positions are not references.
  if (TS_EXPRESSION_WRAPPERS.has(parent.type)) return parent.expression === node;
  if (parent.type.startsWith("TS")) return false;
  return true;
}

// ---------------------------------------------------------------------------------------------
// Path classes

const isDomainServer = (f) => /^lib\/[^/]+\/server\.tsx?$/.test(f);
const isOperations = (f) => /(^|\/)operations\.tsx?$/.test(f);
const isBrowserFile = (f) => /(^|\/)browser\.tsx?$/.test(f);
const inSession = (f) => f.startsWith("lib/session/");

// ---------------------------------------------------------------------------------------------
// Rules

function isStoreContextType(mod, t) {
  if (t?.type !== "TSTypeReference" || t.typeName.type !== "Identifier") return false;
  const imp = mod.imports.get(t.typeName.name);
  if (!imp || imp.imported !== "StoreContext") return false;
  const target = resolveSpecifier(mod.rel, imp.source);
  return target !== null && stripExt(target) === "lib/store/request";
}

function isAllowedCacheArgType(mod, t) {
  if (!t) return false;
  switch (t.type) {
    case "TSStringKeyword":
    case "TSNumberKeyword":
    case "TSBooleanKeyword":
    case "TSBigIntKeyword":
    case "TSNullKeyword":
    case "TSUndefinedKeyword":
    case "TSLiteralType":
      return true;
    case "TSUnionType":
      return t.types.every((x) => isAllowedCacheArgType(mod, x));
    case "TSArrayType":
      return isAllowedCacheArgType(mod, t.elementType);
    case "TSTypeOperator":
      return t.operator === "readonly" && isAllowedCacheArgType(mod, t.typeAnnotation);
    case "TSTypeReference": {
      if (t.typeName.type !== "Identifier") return false;
      const name = t.typeName.name;
      const typeArgs = (t.typeArguments ?? t.typeParameters)?.params ?? [];
      if ((name === "Array" || name === "ReadonlyArray") && typeArgs.length === 1) {
        return isAllowedCacheArgType(mod, typeArgs[0]);
      }
      const imp = mod.imports.get(name);
      if (!imp) return false;
      const target = resolveSpecifier(mod.rel, imp.source);
      return target !== null && path.posix.basename(stripExt(target)) === "types";
    }
    default:
      return false;
  }
}

// Rules 1 and 5 (server.ts) and 5 (operations.ts).
function checkNamingAndSignatures(mod) {
  if (isDomainServer(mod.rel)) {
    for (const { name, fn, node } of exportedFunctions(mod.program)) {
      if (!/^get[A-Z0-9]/.test(name)) {
        report(5, mod, node, `exported function "${name}" in a server.ts must be named get*`);
      }
      const [first, ...rest] = fn.params;
      if (!first || !isStoreContextType(mod, paramType(first))) {
        report(
          5,
          mod,
          node,
          `"${name}" must take the store (StoreContext from lib/store/request) as its first parameter`,
        );
      }
      for (const p of rest) {
        if (!isAllowedCacheArgType(mod, paramType(p))) {
          report(
            1,
            mod,
            p,
            `"${name}" takes a parameter that is not a primitive or a type exported from a types.ts`,
          );
        }
      }
    }
  }
  // Rule 1, by resolved path: lint matches only some spellings of lib/session/ (#88, item 2).
  if (isDomainServer(mod.rel) && !inSession(mod.rel)) {
    for (const { node, spec } of moduleSources(mod)) {
      const target = resolveSpecifier(mod.rel, spec);
      if (target === null) continue;
      const bare = stripExt(target);
      if (bare === "lib/session" || bare.startsWith("lib/session/")) {
        report(1, mod, node, `a server.ts may not import lib/session/ ("${spec}")`);
      }
    }
  }
  if (isOperations(mod.rel)) {
    for (const { name, node } of exportedFunctions(mod.program)) {
      if (!/^fetch[A-Z0-9]/.test(name)) {
        report(
          5,
          mod,
          node,
          `exported function "${name}" in an operations.ts must be named fetch*`,
        );
      }
    }
  }
}

/** `document`, `window.document` or `globalThis.document`. */
function isDocument(node) {
  const object = unwrap(node);
  if (object?.type === "Identifier") return object.name === "document";
  return object?.type === "MemberExpression" && memberName(object) === "document";
}

// Rule 2: no cookies access outside lib/session/.
function checkCookies(mod) {
  if (inSession(mod.rel)) return;
  walk(mod.program, (node) => {
    if (node.type === "MemberExpression" && memberName(node) === "cookies") {
      report(
        2,
        mod,
        node,
        "cookies are read and written only through lib/session/ (no request.cookies or response.cookies)",
      );
    }
    // The browser's own cookies too (D-123: the cart's line-count hint is lib/session/cart-lines.ts):
    // `document.cookie`, `const { cookie } = document` and the Cookie Store API (`cookieStore`,
    // `window.cookieStore`). An alias of the document (`const d = document; d.cookie`) is not
    // followed: the check reads names, not values.
    if (
      node.type === "VariableDeclarator" &&
      node.id?.type === "ObjectPattern" &&
      isDocument(node.init) &&
      node.id.properties.some(
        (prop) => prop.type === "Property" && propName(prop.key, prop.computed) === "cookie",
      )
    ) {
      report(
        2,
        mod,
        node,
        "cookies are read and written only through lib/session/ (no document.cookie)",
      );
    }
    if (
      node.type === "MemberExpression" &&
      (memberName(node) === "cookieStore" ||
        (unwrap(node.object)?.type === "Identifier" && unwrap(node.object).name === "cookieStore"))
    ) {
      report(
        2,
        mod,
        node,
        "cookies are read and written only through lib/session/ (no Cookie Store API)",
      );
    }
    if (
      node.type === "MemberExpression" &&
      memberName(node) === "cookie" &&
      isDocument(node.object)
    ) {
      report(
        2,
        mod,
        node,
        "cookies are read and written only through lib/session/ (no document.cookie)",
      );
    }
    if (node.type === "ObjectPattern") {
      for (const prop of node.properties) {
        if (prop.type === "Property" && propName(prop.key, prop.computed) === "cookies") {
          report(
            2,
            mod,
            prop,
            "cookies are read only through lib/session/ (no destructuring of request.cookies)",
          );
        }
      }
    }
  });
}

// { source, imported } of the import a call goes through: `name(...)` for a named or default
// import, `ns.name(...)` for a namespace import. Null for anything else.
function importedCallee(mod, call) {
  const callee = unwrap(call.callee);
  if (callee?.type === "Identifier") return mod.imports.get(callee.name) ?? null;
  if (callee?.type === "MemberExpression") {
    const obj = unwrap(callee.object);
    const imp = obj?.type === "Identifier" ? mod.imports.get(obj.name) : null;
    const member = memberName(callee);
    if (imp?.imported === "*" && member) return { source: imp.source, imported: member };
  }
  return null;
}

// The tag helper a call reaches directly in lib/cache/tags.ts, or null (rule 4's "calls a tag
// helper"; the budget below also follows re-exports).
function tagHelperOf(mod, call) {
  const imp = importedCallee(mod, call);
  if (!imp || !TAG_HELPERS.has(imp.imported)) return null;
  const target = resolveSpecifier(mod.rel, imp.source);
  return target !== null && isTagsModule(target) ? imp.imported : null;
}

// ---------------------------------------------------------------------------------------------
// Rule 4's per-entry tag budget (#138). The bound of a function is the most distinct tags running
// it adds to the entry it runs in: each tag helper call at its largest (TAG_HELPERS), each plain
// function it calls (walked in place), and the bound of each cached function it calls, whose tags
// Next.js passes up to the caller's entry. magento:all is counted once. A call that can run an
// unknown number of times (in a loop or a callback), a helper or function passed as a value, and
// recursion have no bound and are reported.

function isTagsModule(rel) {
  return stripExt(rel) === "lib/cache/tags";
}

const declarationCache = new Map();
function declarations(mod) {
  if (!declarationCache.has(mod)) {
    declarationCache.set(mod, {
      ...topLevelDeclarations(mod.program),
      exported: exportedFunctions(mod.program),
      cached: directivesOf(mod.program.body).some((d) => d.directive.startsWith("use cache")),
    });
  }
  return declarationCache.get(mod);
}

function hasCacheDirective(fn) {
  if (fn.body?.type !== "BlockStatement") return false;
  return directivesOf(fn.body.body).some((d) => d.directive.startsWith("use cache"));
}

// What an import names: { helper } for a tag helper, { mod, fn, cached } for a function in a
// source file of the app (following re-exports, `export *` and default exports), else null.
function resolveImport(mod, imp, seen = new Set()) {
  const base = resolveSpecifier(mod.rel, imp.source);
  if (base === null) return null;
  if (isTagsModule(base)) return TAG_HELPERS.has(imp.imported) ? { helper: imp.imported } : null;
  if (imp.imported === "*") return null;
  const rel = resolveSourceFile(mod.rel, imp.source);
  return rel === null ? null : resolveExport(rel, imp.imported, seen);
}

function resolveExport(rel, name, seen) {
  const key = `${rel}#${name}`;
  if (seen.has(key)) return null;
  seen.add(key);
  if (isTagsModule(rel)) return TAG_HELPERS.has(name) ? { helper: name } : null;
  const mod = loadModule(rel);
  const decl = declarations(mod);
  const own = decl.exported.find((e) => e.name === name);
  if (own) return { mod, fn: own.fn, cached: hasCacheDirective(own.fn) || decl.cached };
  for (const s of mod.program.body) {
    if (s.type === "ExportNamedDeclaration") {
      for (const spec of s.specifiers ?? []) {
        if (propName(spec.exported, false) !== name) continue;
        const local = propName(spec.local, false);
        if (s.source) {
          const target = resolveSourceFile(rel, s.source.value);
          return target === null ? null : resolveExport(target, local, seen);
        }
        const imp = mod.imports.get(local);
        return imp ? resolveImport(mod, imp, seen) : null;
      }
    } else if (s.type === "ExportDefaultDeclaration" && name === "default") {
      const d = unwrap(s.declaration);
      const imp = d?.type === "Identifier" ? mod.imports.get(d.name) : null;
      return imp ? resolveImport(mod, imp, seen) : null;
    } else if (s.type === "ExportAllDeclaration" && !s.exported && name !== "default") {
      const target = resolveSourceFile(rel, s.source.value);
      const found = target === null ? null : resolveExport(target, name, seen);
      if (found) return found;
    }
  }
  return null;
}

// Functions declared inside a function body (`function f() {}`, `const f = () => {}`), by name.
function localFunctions(fn) {
  const out = new Map();
  walk(fn.body, (node) => {
    if (node.type === "FunctionDeclaration" && node.id) out.set(node.id.name, node);
    if (node.type === "VariableDeclarator" && node.id.type === "Identifier") {
      const init = unwrap(node.init);
      if (init && FUNCTION_TYPES.has(init.type)) out.set(node.id.name, init);
    }
  });
  return out;
}

// What an expression names: a tag helper or a function, with a display name, or null.
function targetOf(mod, expr, locals) {
  const node = unwrap(expr);
  if (node?.type === "Identifier") {
    if (locals.has(node.name)) {
      const fn = locals.get(node.name);
      return { mod, fn, cached: hasCacheDirective(fn), local: true, name: node.name };
    }
    const imp = mod.imports.get(node.name);
    if (imp) {
      const target = resolveImport(mod, imp);
      return target && { ...target, name: node.name };
    }
    const decl = declarations(mod);
    const fn = decl.fns.get(node.name);
    if (!fn) return null;
    const exported = decl.exported.some((e) => e.fn === fn);
    return { mod, fn, cached: hasCacheDirective(fn) || (exported && decl.cached), name: node.name };
  }
  if (node?.type === "MemberExpression") {
    const obj = unwrap(node.object);
    const imp = obj?.type === "Identifier" ? mod.imports.get(obj.name) : null;
    const member = memberName(node);
    if (imp?.imported === "*" && member) {
      const target = resolveImport(mod, { source: imp.source, imported: member });
      return target && { ...target, name: `${obj.name}.${member}` };
    }
  }
  return null;
}

// True when a node can run more than once per run of the function: in a loop's body, test or
// update (not a for's init or a for-of's iterable), or in a nested function that is not a declared
// local one (a callback, a method, an inline function).
function isRepeated(node, parents) {
  for (let i = 0; i < parents.length; i++) {
    const p = parents[i];
    const child = parents[i + 1] ?? node;
    if (FUNCTION_TYPES.has(p.type)) return true;
    if (p.type === "ForStatement" && (child === p.body || child === p.test || child === p.update))
      return true;
    if ((p.type === "ForInStatement" || p.type === "ForOfStatement") && child === p.body)
      return true;
    if (
      (p.type === "WhileStatement" || p.type === "DoWhileStatement") &&
      (child === p.body || child === p.test)
    )
      return true;
  }
  return false;
}

function isDeclarationId(node, parent) {
  if (!parent) return false;
  if (parent.type === "VariableDeclarator" && parent.id === node) return true;
  if (FUNCTION_TYPES.has(parent.type) && (parent.id === node || parent.params.includes(node)))
    return true;
  return false;
}

const UNBOUNDED_CALL =
  "is called in a loop or a callback, so the tags on the entry that runs it have no bound; tag a list with one tagProducts(products, skus) call and do not call a cached function per item (#138)";
const UNBOUNDED_VALUE =
  "is passed as a value, so the tags it adds to an entry cannot be counted; call it directly (#138)";

const boundCache = new Map();
let cycleHits = 0;

// { tags, all, parts, issues } for one function. `tags` excludes magento:all, which `all` says is
// present. `issues` are the unbounded calls in it and in the plain functions it runs.
function functionBound(mod, fn, name, outerLocals, active) {
  if (boundCache.has(fn)) return boundCache.get(fn);
  if (active.has(fn)) {
    active.get(fn).recursive = true;
    cycleHits++;
    return { tags: 0, all: false, parts: [], issues: [] };
  }
  const state = { recursive: false };
  active.set(fn, state);
  const hitsBefore = cycleHits;
  const locals = new Map([...outerLocals, ...localFunctions(fn)]);
  const localNodes = new Set(locals.values());
  const bound = { tags: 0, all: false, parts: [], issues: [] };

  const count = (target, node, repeated, asValue) => {
    let tags;
    let all;
    if (target.helper) {
      tags = TAG_HELPERS.get(target.helper) - 1;
      all = true;
    } else {
      const scope = target.local ? locals : new Map();
      const inner = functionBound(target.mod, target.fn, target.name, scope, active);
      tags = inner.tags;
      all = inner.all;
      // A cached function's own issues are reported when it is checked as an entry.
      if (!target.cached) bound.issues.push(...inner.issues);
    }
    if (tags === 0 && !all) return;
    if (repeated) {
      const what = target.helper ?? `"${target.name}"`;
      bound.issues.push({
        mod,
        node,
        message: `${what} ${asValue ? UNBOUNDED_VALUE : UNBOUNDED_CALL}`,
      });
    }
    bound.tags += tags;
    bound.all ||= all;
    bound.parts.push(`${target.helper ?? `"${target.name}"`} ${tags + (all ? 1 : 0)}`);
  };

  walk(fn.body, (node, parents) => {
    // A declared local function counts where it is called.
    if (parents.length > 0 && FUNCTION_TYPES.has(node.type) && localNodes.has(node)) return false;
    if (node.type === "CallExpression") {
      const target = targetOf(mod, node.callee, locals);
      if (target) count(target, node, isRepeated(node, parents), false);
      return;
    }
    if (node.type !== "Identifier" && node.type !== "MemberExpression") return;
    const parent = parents[parents.length - 1];
    if (node.type === "Identifier" && (!isReference(node, parent) || isDeclarationId(node, parent)))
      return;
    const { subject, user } = climbWrappers(node, parents);
    if (user?.type === "CallExpression" && user.callee === subject) return;
    const target = targetOf(mod, node, locals);
    if (target) count(target, node, true, true);
  });

  active.delete(fn);
  if (state.recursive && (bound.tags > 0 || bound.all)) {
    bound.issues.push({
      mod,
      node: fn,
      message: `"${name}" calls itself, directly or through other functions, so the tags on its entry have no bound (#138)`,
    });
  }
  if (cycleHits === hitsBefore) boundCache.set(fn, bound);
  return bound;
}

const budgetReports = new Set();
function checkTagBudget(mod, fn, label) {
  const bound = functionBound(mod, fn, label.replaceAll('"', ""), new Map(), new Map());
  for (const issue of bound.issues) {
    const key = `${issue.mod.rel}:${lineOf(issue.mod, issue.node)}:${issue.message}`;
    if (budgetReports.has(key)) continue;
    budgetReports.add(key);
    report(4, issue.mod, issue.node, issue.message);
  }
  const total = bound.tags + (bound.all ? 1 : 0);
  if (total > MAX_TAGS_PER_ENTRY)
    report(
      4,
      mod,
      fn,
      `${label} can put up to ${total} tags on its entry, above the ${MAX_TAGS_PER_ENTRY} allowed (${bound.parts.join(", ")}); pass every product and SKU to one tagProducts(products, skus) call (#138)`,
    );
}

const checkedFunctions = new Set();

function checkCachedFunction(mod, fn, label) {
  if (checkedFunctions.has(fn)) return;
  checkedFunctions.add(fn);
  let profileOk = false;
  let tagOk = false;
  walkOwnBody(fn, (node) => {
    if (node.type !== "CallExpression") return;
    const imp = importedCallee(mod, node);
    if (!imp) return;
    if (imp.source === "next/cache" && imp.imported === "cacheLife") {
      const arg = unwrap(node.arguments[0]);
      if (arg?.type === "Literal" && CACHE_PROFILES.has(arg.value)) profileOk = true;
      else
        report(
          4,
          mod,
          node,
          `cacheLife in ${label} must name one of the profiles ${[...CACHE_PROFILES].join(", ")}`,
        );
    }
    if (tagHelperOf(mod, node)) tagOk = true;
  });
  if (!profileOk)
    report(
      4,
      mod,
      fn,
      `${label} has a 'use cache' directive but does not call cacheLife(<profile>) from next/cache`,
    );
  if (!tagOk)
    report(
      4,
      mod,
      fn,
      `${label} has a 'use cache' directive but calls no tag helper from lib/cache/tags.ts`,
    );
  checkTagBudget(mod, fn, label);
}

// Rule 4: 'use cache' directives.
function checkCacheDirectives(mod) {
  const check = (directive, fn, label) => {
    if (!directive.directive.startsWith("use cache")) return;
    if (directive.directive !== "use cache: remote") {
      report(4, mod, directive, `'${directive.directive}' must be 'use cache: remote'`);
    }
    if (!isDomainServer(mod.rel)) {
      report(
        4,
        mod,
        directive,
        "a 'use cache' directive may appear only in a lib/<domain>/server.ts",
      );
    }
    if (fn) checkCachedFunction(mod, fn, label);
  };
  for (const d of directivesOf(mod.program.body)) {
    if (!d.directive.startsWith("use cache")) continue;
    check(d, null, "the module");
    for (const { name, fn } of exportedFunctions(mod.program))
      checkCachedFunction(mod, fn, `"${name}"`);
  }
  walk(mod.program, (node) => {
    if (FUNCTION_TYPES.has(node.type) && node.body?.type === "BlockStatement") {
      const name = node.id?.name ?? "a function";
      for (const d of directivesOf(node.body.body)) check(d, node, `"${name}"`);
    }
  });
}

// Rule 7: no loading.tsx.
function checkLoadingFiles(files) {
  for (const f of files) {
    if (/(^|\/)loading\.(tsx|ts|jsx|js)$/.test(f)) {
      violations.push({ rule: 7, file: f, line: 1, message: "loading.tsx files are not allowed" });
    }
  }
}

// Rule 8: the root layout exports ensureStatic = "prefetch".
function checkEnsureStatic(files) {
  const layout = files.find((f) => /^app\/\[store\]\/layout\.(tsx|ts|jsx|js)$/.test(f));
  if (!layout) {
    if (!PARTIAL)
      violations.push({
        rule: 8,
        file: "app/[store]/layout.tsx",
        line: 1,
        message: "the root layout is missing",
      });
    return;
  }
  const mod = loadModule(layout);
  const { consts } = topLevelDeclarations(mod.program);
  const isPrefetch = (init) => {
    const v = unwrap(init);
    return v?.type === "Literal" && v.value === "prefetch";
  };
  let ok = false;
  for (const s of mod.program.body) {
    if (s.type !== "ExportNamedDeclaration") continue;
    if (s.declaration?.type === "VariableDeclaration" && s.declaration.kind === "const") {
      for (const d of s.declaration.declarations) {
        if (d.id.type === "Identifier" && d.id.name === "ensureStatic" && isPrefetch(d.init))
          ok = true;
      }
    }
    if (!s.declaration && !s.source) {
      for (const spec of s.specifiers) {
        if (
          propName(spec.exported, false) === "ensureStatic" &&
          isPrefetch(consts.get(propName(spec.local, false)))
        )
          ok = true;
      }
    }
  }
  if (!ok) report(8, mod, null, 'the root layout must export const ensureStatic = "prefetch"');
}

// Rule 9: dangerouslySetInnerHTML only in the sanitiser renderer and JSON-LD.
function checkDangerousHtml(mod) {
  if (DANGEROUS_HTML_ALLOWED.has(mod.rel)) return;
  walk(mod.program, (node) => {
    const hit =
      (node.type === "JSXAttribute" &&
        node.name.type === "JSXIdentifier" &&
        node.name.name === "dangerouslySetInnerHTML") ||
      (node.type === "Property" &&
        propName(node.key, node.computed) === "dangerouslySetInnerHTML") ||
      (node.type === "MemberExpression" && memberName(node) === "dangerouslySetInnerHTML");
    if (hit) {
      report(
        9,
        mod,
        node,
        "dangerouslySetInnerHTML is used only in lib/html/sanitized-html.tsx and components/seo/json-ld.tsx",
      );
    }
  });
}

// Rule 10: operations.ts starts with import "server-only".
function checkServerOnly(mod) {
  if (!isOperations(mod.rel)) return;
  const first = mod.program.body[0];
  const ok =
    first?.type === "ImportDeclaration" &&
    first.source.value === "server-only" &&
    first.specifiers.length === 0;
  if (!ok) report(10, mod, first ?? null, 'an operations.ts must start with import "server-only"');
}

// A global object: `globalThis`, `global`, `window`, `self`, or one reached through another
// (`globalThis.globalThis`, `window.self`).
function isGlobalObject(node) {
  const obj = unwrap(node);
  if (obj?.type === "Identifier") return GLOBAL_OWNERS.has(obj.name);
  return (
    obj?.type === "MemberExpression" &&
    GLOBAL_OWNERS.has(memberName(obj)) &&
    isGlobalObject(obj.object)
  );
}

// `process`, or `process` read from a global object (`globalThis.process`, `window.process`).
function isProcessObject(node) {
  const obj = unwrap(node);
  if (obj?.type === "Identifier" && obj.name === "process") return true;
  return (
    obj?.type === "MemberExpression" && memberName(obj) === "process" && isGlobalObject(obj.object)
  );
}

const GLOBAL_OWNERS = new Set(["globalThis", "global", "window", "self"]);

const GLOBAL_OBJECTS = new Set(["globalThis", "global"]);
const SPECIFIER_TYPES = new Set([
  "ImportSpecifier",
  "ImportDefaultSpecifier",
  "ImportNamespaceSpecifier",
  "ExportSpecifier",
]);
const PROCESS_MODULES = new Set(["process", "node:process"]);

// `process.env`, or `<anything>.process.env` (as before #97: a member named process is not trusted).
function isProcessEnv(node) {
  if (node.type !== "MemberExpression" || memberName(node) !== "env") return false;
  const obj = unwrap(node.object);
  return (
    isProcessObject(obj) || (obj?.type === "MemberExpression" && memberName(obj) === "process")
  );
}

// True when `name` is declared in a scope that encloses the node whose ancestors are `parents`
// (a parameter, a function or class name, or a declaration in an enclosing block), so an
// identifier with that name there is a local binding, not the global.
function isLocallyBound(name, parents) {
  const declares = (statements) =>
    statements.some((st) => {
      const decl = st.type === "ExportNamedDeclaration" ? st.declaration : st;
      // `declare const process: any` is ambient: the name still refers to the global.
      if (!decl || decl.declare) return false;
      if (decl.type === "VariableDeclaration")
        return decl.declarations.some((d) => paramBindings(d.id).includes(name));
      if (decl.type === "FunctionDeclaration" || decl.type === "ClassDeclaration")
        return decl.id?.name === name;
      if (decl.type === "ImportDeclaration")
        return decl.specifiers.some((sp) => sp.local.name === name);
      return false;
    });
  for (const a of parents) {
    if (FUNCTION_TYPES.has(a.type)) {
      if (a.id?.name === name) return true;
      if (a.params.some((p) => paramBindings(p).includes(name))) return true;
    }
    if (a.type === "CatchClause" && a.param && paramBindings(a.param).includes(name)) return true;
    if (
      (a.type === "Program" || a.type === "BlockStatement" || a.type === "StaticBlock") &&
      declares(a.body)
    )
      return true;
    if (
      (a.type === "ForStatement" || a.type === "ForInStatement" || a.type === "ForOfStatement") &&
      a.init?.type === "VariableDeclaration" &&
      declares([a.init])
    )
      return true;
    if (
      (a.type === "ForInStatement" || a.type === "ForOfStatement") &&
      a.left?.type === "VariableDeclaration" &&
      declares([a.left])
    )
      return true;
  }
  return false;
}

// Rule 11: process.env only in lib/config/env.ts, and every variable it reads is in .env.example.
// The global `process`, and `globalThis` / `global`, are used only as `<object>.<name>`: aliasing
// or destructuring them (`const p = process`, `const { process: p } = globalThis`,
// `({ env } = process)`) would hide reads of process.env, and so would loading the `process`
// module (import, re-export or dynamic import). `typeof process` is allowed.
function checkProcessEnv(mod) {
  const inEnvFile = mod.rel === "lib/config/env.ts";
  for (const { node, spec, typeOnly } of moduleSources(mod)) {
    if (PROCESS_MODULES.has(spec) && !typeOnly) {
      report(11, mod, node, `the "${spec}" module is not loaded; use the global process`);
    }
  }
  walk(mod.program, (node, parents) => {
    const parent = parents.at(-1);
    const root = unwrap(node.object);
    const localProcess =
      root?.type === "Identifier" && root.name === "process" && isLocallyBound("process", parents);
    if (!inEnvFile && isProcessEnv(node) && !localProcess) {
      report(11, mod, node, "process.env is read only in lib/config/env.ts");
    }
    if (node.type !== "Identifier" || !isReference(node, parent)) return;
    const isProcess = node.name === "process";
    if (!isProcess && !GLOBAL_OWNERS.has(node.name)) return;
    if (SPECIFIER_TYPES.has(parent?.type)) return;
    if (parent?.type === "UnaryExpression" && parent.operator === "typeof") return;
    if (isLocallyBound(node.name, parents)) return;
    // `globalThis.process` counts as `process`: check how that member expression is used.
    let { subject, user, index } = climbWrappers(node, parents);
    if (!isProcess) {
      // `window` and `self` are ordinary in browser code: only their `.process` is checked.
      const owned = memberName(user);
      if (
        !GLOBAL_OBJECTS.has(node.name) &&
        (user?.type !== "MemberExpression" ||
          user.object !== subject ||
          (owned !== "process" && !GLOBAL_OWNERS.has(owned)))
      )
        return;
      // Platform request contexts live under registered symbols (lib/platform/).
      if (user?.type === "MemberExpression" && user.object === subject && isSymbolForMember(user)) {
        return;
      }
      if (
        user?.type !== "MemberExpression" ||
        user.object !== subject ||
        memberName(user) === null
      ) {
        report(
          11,
          mod,
          node,
          `${node.name} is used only as ${node.name}.<name>; aliasing or destructuring it can hide process.env`,
        );
        return;
      }
      while (GLOBAL_OWNERS.has(memberName(user)) && user.object === subject) {
        ({ subject, user, index } = climbWrappers(user, parents, index - 1));
        if (
          user?.type !== "MemberExpression" ||
          user.object !== subject ||
          memberName(user) === null
        ) {
          report(
            11,
            mod,
            subject,
            `${node.name} is used only as ${node.name}.<name>; aliasing or destructuring it can hide process.env`,
          );
          return;
        }
      }
      if (memberName(user) !== "process") return;
      ({ subject, user } = climbWrappers(user, parents, index - 1));
    }
    const member =
      user?.type === "MemberExpression" && user.object === subject ? memberName(user) : null;
    if (member === null) {
      report(
        11,
        mod,
        subject,
        inEnvFile
          ? "process is used only as process.env.NAME here, so every variable can be checked against .env.example"
          : "process is used only as process.<name>; aliasing or destructuring it hides reads of process.env",
      );
    }
  });
}

function checkEnvExample(files) {
  if (!files.includes("lib/config/env.ts")) return;
  const mod = loadModule("lib/config/env.ts");
  const names = new Map();
  walk(mod.program, (node, parents) => {
    if (!isProcessEnv(node)) return;
    const parent = parents.at(-1);
    if (parent?.type === "MemberExpression" && parent.object === node) {
      const name = propName(parent.property, parent.computed);
      if (name) names.set(name, parent);
      else
        report(
          11,
          mod,
          parent,
          "process.env is read with a computed key; every variable must be named",
        );
    } else if (
      parent?.type === "VariableDeclarator" &&
      parent.init === node &&
      parent.id.type === "ObjectPattern"
    ) {
      // Rule 11 says each variable is read as process.env.NAME: destructuring is reported, and
      // its named keys are still checked against .env.example.
      report(
        11,
        mod,
        parent.id,
        "process.env is destructured; read each variable as process.env.NAME",
      );
      for (const prop of parent.id.properties) {
        const name = prop.type === "Property" ? propName(prop.key, prop.computed) : null;
        if (name) names.set(name, prop);
      }
    } else {
      report(11, mod, node, "process.env is used whole; read each variable by name");
    }
  });
  const examplePath = path.join(ROOT, ".env.example");
  const documented = new Set();
  if (existsSync(examplePath)) {
    for (const line of readFileSync(examplePath, "utf8").split("\n")) {
      const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
      if (m) documented.add(m[1]);
    }
  }
  for (const [name, node] of names) {
    if (!documented.has(name))
      report(11, mod, node, `${name} is read in env.ts but has no row in .env.example`);
  }
}

function magentoTarget(bare) {
  if (bare === "lib/magento" || bare.startsWith("lib/magento/")) return "lib/magento/";
  if (path.posix.basename(bare) === "operations") return "an operations.ts";
  return null;
}

// Rule 12: browser code may not import lib/magento/ or an operations.ts, directly or through
// other modules. The walk stops at 'use server' modules (the client gets references to their
// actions, not their code) and skips type-only imports, which are erased.
function checkBrowserImports(mod) {
  if (!isBrowserFile(mod.rel) && !hasFileDirective(mod, "use client")) return;
  // One walk per client file: a module already explored from an earlier import is not repeated.
  const seen = new Set([mod.rel]);
  for (const { node, spec, typeOnly } of moduleSources(mod)) {
    const target = resolveSpecifier(mod.rel, spec);
    if (target === null) continue;
    const hit = magentoTarget(stripExt(target));
    if (hit) {
      report(12, mod, node, `browser code may not import ${hit} ("${spec}")`);
      continue;
    }
    if (typeOnly) continue;
    const first = resolveSourceFile(mod.rel, spec);
    const chain = first ? reachesMagento(first, seen) : null;
    if (chain) {
      report(
        12,
        mod,
        node,
        `browser code reaches ${chain.hit} through "${spec}" (${[mod.rel, ...chain.path].join(" -> ")})`,
      );
    }
  }
}

// Depth-first from `rel`: { hit, path } for the first import chain that reaches lib/magento/ or an
// operations.ts, or null.
function reachesMagento(rel, seen) {
  if (seen.has(rel)) return null;
  seen.add(rel);
  const mod = loadModule(rel);
  if (hasFileDirective(mod, "use server")) return null;
  for (const { spec, typeOnly } of moduleSources(mod)) {
    if (typeOnly) continue;
    const target = resolveSpecifier(rel, spec);
    if (target === null) continue;
    const hit = magentoTarget(stripExt(target));
    if (hit) return { hit, path: [rel, stripExt(target)] };
    const next = resolveSourceFile(rel, spec);
    const chain = next ? reachesMagento(next, seen) : null;
    if (chain) return { hit: chain.hit, path: [rel, ...chain.path] };
  }
  return null;
}

function zodLocals(mod) {
  const out = new Set();
  for (const [local, imp] of mod.imports) if (ZOD_MODULES.has(imp.source)) out.add(local);
  return out;
}

// Zod constructors and modifiers that accept input without checking its shape.
const NOT_STRICT = new Set([
  "any",
  "unknown",
  "custom",
  "looseObject",
  "passthrough",
  "loose",
  "catchall",
  "nonstrict",
  "strip",
  "json",
  "looseRecord",
]);

// What `expr` is as a schema: null when it is not a zod schema at all (JSON.parse, Date.parse),
// { strict } when it is, and { strict: false, unresolved } when it names something that cannot be
// followed (fails closed). Strict means: every z.object(...) is followed by .strict(), and nothing
// in it is any(), unknown(), custom(), a loose object, passthrough or catchall (#88, item 6). A
// schema built from another schema (`Base.extend(...)`) is strict only when that one is.
function schemaOfExpr(mod, expr, seen, scope) {
  expr = unwrap(expr);
  if (!expr) return null;
  const zod = zodLocals(mod);
  // Climb `a.b(...).c(...)` to its root; `ns.Schema` through a namespace import is a root too.
  let base = expr;
  let root = null;
  let rootMember = null;
  while (base && (base.type === "CallExpression" || base.type === "MemberExpression")) {
    if (base.type === "MemberExpression") {
      const obj = unwrap(base.object);
      const imp = obj?.type === "Identifier" ? mod.imports.get(obj.name) : null;
      if (imp?.imported === "*" && !zod.has(obj.name)) {
        const member = memberName(base);
        rootMember = base;
        root = member
          ? schemaOfImport(mod, imp.source, member, seen)
          : { strict: false, unresolved: `${obj.name}[…]` };
        break;
      }
    }
    base = unwrap(base.type === "CallExpression" ? base.callee : base.object);
  }
  if (!root) {
    if (base?.type !== "Identifier") {
      // `flag ? z.any() : X`, `a ?? z.any()`: a value made of zod calls that cannot be followed.
      return containsZodCall(mod, expr)
        ? { strict: false, unresolved: mod.text.slice(expr.start, expr.end).slice(0, 40) }
        : null;
    }
    if (base === expr) return zod.has(base.name) ? null : schemaOf(mod, base.name, seen, scope);
    if (!zod.has(base.name)) root = schemaOf(mod, base.name, seen, scope);
    else root = { strict: true };
  }
  if (!root || root.unresolved) return root;
  let strict = root.strict;
  walk(expr, (node, parents) => {
    // A schema named inside this one (`z.strictObject({ meta: Meta })`, `z.array(Item)`,
    // `z.lazy(() => Item)`, `Strict.merge(Loose)`): strict only if that one is (#97 review).
    const parent = parents.at(-1);
    const nested =
      node.type === "Identifier" &&
      node !== base &&
      isReference(node, parent) &&
      !zod.has(node.name) &&
      // A parameter of a callback around it (`.refine((v) => ...)`) is not a schema.
      !parents.some(
        (a) =>
          FUNCTION_TYPES.has(a.type) && a.params.some((q) => paramBindings(q).includes(node.name)),
      ) &&
      !(
        parent?.type === "MemberExpression" &&
        parent.object === node &&
        mod.imports.get(node.name)?.imported === "*"
      );
    if (nested) {
      // A block-level value used inside an inline schema (`const max = 10` in a try block, a
      // parameter): it shadows any schema of that name only if one of its values is a schema.
      // It can be judged only when every declaration of it has a plain value (#97 review): a
      // parameter, a destructuring, a function or catch binding or a bare `let` stays unresolved.
      const shadowed = scope?.ambiguous.has(node.name);
      const blockValues =
        shadowed && !scope.opaque.has(node.name) ? scope.inits.get(node.name) : null;
      const inner = !shadowed
        ? schemaOf(mod, node.name, new Set(seen), scope)
        : blockValues &&
            blockValues.every((v) => schemaOfExpr(mod, v, new Set(seen), null) === null)
          ? // The block value may not even be in scope here: the module's binding still counts.
            schemaOf(mod, node.name, new Set(seen), null)
          : { strict: false, unresolved: node.name };
      if (inner && (inner.unresolved || !inner.strict)) strict = false;
    }
    if (node.type === "MemberExpression" && node !== expr && node !== rootMember) {
      const obj = unwrap(node.object);
      const imp = obj?.type === "Identifier" ? mod.imports.get(obj.name) : null;
      const member = memberName(node);
      if (imp?.imported === "*" && !zod.has(obj.name) && member) {
        const inner = schemaOfImport(mod, imp.source, member, new Set(seen));
        if (inner && (inner.unresolved || !inner.strict)) strict = false;
      }
    }
    if (node.type !== "CallExpression") return;
    const callee = unwrap(node.callee);
    // `z.object(...)`, or `object(...)` through `import { object } from "zod"`.
    const method =
      callee?.type === "Identifier" && zod.has(callee.name)
        ? mod.imports.get(callee.name).imported
        : callee?.type === "Identifier"
          ? (zodAlias(mod, callee.name) ?? memberName(callee))
          : memberName(callee);
    if (method === "object") {
      const grand = parents.at(-2);
      const chained =
        parent?.type === "MemberExpression" &&
        parent.object === node &&
        memberName(parent) === "strict" &&
        grand?.type === "CallExpression";
      if (!chained) strict = false;
    }
    if (NOT_STRICT.has(method)) strict = false;
  });
  return { strict };
}

// True when `expr` contains a call whose callee is rooted in zod (`z.any()`, `object(...)`).
function containsZodCall(mod, expr) {
  const zod = zodLocals(mod);
  let found = false;
  walk(expr, (node) => {
    if (node.type !== "CallExpression") return;
    let root = unwrap(node.callee);
    while (root?.type === "MemberExpression" || root?.type === "CallExpression")
      root = unwrap(root.type === "MemberExpression" ? root.object : root.callee);
    if (root?.type === "Identifier" && (zod.has(root.name) || zodAlias(mod, root.name)))
      found = true;
  });
  return found;
}

// The zod member a top-level alias stands for: `const { any } = z` or `const anyFn = z.any`.
function zodAlias(mod, name) {
  const zod = zodLocals(mod);
  for (const st of mod.program.body) {
    const decl = st.type === "ExportNamedDeclaration" ? st.declaration : st;
    if (decl?.type !== "VariableDeclaration") continue;
    for (const d of decl.declarations) {
      const init = unwrap(d.init);
      if (d.id.type === "Identifier" && d.id.name === name && init?.type === "MemberExpression") {
        const obj = unwrap(init.object);
        if (obj?.type === "Identifier" && zod.has(obj.name)) return memberName(init);
      }
      if (d.id.type === "ObjectPattern" && init?.type === "Identifier" && zod.has(init.name)) {
        for (const p of d.id.properties) {
          if (p.type === "Property" && paramBindings(p.value).includes(name))
            return propName(p.key, p.computed);
        }
      }
    }
  }
  return null;
}

// The schema named `local`, from the action's scope, then this module's top level, then its import.
// A name declared anywhere else in the action (a nested block or function, a let, a parameter)
// may shadow either, so it is unresolved and fails closed (#88, item 9).
function schemaOf(mod, local, seen = new Set(), scope = null) {
  if (scope?.ambiguous.has(local)) return { strict: false, unresolved: local };
  // Already on this resolution path: a repeat (`Address.extend({ billing: Address })`) or a
  // cycle (`z.lazy(() => Category)`). The rest of the path is checked anyway (#97 review).
  const key = `${mod.rel}#${scope?.consts.has(local) ? "action:" : ""}${local}`;
  if (seen.has(key)) return { strict: true };
  seen.add(key);
  if (scope?.consts.has(local)) return schemaOfExpr(mod, scope.consts.get(local), seen, scope);
  const { consts } = topLevelDeclarations(mod.program);
  if (consts.has(local)) return schemaOfExpr(mod, consts.get(local), seen, null);
  const imp = mod.imports.get(local);
  if (!imp) return null;
  if (imp.imported === "*") return { strict: false, unresolved: local };
  return schemaOfImport(mod, imp.source, imp.imported, seen);
}

// The schema exported as `name` ("default" for a default export) by the module `source` imported
// from `mod`: a top-level const, `export { x as name }`, `export default x`, or a re-export.
// Returns null when the export exists but is not a schema (a limit, a helper function, an enum),
// or comes from a package; unresolved when it cannot be found.
function schemaOfImport(mod, source, name, seen, chain = new Set()) {
  if (resolveSpecifier(mod.rel, source) === null) return null;
  const file = resolveSourceFile(mod.rel, source);
  // An existing file that is not a source (`messages/en.json`) holds data, not a schema.
  if (!file && resolveFile(mod.rel, source)) return null;
  if (!file) return { strict: false, unresolved: `${name} from "${source}"` };
  // Circular re-exports (`export * from "./b"` in a, and back) end here instead of overflowing.
  const exportKey = `${file}#export:${name}`;
  if (chain.has(exportKey)) return { strict: false, unresolved: `${name} from "${source}"` };
  // Seen earlier on this path through another schema: a repeat, strict so far.
  if (seen.has(exportKey)) return { strict: true };
  seen.add(exportKey);
  const next = new Set([...chain, exportKey]);
  const other = loadModule(file);
  const { consts } = topLevelDeclarations(other.program);
  for (const s of other.program.body) {
    if (name === "default" && s.type === "ExportDefaultDeclaration") {
      return schemaOfExpr(other, s.declaration, seen, null);
    }
    if (s.type === "ExportNamedDeclaration" && !s.declaration) {
      for (const spec of s.specifiers) {
        if (propName(spec.exported, false) !== name) continue;
        const local = propName(spec.local, false);
        if (s.source) return schemaOfImport(other, s.source.value, local, seen, next);
        if (consts.has(local)) return schemaOfExpr(other, consts.get(local), seen, null);
        if (declaresNonConst(other.program, local)) return null;
        // `import { Inner } from "./x"; export { Inner as Base };`
        const imp = other.imports.get(local);
        if (imp && imp.imported !== "*")
          return schemaOfImport(other, imp.source, imp.imported, seen, next);
      }
    }
  }
  if (name !== "default" && consts.has(name)) {
    return schemaOfExpr(other, consts.get(name), seen, null);
  }
  if (name !== "default" && declaresNonConst(other.program, name)) return null;
  for (const s of other.program.body) {
    if (s.type === "ExportAllDeclaration" && !s.exported && s.source) {
      // Each attempt explores on its own copy: a failed branch must not mark keys as "seen".
      const found = schemaOfImport(other, s.source.value, name, new Set(seen), next);
      if (found && !found.unresolved) return found;
    }
  }
  return { strict: false, unresolved: `${name} from "${source}"` };
}

// True when the module declares `name` as a function, class or enum (never a schema).
function declaresNonConst(program, name) {
  return program.body.some((st) => {
    const d = st.type === "ExportNamedDeclaration" ? st.declaration : st;
    return (
      (d?.type === "FunctionDeclaration" ||
        d?.type === "ClassDeclaration" ||
        d?.type === "TSEnumDeclaration") &&
      d.id?.name === name
    );
  });
}

// The names an action's body declares: `consts` for a `const x = ...` that is a statement of the
// body itself (in scope for the whole body); `ambiguous` for every other declaration anywhere
// inside it, nested blocks and functions included, and for the action's own parameters.
function actionScope(fn) {
  const consts = new Map();
  const ambiguous = new Set(fn.params.flatMap(paramBindings));
  // name -> initialisers of its declarations that are not top-level consts (for nested lookups).
  const inits = new Map();
  // Names with at least one declaration that has no plain value to judge.
  const opaque = new Set(ambiguous);
  const topLevel = new Set();
  // An expression-bodied arrow has no top-level consts, but its callbacks still bind names.
  for (const st of fn.body?.type === "BlockStatement" ? fn.body.body : []) {
    if (st.type !== "VariableDeclaration" || st.kind !== "const") continue;
    for (const d of st.declarations) {
      if (d.id.type !== "Identifier") continue;
      consts.set(d.id.name, d.init);
      topLevel.add(d);
    }
  }
  walk(fn.body, (node) => {
    if (node.type === "VariableDeclarator" && !topLevel.has(node)) {
      for (const n of paramBindings(node.id)) {
        ambiguous.add(n);
        if (node.id.type === "Identifier" && node.init) {
          if (!inits.has(n)) inits.set(n, []);
          inits.get(n).push(node.init);
        } else opaque.add(n);
      }
    }
    const bind = (n) => {
      ambiguous.add(n);
      opaque.add(n);
    };
    if (FUNCTION_TYPES.has(node.type)) {
      if (node.id) bind(node.id.name);
      for (const p of node.params) for (const n of paramBindings(p)) bind(n);
    }
    if (node.type === "ClassDeclaration" && node.id) bind(node.id.name);
    if (node.type === "CatchClause" && node.param) {
      for (const n of paramBindings(node.param)) bind(n);
    }
  });
  for (const n of ambiguous) consts.delete(n);
  return { consts, ambiguous, inits, opaque };
}

// Calls a parameter may pass through on its way into a parse: they build the parsed object from
// the input and do nothing else (`Object.fromEntries(formData)`, `JSON.parse(raw)`).
const PURE_CALLS = new Set([
  "Object.fromEntries",
  "JSON.parse",
  "String",
  "Number",
  "Boolean",
  "Array.from",
]);

// `chain` runs from a parse argument down to a parameter. Returns a description of the first step
// that is more than building an object from the input (a call such as `fetchCart(input)`, an
// await), or null when the parameter reaches the parse untouched (#97 review).
function impureStep(chain) {
  for (let i = 0; i < chain.length - 1; i++) {
    const a = chain[i];
    const c = chain[i + 1];
    if (
      a.type === "ObjectExpression" ||
      a.type === "ArrayExpression" ||
      a.type === "SpreadElement" ||
      a.type === "ParenthesizedExpression" ||
      a.type === "LogicalExpression" ||
      a.type === "ConditionalExpression" ||
      a.type === "TemplateLiteral" ||
      TS_EXPRESSION_WRAPPERS.has(a.type) ||
      (a.type === "Property" && a.value === c)
    )
      continue;
    // `formData.get("sku")`, `input.items`: reading from the parameter itself.
    if (a.type === "MemberExpression" && a.object === c) continue;
    if (a.type === "CallExpression") {
      if (a.callee === c) continue;
      const callee = unwrap(a.callee);
      const calleeName =
        callee?.type === "Identifier"
          ? callee.name
          : callee?.type === "MemberExpression" && unwrap(callee.object)?.type === "Identifier"
            ? `${unwrap(callee.object).name}.${memberName(callee)}`
            : null;
      if (calleeName && PURE_CALLS.has(calleeName)) continue;
      return `a call (${calleeName ?? "an expression"})`;
    }
    return a.type === "AwaitExpression" ? "await" : `an expression (${a.type})`;
  }
  return null;
}

// Rule 13 (#88, item 4): Server Actions live at file level in an action.ts, where they are checked.
function checkActionPlacement(mod) {
  const isActionFile = /(^|\/)action\.tsx?$/.test(mod.rel);
  for (const d of directivesOf(mod.program.body)) {
    if (d.directive === "use server" && !isActionFile) {
      report(13, mod, d, "'use server' appears only at the top of an action.ts");
    }
  }
  if (hasFileDirective(mod, "use server")) {
    for (const st of mod.program.body) {
      if (
        (st.type === "ExportNamedDeclaration" || st.type === "ExportAllDeclaration") &&
        st.source &&
        !isTypeOnly(st)
      ) {
        report(
          13,
          mod,
          st,
          "an action.ts defines its actions; re-exporting them from another module skips their check",
        );
      }
    }
  }
  walk(mod.program, (node) => {
    if (!FUNCTION_TYPES.has(node.type) || node.body?.type !== "BlockStatement") return;
    for (const d of directivesOf(node.body.body)) {
      if (d.directive === "use server") {
        report(
          13,
          mod,
          d,
          "inline 'use server' is not allowed; put the action at file level in an action.ts",
        );
      }
    }
  });
}

// Exports of a 'use server' file whose value is a call that wraps a function
// (`export const act = withAuth(async (input) => ...)`): the wrapped function is the action's
// body, so it is checked like one (#97 review).
function wrappedExportedFunctions(program) {
  const out = [];
  const add = (name, init) => {
    const call = unwrap(init);
    if (call?.type !== "CallExpression") return;
    for (const arg of call.arguments) {
      const fn = unwrap(arg);
      if (fn && FUNCTION_TYPES.has(fn.type)) out.push({ name, fn });
      else if (fn?.type === "CallExpression") add(name, fn);
    }
  };
  for (const s of program.body) {
    if (s.type === "ExportNamedDeclaration" && s.declaration?.type === "VariableDeclaration") {
      for (const d of s.declaration.declarations)
        if (d.id.type === "Identifier") add(d.id.name, d.init);
    }
    if (s.type === "ExportDefaultDeclaration") add("default", s.declaration);
  }
  return out;
}

// Rule 13: exported Server Actions with parameters use them only inside a strict schema's parse.
function checkServerActions(mod) {
  if (!hasFileDirective(mod, "use server")) return;
  for (const { name, fn } of [
    ...exportedFunctions(mod.program),
    ...wrappedExportedFunctions(mod.program),
  ]) {
    if (fn.params.length === 0) continue;
    const params = new Set(fn.params.flatMap(paramBindings));
    const scope = actionScope(fn);
    const parseArgs = [];
    walk(fn.body, (n) => {
      if (n.type !== "CallExpression") return;
      const callee = unwrap(n.callee);
      if (callee?.type !== "MemberExpression" || !PARSE_METHODS.has(memberName(callee))) return;
      // A named schema (`Schema.parse`) or one built inline (`z.string().parse`).
      const schema = unwrap(callee.object);
      const found = schemaOfExpr(mod, schema, new Set(), scope);
      // Not a zod schema (JSON.parse, Date.parse...): an ordinary call (#88, item 8).
      if (!found) return;
      // One report per bad parse: its arguments are not reported again as other uses.
      parseArgs.push(...n.arguments);
      const text = mod.text.slice(schema.start, schema.end).replace(/\s+/g, " ");
      const label = `"${text.length > 60 ? `${text.slice(0, 57)}...` : text}"`;
      if (found.unresolved) {
        report(
          13,
          mod,
          n,
          `"${name}" parses with ${label}, which cannot be resolved to a Zod schema (${found.unresolved}); declare it once, as a top-level const of the module or of the action, or import it by name`,
        );
      } else if (!found.strict) {
        report(
          13,
          mod,
          n,
          `"${name}" parses with ${label}, which is not a strict Zod schema (z.strictObject or z.object(...).strict())`,
        );
      }
    });
    walk(fn.body, (n, parents) => {
      if (n.type !== "Identifier" || !params.has(n.name) || !isReference(n, parents.at(-1))) return;
      const at = parseArgs.includes(n)
        ? parents.length
        : parents.findIndex((p) => parseArgs.includes(p));
      if (at !== -1) {
        const via = impureStep([...parents.slice(at), n]);
        if (!via) return;
        report(
          13,
          mod,
          n,
          `"${name}" passes its parameter "${n.name}" through ${via} before the strict Zod parse; parse it first`,
        );
        return;
      }
      report(
        13,
        mod,
        n,
        `"${name}" uses its parameter "${n.name}" outside a strict Zod schema's parse`,
      );
    });
  }
}

// Rule 14: no module-level let or var in lib/, outside the listed modules.
function checkModuleState(mod) {
  if (!mod.rel.startsWith("lib/") || MODULE_STATE_ALLOWED.some((allowed) => allowed(mod.rel)))
    return;
  for (const s of mod.program.body) {
    const decl = s.type === "ExportNamedDeclaration" ? s.declaration : s;
    if (decl?.type === "VariableDeclaration" && (decl.kind === "let" || decl.kind === "var")) {
      report(
        14,
        mod,
        decl,
        `module-level ${decl.kind} in lib/ is allowed only in the modules listed in rule 14`,
      );
    }
  }
}

function checkNoRedirect(mod, rule, why) {
  walk(mod.program, (node) => {
    if (node.type !== "CallExpression") return;
    const callee = unwrap(node.callee);
    const name = callee?.type === "Identifier" ? callee.name : memberName(callee);
    if (name === "redirect" || name === "permanentRedirect") report(rule, mod, node, why);
  });
}

// Rule 22: no raw colour values in components/ and blocks/.
const COLOUR =
  /(?<![&\w])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i;

// True for the value of an `href` JSX attribute or an `href` / `hash` property, where "#add" is a
// URL fragment, not a colour (#88, item 5).
// SVG's `<use xlinkHref="#icon">` takes a fragment too. A fragment passed through a call
// (`href={withHash("#add")}`) is still checked: name the fragment without a hex-like spelling.
const FRAGMENT_ATTRIBUTES = new Set(["href", "xlinkHref"]);

function isFragmentValue(node, parents) {
  // Climb through the expressions an href value is commonly built from:
  // `open ? "#add" : "#top"`, `cond && "#fab"`, `"#add" + suffix`, `(…)`, template literals.
  let i = parents.length - 1;
  while (
    parents[i] &&
    (parents[i].type === "TemplateLiteral" ||
      parents[i].type === "ParenthesizedExpression" ||
      parents[i].type === "ConditionalExpression" ||
      parents[i].type === "LogicalExpression" ||
      (parents[i].type === "BinaryExpression" && parents[i].operator === "+"))
  ) {
    if (parents[i].type === "ConditionalExpression" && parents[i].test === (parents[i + 1] ?? node))
      return false;
    i--;
  }
  if (parents[i]?.type === "JSXExpressionContainer") i--;
  const owner = parents[i];
  if (owner?.type === "JSXAttribute") {
    return owner.name.type === "JSXIdentifier" && FRAGMENT_ATTRIBUTES.has(owner.name.name);
  }
  if (owner?.type === "Property" && owner.value === (parents[i + 1] ?? node)) {
    return ["href", "hash"].includes(propName(owner.key, owner.computed));
  }
  return false;
}

// Rule 24 (#88, item 1): no comment that turns off the import restrictions of rules 1, 2, 3, 6
// and 12. A disable comment must name its rules, and may not name no-restricted-imports.
const DISABLE_COMMENT = /^\s*(?:oxlint|eslint)-disable(?:-next-line|-line)?(?=\s|$)([^]*)$/;

// GraphQL Codegen's client preset writes a bare `/* eslint-disable */` banner on its output, which
// lives in lib/graphql/ (spec 01, section 2) and is never edited by hand.
const GENERATED_DIRS = ["lib/graphql/"];
// The files the client preset writes; a hand-written file in that folder gets no exemption.
const GENERATED_FILES = new Set(["graphql.ts", "gql.ts", "fragment-masking.ts", "index.ts"]);

function checkDisableComments(mod) {
  const generated =
    GENERATED_DIRS.some((d) => mod.rel.startsWith(d)) &&
    GENERATED_FILES.has(path.posix.basename(mod.rel));
  for (const c of mod.comments) {
    const isBanner =
      generated &&
      c === mod.comments[0] &&
      c.type === "Block" &&
      c.value.trim() === "eslint-disable";
    const m = DISABLE_COMMENT.exec(c.value);
    if (!m) continue;
    const rules = m[1]
      .split("--")[0]
      .split(/[\s,]+/)
      .filter(Boolean);
    if (rules.length === 0) {
      if (isBanner) continue;
      report(24, mod, c, "a lint disable comment must name the rules it turns off");
    } else if (rules.some((r) => /(^|\/)no-restricted-imports$/.test(r))) {
      report(24, mod, c, "no-restricted-imports (rules 1, 2, 3, 6 and 12) may not be disabled");
    }
  }
}

function checkColours(mod) {
  if (!mod.rel.startsWith("components/") && !mod.rel.startsWith("blocks/")) return;
  walk(mod.program, (node, parents) => {
    const parent = parents.at(-1);
    if (
      parent &&
      (parent.type === "ImportDeclaration" ||
        parent.type === "ExportNamedDeclaration" ||
        parent.type === "ExportAllDeclaration" ||
        parent.type === "ImportExpression")
    ) {
      return;
    }
    let text = null;
    if (node.type === "Literal" && typeof node.value === "string") text = node.value;
    if (node.type === "TemplateElement") text = node.value.cooked ?? node.value.raw;
    if (node.type === "JSXText") text = node.value;
    if (text !== null && text.startsWith("#") && isFragmentValue(node, parents)) return;
    if (text !== null && COLOUR.test(text)) {
      report(22, mod, node, `raw colour value "${COLOUR.exec(text)[0]}"; use a design token`);
    }
  });
}

// Rule 26 (#344, D-115, D-120, D-130): primitives first. Outside components/ui/, code uses the
// primitives' classes and never makes its own:
// - no value import of `@base-ui/react` or `class-variance-authority` (type imports load nothing);
// - a primitive's variants function (a `…Variants` export of components/ui/) is called in the JSX
//   attribute it styles, never kept in a constant, a property, a helper's return or a memo;
// - no class string or `cn()` kept in a name whose words say button, btn, badge, pagination or
//   pager;
// - no raw `<button>`, `<select>`, `<label>` or `<input type="checkbox|radio|number">` with classes
//   of its own. Not its own: a variants call, such a call in `cn()` or `clsx()`, `sr-only` alone,
//   or a value the component was given (a parameter or prop, read whole, as a member, through a
//   fallback or in `cn()`). A local or module-level constant is judged by its value.
// An exception is a comment beside it, `primitive-exception: <reason>`. Inside components/ui/, a
// primitive's variants are `cva`'s: a class map is read only inside a `cva()` call.
const PRIMITIVES_DIR = "components/ui/";
const PRIMITIVE_ONLY_PACKAGES = [/^@base-ui\/react(\/|$)/, /^class-variance-authority(\/|$)/];
const RAW_CONTROLS = new Set(["button", "select", "label"]);
const RAW_INPUT_TYPES = new Set(["checkbox", "radio", "number"]);
const CLASS_JOINERS = new Set(["cn", "clsx", "cx", "classNames", "twMerge"]);
const PRIMITIVE_WORDS = new Set([
  "button",
  "buttons",
  "btn",
  "btns",
  "badge",
  "badges",
  "pagination",
  "pager",
]);
const VARIANTS_EXPORT = /Variants$/;
const EXCEPTION = /^[\s*]*primitive-exception:([^]*)$/;
const EXCEPTION_REASON_MIN = 10;
const CLASS_TOKEN = /^[!-]?[a-z0-9@[*&][^\s]*$/;

// The words of a camelCase, PascalCase or UPPER_SNAKE name.
function nameWords(name) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function namesPrimitive(name) {
  return nameWords(name).some((w) => PRIMITIVE_WORDS.has(w));
}

// A whitespace-separated list of at least two utility classes, one with a `-` or a `:`.
function isClassList(text) {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  return (
    tokens.length >= 2 &&
    tokens.every((t) => CLASS_TOKEN.test(t)) &&
    tokens.some((t) => /[-:]/.test(t))
  );
}

// The text of a string literal or of a template literal with no expressions.
function plainString(node) {
  node = unwrap(node);
  if (node?.type === "Literal" && typeof node.value === "string") return node.value;
  if (node?.type === "TemplateLiteral" && node.expressions.length === 0)
    return node.quasis[0].value.cooked ?? node.quasis[0].value.raw;
  return null;
}

function inPrimitives(fromRel, spec) {
  const target = resolveSpecifier(fromRel, spec);
  return target !== null && target.startsWith(PRIMITIVES_DIR);
}

// True when `expr` calls a primitive's variants function: a `…Variants` export of components/ui/,
// imported by name (`buttonVariants(…)`) or through a namespace (`ui.buttonVariants(…)`).
function isPrimitiveVariantsCall(mod, expr) {
  expr = unwrap(expr);
  if (expr?.type !== "CallExpression") return false;
  const callee = unwrap(expr.callee);
  if (callee?.type === "Identifier") {
    const imp = mod.imports.get(callee.name);
    return Boolean(imp && inPrimitives(mod.rel, imp.source) && VARIANTS_EXPORT.test(imp.imported));
  }
  if (callee?.type === "MemberExpression" && callee.object.type === "Identifier") {
    const imp = mod.imports.get(callee.object.name);
    return Boolean(
      imp?.imported === "*" &&
      inPrimitives(mod.rel, imp.source) &&
      VARIANTS_EXPORT.test(memberName(callee) ?? ""),
    );
  }
  return false;
}

function isJoinerCall(expr) {
  expr = unwrap(expr);
  const callee = expr?.type === "CallExpression" ? unwrap(expr.callee) : null;
  return callee?.type === "Identifier" && CLASS_JOINERS.has(callee.name);
}

// What `name` is bound to where `parents` ends, innermost scope first: { kind: "param" } for a
// function's parameter or a name destructured from one, { kind: "value", init } for a `const` or
// `let` with an initializer, { kind: "import", imp }, or { kind: "other" } (a destructured or
// uninitialized variable, a function, a global).
function bindingOf(mod, name, parents) {
  for (let i = parents.length - 1; i >= 0; i--) {
    const p = parents[i];
    if (FUNCTION_TYPES.has(p.type) && p.params.some((param) => paramBindings(param).includes(name)))
      return { kind: "param" };
    const body = p.type === "Program" || p.type === "BlockStatement" ? p.body : null;
    for (const s of body ?? []) {
      const decl = s.type === "ExportNamedDeclaration" ? s.declaration : s;
      if (decl?.type === "FunctionDeclaration" && decl.id?.name === name) return { kind: "other" };
      if (decl?.type !== "VariableDeclaration") continue;
      for (const d of decl.declarations) {
        if (d.id.type === "Identifier" && d.id.name === name)
          return d.init ? { kind: "value", init: d.init } : { kind: "other" };
        if (d.id.type !== "Identifier" && paramBindings(d.id).includes(name)) {
          // `const { className } = props`: a name destructured from a parameter is given.
          const from = unwrap(d.init);
          return from?.type === "Identifier" &&
            bindingOf(mod, from.name, parents.slice(0, i + 1)).kind === "param"
            ? { kind: "param" }
            : { kind: "other" };
        }
      }
    }
  }
  const imp = mod.imports.get(name);
  return imp ? { kind: "import", imp } : { kind: "other" };
}

// True when a className value is not the element's own classes: a primitive's variants, such a
// call joined with an override (`cn(buttonVariants(…), "lg:hidden")`), a value the component was
// given, `sr-only` alone, nothing (`undefined`, `""`, `false`), or a condition, fallback or join of
// those. A constant is judged by its value; an import counts only from components/ui/.
function isNotOwnClassValue(mod, expr, parents, seen = new Set()) {
  expr = unwrap(expr);
  if (!expr) return true;
  const text = plainString(expr);
  if (text !== null) return text.trim() === "" || text.trim() === "sr-only";
  if (expr.type === "Literal") return expr.value === null || typeof expr.value === "boolean";
  if (expr.type === "Identifier") {
    if (expr.name === "undefined") return true;
    if (seen.has(expr.name)) return false;
    seen.add(expr.name);
    const b = bindingOf(mod, expr.name, parents);
    if (b.kind === "param") return true;
    if (b.kind === "import") return inPrimitives(mod.rel, b.imp.source);
    if (b.kind === "value") return isNotOwnClassValue(mod, b.init, parents, seen);
    return false;
  }
  if (expr.type === "MemberExpression") {
    let root = expr;
    while (root.type === "MemberExpression") root = unwrap(root.object);
    if (root.type === "ThisExpression") return true;
    if (root.type !== "Identifier") return false;
    const b = bindingOf(mod, root.name, parents);
    return b.kind === "param" || (b.kind === "import" && inPrimitives(mod.rel, b.imp.source));
  }
  if (isPrimitiveVariantsCall(mod, expr)) return true;
  if (isJoinerCall(expr))
    return (
      expr.arguments.some((a) => isPrimitiveVariantsCall(mod, a)) ||
      expr.arguments.every((a) => isNotOwnClassValue(mod, a, parents, seen))
    );
  if (expr.type === "ConditionalExpression")
    return (
      isNotOwnClassValue(mod, expr.consequent, parents, seen) &&
      isNotOwnClassValue(mod, expr.alternate, parents, seen)
    );
  if (expr.type === "LogicalExpression")
    return (
      (expr.operator === "&&" || isNotOwnClassValue(mod, expr.left, parents, seen)) &&
      isNotOwnClassValue(mod, expr.right, parents, seen)
    );
  if (expr.type === "TemplateLiteral")
    return (
      expr.quasis.every((q) => (q.value.cooked ?? q.value.raw).trim() === "") &&
      expr.expressions.every((e) => isNotOwnClassValue(mod, e, parents, seen))
    );
  return false;
}

// A `primitive-exception:` comment whose reason has at least ten characters besides whitespace.
function isExceptionComment(c) {
  const m = EXCEPTION.exec(c.value);
  return Boolean(m) && m[1].replace(/[\s*]/g, "").length >= EXCEPTION_REASON_MIN;
}

// True when `node` is marked as an allowed exception: an exception comment (`isException`, rule
// 26's by default) inside `within` (a JSX attribute list, a declaration), or right above `node` with
// only other comments, whitespace and JSX braces between them.
function hasException(mod, node, within = node, isException = isExceptionComment) {
  const comments = mod.comments;
  for (const c of comments) {
    if (c.start >= within.start && c.end <= within.end && isException(c)) return true;
  }
  let at = node.start;
  for (let i = comments.length - 1; i >= 0; i--) {
    const c = comments[i];
    if (c.end > at) continue;
    if (!/^[\s{}]*$/.test(mod.text.slice(c.end, at))) break;
    if (isException(c)) return true;
    at = c.start;
  }
  return false;
}

// The statement that holds the node (a direct child of a block or the program), where an
// exception comment above it applies.
function statementOf(node, parents) {
  for (let i = parents.length - 1; i >= 0; i--) {
    const p = parents[i];
    if (p.type === "Program" || p.type === "BlockStatement") return parents[i + 1] ?? node;
  }
  return node;
}

function jsxAttribute(opening, name) {
  return opening.attributes.find(
    (a) => a.type === "JSXAttribute" && a.name.type === "JSXIdentifier" && a.name.name === name,
  );
}

// The strings a JSX attribute can take: its literal, or the literals of a condition's branches.
function attributeStrings(attr) {
  if (!attr?.value) return [];
  if (attr.value.type === "Literal") return [attr.value.value];
  const out = [];
  if (attr.value.type === "JSXExpressionContainer") {
    walk(attr.value.expression, (n) => {
      const text = plainString(n);
      if (text !== null) out.push(text);
    });
  }
  return out;
}

function rawControlName(opening) {
  if (opening.name.type !== "JSXIdentifier") return null;
  const tag = opening.name.name;
  if (RAW_CONTROLS.has(tag)) return `<${tag}>`;
  if (tag !== "input") return null;
  const types = attributeStrings(jsxAttribute(opening, "type"));
  const type = types.find((t) => RAW_INPUT_TYPES.has(t));
  return type ? `<input type="${type}">` : null;
}

// True when the call is (part of) a JSX attribute's value, with no function in between.
function inJsxAttribute(parents) {
  for (let i = parents.length - 1; i >= 0; i--) {
    if (parents[i].type === "JSXAttribute") return true;
    if (FUNCTION_TYPES.has(parents[i].type)) return false;
  }
  return false;
}

function checkPrimitivesOutside(mod) {
  for (const { node, spec, typeOnly } of moduleSources(mod)) {
    if (typeOnly) continue;
    if (PRIMITIVE_ONLY_PACKAGES.some((re) => re.test(spec)) && !hasException(mod, node)) {
      report(26, mod, node, `${spec} is imported only in components/ui/; use the primitive`);
    }
  }
  walk(mod.program, (node, parents) => {
    if (node.type === "JSXOpeningElement") {
      const control = rawControlName(node);
      if (!control) return;
      const cls = jsxAttribute(node, "className") ?? jsxAttribute(node, "class");
      if (!cls?.value) return;
      const value = cls.value.type === "JSXExpressionContainer" ? cls.value.expression : cls.value;
      if (isNotOwnClassValue(mod, value, parents) || hasException(mod, node)) return;
      report(
        26,
        mod,
        node,
        `raw ${control} with classes of its own; use the primitive of components/ui/ or its variants`,
      );
      return;
    }
    if (isPrimitiveVariantsCall(mod, node)) {
      if (inJsxAttribute(parents) || hasException(mod, statementOf(node, parents))) return;
      report(
        26,
        mod,
        node,
        "a primitive's variants are kept outside the className they style; call them in the JSX " +
          "attribute, or add a variant in components/ui/",
      );
      return;
    }
    let name = null;
    let value = null;
    if (node.type === "VariableDeclarator" && node.id.type === "Identifier") {
      name = node.id.name;
      value = node.init;
    } else if (node.type === "Property" || node.type === "PropertyDefinition") {
      name = propName(node.key, node.computed);
      value = node.value;
    }
    if (!value || name === null || !namesPrimitive(name)) return;
    const joiner = isJoinerCall(value);
    // A joined variants call is reported above, as a kept call.
    if (joiner && unwrap(value).arguments.some((a) => isPrimitiveVariantsCall(mod, a))) return;
    if (!joiner && !isClassList(plainString(value) ?? "")) return;
    if (hasException(mod, statementOf(node, parents), node)) return;
    report(
      26,
      mod,
      node,
      `${name} keeps a button, badge or pagination class string outside components/ui/; ` +
        "use the primitive's variants where they are used, or add a variant in components/ui/",
    );
  });
}

// Inside components/ui/: a module-level object whose values are class strings (two or more, one
// class with a `-` or `:` among them), read outside a `cva()` call, is a hand-built variant map
// (D-120).
function checkPrimitiveVariants(mod) {
  const maps = new Set();
  for (const s of mod.program.body) {
    const decl = s.type === "ExportNamedDeclaration" ? s.declaration : s;
    if (decl?.type !== "VariableDeclaration") continue;
    for (const d of decl.declarations) {
      const init = unwrap(d.init);
      if (d.id.type !== "Identifier" || init?.type !== "ObjectExpression") continue;
      const tokens = init.properties
        .filter((p) => p.type === "Property")
        .map((p) => (plainString(p.value) ?? "").trim().split(/\s+/).filter(Boolean))
        .filter((t) => t.length > 0 && t.every((x) => CLASS_TOKEN.test(x)));
      if (tokens.length >= 2 && tokens.flat().some((t) => /[-:]/.test(t))) maps.add(d.id.name);
    }
  }
  if (maps.size === 0) return;
  walk(mod.program, (node, parents) => {
    if (
      node.type === "MemberExpression" &&
      node.object.type === "Identifier" &&
      maps.has(node.object.name) &&
      !parents.some(
        (p) =>
          p.type === "CallExpression" &&
          unwrap(p.callee)?.type === "Identifier" &&
          unwrap(p.callee).name === "cva",
      ) &&
      !hasException(mod, statementOf(node, parents), node)
    ) {
      report(
        26,
        mod,
        node,
        `${node.object.name}'s classes are read by hand; a primitive's variants are cva's (D-120)`,
      );
    }
  });
}

function checkPrimitives(mod) {
  if (mod.rel.startsWith(PRIMITIVES_DIR)) checkPrimitiveVariants(mod);
  else checkPrimitivesOutside(mod);
}

// Rule 27 (D-192, research 19 section 6.2 rule 5): a placeholder is built from the primitives. Outside
// components/ui/ and the design preview, an empty element whose own classes paint it `bg-muted` is a
// hand-drawn placeholder shape: unknown text is a `Placeholder`, a count `PlaceholderCount`. An image
// slot is not a shape: a media element, or an element whose ratio sets its height (an `aspect-*`
// class other than `aspect-auto`, with no height class beside it). `Skeleton` with a size of its own
// is the same shape by another name. A class string is read from the attribute's literals and from a
// string constant of the same file (as rule 26 judges a constant by its value). `placeholder-exception:
// <reason>` (ten characters or more besides whitespace) in a comment in the opening tag or right above
// it allows one. What the check does not resolve stays a review item (spec 00, rule 27).
const PLACEHOLDER_EXCEPTION = /^[\s*]*placeholder-exception:([^]*)$/;
const MEDIA_TAGS = new Set(["img", "picture", "video", "iframe", "svg", "canvas"]);
const DESIGN_PREVIEW_DIR = "app/[store]/(shop)/x-design/";
const VARIANT_PREFIX = /^(?:[a-z0-9-]+:|\[[^\]]*\]:)*!?/;
const SKELETON_SIZE = /^(?:h|w|size|min-h|min-w|max-h|max-w)-/;
const HEIGHT_CLASS = /^(?:h|size|min-h|max-h)-/;

function isPlaceholderException(c) {
  const m = PLACEHOLDER_EXCEPTION.exec(c.value);
  return Boolean(m) && m[1].replace(/[\s*]/g, "").length >= EXCEPTION_REASON_MIN;
}

// The file's string constants (`const NAME = "…"`, at any depth), by name; a name declared twice
// with different values is left out, as the check cannot tell which one an attribute reads.
function stringConstants(mod) {
  const found = new Map();
  walk(mod.program, (node, parents) => {
    if (node.type !== "VariableDeclarator" || node.id.type !== "Identifier") return;
    const decl = parents[parents.length - 1];
    if (decl?.type !== "VariableDeclaration" || decl.kind !== "const") return;
    const text = plainString(node.init);
    if (text === null) return;
    const name = node.id.name;
    found.set(name, found.has(name) && found.get(name) !== text ? undefined : text);
  });
  return found;
}

function classTokens(opening, constants) {
  const cls = jsxAttribute(opening, "className") ?? jsxAttribute(opening, "class");
  const strings = attributeStrings(cls);
  if (cls?.value?.type === "JSXExpressionContainer") {
    walk(cls.value.expression, (n) => {
      if (n.type === "Identifier" && typeof constants.get(n.name) === "string") {
        strings.push(constants.get(n.name));
      }
    });
  }
  return strings.flatMap((s) => s.trim().split(/\s+/).filter(Boolean));
}

const bare = (token) => token.replace(VARIANT_PREFIX, "").replace(/!$/, "");
// A fill that shows only on interaction (`hover:bg-muted`) is a state of a control, not a shape.
const INTERACTION =
  /(?:^|:)(?:[a-z-]*hover|[a-z-]*focus(?:-[a-z]+)?|active|visited|disabled|aria-[^:]*|data-[^:]*):/;
const isMutedFill = (token) => bare(token) === "bg-muted" && !INTERACTION.test(token);

function isImageSlot(tokens) {
  const bases = tokens.map(bare);
  return (
    bases.some((t) => t.startsWith("aspect-") && t !== "aspect-auto") &&
    !bases.some((t) => HEIGHT_CLASS.test(t))
  );
}

// No content: only whitespace and JSX comments as children, and no `children` or
// `dangerouslySetInnerHTML` attribute that gives it content another way.
function isEmptyElement(element) {
  const opening = element.openingElement;
  if (jsxAttribute(opening, "children") || jsxAttribute(opening, "dangerouslySetInnerHTML"))
    return false;
  return element.children.every(
    (c) =>
      (c.type === "JSXText" && c.value.trim() === "") ||
      (c.type === "JSXExpressionContainer" && c.expression.type === "JSXEmptyExpression"),
  );
}

const SKELETON_MODULE = "components/ui/skeleton";

// The local names this file gives `components/ui/skeleton`'s `Skeleton` (`import { Skeleton as Bar }`)
// and the namespaces it imports that module as (`import * as ui`), however the path is spelled.
function skeletonNames(mod) {
  const names = new Set();
  const namespaces = new Set();
  for (const s of mod.program.body) {
    if (s.type !== "ImportDeclaration" || s.importKind === "type") continue;
    const target = resolveSpecifier(mod.rel, s.source.value);
    if (target === null || stripExt(target) !== SKELETON_MODULE) continue;
    for (const spec of s.specifiers) {
      if (spec.type === "ImportNamespaceSpecifier") namespaces.add(spec.local.name);
      else if (spec.type === "ImportSpecifier" && propName(spec.imported, false) === "Skeleton") {
        names.add(spec.local.name);
      }
    }
  }
  return { names, namespaces };
}

function isSkeletonTag(name, skeleton) {
  if (name.type === "JSXIdentifier") return skeleton.names.has(name.name);
  return (
    name.type === "JSXMemberExpression" &&
    name.object.type === "JSXIdentifier" &&
    skeleton.namespaces.has(name.object.name) &&
    name.property.name === "Skeleton"
  );
}

function checkPlaceholderShapes(mod) {
  if (mod.rel.startsWith(PRIMITIVES_DIR) || mod.rel.startsWith(DESIGN_PREVIEW_DIR)) return;
  if (!/\.(tsx|jsx)$/.test(mod.rel)) return;
  const constants = stringConstants(mod);
  const skeleton = skeletonNames(mod);
  walk(mod.program, (node) => {
    if (node.type !== "JSXElement") return;
    const opening = node.openingElement;
    if (isSkeletonTag(opening.name, skeleton)) {
      const sized =
        classTokens(opening, constants).some((t) => SKELETON_SIZE.test(bare(t))) ||
        jsxAttribute(opening, "style");
      if (sized && !hasException(mod, opening, opening, isPlaceholderException)) {
        report(
          27,
          mod,
          opening,
          "Skeleton with a size of its own draws a placeholder shape; use Placeholder (text) or the " +
            "content's own view (D-192)",
        );
      }
      return;
    }
    if (opening.name.type !== "JSXIdentifier") return;
    const tag = opening.name.name;
    if (!/^[a-z]/.test(tag) || MEDIA_TAGS.has(tag) || !isEmptyElement(node)) return;
    const tokens = classTokens(opening, constants);
    if (!tokens.some(isMutedFill) || isImageSlot(tokens)) return;
    if (hasException(mod, opening, opening, isPlaceholderException)) return;
    report(
      27,
      mod,
      opening,
      `an empty <${tag}> filled bg-muted is a hand-drawn placeholder shape; use Placeholder for ` +
        "unknown text, or let an image slot's aspect-* ratio set its height (D-192)",
    );
  });
}

// ---------------------------------------------------------------------------------------------
// Rule 28: the callback prefixes the adapters declare (spec 06, section 6) are the proxy matcher's
// callback exclusions, the platform rewrites in vercel.ts and the firewall bypass list in spec 09,
// no more and no fewer.

const MANIFEST_FILE = /^lib\/checkout\/(payment|shipping)\/[^/]+\/manifest\.[cm]?[jt]sx?$/;
const PREFIX_FIELD = { payment: "callbackPrefixes", shipping: "webhookPrefixes" };
// A prefix is one or more path segments with a slash after each: matched by prefix, never exactly.
// A segment of dots alone is not one: the platform normalises it away.
const CALLBACK_PREFIX = /^\/(?:(?!\.{1,2}\/)[A-Za-z0-9._~-]+\/)+$/;
// The matcher's own exclusions (spec 02, section 5, step 1), unescaped. Every other alternative of
// its `(?!…)` group is a callback prefix without its leading slash.
const MATCHER_OWN_EXCLUSIONS = new Set([
  "_next/static/",
  "_next/image",
  ".well-known/",
  "api/",
  "favicon.ico$",
  "robots.txt$",
  "sitemap.xml$",
  "sitemap/.*.xml$",
  "149e9513-01fa-4fb0-aad4-566afd725d1b/",
]);
const BYPASS_DOCS = [
  "docs/specs/09-hosting-and-environments.md",
  "../docs/specs/09-hosting-and-environments.md",
];
const BYPASS_BEGIN = "<!-- callback-prefixes:begin -->";
const BYPASS_END = "<!-- callback-prefixes:end -->";

function exportedConst(mod, name) {
  for (const s of mod.program.body) {
    if (s.type !== "ExportNamedDeclaration" || s.declaration?.type !== "VariableDeclaration")
      continue;
    for (const d of s.declaration.declarations) {
      if (d.id.type === "Identifier" && d.id.name === name) return unwrap(d.init);
    }
  }
  return null;
}

function objectProperty(obj, name) {
  if (obj?.type !== "ObjectExpression") return null;
  for (const p of obj.properties) {
    if (p.type === "Property" && propName(p.key, p.computed) === name) return p;
  }
  return null;
}

// The first path segments the storefront serves itself, which no callback prefix may take: the
// folders of its routes, the proxy's own paths (PROXY_OWN_PATHS),
// the matcher's own exclusions and the store codes.
const PROXY_OWN_PATHS = [
  "CODE_OWNED",
  "INTERNAL_PREFIXES",
  "EMAIL_LINK_PREFIXES",
  "DESIGN_PREVIEW_PATH",
];

function firstSegment(p) {
  return p.replace(/^\//, "").split("/")[0];
}

function routeFolders(rel, out) {
  const abs = path.join(ROOT, rel);
  if (!existsSync(abs)) return;
  for (const entry of readdirSync(abs, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (/^[[(]/.test(entry.name)) routeFolders(path.join(rel, entry.name), out);
    else out.add(entry.name);
  }
}

function constStrings(rel, names) {
  const out = [];
  if (!existsSync(path.join(ROOT, rel))) return out;
  const mod = loadModule(rel);
  for (const s of mod.program.body) {
    const decl = s.type === "ExportNamedDeclaration" ? s.declaration : s;
    if (decl?.type !== "VariableDeclaration") continue;
    for (const d of decl.declarations) {
      if (d.id.type !== "Identifier" || !names.includes(d.id.name)) continue;
      walk(d.init, (node) => {
        const value = literalString(node);
        if (value !== null) out.push(value);
      });
    }
  }
  return out;
}

function ownFirstSegments() {
  const own = new Set();
  routeFolders("app", own);
  for (const p of constStrings("proxy.ts", PROXY_OWN_PATHS)) own.add(firstSegment(p));
  for (const e of MATCHER_OWN_EXCLUSIONS) own.add(firstSegment(e).replace(/\$$/, ""));
  for (const c of constStrings("lib/store/request.ts", ["DEFAULT_STORE_CODE", "storeCodes"])) {
    own.add(c);
  }
  return own;
}

// A host an adapter adds to /checkout's policy: an https origin, with no wildcard, path or keyword.
// Lower case, as browsers write a host; a TLD of letters or in punycode (`xn--node`, `.გე`).
const CSP_ORIGIN =
  /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})(?::\d{1,5})?$/;
const CSP_DIRECTIVES = new Set(["script-src", "frame-src", "connect-src", "img-src"]);

function checkHostList(mod, node, label) {
  const list = unwrap(node);
  if (list?.type !== "ArrayExpression") {
    report(28, mod, node, `${label} is an array of string literals`);
    return;
  }
  for (const el of list.elements) {
    const value = literalString(unwrap(el));
    if (value === null || !CSP_ORIGIN.test(value)) {
      report(
        28,
        mod,
        el ?? list,
        `${label}: ${value === null ? "not a string literal" : JSON.stringify(value)} is not an ` +
          "https://host origin in lower case (no wildcard, scheme alone, path, keyword or separator)",
      );
    }
  }
}

function checkManifestHosts(mod, kind) {
  const manifest = exportedConst(mod, "manifest");
  if (kind === "shipping") {
    const prop = objectProperty(manifest, "imageHosts");
    if (prop) checkHostList(mod, prop.value, "imageHosts");
    else report(28, mod, manifest, "a shipping manifest declares imageHosts");
    return;
  }
  const prop = objectProperty(manifest, "cspHosts");
  const hosts = unwrap(prop?.value);
  if (hosts?.type !== "ObjectExpression") {
    report(28, mod, prop ?? manifest, "a payment manifest declares cspHosts as an object literal");
    return;
  }
  for (const p of hosts.properties) {
    const directive = p.type === "Property" ? propName(p.key, p.computed) : null;
    if (!CSP_DIRECTIVES.has(directive)) {
      report(
        28,
        mod,
        p,
        `cspHosts names ${directive ?? "a computed key"}, not one of ${[...CSP_DIRECTIVES].join(", ")}`,
      );
    } else {
      checkHostList(mod, p.value, `cspHosts["${directive}"]`);
    }
  }
}

function declaredPrefixes(files) {
  const declared = new Map();
  const own = ownFirstSegments();
  for (const f of files) {
    const m = MANIFEST_FILE.exec(f);
    if (!m) continue;
    const mod = loadModule(f);
    const field = PREFIX_FIELD[m[1]];
    checkManifestHosts(mod, m[1]);
    for (const s of mod.program.body) {
      if (s.type === "ImportDeclaration" || s.type === "ExportAllDeclaration" || s.source) {
        report(28, mod, s, "an adapter's manifest.ts is plain data with no imports (spec 06)");
      }
    }
    const prop = objectProperty(exportedConst(mod, "manifest"), field);
    const list = unwrap(prop?.value);
    if (list?.type !== "ArrayExpression") {
      report(28, mod, prop, `export const manifest = { ${field}: [...] } with string literals`);
      continue;
    }
    for (const el of list.elements) {
      const value = literalString(unwrap(el));
      if (value === null) {
        report(28, mod, el ?? list, `each of ${field} is a string literal`);
      } else if (!CALLBACK_PREFIX.test(value)) {
        report(
          28,
          mod,
          el,
          `${JSON.stringify(value)} is not a path prefix of the form /segment/…/`,
        );
      } else if (own.has(firstSegment(value))) {
        report(
          28,
          mod,
          el,
          `${value} starts with /${firstSegment(value)}/, a path the storefront serves itself`,
        );
      } else if (declared.has(value)) {
        report(28, mod, el, `${value} is declared by ${declared.get(value)} too`);
      } else {
        const nested = [...declared.keys()].find((d) => d.startsWith(value) || value.startsWith(d));
        if (nested) {
          report(28, mod, el, `${value} and ${nested} (${declared.get(nested)}) nest`);
        }
        declared.set(value, f);
      }
    }
  }
  return declared;
}

function compareSets(declared, found, onMissing, onExtra) {
  for (const p of [...declared.keys()].sort()) if (!found.has(p)) onMissing(p);
  for (const p of [...found].sort()) if (!declared.has(p)) onExtra(p);
}

// The top-level alternatives of the first `(?!…)` group of a matcher pattern, unescaped.
// Only a group that starts the pattern (`/((?!…)…)`) excludes prefixes from the root.
const ROOT_LOOKAHEAD = "/((?!";

function lookaheadAlternatives(pattern) {
  const out = [];
  let depth = 0;
  let current = "";
  for (let i = ROOT_LOOKAHEAD.length; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "\\") {
      current += pattern[i + 1] ?? "";
      i++;
      continue;
    }
    if (c === "[") {
      // A character class, copied whole: a `|` or `)` inside it neither splits nor ends the group.
      let j = i + 1;
      while (j < pattern.length && pattern[j] !== "]") j += pattern[j] === "\\" ? 2 : 1;
      current += pattern.slice(i, j + 1);
      i = j;
      continue;
    }
    if (c === "(") depth++;
    if (c === ")") {
      if (depth === 0) break;
      depth--;
    }
    if (c === "|" && depth === 0) {
      out.push(current);
      current = "";
      continue;
    }
    current += c;
  }
  out.push(current);
  return out;
}

function checkMatcher(declared) {
  if (!existsSync(path.join(ROOT, "proxy.ts"))) {
    if (!PARTIAL) report(28, { rel: "proxy.ts" }, null, "proxy.ts is missing");
    return;
  }
  const mod = loadModule("proxy.ts");
  const matcher = unwrap(objectProperty(exportedConst(mod, "config"), "matcher")?.value);
  const entries =
    matcher?.type === "ArrayExpression" ? matcher.elements.map(unwrap) : matcher ? [matcher] : [];
  if (entries.length === 0) {
    report(
      28,
      mod,
      null,
      "proxy.ts exports no config.matcher to exclude the callback prefixes from",
    );
    return;
  }
  for (const entry of entries) {
    const sourceNode =
      entry?.type === "ObjectExpression" ? objectProperty(entry, "source")?.value : entry;
    const pattern = literalString(unwrap(sourceNode));
    if (pattern === null) {
      report(28, mod, entry, "a config.matcher entry is a string literal or has a literal source");
      continue;
    }
    if (!pattern.startsWith(ROOT_LOOKAHEAD)) {
      // An entry with no exclusions at the root runs the proxy only on its literal path (`/checkout`)
      // or below its literal head (`/checkout/:path*`).
      const head = /^[^:(*?+[\\]*/.exec(pattern)[0];
      const exact = head === pattern;
      for (const p of [...declared.keys()].sort()) {
        if (exact ? pattern.startsWith(p) : p.startsWith(head) || head.startsWith(p)) {
          report(28, mod, entry, `this matcher entry has no (?!…) group and matches ${p}`);
        }
      }
      continue;
    }
    const found = new Set(
      lookaheadAlternatives(pattern)
        .filter((a) => !MATCHER_OWN_EXCLUSIONS.has(a))
        .map((a) => `/${a}`),
    );
    compareSets(
      declared,
      found,
      (p) => report(28, mod, entry, `the matcher does not exclude the callback prefix ${p}`),
      (p) =>
        report(
          28,
          mod,
          entry,
          `the matcher excludes ${p}, which no adapter declares and is not one of the proxy's own ` +
            "exclusions (MATCHER_OWN_EXCLUSIONS in scripts/check-rules.mjs, spec 02 section 5)",
        ),
    );
  }
}

// A rewrite's source as a prefix: `<prefix>:path*` or `<prefix>(.*)`.
function rewritePrefix(source) {
  const m = /^(.*\/)(?::path\*|\(\.\*\))$/.exec(source);
  return m ? m[1] : null;
}

// The literal end of a rewrite's destination: a string, or a template's last part. Anything else
// (a call) is not read, and its path is a review item with its origin.
function destinationTail(node) {
  const literal = literalString(node);
  if (literal !== null) return literal;
  if (node?.type === "TemplateLiteral") {
    const last = node.quasis.at(-1).value;
    return last.cooked ?? last.raw;
  }
  return null;
}

function checkRewrites(declared) {
  if (!existsSync(path.join(ROOT, "vercel.ts"))) {
    if (!PARTIAL) report(28, { rel: "vercel.ts" }, null, "vercel.ts is missing");
    return;
  }
  const mod = loadModule("vercel.ts");
  const config = exportedConst(mod, "config");
  const prop = objectProperty(config, "rewrites");
  const list = unwrap(prop?.value);
  const found = new Set();
  if (prop && list?.type !== "ArrayExpression") {
    report(28, mod, prop, "config.rewrites is an array literal");
    return;
  }
  for (const el of list?.elements ?? []) {
    const item = unwrap(el);
    const sourceNode =
      item?.type === "CallExpression"
        ? unwrap(item.arguments[0])
        : unwrap(objectProperty(item, "source")?.value);
    const destinationNode =
      item?.type === "CallExpression"
        ? unwrap(item.arguments[1])
        : unwrap(objectProperty(item, "destination")?.value);
    const source = literalString(sourceNode);
    const prefix = source === null ? null : rewritePrefix(source);
    const tail = destinationTail(destinationNode);
    // The destination names the rest as the source captures it: `:path*` by name, `(.*)` as `$1`.
    const rest = source?.endsWith(":path*") ? ":path*" : "$1";
    if (prefix !== null && tail !== null && !tail.endsWith(`${prefix}${rest}`)) {
      report(
        28,
        mod,
        el,
        `the rewrite of ${source} does not end in ${prefix}${rest}: a pass-through keeps the path ` +
          "(its origin is a review item)",
      );
    }
    if (prefix === null) {
      report(
        28,
        mod,
        el,
        "every rewrite in vercel.ts is a callback pass-through whose literal source is " +
          "<prefix>:path* or <prefix>(.*) (spec 09, section 4)",
      );
    } else {
      found.add(prefix);
    }
  }
  compareSets(
    declared,
    found,
    (p) => report(28, mod, prop ?? config, `no platform rewrite forwards the callback prefix ${p}`),
    (p) => report(28, mod, prop, `a platform rewrite forwards ${p}, which no adapter declares`),
  );
}

function checkBypassList(declared) {
  const rel = BYPASS_DOCS.find((r) => existsSync(path.join(ROOT, r)));
  if (!rel) {
    if (!PARTIAL) report(28, { rel: BYPASS_DOCS[1] }, null, "the firewall bypass list is missing");
    return;
  }
  const lines = readFileSync(path.join(ROOT, rel), "utf8")
    .split("\n")
    .map((l) => l.trim());
  const at = (line, message) => violations.push({ rule: 28, file: rel, line, message });
  const begin = lines.indexOf(BYPASS_BEGIN);
  const end = lines.indexOf(BYPASS_END);
  if (begin < 0 || end < begin) {
    at(1, `the firewall bypass list is not between ${BYPASS_BEGIN} and ${BYPASS_END}`);
    return;
  }
  const found = new Map();
  for (let i = begin + 1; i < end; i++) {
    if (lines[i] === "") continue;
    const m = /^- `([^`]+)`$/.exec(lines[i]);
    if (m && found.has(m[1])) at(i + 1, `the firewall bypass list repeats ${m[1]}`);
    else if (m) found.set(m[1], i + 1);
    else at(i + 1, "each line of the firewall bypass list is - `<prefix>`");
  }
  compareSets(
    declared,
    new Set(found.keys()),
    (p) => at(begin + 1, `the firewall bypass list lacks the callback prefix ${p}`),
    (p) => at(found.get(p), `the firewall bypass list holds ${p}, which no adapter declares`),
  );
}

function checkCallbackPrefixes(files) {
  if (PARTIAL && !files.some((f) => MANIFEST_FILE.test(f))) return;
  const declared = declaredPrefixes(files);
  checkMatcher(declared);
  checkRewrites(declared);
  checkBypassList(declared);
}

// ---------------------------------------------------------------------------------------------

const files = listFiles();
for (const f of files) {
  const mod = loadModule(f);
  if (mod.errors.length > 0) {
    report(0, mod, null, `parse error: ${mod.errors[0].message}`);
    continue;
  }
  checkNamingAndSignatures(mod);
  checkCookies(mod);
  checkCacheDirectives(mod);
  checkDangerousHtml(mod);
  checkServerOnly(mod);
  checkProcessEnv(mod);
  checkBrowserImports(mod);
  checkActionPlacement(mod);
  checkServerActions(mod);
  checkModuleState(mod);
  checkDisableComments(mod);
  if (f === "lib/customer/action.ts") {
    checkNoRedirect(
      mod,
      18,
      "sign-in, sign-out and registration actions return { ok, next } and never call redirect()",
    );
  }
  if (/^app\/.*\/x-(product|category|cms)\//.test(f)) {
    checkNoRedirect(
      mod,
      19,
      "catalogue and CMS pages never call redirect(); the proxy resolves Magento's URLs",
    );
  }
  checkColours(mod);
  checkPrimitives(mod);
  checkPlaceholderShapes(mod);
}
checkLoadingFiles(files);
checkEnsureStatic(files);
checkEnvExample(files);
checkCallbackPrefixes(files);

violations.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.rule - b.rule);

if (JSON_OUT) {
  process.stdout.write(
    `${JSON.stringify({ root: ROOT, files: files.length, violations }, null, 2)}\n`,
  );
} else if (violations.length === 0) {
  console.log(`check:rules: ${files.length} files, no violations`);
} else {
  for (const v of violations) console.log(`${v.file}:${v.line}  rule ${v.rule}  ${v.message}`);
  console.log(
    `\ncheck:rules: ${violations.length} violation(s) in ${files.length} files (spec 00, section 4)`,
  );
}
process.exitCode = violations.length > 0 ? 1 : 0;
