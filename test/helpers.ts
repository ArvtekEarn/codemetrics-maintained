import { TextDocument } from "vscode-languageserver-textdocument";
import { MetricsParserUtil } from "../src/metrics/server/MetricsParserUtil";
import { getInitialVSCodeMetricsConfiguration, IVSCodeMetricsConfiguration } from "../src/metrics/common/VSCodeMetricsConfiguration";
import { IMetricsModel } from "../src/core/MetricsModel";

export const ext: Record<string, string> = {
    typescript: "ts", typescriptreact: "tsx", javascript: "js", javascriptreact: "jsx",
    vue: "vue", svelte: "svelte", astro: "astro", html: "html", lua: "lua",
};

/** runs the language server's metrics code on a document, as VS Code would ask it */
export function lenses(text: string, languageId = "typescript", overrides: Partial<IVSCodeMetricsConfiguration> = {}, uri?: string) {
    const config = { ...getInitialVSCodeMetricsConfiguration(), ...overrides } as IVSCodeMetricsConfiguration;
    const diagnostics: any[] = [];
    const sink = { sendDiagnostics: (p) => diagnostics.push(...p.diagnostics) };
    const doc = TextDocument.create(uri || `file:///work/a.${ext[languageId]}`, languageId, 1, text);
    const models = new MetricsParserUtil(config, sink).getMetrics(doc);
    const lines = models.map((m) => ({
        line: doc.positionAt(m.start).line + 1,
        text: m.text,
        complexity: m.getCollectedComplexity(),
        label: m.toString(config),
        model: m,
    }));
    return { lines, diagnostics, config };
}

/** complexity of the lens whose first line starts with `prefix` */
export function complexityOf(text: string, prefix: string, languageId = "typescript", overrides = {}) {
    overrides = { CodeLensHiddenUnder: 0, ...overrides };
    const found = lenses(text, languageId, overrides).lines.find((l) => l.text.startsWith(prefix));
    if (!found) {
        throw new Error(`no lens starting with "${prefix}" in: ` + lenses(text, languageId, overrides).lines.map((l) => l.text).join(" | "));
    }
    return found.complexity;
}

export function all(model: IMetricsModel, out: IMetricsModel[] = []) {
    out.push(model);
    model.children.forEach((c) => all(c, out));
    return out;
}
