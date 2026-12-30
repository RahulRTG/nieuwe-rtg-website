/* WIE OP HET KANTOOR WACHT, KRIJGT ANTWOORD: de voogdij van een jongere en het
   trainingskamp van een sportclub, helemaal door de schermen heen. De routes
   bestonden al, maar niemand zag dat er iets van hem gevraagd werd.
   Draai los: node --test test/kantoor-wacht.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser, kantoorAlsPersoon, keurLidGoed } = require('./helper');
const pw = laadPlaywright();

test('voogdij en trainingskamp: vragen, aanvaarden, beslissen en meetekenen op het scherm', { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kw-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'RTG-OFFICE' } });
  let browser;
  const api = (pad, body, t) => fetch(srv.base + '/api/' + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) },
    body: JSON.stringify(body || {}) }).then(r => r.json());
  try {
    const geb = n => { const d = new Date(); d.setFullYear(d.getFullYear() - n); return d.toISOString().slice(0, 10); };
    const lid = async (n, jaren) => {
      const token = (await api('auth/register', { name: 'Lid ' + n, email: 'kw' + n + '@x.nl', phone: '061234800' + n, password: 'geheim12345', geboortedatum: geb(jaren), tier: 'rtg' })).token;
      const code = (await api('state', {}, token)).state.user.codename;
      await keurLidGoed(srv.base, token, code, geb(jaren));
      return { token, code };
    };
    const kind = await lid(1, 16), ouder = await lid(2, 45), agent = await lid(3, 40);
    const opNaam = await kantoorAlsPersoon(srv.base, 'RTG-OFFICE');
    const man = (await api('supplier/roster', { code: 'FCRTG' })).staff.find(x => x.role === 'manager');
    const club = (await api('supplier/login', { code: 'FCRTG', staffId: man.id, pin: '1234' })).token;
    assert.ok(club, 'de sportclub kan inloggen');
    await api('sport/kamp/vraag', { bestemming: 'Marbella', periode: 'winterstop', personen: 24 }, club);

    browser = await pw.chromium.launch(browserOpties(pw));
    const fouten = [], antwoorden = [];
    const open = async (pad, opslag, breed) => {
      const ctx = await browser.newContext({ viewport: { width: breed || 420, height: 900 }, serviceWorkers: 'block' });
      await ctx.addInitScript(o => { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, { rtg_lang: 'nl', rtg_cookieinfo_v1: '1', ...opslag });
      const page = await ctx.newPage(); letOpFouten(page, fouten);
      page.on('dialog', d => d.type() === 'prompt' ? d.accept(antwoorden.shift()) : d.accept());
      await page.goto(srv.base + pad, { waitUntil: 'domcontentloaded' });
      return page;
    };
    const team = l => open('/apps/vertegenwoordiging.html', { rtg_member_token: l.token });
    const klik = (page, sel) => page.locator(sel).click({ timeout: 20000 });
    const zie = (page, sel, tekst) => page.locator(sel).filter({ hasText: tekst }).waitFor({ timeout: 20000 });

    const k = await team(kind);
    await k.fill('#voogdNaam', ouder.code); await klik(k, '#voogdVraag');
    await zie(k, '#voogd', 'wacht op deze persoon');
    const o = await team(ouder);
    await klik(o, '[data-rol="' + kind.code + '"]'); await zie(o, '#kind', 'wacht op RTG');

    const b = await open('/apps/backoffice.html', { rtg_office_token: opNaam }, 1280);
    const paneel = async id => {
      await b.locator('#' + id + ' .vrow').first().waitFor({ state: 'attached', timeout: 20000 });
      if (!await b.locator('#' + id).isVisible()) await b.locator('.panel', { has: b.locator('#' + id) }).locator('h2').click();
    };
    await paneel('voogdij');
    assert.match(await b.textContent('#voogdij'), new RegExp(ouder.code));
    assert.ok(!/Lid [12]/.test(await b.textContent('#voogdij')), 'codenamen, geen echte namen');
    if (process.env.KW_BEELD) await b.locator('.panel', { has: b.locator('#voogdij') }).screenshot({ path: process.env.KW_BEELD + '-kantoor.png' });
    antwoorden.push('Uittreksel gezagsregister gezien');
    await klik(b, '#voogdij [data-vg="ja"]'); await zie(b, '#voogdij', 'Geen open voogdijverzoeken');
    const mijn = await api('vertegenwoordiging/mijn', {}, kind.token);
    assert.equal(mijn.jeugd.voogd.stand, 'bevestigd');
    assert.equal(mijn.jeugd.voogd.bevestigdDoor, 'RTG');
    assert.equal(mijn.log.find(r => r.soort === 'voogd-bevestigd').door, 'RTG', 'geen sleutel van de medewerker');

    // een machtiging: de jongere eerst, en pas dan ziet en tekent de voogd hem
    const v = await api('vertegenwoordiging/voorstel', { client: kind.code, hoedanigheid: 'manager', bevoegdheden: ['aanbod.ontvangen'], tot: new Date(Date.now() + 9e9).toISOString() }, agent.token);
    const bij = async () => (await api('vertegenwoordiging/mijn', {}, ouder.token)).voogdVoor[0].teTekenen.length;
    assert.equal(await bij(), 0);
    await api('vertegenwoordiging/aanvaard', { id: v.machtiging.id }, kind.token);
    assert.equal(await bij(), 1);
    assert.deepEqual((await api('vertegenwoordiging/mijn', {}, agent.token)).voogdVoor, [], 'een ander ziet niets');
    await o.reload();
    await o.locator('[data-voogdteken]').waitFor({ timeout: 20000 });
    if (process.env.KW_BEELD) await o.locator('#kindBlok').screenshot({ path: process.env.KW_BEELD + '-voogd.png' });
    await klik(o, '[data-voogdteken]');
    await zie(o, '#kind', 'Er ligt niets om te tekenen');
    assert.equal((await api('vertegenwoordiging/mijn', {}, kind.token)).team[0].stand, 'actief');

    await paneel('kampen');
    antwoorden.push('Clubhotel Sierra', '18000,50');
    await klik(b, '#kampen [data-km="ja"]'); await zie(b, '#kampen', 'Geen open kampaanvragen');
    const kamp = (await api('sport/kampen', {}, club)).kampen[0];
    assert.deepEqual([kamp.status, kamp.verblijf, kamp.kostenCenten], ['bevestigd', 'Clubhotel Sierra', 1800050]);
    assert.deepEqual(fouten, [], 'geen scriptfouten');
  } finally {
    if (browser) await browser.close();
    stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true });
  }
});
