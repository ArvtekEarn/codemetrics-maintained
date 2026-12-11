import * as assert from "assert";
import * as fs from "fs";
import * as path from "path";
import { getInitialVSCodeMetricsConfiguration } from "../src/metrics/common/VSCodeMetricsConfiguration";

const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"));
const upstream = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/upstream-1.26.1-contributes.json"), "utf8"));
const props = pkg.contributes.configuration.properties;

describe("drop-in replacement for kisstkondoros.vscode-codemetrics 1.26.1", () => {
    it("every setting id of the original exists, with the same default", () => {
        for (const [id, def] of Object.entries(upstream.settings)) {
            assert.ok(props[id], "missing setting " + id);
            assert.deepStrictEqual(props[id].default, def, "default changed for " + id);
        }
    });
    it("every command of the original exists", () => {
        const ids = pkg.contributes.commands.map((c) => c.command);
        for (const id of upstream.commands) {
            assert.ok(ids.includes(id), id);
        }
    });
    it("every setting maps to a value the server reads (no orphan settings)", () => {
        const cfg = getInitialVSCodeMetricsConfiguration();
        for (const id of Object.keys(props)) {
            const [, group, name] = id.split(".");
            const known = group === "luaconfiguration" ? name in cfg.LuaStatementMetricsConfiguration : name in cfg;
            assert.ok(known, id + " is not read anywhere");
        }
    });
    it("new settings have the same defaults in package.json and in the code", () => {
        const cfg = getInitialVSCodeMetricsConfiguration();
        for (const id of Object.keys(props).filter((id) => !(id in upstream.settings))) {
            const name = id.split(".")[2];
            assert.deepStrictEqual(props[id].default, cfg[name], id);
        }
    });
    it("own identity, not the original's", () => {
        assert.strictEqual(pkg.publisher, "arvtekearn");
        assert.strictEqual(pkg.name, "codemetrics-maintained");
        assert.deepStrictEqual(pkg.dependencies, {}, "everything is bundled by esbuild");
    });
});
