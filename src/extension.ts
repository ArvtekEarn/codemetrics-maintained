import { ExtensionContext, QuickPickItem, window, Selection, Range, languages, commands, workspace, extensions, Disposable } from "vscode";
import { CodeMetricsCodeLensProvider } from "./codelensprovider/CodeMetricsCodeLensProvider";
import { AppConfiguration } from "./models/AppConfiguration";
import { CodeMetricsCodeLens } from "./models/CodeMetricsCodeLens";
import { MetricsUtil } from "./metrics/MetricsUtil";
import { EditorDecoration } from "./editordecoration/EditorDecoration";

export const originalExtensionId = "kisstkondoros.vscode-codemetrics";

/** Both extensions register the same commands and settings: suggest disabling the original once. */
async function warnAboutOriginal(context: ExtensionContext) {
    const key = "originalWarningShown";
    if (extensions.getExtension(originalExtensionId) === undefined || context.globalState.get(key)) {
        return;
    }
    await context.globalState.update(key, true);
    const choice = await window.showWarningMessage(
        "CodeMetrics (Maintained) uses the same settings as the original CodeMetrics, which is also enabled: you will see every code lens twice. Disable the original.",
        "Show it"
    );
    if (choice) {
        await commands.executeCommand("workbench.extensions.search", `@installed ${originalExtensionId}`);
    }
}

/** registerCommand throws when the original extension already registered the same id: keep going without it. */
function registerCommand(id: string, callback: (...args: any[]) => any): Disposable {
    try {
        return commands.registerCommand(id, callback);
    } catch (e) {
        console.warn(`codemetrics: ${id} is already registered (original CodeMetrics enabled?)`);
        return { dispose: () => undefined };
    }
}

export function activate(context: ExtensionContext) {
    const config: AppConfiguration = new AppConfiguration();
    const metricsUtil: MetricsUtil = new MetricsUtil(config, context);
    const disposables = [];

    const codeLensProvider = new CodeMetricsCodeLensProvider(metricsUtil);
    disposables.push(languages.registerCodeLensProvider(metricsUtil.selector, codeLensProvider));
    const decoration = new EditorDecoration(context, metricsUtil);
    disposables.push(decoration);

    // Upstream typed a space and ran "undo" in the active editor to force a refresh: that marked files dirty,
    // failed in read-only editors and left an entry in the undo stack. Refresh the lenses and decorations instead.
    const refresh = () => {
        codeLensProvider.refresh();
        decoration.refresh();
    };

    disposables.push(
        workspace.onDidChangeConfiguration((e) => {
            if (e.affectsConfiguration("codemetrics")) {
                refresh();
            }
        })
    );

    disposables.push(
        registerCommand("codemetrics.toggleCodeMetricsForArrowFunctions", () => {
            config.codeMetricsForArrowFunctionsToggled = !config.codeMetricsForArrowFunctionsToggled;
            config.toggleCodeMetricsForArrowFunctionsExecuted = true;
            refresh();
        })
    );

    disposables.push(
        registerCommand("codemetrics.toggleCodeMetricsDisplayed", () => {
            config.codeMetricsDisplayed = !config.codeMetricsDisplayed;
            refresh();
        })
    );
    const roundComplexity = function (complexity) {
        return Number(complexity.toFixed(2));
    };
    disposables.push(
        registerCommand("codemetrics.showCodeMetricsCodeLensInfo", (codelens: CodeMetricsCodeLens) => {
            var items = [codelens.model, ...codelens.getChildren().filter((item) => item.getCollectedComplexity() > 0)];
            var explanations: QuickPickItem[] = items.map((item) => {
                const complexityForItem = codelens.model == item ? item.complexity : item.getCollectedComplexity();
                var complexity = roundComplexity(complexityForItem);
                var line = item.line;
                var column = item.column;
                const result: QuickPickItem = {
                    label: (complexity + " - Ln " + line + " Col " + column + " " + item.description).replace(
                        /[\r\n]+/g,
                        " "
                    ),
                    description: item.text,
                };
                return result;
            });

            const jumpTo = (selected) => {
                if (selected) {
                    var selectedCodeLens = items[explanations.indexOf(selected)];
                    if (selectedCodeLens) {
                        var start = window.activeTextEditor.document.positionAt(selectedCodeLens.start);
                        var end = window.activeTextEditor.document.positionAt(selectedCodeLens.start);
                        const range = new Range(start, start);
                        window.activeTextEditor.revealRange(range);
                        window.activeTextEditor.selection = new Selection(start, start);
                    }
                }
            };
            window.showQuickPick(explanations, { onDidSelectItem: jumpTo }).then(jumpTo);
        })
    );

    context.subscriptions.push(...disposables);
    warnAboutOriginal(context);

    // for the end-to-end tests
    return {
        getMetrics: (document) => metricsUtil.getMetrics(document),
        settings: (uri) => config.getCodeMetricsSettings(uri),
        isDisplayed: () => config.codeMetricsDisplayed,
    };
}

export function deactivate() {}
