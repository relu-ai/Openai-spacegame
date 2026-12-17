"""Browser checks for the desktop and spatial VR instrument console."""
import functools, http.server, os, pathlib, threading
from playwright.sync_api import sync_playwright
from harness import headset, Quiet, OUT, ROOT

def desktop():
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'),
          args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-zygote','--in-process-gpu'])
        page=browser.new_page(viewport={'width':1280,'height':800})
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
        page.goto(f'http://127.0.0.1:{server.server_address[1]}/index.html#test')
        page.wait_for_function('window.G_ && document.body.classList.contains("ready")')
        assert page.title()=='Silent Vector — Flight Console'
        assert page.locator('#launch').is_visible() and not page.locator('#instruments').is_visible()
        assert page.evaluate('!G_.running && G_.w.time===0')
        page.wait_for_timeout(500)
        assert page.evaluate('G_.w.time===0'),'briefing must not run the simulation'
        OUT.mkdir(exist_ok=True)
        page.screenshot(path=str(OUT/'ui-briefing.png'))
        page.click('#start')
        page.wait_for_function('G_.running && G_.instruments().alert==="LISTENING"')
        assert not page.locator('#launch').is_visible() and page.locator('#instruments').is_visible()
        page.evaluate('G_.w.foeAt=null')
        page.wait_for_function('G_.instruments().scanReady',timeout=30000)
        page.keyboard.press('g')
        page.wait_for_function('!G_.instruments().scanReady',timeout=15000)
        assert page.locator('#scan-state').inner_text()!='READY'
        page.keyboard.press('f')
        page.wait_for_function('G_.instruments().mode!=="MIXED"')
        page.evaluate('G_.w.hull=.24;G_.w.hurtAt=G_.w.time')
        page.wait_for_function('G_.instruments().hull===24')
        assert 'hot' in page.locator('#hull-meter').get_attribute('class')
        page.screenshot(path=str(OUT/'ui-flight.png'))
        for width,height in [(390,844),(844,390)]:
            page.set_viewport_size({'width':width,'height':height})
            page.wait_for_function("document.querySelector('body>canvas').clientWidth===innerWidth")
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            for id in ('velocity','thermal','hull','scan-state','alert-state'):
                b=page.locator('#'+id).bounding_box()
                assert b and b['x']>=0 and b['y']>=0 and b['x']+b['width']<=width+1 and b['y']+b['height']<=height+1,id
        assert not errors,errors
        browser.close()
    server.shutdown()
    print('Desktop: briefing freeze, flight entry, scan, flight mode, hull, responsive layout passed.',flush=True)

def spatial():
    with headset() as h:
        h.until('G_.running && G_.instruments().xr && G_.instruments().telemetryVisible',20)
        assert h.js('G_.instruments().panelPosition[1] < -.25')
        assert h.page.locator('#console').is_hidden()
        assert h.js('G_.instruments().noticeVisible')
        h.button('right','trigger',.6)
        h.until('G_.instruments().drive>0',30)
        h.button('right','trigger',0)
        h.shot('ui-vr-instruments')
        h.until('G_.instruments().scanReady',30)
        h.scan()
        h.until('!G_.instruments().scanReady',20)
    print('Emulated Quest: seat-anchored panel, headset instructions, thrust feedback and scan cooldown passed.',flush=True)

if __name__=='__main__':
    desktop()
    spatial()
