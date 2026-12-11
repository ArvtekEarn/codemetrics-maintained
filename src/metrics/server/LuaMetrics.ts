import { MetricsModel, IMetricsModel } from "../../core/MetricsModel";
import { ILuaStatementMetricsConfiguration } from "../common/LuaStatementMetricsConfiguration";
import * as parser from "luaparse";

export class LuaMetrics {
    public getMetricsFromLuaSource(settings: ILuaStatementMetricsConfiguration, source: string): IMetricsModel {
        const root = new MetricsModel(0, 0, "root", 0, 0, 0, "root", false, false, "SUM");
        try {
            const ast = parser.parse(source, { locations: true, ranges: true });
            if (Array.isArray(ast.body)) {
                ast.body.forEach((child) => this.appendNode(settings, child, root));
            } else {
                this.appendNode(settings, ast, root);
            }
        } catch (error) {
            console.log("Failed to parse file" + error);
        }
        return root;
    }
    private appendNode(settings: ILuaStatementMetricsConfiguration, node, parent: IMetricsModel) {
        if (Array.isArray(node)) {
            node.forEach((child) => this.appendNode(settings, child, parent));
            return;
        }

        const content = node.value || node.name || node.raw || node.type || "";

        const complexity = settings[node.type];
        const isNodeVisible = node.type == "FunctionDeclaration";

        if (node.range) {
            const model = new MetricsModel(
                node.range[0],
                node.range[1],
                content,
                node.loc.start.line,
                node.loc.start.column,
                complexity,
                this.camelToSpaced(node.type),
                true,
                isNodeVisible,
                "SUM"
            );
            model.isFunction = isNodeVisible;
            parent.children.push(model);

            // `and` / `or` in conditions count like && and || do in TypeScript
            if (node.condition) {
                this.appendLogical(settings, node.condition, model);
            }
            // `local f = function () ... end` and `t.f = function () ... end` get their own code lens
            if (Array.isArray(node.init)) {
                node.init
                    .filter((child) => child && child.type == "FunctionDeclaration")
                    .forEach((child) => this.appendNode(settings, child, model));
            }
            if (node.body) {
                this.appendNode(settings, node.body, model);
            } else if (node.clauses) {
                // upstream appended the whole clause list once per clause (if/elseif/else counted 3 x 3)
                node.clauses.forEach((subNode) => {
                    this.appendNode(settings, subNode, model);
                });
            }
        } else {
            console.log("no range: " + JSON.stringify(node));
        }
    }
    private appendLogical(settings: ILuaStatementMetricsConfiguration, node, parent: IMetricsModel) {
        if (!node || typeof node !== "object") {
            return;
        }
        if (node.type == "LogicalExpression") {
            this.appendNode(settings, { ...node, body: undefined, clauses: undefined, condition: undefined }, parent);
            this.appendLogical(settings, node.left, parent);
            this.appendLogical(settings, node.right, parent);
        } else if (node.type == "UnaryExpression") {
            this.appendLogical(settings, node.argument, parent);
        }
    }

    private camelToSpaced(input: string): string {
        return input.replace(/^[a-z]|[A-Z]/g, function (v, i) {
            return i === 0 ? v.toUpperCase() : " " + v.toLowerCase();
        });
    }
}
