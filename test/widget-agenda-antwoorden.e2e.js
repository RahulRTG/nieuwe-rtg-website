/* Echte Agenda-opslag; alleen de aflevering van het serverantwoord wacht. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const h = require('./helper'), pw = h.laadPlaywright();
test('Agenda bewaart de paneelkeuze bij late uitnodiging, verwijdering, opslag en vergadering',
  { skip: h.geenBrowser(pw) }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-agenda-replies-'));
  let srv, browser;
  try {
    srv = await h.startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '', RTG_EXTERNE_AI_UIT: '1' } });
    async function api(pad, body, token) {
      const r = await fetch(srv.base + pad, { method: 'POST', headers: {
        'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '')
      }, body: JSON.stringify(body || {}) });
      assert.equal(r.status, 200); return r.json();
    }
    async function member(n) { return api('/api/auth/register', { name: 'Afspraak ' + n,
      email: 'afspraak' + n + '@voorbeeld.test', phone: '061234567' + n,
      password: 'geheim123', geboortedatum: '1980-01-01', tier: 'rtg' }); }
    const a = await member(1), b = await member(2);
    const code = (await api('/api/state', {}, b.token)).state.user.codename;
    const datum = new Date().toISOString().slice(0, 10);
    for (const titel of ['Afspraak Amsterdam', 'Afspraak Rotterdam']) {
      await api('/api/agenda/bewaar', { titel, datum, tijd: '12:00' }, a.token);
    }
    browser = await h.startBrowser(pw);
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    await ctx.addInitScript(t => {
      localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl');
      localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, a.token);
    const page = await ctx.newPage(), errors = h.letOpFouten(page, []);
    await page.goto(srv.base + '/apps/agenda.html');
    await h.edgeBediening(page, 'Maand');
    await page.locator('#kal .chip').filter({ hasText: 'Afspraak Amsterdam' }).first().waitFor();
    async function open(titel) {
      if (await page.locator('#afScrim.open').count()) await page.locator('#afDicht').click();
      await page.locator('#kal .chip').filter({ hasText: titel }).first().click();
      await page.locator('#afScrim.open').waitFor();
    }
    async function hold(pad) {
      await page.evaluate(pad => {
        window.__ready = false; window.__settled = false;
        const fetcher = window.fetch;
        window.fetch = function(url, opts) {
          const result = fetcher.call(this, url, opts);
          if (!String(url).endsWith('/' + pad)) return result;
          window.fetch = fetcher;
          window.__reply = result.then(reply => new Promise(resolve => {
            const json = reply.json.bind(reply);
            reply.json = function() { return json().then(body => {
              setTimeout(() => { window.__settled = true; }, 0); return body;
            }); };
            window.__release = () => resolve(reply); window.__ready = true;
          }));
          return window.__reply;
        };
      }, pad);
    }
    async function release() {
      await page.evaluate(async () => { window.__release(); await window.__reply; });
      // Wacht tot JSON en de daaropvolgende paneelreacties zijn afgeleverd.
      await page.waitForFunction(() => window.__settled === true);
    }
    await open('Afspraak Amsterdam'); await hold('uitnodig');
    await page.locator('#afCode').fill(code); await page.locator('#afNodig').click();
    await page.waitForFunction(() => window.__ready);
    await open('Afspraak Rotterdam');
    assert.equal(await page.locator('#afCode').inputValue(), '', 'ontvanger blijft niet achter');
    await page.locator('#afCode').fill('Volgende ontvanger'); await release();
    assert.equal(await page.locator('#afCode').inputValue(), 'Volgende ontvanger');
    assert.doesNotMatch(await page.locator('#afDeelnemers').textContent(), new RegExp(code));
    await open('Afspraak Amsterdam'); await hold('verwijder');
    page.once('dialog', d => d.accept()); await page.locator('#afWeg').click();
    await page.waitForFunction(() => window.__ready); await open('Afspraak Rotterdam');
    await page.locator('#afTitel').fill('Eigen concept'); await release();
    assert.equal(await page.locator('#afScrim.open').count(), 1);
    assert.equal(await page.locator('#afTitel').inputValue(), 'Eigen concept');
    const items = (await api('/api/agenda/bereik', { van: datum, tot: datum }, a.token)).items;
    assert.equal(items.some(x => x.titel === 'Afspraak Amsterdam'), false, 'oude actie is wel uitgevoerd');
    // Dezelfde recordreferentie opnieuw openen is ook een nieuwe paneelkeuze.
    await open('Afspraak Rotterdam'); await hold('bewaar');
    await page.locator('#afBewaar').click(); await page.waitForFunction(() => window.__ready);
    await open('Afspraak Rotterdam'); await page.locator('#afTitel').fill('Heropend concept');
    await release();
    assert.equal(await page.locator('#afScrim.open').count(), 1);
    assert.equal(await page.locator('#afTitel').inputValue(), 'Heropend concept');
    assert.equal(await page.locator('#afBewaar').getAttribute('data-rtg-action-state'), 'idle');
    // Een gemaakte vergaderruimte mag de nieuw gekozen afspraak niet wegnavigeren.
    await hold('maak'); await page.locator('#afMeet').click();
    await page.waitForFunction(() => window.__ready); await page.locator('#afDicht').click();
    await release();
    assert.equal(new URL(page.url()).pathname, '/apps/agenda.html');
    const codeA = (await api('/api/state', {}, a.token)).state.user.codename;
    const uitnodiging = await api('/api/agenda/bewaar', { titel: 'Overleg met gast', datum }, b.token);
    await api('/api/agenda/uitnodig', { id: uitnodiging.id, codenaam: codeA }, b.token);
    await page.reload();
    await page.locator('#afScrim.open').waitFor(); await page.locator('#afDicht').click();
    await h.edgeBediening(page, 'Maand');
    await open('Overleg met gast'); await hold('antwoord');
    await page.locator('#afJa').click(); await page.waitForFunction(() => window.__ready);
    await open('Afspraak Rotterdam'); await page.locator('#afTitel').fill('Volgend overleg');
    await release();
    assert.equal(await page.locator('#afScrim.open').count(), 1);
    assert.equal(await page.locator('#afTitel').inputValue(), 'Volgend overleg');
    const overleg = (await api('/api/agenda/bereik', { van: datum, tot: datum }, b.token)).items
      .find(x => x.id === uitnodiging.id);
    assert.equal(overleg.deelnemers.find(x => x.codenaam === codeA).status, 'ja');
    // Een transportantwoord zonder domeinbevestiging is geen geslaagde uitnodiging.
    await page.route('**/api/agenda/uitnodig', route => route.fulfill({ status: 200,
      contentType: 'application/json', body: '{}' }));
    await page.locator('#afCode').fill(code); await page.locator('#afNodig').click();
    await page.waitForFunction(() => document.querySelector('#melding').textContent === 'Uitnodigen niet bevestigd.');
    assert.equal(await page.locator('#afCode').inputValue(), code);
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close();
    if (srv) srv.child.kill('SIGKILL');
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
