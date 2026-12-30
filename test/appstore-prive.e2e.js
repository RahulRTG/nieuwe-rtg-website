'use strict';
/* De echte maker en ontvanger doorlopen de private distributie, bronbewerking
   en feedbacklus. De proefomgeving levert testidentiteiten en een testscanner;
   deze toets verklaart geen productiecapaciteit of juridische eigendomsrechten. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { vereist } = require('./infra');
const { startServer, stop, laadPlaywright, browserOpties, kantoorAlsPersoon, zaakMensOpNaam, letOpFouten, maakBetaaldRtgTestaccount } = require('./helper');
const pw = laadPlaywright();
test('eigen project → privétester → echte cel → verbeterde versie → bevestiging → intrekken', { skip: vereist('browser', !!pw, 'Playwright niet beschikbaar') }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-prive-browser-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: dir } });
  let browser;
  const geslaagdePosts = new Set();
  const volg = pagina => pagina.on('response', r => {
    if (r.request().method() === 'POST' && r.status() === 200) geslaagdePosts.add(new URL(r.url()).pathname);
  });
  const api = async (pad, body, token, verwacht = 200) => {
    const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '') }, body: JSON.stringify(body || {}) });
    const d = await r.json(); assert.equal(r.status, verwacht, pad + ': ' + JSON.stringify(d)); return d;
  };
  try {
    const tech = (await api('/api/techniek/inloggen', { login: 'roellie.i@gmail.com', wachtwoord: 'Imran' })).token;
    const office = (await api('/api/office/login', { code: 'RTG-OFFICE' })).token;
    const tekenaar = await kantoorAlsPersoon(srv.base);
    const chef = (await api('/api/supplier/roster', { code: 'KIKUNOI' })).staff.find(s => s.role === 'manager');
    const sup = await zaakMensOpNaam(srv.base, (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: chef.id, pin: '1234' })).token, 'KIKUNOI');
    const lid = (await api('/api/auth/register', { name: 'Private Tester', email: 'private@voorbeeld.test', phone: '0612345689', password: 'Geheim123!', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
    const ander = (await api('/api/auth/register', { name: 'Andere Tester', email: 'andere@voorbeeld.test', phone: '0612345690', password: 'Geheim123!', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
    maakBetaaldRtgTestaccount(dir, 'private@voorbeeld.test');
    await api('/api/techniek/tenant', { org: 'O-PRIVE', naam: 'Privéstudio' }, tech);
    await api('/api/techniek/tenant/bind', { org: 'O-PRIVE', soort: 'zaak', code: 'KIKUNOI' }, tech);
    await api('/api/appstore/uitgever/aanvraag', { naam: 'Privéstudio', contact: 'studio@voorbeeld.test' }, sup);
    await api('/api/appstore/kantoor/uitgever', { org: 'O-PRIVE', besluit: 'toegelaten', door: 'Proefbeoordelaar' }, tekenaar);
    browser = await pw.chromium.launch(browserOpties(pw));
    const maker = await browser.newPage(); volg(maker); const fouten = letOpFouten(maker, []);
    await maker.addInitScript(t => localStorage.setItem('rtg_sup_token', t), sup);
    await maker.goto(srv.base + '/apps/appstore-uitgever.html');
    await maker.locator('#eigenEditor summary').click();
    await maker.locator('[data-basis]').click();
    await maker.waitForFunction(() => document.querySelector('#mSleutel').value.startsWith('mijn-app-') && !document.querySelector('[data-basis]').disabled);
    await maker.locator('#mSleutel').fill('prive-browser');
    await maker.locator('#mNaam').fill('Mijn eigen product');
    await maker.locator('[data-bestand]').selectOption('app.js');
    await maker.locator('[data-bron]').fill("document.getElementById('actie').addEventListener('click', () => { document.getElementById('resultaat').textContent = 'Mijn wijziging werkt'; });");
    await maker.locator('#bBewaar').click();
    await maker.waitForFunction(() => document.querySelector('[data-werk="prive-browser"]') && document.querySelector('#mSleutel').value === 'prive-browser');
    const exportWacht = maker.waitForEvent('download');
    await maker.locator('[data-export="prive-browser"]').click();
    const download = await exportWacht, bronPad = path.join(dir, 'eigen-project.rtg.json');
    await download.saveAs(bronPad);
    const bron = JSON.parse(fs.readFileSync(bronPad, 'utf8'));
    assert.equal(bron.manifest.publicatie, 'prive'); assert.equal(bron.formaat, 'rtg-project-1');
    assert.match(Buffer.from(bron.bestanden.find(f => f.pad === 'app.js').inhoud, 'base64').toString(), /Mijn wijziging werkt/);
    // De export kan terug de editor in; vervolgens opnieuw bewaren met actuele revisie.
    maker.once('dialog', d => d.accept());
    await maker.locator('#eigenEditor summary').click();
    await maker.locator('[data-import]').setInputFiles({ name: 'eigen.rtg.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bron)) });
    await maker.locator('[data-werk="prive-browser"]').click();
    await maker.locator('#bIn').click();
    const wachtVersie = async nummer => {
      let d; for (let i = 0; i < 50; i++) {
        d = await api('/api/appstore/uitgever', {}, sup);
        const v = d.apps.find(a => a.sleutel === 'prive-browser')?.versies.find(v => v.versie === nummer); if (v) return v;
        await new Promise(r => setTimeout(r, 100));
      } throw new Error('Inzending ontbreekt: ' + JSON.stringify(d));
    };
    const publiceer = async v => {
      await api('/api/appstore/kantoor/toegankelijk', { versieId: v.id, stand: 'in-orde', fouten: 0 }, office);
      await api('/api/appstore/kantoor/besluit', { versieId: v.id, besluit: 'gepubliceerd', door: 'Proefbeoordelaar' }, tekenaar);
    };
    const eerste = await wachtVersie('0.1.0'); await publiceer(eerste);
    assert.equal((await api('/api/appstore/catalogus', {}, ander)).totaal, 0);
    await api('/api/appstore/dossier', { sleutel: 'prive-browser' }, ander, 404);
    assert.equal((await fetch(srv.base + '/appcel/prive-browser/' + eerste.hash + '/index.html')).status, 404);
    await maker.reload(); await maker.locator('[data-deel="prive-browser"]').click();
    await maker.locator('[data-uitnodiging] input[name="label"]').fill('Eigen tester');
    await maker.locator('[data-uitnodiging] button').click();
    const linkveld = maker.locator('[data-maker-vak="prive-browser"] input[readonly]'); await linkveld.waitFor();
    const link = await linkveld.inputValue();
    const tester = await browser.newPage(); volg(tester); const foutenTester = letOpFouten(tester, []);
    await tester.addInitScript(t => { try { localStorage.setItem('rtg_member_token', t); } catch (e) {} }, lid);
    await tester.goto(link);
    assert.equal(await tester.locator('#mallCompleteTrigger').getAttribute('aria-expanded'), 'true');
    await tester.locator('#asUitnodiging button').click();
    await tester.locator('#asGrid .asZet').click();
    await tester.locator('#asGrid .asFeedback').waitFor();
    const open = await api('/api/appstore/open', { sleutel: 'prive-browser' }, lid);
    const bytes = await fetch(srv.base + open.start);
    assert.match(bytes.headers.get('cache-control'), /no-store/);
    const cel = await browser.newPage(); volg(cel); await cel.addInitScript(t => { try { localStorage.setItem('rtg_member_token', t); } catch (e) {} }, lid);
    await tester.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; });
    await cel.goto(srv.base + '/apps/appcel.html?app=prive-browser');
    await cel.locator('#opening[data-weg="1"]').waitFor({state:'attached'});
    await cel.frameLocator('iframe').locator('#actie').hover();
    await cel.frameLocator('iframe').locator('#actie').click();
    await cel.frameLocator('iframe').locator('#resultaat').filter({ hasText: 'Mijn wijziging werkt' }).waitFor();
    assert.equal(await cel.frameLocator('iframe').locator('#resultaat').textContent(), 'Mijn wijziging werkt');
    assert.equal(await tester.evaluate(async p => !!(await caches.match(p)), open.start), false, 'private bytes komen niet in de service-worker-cache');
    await tester.locator('#asGrid .asFeedback').click();
    await tester.locator('[data-nieuw] input[name="titel"]').fill('Knoptekst verduidelijken');
    await tester.locator('[data-nieuw] textarea').fill('Ik verwacht meer uitleg bij de knop voordat ik hem gebruik.');
    await tester.locator('[data-nieuw] input[name="delen"]').check();
    await tester.locator('[data-nieuw] button').click();
    await tester.locator('[data-melding]').waitFor();
    assert.deepEqual((await api('/api/appstore/feedback', { sleutel: 'prive-browser' }, ander)).meldingen, []);
    const nieuwe = await api('/api/appstore/uitgever/inzenden', { manifest: { ...bron.manifest, versie: '0.2.0' }, bestanden: bron.bestanden }, sup);
    await publiceer(nieuwe.versie);
    await maker.reload(); await maker.locator('[data-feedback="prive-browser"]').click();
    await maker.locator('[data-reactie]').fill('De tekst is gecontroleerd en de nieuwe versie staat klaar om te proberen.');
    await maker.locator('[data-versie]').selectOption(nieuwe.versie.id); await maker.locator('[data-antwoord]').click();
    await maker.waitForFunction(() => document.querySelector('[data-melding]')?.textContent.includes('wacht-op-melder'));
    await tester.locator('#asGrid .asFeedback').click();
    await tester.locator('[data-terug="ja"]').waitFor();
    await tester.locator('[data-reactie]').fill('Gecontroleerd, dit is duidelijk genoeg.');
    await tester.locator('[data-terug="ja"]').click();
    await tester.waitForFunction(() => document.querySelector('[data-melding]')?.textContent.includes('bevestigd'));
    await maker.locator('[data-deel="prive-browser"]').click();
    /* Wachten tot de server de intrekking heeft bevestigd. De klik keert eerder
       terug dan het verzoek, en dan vraagt de regel hieronder soms nog vóór de
       intrekking om toegang -- en krijgt die terecht. */
    const [ingetrokken] = await Promise.all([
      maker.waitForResponse(r => new URL(r.url()).pathname === '/api/appstore/uitgever/toegang/intrekken'),
      maker.locator('[data-intrek]').click()]);
    assert.equal(ingetrokken.status(), 200);
    await api('/api/appstore/open', { sleutel: 'prive-browser' }, lid, 404);
    assert.equal((await fetch(srv.base + open.start)).status, 404);
    await tester.locator('#asMijn').click(); await tester.locator('[data-geschiedenis]').click();
    await tester.locator('[data-melding]').waitFor();
    assert.equal(await tester.locator('[data-nieuw]').count(), 0);
    await tester.locator('[data-reactie]').fill('Ik wil de afhandeling nog bespreken.'); await tester.locator('[data-terug="nee"]').click();
    await tester.waitForFunction(() => document.querySelector('[data-melding]')?.textContent.includes('bij-uitgever'));
    const eigenDownload = tester.waitForEvent('download');
    await tester.locator('#asGrid .asExport').click();
    const eigenPad = path.join(dir, 'eigen-appgegevens.json');
    await (await eigenDownload).saveAs(eigenPad);
    const eigen = JSON.parse(fs.readFileSync(eigenPad, 'utf8'));
    assert.equal(eigen.formaat, 'rtg-appgegevens-1'); assert.equal(eigen.meldingen.length, 1);
    const vreemde = await api('/api/appstore/eigen-inhoud', { sleutel: 'prive-browser', key: 'lid' }, ander);
    assert.deepEqual(vreemde.gegevens.meldingen, []);
    await tester.locator('[data-hulp]').click();
    await tester.waitForFunction(() => document.querySelector('[data-service]')?.textContent.includes('SUP-'));
    const f = (await api('/api/appstore/feedback', { sleutel: 'prive-browser' }, lid)).meldingen[0];
    assert.ok(f.serviceId);
    assert.equal((await api('/api/appstore/feedback/hulp', { sleutel: 'prive-browser', id: f.id }, lid)).serviceId, f.serviceId);
    await api('/api/service/zaak', { id: f.serviceId }, ander, 404);
    for (const route of ['/api/appstore/feedback/meld', '/api/appstore/feedback/terug', '/api/appstore/uitgever/feedback', '/api/appstore/uitgever/feedback/antwoord', '/api/appstore/uitgever/project/bewaar', '/api/appstore/uitgever/project/lees', '/api/appstore/uitgever/toegang/intrekken'])
      assert.ok(geslaagdePosts.has(route), 'De browser moet de handeling echt bij de server afronden: ' + route);
    const concept = await api('/api/appstore/uitgever/project/lees', { sleutel: 'prive-browser' }, sup);
    await api('/api/appstore/uitgever/project/wis', { sleutel: 'prive-browser', revisie: concept.werk.revisie }, sup);
    const publicatie = (await api('/api/appstore/uitgever', {}, sup)).apps.find(a => a.sleutel === 'prive-browser');
    assert.equal(publicatie.live.id, nieuwe.versie.id, 'Concept wissen trekt de beoordeelde release niet in');
    assert.deepEqual(fouten, []); assert.deepEqual(foutenTester, []);
  } finally { if (browser) await browser.close(); await stop(srv); fs.rmSync(dir, { recursive: true, force: true }); }
});
