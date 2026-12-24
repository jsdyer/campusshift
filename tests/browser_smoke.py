"""Exercise a fall comparison, IRCC period and archive in Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

def main():
    shots = ROOT/'browser-checks'
    shots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as inbox:
        shutil.copytree(ROOT/'dist', Path(inbox)/'campusshift')
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=inbox))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch()
                for w in [1320,375,320]:
                    page=browser.new_page(viewport={'width':w,'height':980})
                    page.set_default_timeout(5500)
                    errors=[]
                    page.on("pageerror",lambda e: errors.append(str(e)))
                    page.on("console",lambda m: print(m.text) if m.type=="error" else None)
                    page.route("**/assets/*.js",lambda r:r.fulfill(status=200,body='',content_type="text/javascript"))
                    page.goto(f'http://127.0.0.1:{server.server_port}/campusshift/')
                    page.wait_for_selector('#trend .mark')
                    assert 'Conestoga' in page.inner_text('#subject')
                    page.screenshot(path=shots/f'campus-{w}.png')
                    assert page.evaluate('document.documentElement.scrollWidth')<=w
                    page.fill('#search','KPU')
                    assert 'Kwantlen' in page.inner_text('#subject')
                    page.click('[data-id="13"]')
                    page.select_option('#end','2024')
                    page.select_option('#start','2023')
                    assert 'Dalhousie' in page.inner_text('#subject')
                    assert page.inner_text('#change').startswith(('+','-')) or page.inner_text('#change')=='0'
                    page.select_option('#period','7')
                    assert 'Jul 2025' in page.inner_text('#permitChart')
                    page.screenshot(path=shots/f'permits-{w}.png')
                    page.goto(page.locator('#share').get_attribute('href'))
                    page.reload()
                    page.wait_for_selector('#trend .mark')
                    assert 'Dalhousie' in page.inner_text('#permitLabel')
                    assert page.input_value('#period')=='7'
                    with page.expect_download() as item:page.click('#csv')
                    assert 'Dalhousie' in item.value.path().read_text()
                    page.fill('#permitSearch','college')
                    page.select_option('#dli',index=0)
                    with page.expect_download() as item:page.click('#pcsv')
                    assert 'Permit holders' in item.value.path().read_text()
                    page.select_option('#sort','gain')
                    page.click('[data-id="1"]')
                    page.click('#peers button >> nth=0')
                    assert page.input_value('#place')!='1'
                    page.fill('#search','zzzznomatches')
                    assert '0 matches' in page.inner_text('#matches')
                    page.click('[data-id="227"]')
                    assert page.evaluate('document.documentElement.scrollWidth')<=w
                    assert not errors,errors
                    page.close()
                browser.close()
        finally:
            server.shutdown()
            server.server_close()
    print('Campus Shift desktop and mobile checks passed')
if __name__=='__main__':main()
