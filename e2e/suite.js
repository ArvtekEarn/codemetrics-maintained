// Runs inside a real VS Code (see run.js, or e2e/web.py for the VS Code server + Chromium variant):
// opens the fixtures, asks VS Code for the code lenses (the same call the editor makes), toggles them off and on.
const assert = require("assert");
const path = require("path");
const vscode = require("vscode");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function lensesOf(uri, wantAtLeast = 1, title = /^Complexity is/) {
    for (let t = 0; t < 60; t++) {
        const lenses = (await vscode.commands.executeCommand("vscode.executeCodeLensProvider", uri, 100)) || [];
        const ours = lenses.filter((l) => l.command && title.test(l.command.title));
        if (ours.length >= wantAtLeast) {
            return ours;
        }
        await sleep(500);
    }
    return [];
}

exports.run = async function () {
    const ext = vscode.extensions.getExtension("arvtekearn.codemetrics-maintained");
    assert.ok(ext, "extension not found");
    const folder = vscode.workspace.workspaceFolders[0].uri.fsPath;
    const results = [];
    const check = async (name, fn) => {
        try {
            await fn();
            results.push("PASS " + name);
        } catch (e) {
            results.push("FAIL " + name + ": " + e.message);
        }
    };

    const ts = vscode.Uri.file(path.join(folder, "sample.ts"));
    const doc = await vscode.workspace.openTextDocument(ts);
    await vscode.window.showTextDocument(doc);

    await check("TypeScript: code lens on classify() with ?? counted (#122)", async () => {
        const lenses = await lensesOf(ts);
        assert.strictEqual(lenses.length, 1, JSON.stringify(lenses.map((l) => l.command.title)));
        assert.strictEqual(lenses[0].range.start.line, 0);
        assert.match(lenses[0].command.title, /^Complexity is 1[0-9] /);
    });

    await check("Toggle code metrics hides the lenses without editing the file", async () => {
        await vscode.commands.executeCommand("codemetrics.toggleCodeMetricsDisplayed");
        await sleep(1000);
        const lenses = (await vscode.commands.executeCommand("vscode.executeCodeLensProvider", ts, 100)) || [];
        assert.strictEqual(lenses.filter((l) => l.command && /^Complexity/.test(l.command.title)).length, 0);
        assert.strictEqual(doc.isDirty, false, "the original typed a space and undid it: the file must stay clean");
        await vscode.commands.executeCommand("codemetrics.toggleCodeMetricsDisplayed");
        assert.strictEqual((await lensesOf(ts)).length, 1);
    });

    await check("Settings change applies without reopening (ComplexityTemplate)", async () => {
        const cfg = vscode.workspace.getConfiguration("codemetrics.basics");
        await cfg.update("ComplexityTemplate", "CC {0}", vscode.ConfigurationTarget.Workspace);
        await sleep(1000);
        const lenses = await lensesOf(ts, 1, /^CC \d+$/);
        assert.strictEqual(lenses.length, 1, "template not applied");
        await cfg.update("ComplexityTemplate", undefined, vscode.ConfigurationTarget.Workspace);
    });

    await check("Vue <script setup lang=\"ts\" generic> gets a lens on the right line (#117)", async () => {
        const vue = vscode.Uri.file(path.join(folder, "Component.vue"));
        const d = await vscode.workspace.openTextDocument(vue);
        assert.strictEqual(d.languageId, "vue");
        await vscode.window.showTextDocument(d);
        const lenses = await lensesOf(vue);
        assert.strictEqual(lenses.length, 1, "the original showed no lens for this tag");
        assert.strictEqual(lenses[0].range.start.line, 5);
    });

    await check("Lua if/elseif/else counted once per clause", async () => {
        const lua = vscode.Uri.file(path.join(folder, "script.lua"));
        const d = await vscode.workspace.openTextDocument(lua);
        await vscode.window.showTextDocument(d);
        const lenses = await lensesOf(lua);
        assert.strictEqual(lenses.length, 1);
        assert.match(lenses[0].command.title, /^Complexity is 8 /);
    });

    console.log(results.join("\n"));
    if (results.some((r) => r.startsWith("FAIL"))) {
        throw new Error(results.filter((r) => r.startsWith("FAIL")).join("\n"));
    }
};
