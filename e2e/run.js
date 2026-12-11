// End-to-end: launches a real VS Code (headless under xvfb in CI) with the extension from this folder.
const path = require("path");
const { runTests } = require("@vscode/test-electron");
(async () => {
    try {
        await runTests({
            version: process.env.VSCODE_VERSION || "stable",
            // lang-stub registers the vue/svelte/astro language ids (normally from the Vue, Svelte, Astro extensions)
            extensionDevelopmentPath: [path.resolve(__dirname, ".."), path.resolve(__dirname, "lang-stub")],
            extensionTestsPath: path.resolve(__dirname, "suite.js"),
            launchArgs: [path.resolve(__dirname, "fixture"), "--disable-extensions", "--disable-gpu", "--no-sandbox", "--disable-workspace-trust"],
        });
    } catch (e) {
        console.error("e2e failed", e);
        process.exit(1);
    }
})();
