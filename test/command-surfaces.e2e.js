'use strict';
/* Browser contract test for the real Command host/iframe lifecycle. The frame
   documents are local fixtures: this proves continuity, not domain workflows. */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();
const root = path.join(__dirname, '..');
const scripts = ['command/romp.js', 'command/verdeler.js', 'command/bladhaak.js',
  'command/surfaces.js', 'command/werktafel.js', 'command.js'];
const styles = ['/shared/command.css', '/ds/edge-command.css', '/ds/tokens.css', '/ds/componenten/edge-command.css'];
const fixture = `<!doctype html><html><head><link rel="stylesheet" href="/shared/command.css"><link rel="stylesheet" href="/ds/edge-command.css"></head><body><div id="app" class="active"></div><div id="onbGate" hidden></div>
<script>
window.RTGCommandCatalog={APPS:[],appUit:function(){return null},titelVan:function(url,title){return title||url},context:function(){return ''}};
window.RTGCommandInlogpoort=function(){return {naar:function(){},terug:function(){}}};
window.RTGCommandBank=function(){return {bouw:function(){},vul:function(){},stop:function(){}}};
window.RTGCommandConsole=function(){return {bouw:function(){},intro:function(){},toonBlad:function(){},klein:function(){}}};
window.RTGCommandPraat=function(){return {bouw:function(){},open:function(){},stop:function(){}}};
window.RTGCommandBeginscherm=function(el){var p=document.createElement('p');p.className='cmd-leeg';p.textContent='Home';el.appendChild(p)};
window.surfaceEvents=[];window.addEventListener('rtg-command-surfacechange',function(e){surfaceEvents.push(e.detail)});
</script>${scripts.map(s => `<script src="/shared/${s}"></script>`).join('')}</body></html>`;

test('Command: two surfaces preserve real iframe identity, inputs and independent navigation',
  { skip: geenBrowser(pw) }, async () => {
    const server = http.createServer((req, res) => {
      const route = new URL(req.url, 'http://local.test').pathname;
      if (route.startsWith('/shared/') && scripts.includes(route.slice('/shared/'.length))) {
        res.setHeader('Content-Type', 'text/javascript');
        res.end(fs.readFileSync(path.join(root, 'public', route))); return;
      }
      if (styles.includes(route)) {
        res.setHeader('Content-Type', 'text/css'); res.end(fs.readFileSync(path.join(root, 'public', route))); return;
      }
      res.setHeader('Content-Type', 'text/html');
      if (route.startsWith('/apps/')) {
        res.end(`<!doctype html><title>Fixture</title><textarea aria-label="Draft"></textarea><button id="action">Act</button><script>
          window.marker=Math.random();window.actions=0;document.getElementById('action').onclick=function(){window.actions++};
          window.startVideo=async function(){
            var canvas=document.createElement('canvas');canvas.width=120;canvas.height=64;
            var ctx=canvas.getContext('2d'),tick=0;
            function draw(){ctx.fillStyle=(tick++%2)?'navy':'gold';ctx.fillRect(0,0,120,64)}draw();
            window.testStream=canvas.captureStream(12);
            var video=document.createElement('video');video.muted=true;video.playsInline=true;video.controls=true;
            video.width=120;video.height=64;video.srcObject=testStream;document.body.appendChild(video);window.testVideo=video;
            window.drawTimer=setInterval(draw,70);await video.play();return true;
          };
          window.addEventListener('pagehide',function(){clearInterval(window.drawTimer)});
          </script>`); return;
      }
      res.end(fixture);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage();
    const errors = []; letOpFouten(page, errors);
    try {
      await page.goto(`http://127.0.0.1:${server.address().port}/`);
      await page.evaluate(() => RTGCommand.open('/apps/one.html', 'One'));
      await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.querySelector('textarea'));
      await page.evaluate(() => {
        window.firstFrame = document.querySelector('iframe');
        window.firstWindow = firstFrame.contentWindow;
        window.firstMarker = firstWindow.marker;
        firstFrame.contentDocument.querySelector('textarea').value = 'unsaved one';
      });
      await page.evaluate(async () => { await firstWindow.startVideo(); window.originalVideo = firstWindow.testVideo; window.originalStream = firstWindow.testStream; window.videoStart = originalVideo.currentTime; });
      assert.equal((await page.evaluate(() => RTGCommand.pinCurrent())).ok, true);
      assert.equal(await page.locator('[data-command-surface="edge"]').count(), 1);
      await page.evaluate(() => RTGCommand.open('/apps/two.html', 'Two'));
      await page.waitForFunction(() => document.querySelector('[data-command-surface="main"] iframe')?.contentDocument?.querySelector('textarea'));
      await page.evaluate(() => {
        window.secondFrame = document.querySelector('[data-command-surface="main"] iframe');
        window.secondWindow = secondFrame.contentWindow;
        secondFrame.contentDocument.querySelector('textarea').value = 'unsaved two';
      });
      await page.waitForFunction(() => originalVideo.currentTime > videoStart + .1);
      assert.equal(await page.evaluate(() => !originalVideo.paused && originalVideo.srcObject === originalStream && firstWindow.testVideo === originalVideo), true,
        'real muted media stream continues in pinned Edge while main navigation opens another document');
      await page.evaluate(() => { window.videoBeforeSwap = originalVideo.currentTime; });
      assert.equal((await page.evaluate(() => RTGCommand.pinCurrent())).reason, 'edge-occupied');
      assert.equal((await page.evaluate(() => RTGCommand.openInEdge('/apps/three.html', 'Three'))).reason, 'edge-occupied');
      assert.equal((await page.evaluate(() => RTGCommand.swapSurfaces())).ok, true);
      assert.deepEqual(await page.evaluate(() => ({
        sameFirst: firstFrame.contentWindow === firstWindow && firstWindow.marker === firstMarker,
        sameSecond: secondFrame.contentWindow === secondWindow,
        first: firstFrame.contentDocument.querySelector('textarea').value,
        second: secondFrame.contentDocument.querySelector('textarea').value,
        edge: RTGCommand.getSurfaceState().edge.title
      })), { sameFirst: true, sameSecond: true, first: 'unsaved one', second: 'unsaved two', edge: 'Two' });
      await page.waitForFunction(() => originalVideo.currentTime > videoBeforeSwap + .1);
      assert.equal(await page.evaluate(() => !originalVideo.paused && originalVideo.srcObject === originalStream && firstWindow.testVideo === originalVideo), true,
        'swap changes layout ownership, not the video/stream/playback instance');

      await page.evaluate(() => firstFrame.contentDocument.querySelector('textarea').focus());
      assert.equal((await page.evaluate(() => RTGCommand.getSurfaceState())).activeSurface, 'main');
      await page.evaluate(() => secondFrame.contentDocument.querySelector('textarea').focus());
      assert.equal((await page.evaluate(() => RTGCommand.getSurfaceState())).activeSurface, 'edge');
      await page.evaluate(() => RTGCommand.setEdgeExpanded(false));
      assert.equal(await page.locator('[data-command-surface="edge"][inert]').count(), 0);
      assert.equal((await page.evaluate(() => RTGCommand.getSurfaceState())).activeSurface, 'edge');
      assert.equal((await page.evaluate(() => RTGCommand.getSurfaceState())).expanded, false);
      await page.evaluate(() => RTGCommand.setEdgeExpanded(true));

      // Real DS styles and both iframe controls at phone/tablet/desktop sizes.
      for (const viewport of [{ width: 390, height: 844 }, { width: 834, height: 1112 }, { width: 1440, height: 900 }]) {
        await page.setViewportSize(viewport);
        await page.evaluate(() => RTGCommand.setEdgeExpanded(false));
        const mainFrame = page.locator('[data-command-surface="main"] iframe');
        const edgeFrame = page.locator('[data-command-surface="edge"] iframe');
        const mainBox = await mainFrame.boundingBox(), edgeBox = await edgeFrame.boundingBox();
        assert.ok(mainBox && mainBox.width > 100 && mainBox.height >= 120, `main usable at ${viewport.width}: ${JSON.stringify(mainBox)}`);
        assert.ok(edgeBox && edgeBox.width > 100 && edgeBox.height >= 140, `edge usable at ${viewport.width}: ${JSON.stringify(edgeBox)}`);
        assert.ok(mainBox.y + mainBox.height <= edgeBox.y + 1, `no overlap at ${viewport.width}: ${JSON.stringify({ mainBox, edgeBox })}`);
        await page.frameLocator('[data-command-surface="main"] iframe').getByRole('textbox', { name: 'Draft' }).fill('main ' + viewport.width);
        await page.frameLocator('[data-command-surface="main"] iframe').getByRole('button', { name: 'Act', exact: true }).click();
        assert.equal((await page.evaluate(() => RTGCommand.getSurfaceState())).activeSurface, 'main');
        await page.frameLocator('[data-command-surface="edge"] iframe').getByRole('textbox', { name: 'Draft' }).fill('edge ' + viewport.width);
        await page.frameLocator('[data-command-surface="edge"] iframe').getByRole('button', { name: 'Act', exact: true }).focus();
        await page.keyboard.press('Enter');
        assert.equal((await page.evaluate(() => RTGCommand.getSurfaceState())).activeSurface, 'edge');
        assert.equal(await page.evaluate(() => firstWindow.actions === secondWindow.actions), true);
        await page.evaluate(() => RTGCommand.setEdgeExpanded(true));
        const expandedEdge = await edgeFrame.boundingBox(), expandedMain = await mainFrame.boundingBox();
        assert.ok(expandedEdge.height > edgeBox.height, 'expand increases actual frame area');
        assert.ok(expandedMain.y + expandedMain.height <= expandedEdge.y + 1,
          `expanded surfaces do not overlap at ${viewport.width}: ${JSON.stringify({ expandedMain, expandedEdge })}`);
      }
      await page.evaluate(() => { RTGCommand.setEdgeExpanded(false); secondFrame.contentDocument.querySelector('textarea').value = 'unsaved two'; });

      // Opening many main tasks never evicts the pinned document.
      await page.evaluate(() => { RTGCommand.open('/apps/three.html', 'Three'); RTGCommand.open('/apps/four.html', 'Four'); });
      assert.equal(await page.locator('[data-command-surface="main"]').count(), 2);
      assert.equal(await page.locator('[data-command-surface="edge"]').count(), 1);
      assert.equal(await page.evaluate(() => secondFrame.isConnected && secondFrame.contentWindow === secondWindow), true);
      await page.evaluate(() => RTGCommand.sluitAlles());
      await page.waitForFunction(() => document.querySelectorAll('[data-command-surface="main"]').length === 0);
      assert.equal(await page.evaluate(() => secondFrame.isConnected && secondFrame.contentDocument.querySelector('textarea').value === 'unsaved two'), true);
      assert.equal(await page.locator('.cmd-leeg').count(), 1);
      await page.evaluate(() => { RTGCommand.open('/apps/six.html', 'Six'); RTGCommand.open('/apps/app.html', 'Home'); });
      assert.equal(await page.locator('[data-command-surface="main"]').count(), 0);
      assert.equal(await page.evaluate(() => secondFrame.isConnected && secondFrame.contentWindow === secondWindow), true, 'Home preserves the pinned running document');

      assert.equal((await page.evaluate(() => RTGCommand.closeEdge())).ok, true);
      assert.equal(await page.evaluate(() => secondFrame.isConnected), false);
      for (const url of ['https://example.com/apps/one.html', 'javascript:alert(1)', '/apps/app.html', '/not-an-app.html']) {
        assert.equal((await page.evaluate(url => RTGCommand.openInEdge(url, 'Bad'), url)).reason, 'unsupported-route');
      }
      assert.equal((await page.evaluate(() => RTGCommand.openInEdge('/apps/five.html', 'Five'))).ok, true);
      assert.equal((await page.evaluate(() => RTGCommand.getSurfaceState())).edge.title, 'Five');
      assert.ok(await page.evaluate(() => surfaceEvents.length > 5));

      await page.evaluate(() => document.querySelector('#app').classList.remove('active'));
      await page.waitForFunction(() => document.querySelector('#rtgCommand').dataset.stand === 'gesloten');
      assert.equal(await page.locator('.ds-command-pane').count(), 0);
      assert.equal((await page.evaluate(() => RTGCommand.openInEdge('/apps/one.html', 'One'))).reason, 'signed-out');
      assert.equal((await page.evaluate(() => RTGCommand.pinCurrent())).reason, 'signed-out');
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
      await new Promise(resolve => server.close(resolve));
    }
  });
