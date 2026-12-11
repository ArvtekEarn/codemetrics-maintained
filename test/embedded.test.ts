import * as assert from "assert";
import { extractEmbeddedScripts } from "../src/metrics/server/EmbeddedScripts";
import { lenses } from "./helpers";

const fn = "function check(x) { if (x) { return 1 } if (x > 1) { return 2 } return x ? 3 : 4 }";

describe("embedded scripts: offsets are kept", () => {
    it("blanked text has the same length and the same line breaks", () => {
        const src = `<template>\n  <div>{{ a }}</div>\n</template>\n<script setup lang="ts">\n${fn}\n</script>\n<style>\n.a{}\n</style>\n`;
        const r = extractEmbeddedScripts(src, "vue");
        assert.strictEqual(r.text.length, src.length);
        assert.deepStrictEqual(r.text.split("\n").length, src.split("\n").length);
        assert.strictEqual(r.text.indexOf("function check"), src.indexOf("function check"));
        assert.strictEqual(r.kind, "ts");
        assert.strictEqual(r.blocks, 1);
        assert.ok(!r.text.includes("template") && !r.text.includes(".a{}"));
    });
});

describe("Vue single-file components (#117)", () => {
    // every spelling of the script tag the original turned into a comment (no lens at all)
    const tags = [
        '<script setup lang="ts" generic="T extends string">',
        "<script lang='ts' setup>",
        "<script lang=ts>",
        '<script  setup  lang="ts" >',
        '<script lang="tsx">',
        "<script setup>",
        '<script type="module">',
    ];
    for (const tag of tags) {
        it(`lens on the right line with ${tag}`, () => {
            const src = `<template>\n  <p>hi</p>\n</template>\n\n${tag}\n${fn}\n</script>\n`;
            const r = lenses(src, "vue");
            assert.strictEqual(r.lines.length, 1, tag + " → " + JSON.stringify(r.lines.map((l) => l.text)));
            assert.strictEqual(r.lines[0].line, 6);
            assert.ok(r.lines[0].text.startsWith("function check"));
        });
    }
    it("both <script> and <script setup> blocks are measured", () => {
        const src = `<script lang="ts">\nexport default { name: "A" }\n${fn}\n</script>\n<script setup lang="ts">\n${fn.replace("check", "other")}\n</script>\n<template><p/></template>\n`;
        const r = lenses(src, "vue");
        assert.deepStrictEqual(r.lines.map((l) => l.line), [3, 6]);
    });
    it("TypeScript-only syntax in lang=ts (type annotations, generics) parses", () => {
        const src = `<script setup lang="ts">\nconst props = defineProps<{ a: number }>()\nfunction typed(x: number): string { if (x) { return "1" } if (x > 1) { return "2" } return x ? "3" : "4" }\n</script>\n`;
        const r = lenses(src, "vue");
        assert.ok(r.lines.some((l) => l.text.startsWith("function typed") && l.complexity >= 3));
    });
    it("template expressions are not measured", () => {
        const src = `<template>\n  <p v-if="a && b || c">{{ x ? y : z }}</p>\n</template>\n<script>\nexport default {}\n</script>\n`;
        assert.strictEqual(lenses(src, "vue", { CodeLensHiddenUnder: 0 } as any).lines.length, 0);
    });
    it("EnabledForVue false", () => {
        assert.strictEqual(lenses(`<script>\n${fn}\n</script>`, "vue", { EnabledForVue: false } as any).lines.length, 0);
    });
});

describe("Svelte (#111)", () => {
    it("instance and module scripts, Svelte 5 attribute forms", () => {
        const src = `<script module>\n${fn}\n</script>\n<script lang="ts">\n  let { n }: { n: number } = $props();\n${fn.replace("check", "inst")}\n</script>\n\n{#if n > 1}<p>{n}</p>{/if}\n`;
        const r = lenses(src, "svelte");
        assert.deepStrictEqual(r.lines.map((l) => [l.line, l.text.slice(0, 14)]), [[2, "function check"], [6, "function inst("]]);
    });
    it("Svelte 4 context=module", () => {
        const r = lenses(`<script context="module">\n${fn}\n</script>\n<div/>`, "svelte");
        assert.strictEqual(r.lines.length, 1);
    });
    it("EnabledForSvelte false", () => {
        assert.strictEqual(lenses(`<script>\n${fn}\n</script>`, "svelte", { EnabledForSvelte: false } as any).lines.length, 0);
    });
});

describe("Astro", () => {
    it("frontmatter and client scripts", () => {
        const src = `---\nimport Layout from "../l.astro";\n${fn}\n---\n<Layout>\n  <p>{check(1)}</p>\n</Layout>\n<script>\n${fn.replace("check", "client")}\n</script>\n`;
        const r = lenses(src, "astro");
        assert.deepStrictEqual(r.lines.map((l) => l.line), [3, 9]);
    });
});

describe("HTML", () => {
    it("inline scripts measured; JSON, templates and src-only scripts skipped", () => {
        const src = [
            "<!doctype html><html><head>",
            '<script src="lib.js"></script>',
            '<script type="application/ld+json">{ "a": 1 }</script>',
            '<script type="importmap">{ "imports": {} }</script>',
            '<script type="text/template"><% if (a) { %> x <% } %></script>',
            "</head><body>",
            "<script>",
            fn,
            "</script>",
            '<script type="module">',
            fn.replace("check", "mod"),
            "</script>",
            "</body></html>",
        ].join("\n");
        const r = lenses(src, "html");
        assert.deepStrictEqual(r.lines.map((l) => [l.line, l.text.slice(0, 12)]), [[8, "function che"], [11, "function mod"]]);
    });
    it("an attribute containing > does not end the tag early", () => {
        const src = `<script data-x="a>b">\n${fn}\n</script>`;
        assert.strictEqual(lenses(src, "html").lines[0].line, 2);
    });
    it("unclosed script at the end of the file", () => {
        assert.strictEqual(lenses(`<p></p>\n<script>\n${fn}\n`, "html").lines.length, 1);
    });
});
