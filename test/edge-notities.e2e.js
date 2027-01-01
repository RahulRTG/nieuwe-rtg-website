'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, laadPlaywright, startBrowser, geenBrowser } = require('./helper');
const pw = laadPlaywright();
test('echte Notities-owner: concept beschermen, bewaren, ontladen en uit bron hervatten',
  { skip: geenBrowser(pw), timeout: 90000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-edge-notities-'));
  const { child, base } = await startServer({ env: { RTG_DATA_DIR: dir, SMTP_URL: '' } });
  let browser;
  try {
    const reg = await (await fetch(base + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Owner proef', email: 'owner' + Date.now() + '@e.test', phone: '0612345678',
        password: 'geheim123', geboortedatum: '1986-04-04', tier: 'rtg' }) })).json();
    assert.ok(reg.token);
    browser = await startBrowser(pw);
    const page = await browser.newPage({ serviceWorkers: 'block' });
    await page.addInitScript(token => localStorage.setItem('rtg_member_token', token), reg.token);
    await page.goto(base + '/apps/notities.html');
    await page.waitForFunction(() => window.RTGDs?.edgeAansluitingen?.notities);
    await page.evaluate(async () => {
      const host = document.createElement('section'); host.id = 'ownerProef'; document.body.appendChild(host);
      window.beheerProef = RTGDs.edgeLevensloop({ memory: 2 });
      beheerProef.register('living:notities', { version: 1, create: receipt => RTGDs.edgeAansluitingen.notities.create(host, receipt) });
      await beheerProef.set('living:notities', 'actief');
    });
    const frame = () => page.frames().find(f => f.parentFrame() && f.url().includes('/apps/notities.html'));
    await frame().waitForFunction(() => RTGNotities.edgeCheckpoint().saved);
    await t.test('open concept houdt document en invoer vast', async () => {
      await frame().locator('#nieuwNotitie').click();
      await frame().locator('#ntTitel').fill('Mijn onvoltooide ontwerp');
      const result = await page.evaluate(() => beheerProef.set('living:notities', 'ingeklapt').then(() => 'onterecht', e => e.message));
      assert.match(result, /open werk/);
      assert.equal(await frame().locator('#ntTitel').inputValue(), 'Mijn onvoltooide ontwerp');
      assert.equal(await page.locator('#ownerProef iframe').count(), 1);
    });
    await t.test('serverbevestigd bord ontlaadt werkelijk en leest opnieuw', async () => {
      await frame().locator('#ntBewaar').click();
      await frame().waitForFunction(() => RTGNotities.edgeCheckpoint().saved);
      await page.evaluate(() => beheerProef.set('living:notities', 'inactief'));
      assert.equal(await page.locator('#ownerProef iframe').count(), 0);
      assert.equal((await page.evaluate(() => beheerProef.inspect()))[0].mounted, false);
      await page.evaluate(() => beheerProef.set('living:notities', 'actief'));
      await frame().waitForFunction(() => RTGNotities.edgeCheckpoint().saved);
      assert.match(await frame().locator('#bord').innerText(), /Mijn onvoltooide ontwerp/);
    });
    await t.test('twintig wissels laten geen verborgen appdocumenten achter', async () => {
      for (let i = 0; i < 20; i++) {
        await page.evaluate(() => beheerProef.set('living:notities', 'ingeklapt'));
        assert.equal(await page.locator('#ownerProef iframe').count(), 0);
        await page.evaluate(() => beheerProef.set('living:notities', 'actief'));
        await frame().waitForFunction(() => RTGNotities.edgeCheckpoint().saved);
        assert.equal(await page.locator('#ownerProef iframe').count(), 1);
      }
    });
    await t.test('mislukte mount blijft opruimbaar en kan daarna opnieuw openen', async () => {
      await page.evaluate(() => beheerProef.set('living:notities', 'inactief'));
      await page.route('**/apps/notities.html?embed=1', route => route.fulfill({ status: 503, body: 'Niet bereikbaar' }));
      await assert.rejects(page.evaluate(() => beheerProef.set('living:notities', 'actief')), /niet worden geopend/);
      assert.equal(await page.locator('#ownerProef iframe').count(), 0);
      await page.evaluate(() => beheerProef.set('living:notities', 'gesloten'));
      assert.equal((await page.evaluate(() => beheerProef.inspect()))[0].mounted, false);
      await page.unroute('**/apps/notities.html?embed=1');
      await page.evaluate(() => beheerProef.set('living:notities', 'actief'));
      await frame().waitForFunction(() => RTGNotities.edgeCheckpoint().saved);
    });
    await t.test('zoekwerk en terugdraaimogelijkheid worden niet weggegooid', async () => {
      await frame().locator('#zoek').fill('ontwerp');
      assert.equal(await frame().evaluate(() => RTGNotities.edgeCheckpoint().saved), false);
      await frame().locator('#zoek').fill('');
      await frame().evaluate(() => { const m = document.createElement('div'); m.className = 'gb-terug'; document.body.appendChild(m); });
      assert.equal(await frame().evaluate(() => RTGNotities.edgeCheckpoint().saved), false);
      await frame().locator('.gb-terug').evaluateAll(nodes => nodes.forEach(n => n.remove()));
    });
    await t.test('ander eigenaarpad kan achtergebleven status niet als veilig checkpoint gebruiken', async () => {
      const native=frame(),original=await native.evaluate(()=>location.pathname+location.search);
      try {
        await native.evaluate(()=>history.pushState(null,'','/apps/vertaler.html'));
        assert.equal(await native.evaluate(()=>RTGNotities.edgeCheckpoint().saved),true,'oud ownerobject is nog aanwezig');
        assert.equal(await page.evaluate(()=>RTGDs.edgeAansluitingen.notities.checkpoint(document.querySelector('#ownerProef iframe')).saved),false);
        await assert.rejects(page.evaluate(()=>beheerProef.set('living:notities','inactief')),/open werk/);
        assert.equal(await page.locator('#ownerProef iframe').count(),1,'onbekende eigenaar blijft behouden');
      } finally { await native.evaluate(url=>history.replaceState(null,'',url),original); }
      assert.equal(await page.evaluate(()=>RTGDs.edgeAansluitingen.notities.checkpoint(document.querySelector('#ownerProef iframe')).saved),true);
    });
    await t.test('onbekende mutatie toont geen succes, herhaalt niet en verhindert ontladen', async () => {
      let calls = 0;
      await page.route('**/api/notities/bewaar', route => { calls++; return route.abort(); });
      const result = await frame().evaluate(async () => {
        const first = await RTGNotities.api('bewaar', { titel: 'Geen dubbele notitie', soort: 'notitie' });
        const second = await RTGNotities.api('bewaar', { titel: 'Geen dubbele notitie', soort: 'notitie' });
        return { first, second, checkpoint: RTGNotities.edgeCheckpoint() };
      });
      assert.equal(result.first.status, 0); assert.match(result.first.body.error, /onbekend/);
      assert.equal(result.second.status, 409); assert.equal(calls, 1);
      assert.equal(result.checkpoint.saved, false);
      await assert.rejects(page.evaluate(() => beheerProef.set('living:notities', 'inactief')), /open werk/);
      assert.equal(await page.locator('#ownerProef iframe').count(), 1);
    });
    await t.test('sessiewissel ruimt oude eigenaar op zonder herstel in nieuw account', async () => {
      await page.evaluate(async () => { localStorage.removeItem('rtg_member_token'); await beheerProef.reset(); });
      assert.equal(await page.locator('#ownerProef iframe').count(), 0);
      assert.deepEqual(await page.evaluate(() => beheerProef.inspect()), []);
    });
  } finally { if (browser) await browser.close(); await new Promise(resolve => { child.once('close', resolve); child.kill(); }); fs.rmSync(dir, { recursive: true, force: true }); }
});
