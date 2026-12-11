"""End-to-end in a real VS Code (VS Code server web build + Chromium via Playwright), for machines without GTK.
Setup (see LAUNCH.md): start a VS Code server with the .vsix and e2e/lang-stub installed, copy e2e/fixture to WS.
Usage: WS=/path/to/copy/of/e2e/fixture PORT=8125 python3 e2e/web.py
Checks what a user sees: the code lens text above classify() in sample.ts, the lens in a Vue <script setup lang="ts"
generic> block, the gutter squares, the Toggle command hiding the lenses without making the file dirty, and the lens
in a Lua file. Prints PASS/FAIL per check, exits 1 on a FAIL."""
import os
import sys
import time

from playwright.sync_api import sync_playwright

WS = os.environ.get("WS", "/tmp/cmserver/ws")
PORT = os.environ.get("PORT", "8125")
SHOT = os.environ.get("SHOT", os.path.join(os.path.dirname(WS), "codemetrics-e2e.png"))
results = []


def check(name, ok, detail=""):
    results.append(("PASS " if ok else "FAIL ") + name + ("" if ok else f": {detail[:500]}"))


def lens_texts(pg):
    return [t.strip() for t in pg.locator(".codelens-decoration").all_inner_texts() if t.strip()]


def wait_lenses(pg, pred, secs=30):
    texts = []
    for _ in range(secs * 2):
        texts = lens_texts(pg)
        if pred(texts):
            return texts
        time.sleep(0.5)
    return texts


def open_file(pg, name):
    pg.keyboard.press("Control+p"); time.sleep(1)
    pg.keyboard.type(name); time.sleep(1.5); pg.keyboard.press("Enter"); time.sleep(3)


def run_command(pg, title):
    pg.keyboard.press("F1"); time.sleep(1)
    pg.keyboard.type(title); time.sleep(1.5); pg.keyboard.press("Enter"); time.sleep(2)


with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
    pg = b.new_page(viewport={"width": 1500, "height": 950})
    pg.goto(f"http://127.0.0.1:{PORT}/?folder={WS}")
    pg.wait_for_selector(".monaco-workbench", timeout=60000)
    time.sleep(8)
    for _ in range(3):
        if "Restricted Mode is intended" not in pg.inner_text("body"):
            break
        pg.get_by_text("Manage", exact=True).first.click(); time.sleep(3)
        pg.get_by_role("button", name="Trust", exact=True).first.click(); time.sleep(3)
    while pg.locator(".monaco-modal-editor-block").count():
        pg.keyboard.press("Escape"); time.sleep(1)
        if pg.locator(".monaco-modal-editor-block").count():
            pg.keyboard.press("Control+F4"); time.sleep(1)
            break

    open_file(pg, "sample.ts")
    texts = wait_lenses(pg, lambda t: any(x.startswith("Complexity is") for x in t))
    check("sample.ts shows a 'Complexity is N' lens above classify()", any(x.startswith("Complexity is 1") for x in texts), str(texts))
    check("only functions above the threshold get a lens (tiny() has none)", len([x for x in texts if x.startswith("Complexity")]) == 1, str(texts))
    squares = pg.locator(".view-overlays, .view-lines").first.evaluate("() => document.querySelectorAll('.monaco-editor .ced-1, .monaco-editor [class*=\"ced-\"]').length")
    check("complexity square is drawn", squares > 0, f"decorations: {squares}")
    pg.screenshot(path=SHOT)

    run_command(pg, "CodeMetrics: Toggle code metrics")
    texts = wait_lenses(pg, lambda t: not any(x.startswith("Complexity") for x in t), 10)
    tab = pg.locator(".tab.active").first
    dirty = "dirty" in (tab.get_attribute("class") or "")
    check("Toggle code metrics hides the lens", not any(x.startswith("Complexity") for x in texts), str(texts))
    check("...without editing the file (the original typed a space and ran undo)", not dirty, tab.get_attribute("class") or "")
    run_command(pg, "CodeMetrics: Toggle code metrics")
    texts = wait_lenses(pg, lambda t: any(x.startswith("Complexity") for x in t), 15)
    check("toggling again brings it back", any(x.startswith("Complexity") for x in texts), str(texts))

    open_file(pg, "Component.vue")
    texts = wait_lenses(pg, lambda t: any(x.startswith("Complexity is") for x in t))
    check('Vue <script setup lang="ts" generic=...> gets a lens (none in the original, #117)', any(x.startswith("Complexity is") for x in texts), str(texts))

    open_file(pg, "script.lua")
    texts = wait_lenses(pg, lambda t: any(x.startswith("Complexity is") for x in t))
    check("Lua if/elseif/else: Complexity is 8 (the original said 20)", any(x.startswith("Complexity is 8 ") for x in texts), str(texts))
    b.close()

print("\n".join(results))
print("screenshot:", SHOT)
sys.exit(1 if any(r.startswith("FAIL") for r in results) else 0)
