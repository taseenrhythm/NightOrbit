"""Browser smoke tests for the exact assets bundled in the Android WebView.
Run: python -m pip install playwright; playwright install chromium; python tests/ui_test.py
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, tempfile, threading, http.server, functools, os
root=Path(__file__).resolve().parents[1]
assets=root/'app/src/main/assets'
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(assets)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p:
    execpath=os.environ.get('CHROMIUM_EXECUTABLE')
    browser=p.chromium.launch(headless=True,executable_path=execpath,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True,accept_downloads=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto(url)
    page.wait_for_function("document.getElementById('clockTime').textContent === '25:00'")
    assert page.locator('#rankName').inner_text()=='Stargazer'
    page.screenshot(path=str(root/'test-focus.png'),full_page=True)
    page.fill('#taskInput','Study algorithms')
    page.click('#taskForm button')
    assert 'Study algorithms' in page.locator('#tasks').inner_text()
    page.locator('.task-name').click()
    page.fill('#editTaskTag','CS')
    page.fill('#editTaskNotes','Analyze runtime complexity')
    page.click('#taskEditForm button[type=submit]')
    page.locator('#activeTask').select_option(label='Study algorithms')
    page.click('#profileBtn')
    page.fill('#nameInput','Taseen')
    page.fill('#goalInput','Small steps, big orbit.')
    page.click('#profileForm button[type=submit]')
    assert 'Taseen' in page.locator('#welcome').inner_text()
    page.click('[data-page=settings]')
    page.fill('#sFocus','1')
    page.click('#durationForm button[type=submit]')
    page.click('[data-clock=analog]')
    page.click('.palette[title=Eclipse]')
    page.wait_for_function("document.documentElement.style.getPropertyValue('--accent') === '#79ded0'")
    page.click('[data-page=focus]')
    assert page.locator('#clockTime').inner_text()=='01:00'
    assert 'analog' in page.locator('#clockWrap').get_attribute('class')
    page.click('#startBtn')
    page.wait_for_timeout(1200)
    assert page.locator('#startText').inner_text()=='Pause'
    page.click('#startBtn')
    assert page.locator('#startText').inner_text()=='Resume'
    page.click('#startBtn')
    # Simulate session completion while app is closed and then restore.
    page.evaluate("""() => {state.timer.end=Date.now()-1000;save();}""")
    page.reload()
    page.wait_for_function("document.getElementById('clockLabel').textContent === 'SHORT BREAK'")
    assert '1 / 4' in page.locator('#goalCount').inner_text()
    page.click('[data-page=insights]')
    assert page.locator('#totalSessions').inner_text()=='1'
    assert page.locator('#todayMin').inner_text()=='1m'
    assert 'Study algorithms' in page.locator('#history').inner_text()
    page.screenshot(path=str(root/'test-insights.png'),full_page=True)
    with page.expect_download() as dl:page.click('#exportBtn')
    csv=Path(dl.value.path()).read_text()
    assert 'Study algorithms' in csv
    page.click('[data-page=music]')
    page.click('[data-track=rain]')
    page.wait_for_function("document.getElementById('playingTitle').textContent === 'Midnight rain'")
    page.click('#audioStop')
    page.select_option('#providerSelect','youtube')
    page.fill('#linkName','Study mix')
    page.fill('#linkUrl','https://youtu.be/example')
    page.click('#linkForm button[type=submit]')
    assert 'Study mix' in page.locator('#links').inner_text()
    page.click('[data-page=settings]')
    with page.expect_download() as dl:page.click('#backupBtn')
    backup=Path(dl.value.path()).read_text()
    assert json.loads(backup)['state']['profile']['name']=='Taseen'
    page.click('#clearBtn')
    assert page.locator('#profileName').inner_text()=='Stargazer'
    page.locator('#restoreInput').set_input_files({'name':'backup.json','mimeType':'application/json','buffer':backup.encode()})
    page.wait_for_function("document.getElementById('profileName').textContent === 'Taseen'")
    page.click('[data-page=focus]')
    assert 'Taseen' in page.locator('#welcome').inner_text()
    assert not errors,errors
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'Horizontal overflow'
    browser.close()
server.shutdown()
print('UI smoke tests passed: timer, profile, tasks, preferences, rank, history, audio, saved links, export and restore.')
