import ts from "typescript";
import { Linter } from "eslint/universal";
import * as parser from "@typescript-eslint/parser";
import plugin from "@typescript-eslint/eslint-plugin";

/**
 * TypeScript + ESLint on one file held in memory, for ESLint Playground and TypeScript Playground. Pure: the worker
 * (`code.heavy.worker.ts`) passes the lib files in, tests pass the ones on disk.
 */

export interface Problem {
  from: number;
  to: number;
  line: number;
  column: number;
  severity: "error" | "warning";
  message: string;
  /** Rule id, or "TS2322". */
  rule: string;
  fixable: boolean;
}

export interface CompileOptions {
  target: string;
  module: string;
  jsx: string;
  strict: boolean;
  noUnchecked: boolean;
}

export interface Compiled {
  js: string;
  dts: string;
  problems: Problem[];
}

export interface Linted {
  problems: Problem[];
  /** The code with every automatic fix applied; same as the input when nothing can be fixed. */
  fixed: string;
  /** A mistake in the rules, instead of results. */
  configError?: string;
}

export interface RuleInfo {
  id: string;
  description: string;
  fixable: boolean;
  typed: boolean;
}

export type Preset = "none" | "recommended" | "strict" | "all";
export type Rules = Record<string, unknown>;

const NAMESPACE = "@typescript-eslint";

const TARGETS: Record<string, ts.ScriptTarget> = {
  ES5: ts.ScriptTarget.ES5,
  ES2017: ts.ScriptTarget.ES2017,
  ES2020: ts.ScriptTarget.ES2020,
  ES2022: ts.ScriptTarget.ES2022,
  ESNext: ts.ScriptTarget.ESNext,
};
const MODULES: Record<string, ts.ModuleKind> = {
  ESNext: ts.ModuleKind.ESNext,
  CommonJS: ts.ModuleKind.CommonJS,
};
const JSX: Record<string, ts.JsxEmit> = {
  preserve: ts.JsxEmit.Preserve,
  react: ts.JsxEmit.React,
  "react-jsx": ts.JsxEmit.ReactJSX,
};

export function createCodeEngine(libs: Record<string, string>) {
  // Parsing lib.dom.d.ts takes most of the time, so those trees are kept between runs.
  const libTrees = new Map<string, ts.SourceFile>();

  function program(file: string, code: string, options: ts.CompilerOptions, emitted?: Map<string, string>): ts.Program {
    const host: ts.CompilerHost = {
      fileExists: (f) => f === file || f in libs,
      readFile: (f) => (f === file ? code : libs[f]),
      getSourceFile: (f, version) => {
        if (f === file) return ts.createSourceFile(f, code, version, true);
        if (!(f in libs)) return undefined;
        let tree = libTrees.get(f);
        if (!tree) libTrees.set(f, (tree = ts.createSourceFile(f, libs[f], ts.ScriptTarget.ESNext, true)));
        return tree;
      },
      getDefaultLibLocation: () => "/lib",
      getDefaultLibFileName: (o) => `/lib/${ts.getDefaultLibFileName(o)}`,
      writeFile: (name, text) => void emitted?.set(name, text),
      getCurrentDirectory: () => "/",
      getCanonicalFileName: (f) => f,
      useCaseSensitiveFileNames: () => true,
      getNewLine: () => "\n",
      directoryExists: (d) => d === "/" || d === "/lib",
      getDirectories: () => [],
    };
    return ts.createProgram([file], options, host);
  }

  function compile(code: string, o: CompileOptions, tsx: boolean): Compiled {
    const file = tsx ? "/index.tsx" : "/index.ts";
    const emitted = new Map<string, string>();
    const p = program(
      file,
      code,
      {
        target: TARGETS[o.target] ?? ts.ScriptTarget.ES2022,
        module: MODULES[o.module] ?? ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        ...(o.module === "CommonJS" ? { moduleResolution: ts.ModuleResolutionKind.Node10 } : {}),
        moduleDetection: ts.ModuleDetectionKind.Force,
        jsx: JSX[o.jsx] ?? ts.JsxEmit.ReactJSX,
        strict: o.strict,
        noUncheckedIndexedAccess: o.noUnchecked,
        declaration: true,
        lib: ["lib.esnext.full.d.ts"],
        types: [],
      },
      emitted,
    );
    p.emit();
    const text = (ext: RegExp) => [...emitted].find(([name]) => ext.test(name))?.[1] ?? "";
    const problems = ts.getPreEmitDiagnostics(p).map((d): Problem => {
      const from = d.file ? (d.start ?? 0) : 0;
      const at = d.file ? d.file.getLineAndCharacterOfPosition(from) : { line: 0, character: 0 };
      return {
        from,
        to: from + (d.file ? (d.length ?? 0) : 0),
        line: at.line + 1,
        column: at.character + 1,
        severity: d.category === ts.DiagnosticCategory.Error ? "error" : "warning",
        message: ts.flattenDiagnosticMessageText(d.messageText, "\n"),
        rule: `TS${d.code}`,
        fixable: false,
      };
    });
    return { js: text(/\.jsx?$/), dts: text(/\.d\.ts$/), problems };
  }

  const linter = new Linter({ configType: "flat", cwd: "/" });
  const coreRules = new Map<string, { meta?: { docs?: { description?: string; recommended?: unknown }; fixable?: string; deprecated?: unknown } }>(
    [...(linterRules() ?? [])] as never,
  );
  const tsRules = plugin.rules as unknown as Record<string, { meta: { docs?: { description?: string; requiresTypeChecking?: boolean }; fixable?: string; deprecated?: unknown } }>;

  function presetRules(preset: Preset, typed: boolean): Rules {
    if (preset === "none") return {};
    const names: Record<Exclude<Preset, "none">, string> = { recommended: "recommended", strict: "strict", all: "all" };
    const name = names[preset];
    const flat = (plugin.configs as unknown as Record<string, { rules?: Rules } | { rules?: Rules }[]>)[
      name === "all" ? "flat/all" : `flat/${name}${typed ? "-type-checked" : ""}`
    ];
    const rules: Rules = { ...(Array.isArray(flat) ? Object.assign({}, ...flat.map((f) => f.rules ?? {})) : flat?.rules) };
    for (const [id, r] of coreRules) if (!r.meta?.deprecated && r.meta?.docs?.recommended === true && !(id in rules)) rules[id] = "error";
    // TypeScript reports these itself, and better.
    rules["no-undef"] = "off";
    if (!typed) for (const id of Object.keys(rules)) if (tsRules[id.slice(NAMESPACE.length + 1)]?.meta.docs?.requiresTypeChecking) delete rules[id];
    return rules;
  }

  function lint(code: string, preset: Preset, overrides: Rules, typed: boolean, tsx: boolean): Linted {
    const file = tsx ? "/index.tsx" : "/index.ts";
    const config = (text: string): Linter.Config[] => [
      {
        files: ["**/*.ts", "**/*.tsx"],
        plugins: { [NAMESPACE]: plugin as never },
        languageOptions: {
          parser: parser as never,
          parserOptions: {
            ecmaFeatures: { jsx: tsx },
            ...(typed
              ? {
                  tsconfigRootDir: "/",
                  programs: [
                    program(file, text, {
                      target: ts.ScriptTarget.ESNext,
                      module: ts.ModuleKind.ESNext,
                      moduleResolution: ts.ModuleResolutionKind.Bundler,
                      moduleDetection: ts.ModuleDetectionKind.Force,
                      jsx: ts.JsxEmit.ReactJSX,
                      strict: true,
                      lib: ["lib.esnext.full.d.ts"],
                      types: [],
                    }),
                  ],
                }
              : {}),
          },
        },
        linterOptions: { reportUnusedDisableDirectives: "off" },
        rules: { ...presetRules(preset, typed), ...overrides } as Linter.RulesRecord,
      },
    ];
    const starts = lineStarts(code);
    const offset = (line: number, column: number) => Math.min(code.length, (starts[line - 1] ?? code.length) + column - 1);
    try {
      const messages = linter.verify(code, config(code), { filename: file });
      const problems = messages.map((m): Problem => {
        const from = offset(m.line ?? 1, m.column ?? 1);
        return {
          from,
          to: m.endLine ? offset(m.endLine, m.endColumn ?? 1) : from,
          line: m.line ?? 1,
          column: m.column ?? 1,
          severity: m.severity === 2 ? "error" : "warning",
          message: m.message,
          rule: m.ruleId ?? "syntax",
          fixable: !!m.fix,
        };
      });
      // Fixing one rule can uncover another. The type information describes one text, so each pass gets its own.
      let fixed = code;
      if (problems.some((p) => p.fixable)) {
        for (let pass = 0; pass < 10; pass++) {
          const next = applyFixes(fixed, linter.verify(fixed, config(fixed), { filename: file }));
          if (next === fixed) break;
          fixed = next;
        }
      }
      return { problems, fixed };
    } catch (e) {
      return { problems: [], fixed: code, configError: ((e as Error).message ?? String(e)).replace(/^Key "rules": /, "").trim() };
    }
  }

  function rules(): RuleInfo[] {
    const info = (id: string, m: { docs?: { description?: string; requiresTypeChecking?: boolean }; fixable?: string } | undefined): RuleInfo => ({
      id,
      description: m?.docs?.description ?? "",
      fixable: !!m?.fixable,
      typed: !!m?.docs?.requiresTypeChecking,
    });
    return [
      ...Object.entries(tsRules).filter(([, r]) => !r.meta.deprecated).map(([id, r]) => info(`${NAMESPACE}/${id}`, r.meta)),
      ...[...coreRules].filter(([, r]) => !r.meta?.deprecated).map(([id, r]) => info(id, r.meta)),
    ];
  }

  /** The tree typescript-eslint works on, for writing rules: node types, their fields and nothing about positions. */
  function ast(code: string, tsx: boolean): string {
    const { ast: tree } = parser.parseForESLint(code, { ecmaFeatures: { jsx: tsx }, range: true, loc: false });
    const hidden = new Set(["parent", "loc", "tokens", "comments"]);
    return JSON.stringify(tree, (k, v: unknown) => (hidden.has(k) ? undefined : typeof v === "bigint" ? `${v}n` : v), 2);
  }

  return { compile, lint, rules, ast };
}

export type CodeEngine = ReturnType<typeof createCodeEngine>;

/** Core rules: flat `Linter` no longer lists them, so they come from the module typescript-eslint uses too. */
function linterRules(): Iterable<[string, unknown]> | undefined {
  return CORE.builtinRules ?? CORE.default?.builtinRules;
}
import * as core from "eslint/use-at-your-own-risk";
const CORE = core as unknown as { builtinRules?: Map<string, unknown>; default?: { builtinRules?: Map<string, unknown> } };

export function lineStarts(text: string): number[] {
  const out = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") out.push(i + 1);
  return out;
}

/** One pass of ESLint's fixes: in order, skipping the ones that overlap (they come back in the next pass). */
export function applyFixes(text: string, messages: Pick<Linter.LintMessage, "fix">[]): string {
  const fixes = messages.flatMap((m) => (m.fix ? [m.fix] : [])).sort((a, b) => a.range[0] - b.range[0] || a.range[1] - b.range[1]);
  let out = "";
  let at = 0;
  let last = -1;
  for (const f of fixes) {
    if (f.range[0] < at || f.range[0] === last) continue;
    out += text.slice(at, f.range[0]) + f.text;
    at = f.range[1];
    last = f.range[1];
  }
  return out + text.slice(at);
}
