import * as assert from "assert";
import { lenses } from "./helpers";

const lua = (src: string, o = {}) => lenses(src, "lua", { CodeLensHiddenUnder: 0, ...o } as any).lines;

describe("Lua", () => {
    it("if / elseif / else: each clause counted once (the original counted the clause list once per clause)", () => {
        const one = lua("function f(x)\n  if x then return 1 end\nend\n")[0].complexity;
        const three = lua("function f(x)\n  if x == 1 then return 1 elseif x == 2 then return 2 else return 3 end\nend\n")[0].complexity;
        // FunctionDeclaration 1, IfStatement 1, clauses 1 each, ReturnStatement 1 each
        assert.strictEqual(one, 1 + 1 + 1 + 1);
        assert.strictEqual(three, 1 + 1 + 3 + 3);
    });
    it("and / or in conditions count (LogicalExpression setting)", () => {
        const plain = lua("function f(a, b)\n  while a do a = b end\nend\n")[0].complexity;
        const logic = lua("function f(a, b)\n  while a and b or not a do a = b end\nend\n")[0].complexity;
        assert.strictEqual(logic, plain + 2);
    });
    it("local function and function expressions assigned to a variable get a lens", () => {
        const r = lua("local function a(x)\n  if x then return 1 end\nend\nlocal b = function(x)\n  if x then return 1 end\nend\nM.c = function(x) return x end\n");
        assert.deepStrictEqual(r.map((l) => l.line), [1, 4, 7]);
    });
    it("a syntax error gives no lens and no crash", () => {
        assert.deepStrictEqual(lua("function f(\n"), []);
    });
    it("EnabledForLua false", () => {
        assert.strictEqual(lua("function f(x)\n  if x then return 1 end\nend\n", { EnabledForLua: false }).length, 0);
    });
});
