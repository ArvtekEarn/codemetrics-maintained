# Changelog

## 1.27.2 (with the support page)

- The Sponsor link (VS Code Extensions view, Marketplace, Open VSX) and the README point to a pay-what-you-want support page: https://arvtek.gumroad.com/l/support. It replaces the GitHub Sponsors link, which led nowhere. No code change.

## 1.27.1 (16 December 2026)

- Removed the Sponsor link (it pointed to a GitHub Sponsors page that does not exist).

## 1.27.0 — CodeMetrics (Maintained), first release (ArvtekEarn)

Fork of kisstkondoros.vscode-codemetrics 1.26.1 (28 Dec 2022). Same settings, same defaults, same commands; code
without `??`/`??=`/`&&=`/`||=` gets the same numbers as 1.26.1 (checked against the original parser on a corpus,
`test/fixtures/upstream-golden.json`).

- Vue: every `<script>` block is measured whatever its attributes (`<script setup>`, `generic="…"`, `lang='ts'`,
  `lang=ts`, `lang="tsx"`, `type="module"`); 1.26.1 showed no lens for them (#117).
- Svelte (`<script>`, `<script module>`, `context="module"`) (#111) and Astro (frontmatter, `<script>`); settings
  `basics.EnabledForSvelte`, `basics.EnabledForAstro`.
- HTML: JSON-LD, import maps, `text/template` and `src`-only scripts are skipped instead of parsed as code.
- `??` and `??=` add complexity (setting `nodeconfiguration.NullishCoalescing`, default 1) (#122); `&&=` and `||=`
  count as binary expressions like `&&` and `||`.
- `basics.SeparateNestedFunctions`: lens shows `own + nested`, levels and colours use the function's own complexity (#124).
- TypeScript 6.0 parser (was 4.9): `function f<const T>()` no longer breaks the measure. Script kind taken from the
  language id, so TSX in untitled editors parses as TSX.
- Lua: each `if`/`elseif`/`else` clause counted once (1.26.1 counted the clause list once per clause: 20 instead of 8
  for a three-way if); `and`/`or` in conditions count (`luaconfiguration.LogicalExpression`); `local f = function`
  and `t.f = function` get a lens.
- *Toggle code metrics* and *Toggle code lenses for arrow functions* refresh the lenses directly: 1.26.1 typed a space
  in the file and ran Undo (dirty file, undo history, failed in read-only editors). The toggle also hides the
  complexity squares. Settings changes apply at once.
- Expression statements are explained as "Expression statement" (was "Export assignment").
- Commands under the *CodeMetrics* category. Offers once to show the original extension when both are enabled.
- Bundled (esbuild), no runtime dependencies; vscode-languageclient 9; VS Code ≥ 1.82. Published on Open VSX too.
- Tests: mocha unit tests (parser, server, embedded scripts, Lua, settings compatibility) and an end-to-end suite in
  a real VS Code (`e2e/`).
