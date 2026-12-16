"""Optional Chromium end-to-end fixture. Requires Playwright and a browser."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
from io import BytesIO
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = (ROOT/'javascript/forge-theme-manager.js').read_text(encoding='utf-8')
HUD = (ROOT/'themes/iron-man-hud.css').read_text(encoding='utf-8')
DEFAULT = 'Default'
IRON = 'Iron Man HUD'
REMOTE = 'gradio/seafoam'
THOR = 'Thor — Thunder'
HULK = 'Hulk — Gamma'
BASE = (ROOT/'themes/avengers-base.css').read_text(encoding='utf-8')
AVENGERS = [IRON,THOR,HULK]
CSS = {DEFAULT:':root,.dark{--body-background-fill:#abc123}', IRON:HUD,
       REMOTE:':root,.dark{--body-background-fill:#123456}',
       THOR:BASE+(ROOT/'themes/thor.css').read_text(encoding='utf-8'),
       HULK:BASE+(ROOT/'themes/hulk.css').read_text(encoding='utf-8')}
FIXTURE = '''<!doctype html><html><head><style>:root,.dark{--body-background-fill:#ffffff} .gradio-container {background:var(--body-background-fill)}</style><style>''' + (ROOT/'style.css').read_text(encoding='utf-8') + '''</style></head>
<body class="dark"><div class="gradio-container" id="app"><div id="quicksettings"><button>Checkpoint</button></div><div id="tabs"><button>txt2img</button><button>img2img</button><button id="txt2img_generate">Generate</button><div id="settings"><div id="column_settings_ui"><div id="setting_gradio_theme">Native theme</div><div id="ftm-settings-anchor"></div></div></div></div></div><script>window.gradioApp=()=>document;</script><script>''' + SCRIPT + '</script></body></html>'

def main():
    with sync_playwright() as pw:
        kwargs = {'args':['--no-sandbox']}
        if os.environ.get('CHROMIUM_PATH'):
            kwargs['executable_path'] = os.environ['CHROMIUM_PATH']
        browser = pw.chromium.launch(**kwargs)
        page = browser.new_page(viewport={'width':1400,'height':900})
        def handle(route):
            from urllib.parse import urlparse, parse_qs
            u = urlparse(route.request.url)
            if u.path.endswith('/catalog'):
                route.fulfill(json={'themes':[DEFAULT,REMOTE,*AVENGERS], 'default':DEFAULT,'avengers':AVENGERS})
            elif u.path.endswith('/theme'):
                q = parse_qs(u.query)
                name = q['theme'][0]
                route.fulfill(json={'theme':name,'css':CSS[name],'fonts':[], 'request':q['request'][0], 'error':''})
            else:
                route.fulfill(status=200,content_type='text/html',body=FIXTURE)
        page.route('https://ftm.test/**',handle)
        page.goto('https://ftm.test/')
        def active(name):
            page.wait_for_function("n=>document.querySelector('#ftm-status')?.textContent==='Active: '+n",arg=name)
        def color(): return page.locator('#app').evaluate('el=>getComputedStyle(el).backgroundColor')
        active(DEFAULT)
        assert page.locator('#quicksettings #ftm-select').count()==0
        assert page.locator('#column_settings_ui #ftm-select').count()==1
        assert not page.locator('#setting_gradio_theme').is_visible()
        assert page.locator('#ftm-select option').all_text_contents()==[DEFAULT,REMOTE,*AVENGERS]
        assert page.locator('#ftm-select optgroup').evaluate_all('els=>els.map(e=>e.label)')==['Forge themes','Avengers']
        page.select_option('#ftm-select',THOR); active(THOR); assert color()=='rgb(12, 17, 28)'
        page.select_option('#ftm-select',HULK); active(HULK); assert color()=='rgb(16, 25, 14)'
        page.select_option('#ftm-select',IRON); active(IRON); assert color()=='rgb(16, 14, 18)'
        page.select_option('#ftm-select',DEFAULT); active(DEFAULT); assert color()=='rgb(171, 193, 35)'
        assert page.evaluate("getComputedStyle(document.body,'::before').content")=='none'
        page.select_option('#ftm-select',REMOTE); active(REMOTE)
        page.reload(); active(REMOTE); assert color()=='rgb(18, 52, 86)'
        page.select_option('#ftm-bg-mode','color')
        page.locator('#ftm-bg-color').evaluate("e=>{e.value='#445566';e.dispatchEvent(new Event('input',{bubbles:true}))}")
        assert color()=='rgb(68, 85, 102)'
        page.select_option('#ftm-select',IRON); active(IRON)
        assert color()=='rgb(68, 85, 102)'
        page.select_option('#ftm-bg-mode','image')
        buf=BytesIO(); Image.new('RGB',(16,16),'red').save(buf,format='PNG')
        page.locator('#ftm-bg-file').set_input_files({'name':'test.png','mimeType':'image/png','buffer':buf.getvalue()})
        page.wait_for_function("document.querySelector('#ftm-bg-image-name').textContent==='test.png' && document.querySelector('#ftm-bg-status').textContent === ''")
        page.select_option('#ftm-bg-fit','contain')
        page.reload(); active(IRON)
        page.wait_for_function("document.querySelector('#ftm-bg-image-name').textContent==='test.png'")
        assert page.locator('#ftm-bg-fit').input_value()=='contain'
        assert 'blob:' in page.evaluate('getComputedStyle(document.body).backgroundImage')
        page.click('#ftm-bg-remove')
        assert page.locator('#ftm-bg-mode').input_value()=='theme'
        assert color()=='rgb(16, 14, 18)'
        browser.close()
        print('PASS: Settings placement, live theme and background switching, image restore and removal')

if __name__=='__main__': main()
