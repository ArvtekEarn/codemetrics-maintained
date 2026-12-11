/**
 * Finds the JavaScript / TypeScript inside HTML-like files (Vue, Svelte, Astro, HTML) and returns a text of the same
 * length where everything else is blanked out with spaces (line breaks kept), so offsets, lines and columns reported
 * by the parser point at the right place in the original file.
 *
 * Replaces the upstream regex trick that only recognised four exact spellings of the <script> tag, so
 * `<script setup lang="ts" generic="T">`, `<script lang='ts'>`, `<script type="module">` or `<script context="module">`
 * were measured as a comment (no code lens at all), and JSON / template scripts were parsed as code (#111, #117).
 */
export type EmbeddedScriptKind = "js" | "jsx" | "ts" | "tsx";

export interface EmbeddedScripts {
    text: string;
    kind: EmbeddedScriptKind;
    blocks: number;
}

const scriptOpen = /<script\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
const scriptClose = /<\/script\s*>/gi;
const codeTypes = ["", "module", "text/javascript", "application/javascript", "text/typescript", "text/babel", "text/jsx", "text/tsx"];

function attribute(attributes: string, name: string): string | undefined {
    const m = new RegExp("(?:^|\\s)" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'>]+))", "i").exec(attributes);
    if (!m) {
        return new RegExp("(?:^|\\s)" + name + "(?=\\s|$|/)", "i").test(attributes) ? "" : undefined;
    }
    return (m[1] ?? m[2] ?? m[3] ?? "").trim();
}

function blank(text: string): string {
    return text.replace(/[^\r\n]/g, " ");
}

function kindOf(lang: string | undefined, type: string | undefined): EmbeddedScriptKind {
    const v = ((lang || "") + " " + (type || "")).toLowerCase();
    if (/\btsx\b/.test(v)) return "tsx";
    if (/\b(ts|typescript)\b/.test(v)) return "ts";
    if (/\bjsx\b|babel/.test(v)) return "jsx";
    return "js";
}

const rank: Record<EmbeddedScriptKind, number> = { js: 0, jsx: 1, ts: 2, tsx: 3 };

export function extractEmbeddedScripts(input: string, languageId?: string): EmbeddedScripts {
    const keep: Array<[number, number]> = [];
    let kind: EmbeddedScriptKind = "js";
    let blocks = 0;

    // Astro: the frontmatter between the leading --- fences is TypeScript.
    if (languageId === "astro") {
        const m = /^(\s*---[ \t]*\r?\n)([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/.exec(input);
        if (m) {
            const start = m[1].length;
            keep.push([start, start + m[2].length]);
            kind = "ts";
            blocks++;
        }
    }

    scriptOpen.lastIndex = 0;
    let open: RegExpExecArray | null;
    while ((open = scriptOpen.exec(input))) {
        const attributes = open[1] || "";
        const start = open.index + open[0].length;
        if (/\/\s*$/.test(attributes)) {
            continue; // <script src="..." />
        }
        scriptClose.lastIndex = start;
        const close = scriptClose.exec(input);
        const end = close ? close.index : input.length;
        scriptOpen.lastIndex = close ? close.index + close[0].length : input.length;

        const type = attribute(attributes, "type");
        if (type !== undefined && codeTypes.indexOf(type.toLowerCase()) < 0) {
            continue; // application/json, application/ld+json, text/template, importmap ...
        }
        if (attribute(attributes, "src") !== undefined && input.substring(start, end).trim() === "") {
            continue;
        }
        const k = kindOf(attribute(attributes, "lang"), type);
        if (rank[k] > rank[kind]) {
            kind = k;
        }
        keep.push([start, end]);
        blocks++;
    }

    let text = "";
    let pos = 0;
    for (const [s, e] of keep.sort((a, b) => a[0] - b[0])) {
        if (s < pos) continue;
        text += blank(input.substring(pos, s)) + input.substring(s, e);
        pos = e;
    }
    text += blank(input.substring(pos));
    return { text, kind, blocks };
}
