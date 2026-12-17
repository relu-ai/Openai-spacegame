"""Run after starting python -m http.server 8000 at the repo root.
Install playwright + its Chromium browser; requires internet for pinned Three.js.
"""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_PATH") or None,
        headless=True,
        args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    )
    page = browser.new_page(viewport={"width": 1280, "height": 800})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(os.environ.get("SILENT_VECTOR_URL", "http://localhost:8000/#test"))
    page.wait_for_function("document.querySelector('#loading').textContent.includes('FLIGHT SYSTEMS READY')", timeout=30000)
    assert page.locator("#viewport canvas").count() == 1
    assert page.locator("#snap-angle option").count() == 2
    assert page.locator("#vr-quality option").count() == 2
    page.locator("#play").click()
    page.keyboard.down("w")
    page.wait_for_timeout(1300)
    page.keyboard.up("w")
    assert page.evaluate("SilentVector.telemetry().speed") > 8
    # A conservative desktop draw-call guard; actual headset metrics need a Quest.
    calls = page.evaluate("SilentVector.renderer.info.render.calls")
    assert 0 < calls < 120, calls
    print("Desktop visible draw calls:", calls)
    page.keyboard.press("q")
    page.wait_for_timeout(250)
    assert page.evaluate("SilentVector.telemetry().radiators")
    page.keyboard.press("e")
    page.wait_for_timeout(250)
    assert page.evaluate("SilentVector.telemetry().ping") > 0
    page.keyboard.press("c")
    page.wait_for_timeout(250)
    assert page.evaluate("SilentVector.telemetry().decoys") == 1
    assert page.evaluate("SilentVector.telemetry().activeDecoys") == 1
    page.keyboard.press("Escape")
    assert page.locator("#menu").is_visible()
    page.locator("#play").click()
    assert not page.locator("#menu").is_visible()
    assert not errors, errors
    browser.close()
    print("Desktop launch, thrust, radiator toggle, scan, decoy, pause and resume passed.")
