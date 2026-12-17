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
    page.wait_for_function("['FLIGHT SYSTEMS READY','TACTICAL MODE'].some(x=>document.querySelector('#loading').textContent.includes(x))", timeout=45000)
    assert page.locator("#viewport canvas").count() == 1
    assert page.locator("#snap-angle option").count() == 2
    assert page.locator("#vr-quality option").count() == 2
    page.locator("#play").click()
    page.keyboard.down("w")
    page.wait_for_timeout(1300)
    page.keyboard.up("w")
    assert page.evaluate("SilentVector.telemetry().speed") > 8
    # A conservative desktop draw-call guard; actual headset metrics need a Quest.
    if page.evaluate("SilentVector.renderer !== null"):
        calls = page.evaluate("SilentVector.renderer.info.render.calls")
        assert 0 < calls < 120, calls
        print("Desktop visible draw calls:", calls)
    else:
        assert page.evaluate("SilentVector.viewState().tactical")
        print("GPU-independent tactical mode active.")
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
    assert page.evaluate("SilentVector.viewState().paused")
    before = page.evaluate("SilentVector.getWorld().time")
    page.wait_for_timeout(250)
    assert page.evaluate("SilentVector.getWorld().time") == before
    page.locator("#play").click()
    assert not page.locator("#menu").is_visible()
    assert not page.evaluate("SilentVector.viewState().paused")
    # Return to operations, select the freight/optical scenario, and verify
    # world selection, rendered mission labels, progress and result controls.
    page.keyboard.press("Escape")
    page.locator("#abort").click()
    page.locator("#mission-select").select_option("ash-ledger")
    assert "ASH LEDGER" in page.locator("#briefing-kicker").inner_text()
    page.locator("#play").click()
    assert page.evaluate("SilentVector.telemetry().missionId") == "ash-ledger"
    assert "FREIGHTER" in page.locator("#mission").inner_text()
    page.evaluate("""() => {
      const w=SilentVector.getWorld();
      w.player.v=[0,0,0];
      w.player.p=[...w.relay]; w.data=.999;
      SilentVector.step({},.1);
    }""")
    page.wait_for_function("document.querySelector('#mission').textContent.includes('UPLINK')")
    page.evaluate("""() => {
      const w=SilentVector.getWorld();
      w.player.p=[...w.uplink]; w.player.heat=0; w.player.v=[0,0,0]; w.transmitted=.999;
      SilentVector.step({},.1);
      w.player.p=[...w.extraction]; SilentVector.step({},.1);
    }""")
    page.wait_for_function("!document.querySelector('#result').hidden")
    assert page.locator("#result-title").inner_text() == "EXTRACTED."
    assert page.locator("#debrief dd").count() == 6
    page.locator("#mission-menu").click()
    assert page.locator("#mission-select").is_enabled()
    page.locator("#mission-select").select_option("drift-check")
    assert "DRIFT CHECK" in page.locator("#briefing-kicker").inner_text()
    page.locator("#play").click()
    assert page.evaluate("SilentVector.telemetry().missionId") == "drift-check"
    assert page.evaluate("SilentVector.getWorld().hunters.length") == 0
    assert "CALIBRATION RANGE" in page.locator("#alert").inner_text()
    page.keyboard.press("Escape")
    page.locator("#abort").click()
    assert not errors, errors
    browser.close()
    print("Desktop launch, thrust, radiator toggle, scan, decoy, pause/resume, operation selection and Ash Ledger stage/result UI passed.")
