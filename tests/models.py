"""Real WebGL model-inspector smoke test, including every model and near/far rock geometry."""
import functools, http.server, os, pathlib, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_address[1]}/models.html?test'
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'),
           args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-zygote','--in-process-gpu'])
        page=browser.new_page(viewport={'width':1280,'height':800})
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
        page.goto(url+'#salvage-tug')
        page.wait_for_function('window.ART_&&ART_.id==="salvage-tug"')
        assert page.evaluate('ART_.triangles')==1804
        assert page.locator('canvas').count()==1
        assert '48%' in page.locator('#length').text_content()
        assert page.locator('#drives').text_content()=='1'
        assert page.locator('[data-id]').count()==11
        old=page.evaluate('ART_.camera')
        page.click('[data-view=rear]')
        assert page.evaluate('ART_.camera')[0]<0 and page.evaluate('ART_.camera')!=old
        page.click('[data-view=top]')
        assert page.evaluate('ART_.camera')[1]>0
        page.select_option('#view-mode','wire')
        assert page.evaluate('ART_.mode')=='wire'
        page.select_option('#view-mode','scan')
        assert page.evaluate('ART_.wire')
        page.locator('#drive').fill('1')
        assert page.evaluate('ART_.drive')==1
        page.locator('#light').fill('1.5')
        assert page.evaluate('ART_.light')==1.5
        page.click('#reset');assert page.evaluate('ART_.mode')=='textured'
        page.click('[data-id=patrol-interceptor]')
        assert page.evaluate('ART_.triangles')==2188
        assert page.locator('#drive-row').is_hidden()
        assert '100%' in page.locator('#length').text_content()
        assert page.locator('#drives').text_content()=='4'
        for i in range(1,10):
            asset=f'asteroid-{i:02}'
            page.click(f'[data-id={asset}]')
            assert page.evaluate('ART_.id')==asset
            page.select_option('#lod','near')
            near=page.evaluate('ART_.triangles')
            assert near==2000
            page.select_option('#lod','medium')
            assert page.evaluate('ART_.triangles')==500
            page.select_option('#lod','far')
            assert page.evaluate('ART_.triangles')==180
            page.select_option('#view-mode','scan')
            assert page.evaluate('ART_.wire')
            page.select_option('#view-mode','clay')
            page.select_option('#view-mode','textured')
        page.goto(url+'#asteroid-04')
        page.wait_for_function('window.ART_&&ART_.id==="asteroid-04"')
        page.set_viewport_size({'width':390,'height':844})
        page.wait_for_timeout(500)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors
        browser.close()
    print('Model inspector: 11 assets, all rock LODs, deep links, viewpoints, visual controls and mobile layout passed.')
finally:
    server.shutdown()
