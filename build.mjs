import { context, build } from "esbuild";
import { rmSync } from "node:fs";

const watch = process.argv.includes("--watch");
rmSync("./dist", { recursive: true, force: true });

const common = { platform: "node", format: "cjs", target: "node18", external: ["vscode"], bundle: true, minify: !watch, sourcemap: watch, logLevel: "info" };
const targets = [
    { ...common, entryPoints: ["src/extension.ts"], outfile: "dist/extension.js" },
    { ...common, entryPoints: ["src/metrics/server/server.ts"], outfile: "dist/server.js" },
];

if (watch) {
    for (const t of targets) (await context(t)).watch();
} else {
    await Promise.all(targets.map((t) => build(t)));
}
