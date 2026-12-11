import * as assert from "assert";
import { MetricsConfiguration } from "../src/core/MetricsConfiguration";
import { MetricsParser } from "../src/core/MetricsParser";
import * as fs from "fs";
import * as path from "path";
import { all, complexityOf, lenses } from "./helpers";

// Upstream tsmetrics-core tests (vitest), ported unchanged in substance.
describe("tsmetrics-core upstream tests", () => {
    const src = `
    import { describe, it } from "jest";

    describe("test", () => {
        it("test case", () => {
          function isVue(languageId: string) {
            return languageId == "vue";
          }

          function isHTML(languageId: string) {
            return languageId == "html";
          }

          function isHTMLLike(languageId: string) {
            return this.isVue(languageId) || this.isHTML(languageId);
          }
        })
    });
  `;
    const total = (cfg) => MetricsParser.getMetricsFromText("test.spec.ts", src, cfg, 99).metrics.getCollectedComplexity();
    it("IgnoredFunctionNames is empty by default", () => assert.strictEqual(total({ ...MetricsConfiguration }), 9));
    it("IgnoredFunctionNames can be overridden", () => assert.strictEqual(total({ ...MetricsConfiguration, IgnoredFunctionNames: [""] }), 9));
    it("IgnoredFunctionNames can be null", () => assert.strictEqual(total({ ...MetricsConfiguration, IgnoredFunctionNames: null }), 9));
    it("IgnoredFunctionNames can ignore a given function call", () =>
        assert.strictEqual(total({ ...MetricsConfiguration, IgnoredFunctionNames: ["describe"] }), 8));
    it("IgnoredFunctionNames can ignore multiple function calls", () =>
        assert.strictEqual(total({ ...MetricsConfiguration, IgnoredFunctionNames: ["describe", "it"] }), 7));
});

describe("same numbers as CodeMetrics 1.26.1 (golden values from the original parser)", () => {
    // test/fixtures/upstream-golden.json was generated with tsmetrics-core 1.4.1 + TypeScript 4.9.4, i.e. what
    // kisstkondoros.vscode-codemetrics 1.26.1 bundles, on the files in test/fixtures/corpus (none uses ?? or ??=).
    const golden = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/upstream-golden.json"), "utf8"));
    for (const file of Object.keys(golden.files)) {
        it(file, () => {
            const text = fs.readFileSync(path.join(__dirname, "fixtures/corpus", file), "utf8");
            const r = MetricsParser.getMetricsFromText(file.replace(".txt", ""), text, { ...MetricsConfiguration }, 99);
            const got = all(r.metrics).filter((m) => m.visible).map((m) => [m.line, m.column, m.getCollectedComplexity()]);
            assert.deepStrictEqual(got, golden.files[file].lenses);
            assert.strictEqual(r.metrics.getCollectedComplexity(), golden.files[file].total);
        });
    }
});

describe("#122: nullish coalescing and logical assignment", () => {
    it("a ?? b counts like a || b", () => {
        assert.strictEqual(
            complexityOf("function a(x) { return x ?? f(1) ?? 2 }", "function a"),
            complexityOf("function a(x) { return x || f(1) || 2 }", "function a")
        );
    });
    it("??= ||= &&= count one each", () => {
        const base = complexityOf("function a(x) { x = 1; x = 2; x = 3; return x }", "function a");
        assert.strictEqual(complexityOf("function a(x) { x ??= 1; x ||= 2; x &&= 3; return x }", "function a"), base + 3);
    });
    it("NullishCoalescing = 0 restores the 1.26 numbers", () => {
        assert.strictEqual(
            complexityOf("function a(x) { return x ?? f(1) ?? 2 }", "function a", "typescript", { NullishCoalescing: 0 } as any),
            complexityOf("function a(x) { return f(1) }", "function a")
        );
    });
    it("the explanation lists the nullish operator", () => {
        const r = lenses("function a(x) { if (x) {} return x ?? 2 }");
        const kids = (r.lines[0].model.children as any[]).flatMap(function walk(m): any[] { return [m, ...m.children.flatMap(walk)]; });
        assert.ok(kids.some((k) => k.description === "Nullish coalescing (?? or ??=)"));
    });
});

describe("modern syntax (TypeScript 6 parser; upstream bundled 4.9)", () => {
    const cases: Array<[string, string, string]> = [
        ["using declarations", "function f() { using r = g(); if (r) { return 1 } if (r) { return 2 } }", "function f"],
        ["await using", "async function f() { await using r = g(); if (r) { return 1 } if (r) { return 2 } }", "async function f"],
        ["accessor fields and decorators", "@dec class C { @dec accessor x = 1; m() { if (this.x) { return 1 } if (this.x) { return 2 } } }", "m()"],
        ["const type parameters", "function f<const T>(x: T) { if (x) { return 1 } if (x) { return 2 } }", "function f"],
        ["satisfies", "function f(x) { const c = { a: 1 } satisfies R; if (x) { return 1 } if (x) { return 2 } }", "function f"],
        ["import attributes", 'import data from "./d.json" with { type: "json" };\nfunction f(x) { if (x) { return 1 } if (x) { return 2 } }', "function f"],
        ["private #methods and static blocks", "class C { static { init() } #m(x) { if (x) { return 1 } if (x) { return 2 } } }", "#m("],
    ];
    for (const [name, code, prefix] of cases) {
        it(name, () => assert.ok(complexityOf(code, prefix) >= 5, code));
    }
    it("async functions, methods and arrows get a lens (#107)", () => {
        const code = [
            "export async function a(x) { if (x) {} if (x) {} }",
            "export const b = async (x) => { if (x) {} if (x) {} };",
            "class C { async c(x) { if (x) {} if (x) {} } handler = async (x) => { if (x) {} if (x) {} } }",
            "export default async function (x) { if (x) {} if (x) {} }",
        ].join("\n");
        const texts = lenses(code).lines.map((l) => l.text);
        for (const p of ["export async function a", "async (x) =>", "async c(", "export default async function"]) {
            assert.ok(texts.some((t) => t.startsWith(p)), p + " missing in " + texts.join(" | "));
        }
    });
    it("TSX in an untitled document is parsed as TSX (script kind from the language id)", () => {
        const r = lenses("const A = (p) => { if (p.a) { return <div>{p.a}</div> } return <span/> }", "typescriptreact", {}, "untitled:Untitled-1");
        assert.ok(r.lines.some((l) => l.text.startsWith("(p) =>")), JSON.stringify(r.lines.map((l) => l.text)));
    });
});

describe("#124: SeparateNestedFunctions", () => {
    const code = [
        "function foo(flag) {",
        "  function bar1() {}",
        "  function bar2() {}",
        "  function bar3() {}",
        "  if (flag) { bar1(); } else { bar2(); bar3(); }",
        "}",
    ].join("\n");
    it("off by default: same total as before", () => {
        const r = lenses(code);
        assert.match(r.lines.find((l) => l.text.startsWith("function foo")).label, /^Complexity is 5 /);
    });
    it("on: shows own + nested, the example from the issue (2 + 3: else counts 0 since 1.26.1)", () => {
        const r = lenses(code, "typescript", { SeparateNestedFunctions: true } as any);
        const foo = r.lines.find((l) => l.text.startsWith("function foo"));
        assert.match(foo.label, /^Complexity is 2 \+ 3 /);
        assert.strictEqual(foo.model.getLevelComplexity(r.config), 2);
        assert.strictEqual(foo.model.getCollectedComplexity(), 5);
    });
    it("on: arrow callbacks count as nested", () => {
        const r = lenses("function f(xs) { return xs.map((x) => { if (x) { return 1 } if (x) { return 2 } return 3 }) }", "typescript", { SeparateNestedFunctions: true } as any);
        const f = r.lines.find((l) => l.text.startsWith("function f"));
        const arrow = r.lines.find((l) => l.text.startsWith("(x) =>"));
        const own = f.model.getOwnComplexity();
        assert.strictEqual(own + arrow.complexity, f.complexity);
        assert.strictEqual(f.label, `Complexity is ${own} + ${arrow.complexity} Everything is cool!`);
    });
    it("on: nested functions keep their own full number", () => {
        const r = lenses(code, "typescript", { SeparateNestedFunctions: true, CodeLensHiddenUnder: 0 } as any);
        assert.match(r.lines.find((l) => l.text.startsWith("function bar1")).label, /^Complexity is 1 /);
    });
});

describe("settings that already existed keep working", () => {
    it("CodeLensHiddenUnder hides small functions", () => {
        assert.strictEqual(lenses("function f() { return 1 }").lines.length, 0);
        assert.strictEqual(lenses("function f() { return 1 }", "typescript", { CodeLensHiddenUnder: 0 } as any).lines.length, 1);
    });
    it("Exclude globs", () => {
        assert.strictEqual(lenses("function f(x) { if (x) {} if (x) {} }", "typescript", { Exclude: ["**/a.ts"] } as any).lines.length, 0);
    });
    it("EnabledForTS false", () => {
        assert.strictEqual(lenses("function f(x) { if (x) {} if (x) {} }", "typescript", { EnabledForTS: false } as any).lines.length, 0);
    });
    it("FileSizeLimitMB", () => {
        const big = "function f(x) { if (x) {} if (x) {} }\n" + "// x\n".repeat(200000);
        assert.strictEqual(lenses(big).lines.length, 0);
        assert.strictEqual(lenses(big, "typescript", { FileSizeLimitMB: -1 } as any).lines.length, 1);
    });
    it("MetricsForArrowFunctionsToggled false hides arrows", () => {
        const code = "const f = (x) => { if (x) {} if (x) {} }";
        assert.strictEqual(lenses(code).lines.length, 1);
        assert.strictEqual(lenses(code, "typescript", { MetricsForArrowFunctionsToggled: false } as any).lines.length, 0);
    });
    it("ComplexityTemplate and level descriptions", () => {
        const r = lenses("function f(x) { if (x) {} if (x) {} if (x) {} if (x) {} if (x) {} }", "typescript", { ComplexityTemplate: "CC={0} ({1})" } as any);
        assert.strictEqual(r.lines[0].label, "CC=6 (It's time to do something...)");
    });
    it("DiagnosticsEnabled sends one hint per lens", () => {
        const r = lenses("function f(x) { if (x) {} if (x) {} }", "typescript", { DiagnosticsEnabled: true } as any);
        assert.strictEqual(r.diagnostics.length, 1);
        assert.strictEqual(r.diagnostics[0].source, "codemetrics");
    });
    it("ExpressionStatement explanation uses its own description (upstream showed 'Export assignment')", () => {
        const r = lenses("function f(x) { g(); if (x) {} if (x) {} }", "typescript", { ExpressionStatement: 1 } as any);
        const descs = JSON.stringify(r.lines[0].model);
        assert.ok(descs.includes("Expression statement") && !descs.includes("Export assignment"));
    });
});
