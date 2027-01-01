/* Gedeelde tekst doorloopt de echte cel, uitgever, kantoor en eigen uitgang.
   Testidentiteiten en testscanner bewijzen deze lokale browserlus, geen live
   cohort of onafhankelijke productiekwalificatie. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { vereist } = require('./infra');
const { startServer, stop, laadPlaywright, browserOpties, kantoorAlsPersoon, zaakMensOpNaam, letOpFouten, maakBetaaldRtgTestaccount } = require('./helper');
const { voorbeeld } = require('../server/kern/appstore/samen-voorbeeld');
const pw = laadPlaywright();
test('gedeelde appinhoud: weigeren → bevestigen → andere gebruiker → melding → bezwaar → onafhankelijk herstel → uitgang', { skip: vereist('browser', !!pw, 'Playwright ontbreekt') }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-samen-browser-'));
  const srv = await startServer({ env: { RTG_DATA_DIR: dir, SMTP_URL: '' } });
  let browser;
  const geslaagdePosts = new Set();
  const volg = pagina => pagina.on('response', r => {
    if (r.request().method() === 'POST' && r.status() === 200) geslaagdePosts.add(new URL(r.url()).pathname);
  });
  const api = async (pad, body, token, verwacht = 200) => {
    const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '') }, body: JSON.stringify(body || {}) });
    const d = await r.json(); assert.equal(r.status, verwacht, pad + ': ' + JSON.stringify(d)); return d;
  };
  const openVolledigeMall = async pagina => {
    await pagina.locator('#mallLiving[aria-busy="false"]').waitFor();
    const knop = pagina.locator('#mallCompleteTrigger');
    if (await knop.getAttribute('aria-expanded') !== 'true') await knop.click();
    await pagina.locator('#mallCompleteTrigger[aria-expanded="true"]').waitFor();
  };
  try {
    const tech = (await api('/api/techniek/inloggen', { login: 'roellie.i@gmail.com', wachtwoord: 'Imran' })).token;
    const code = (await api('/api/office/login', { code: 'RTG-OFFICE' })).token;
    const office = await kantoorAlsPersoon(srv.base);
    const chef = (await api('/api/supplier/roster', { code: 'KIKUNOI' })).staff.find(s => s.role === 'manager');
    const sup = await zaakMensOpNaam(srv.base, (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: chef.id, pin: '1234' })).token, 'KIKUNOI');
    const maakLid = async (naam, nr) => (await api('/api/auth/register', { name: naam, email: naam + '@voorbeeld.test', phone: '06123456' + nr, password: 'Geheim123!', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
    const alice = await maakLid('AliceSamen', '71'), bob = await maakLid('BobSamen', '72'), vreemde = await maakLid('VreemdeSamen', '73');
    for (const naam of ['AliceSamen', 'BobSamen', 'VreemdeSamen']) maakBetaaldRtgTestaccount(dir, naam + '@voorbeeld.test');
    await api('/api/techniek/tenant', { org: 'O-SAMEN', naam: 'Samenstudio' }, tech);
    await api('/api/techniek/tenant/bind', { org: 'O-SAMEN', soort: 'zaak', code: 'KIKUNOI' }, tech);
    await api('/api/appstore/uitgever/aanvraag', { naam: 'Samenstudio', contact: 'studio@voorbeeld.test' }, sup);
    await api('/api/appstore/kantoor/uitgever', { org: 'O-SAMEN', besluit: 'toegelaten', door: 'Beoordelaar' }, office);
    const werk = voorbeeld('samen-browser');
    const ingezonden = await api('/api/appstore/uitgever/inzenden', werk, sup);
    await api('/api/appstore/kantoor/toegankelijk', { versieId: ingezonden.versie.id, stand: 'in-orde', fouten: 0 }, code);
    await api('/api/appstore/kantoor/besluit', { versieId: ingezonden.versie.id, besluit: 'gepubliceerd', door: 'Beoordelaar' }, office);
    for (const token of [alice, bob]) {
      const uitnodiging = await api('/api/appstore/uitgever/toegang/uitnodigen', { sleutel: 'samen-browser', label: 'Tester', dagen: 2 }, sup);
      await api('/api/appstore/toegang/aanvaard', { sleutel: 'samen-browser', code: uitnodiging.code }, token);
      await api('/api/appstore/installeer', { sleutel: 'samen-browser', machtigingen: ['samen.deelnemen'] }, token);
    }
    const brug = (token, methode, args, status = 200) => api('/api/appstore/brug', { sleutel: 'samen-browser', methode, args }, token, status);
    await brug(vreemde, 'samen.lijst', {}, 404);
    await api('/api/appstore/kantoor/samen', {}, code, 403);
    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage(); volg(page); const fouten = letOpFouten(page, []);
    await page.addInitScript(t => { try { localStorage.setItem('rtg_member_token', t); } catch (e) {} }, alice);
    await page.goto(srv.base + '/apps/appcel.html?app=samen-browser');
    const cel = page.frameLocator('#cel-kader');
    await page.locator('#opening[data-weg="1"]').waitFor({state:'attached'});
    await cel.locator('#tekst').fill('Mijn eerste gedeelde productidee');
    page.once('dialog', async d => { assert.match(d.message(), /Mijn eerste gedeelde productidee/); await d.dismiss(); });
    await cel.locator('#deel button').hover();
    await cel.locator('#deel button').click();
    try { await cel.locator('#status').filter({ hasText: 'Niet gedeeld' }).waitFor({ timeout: 8000 }); } catch (e) { throw new Error(e.message + ' Status: ' + await cel.locator('#status').textContent() + ' Fouten: ' + JSON.stringify(fouten)); }
    assert.equal((await brug(bob, 'samen.lijst', {})).uit.bijdragen.length, 0);
    page.once('dialog', async d => { assert.match(d.message(), /private app/); await d.accept(); });
    await cel.locator('#deel button').hover();
    await cel.locator('#deel button').click();
    await cel.locator('#status').filter({ hasText: 'Gedeeld na jouw bevestiging' }).waitFor();
    const b = (await brug(bob, 'samen.lijst', {})).uit.bijdragen[0]; assert.equal(b.tekst, 'Mijn eerste gedeelde productidee');
    page.once('dialog', d => d.dismiss());
    const geweigerd = await cel.locator('body').evaluate(async (_el, id) => {
      try { await RTG.roep('samen.wis', { id, rtgBevestigd: true }); return 'ten onrechte gewist'; }
      catch (e) { return e.message; }
    }, b.id);
    assert.match(geweigerd, /niet bevestigd/);
    assert.equal((await brug(bob, 'samen.lijst', {})).uit.bijdragen.length, 1);
    await api('/api/appstore/samen/wis', { sleutel: 'samen-browser', id: b.id }, bob, 404);
    await brug(bob, 'samen.meld', { id: b.id, reden: 'Dit idee lijkt niet te kloppen.', rtgBevestigd: true });
    const maker = await browser.newPage(); volg(maker); await maker.addInitScript(t => localStorage.setItem('rtg_sup_token', t), sup);
    await maker.goto(srv.base + '/apps/appstore-uitgever.html');
    await maker.locator('[data-samen="samen-browser"]').click();
    await maker.locator('[data-moderatie] [data-redenering]').fill('We verbergen dit tijdens onderzoek naar de melding.');
    await maker.locator('[data-moderatie] [data-besluit="verberg"]').click();
    await maker.locator('[data-moderatie]').filter({ hasText: 'verborgen' }).waitFor();
    assert.equal((await brug(bob, 'samen.lijst', {})).uit.bijdragen.length, 0);
    await page.goto(srv.base + '/apps/mall.html');
    await openVolledigeMall(page); await page.locator('#asMijn').click();
    await page.locator('[data-sleutel="samen-browser"] .asSamen').click();
    await page.locator('[data-bijdrage] [data-reden]').fill('Dit is een eigen ontwerp en ik licht het graag toe.');
    await page.locator('[data-bezwaar]').click();
    await page.locator('[data-bijdrage]').filter({ hasText: 'Bezwaar: open' }).waitFor();
    const eigen = (await api('/api/appstore/samen/mijn', { sleutel: 'samen-browser' }, alice)).bijdragen[0];
    await api('/api/appstore/uitgever/samen/besluit', { sleutel: 'samen-browser', id: b.id, revisie: eigen.revisie, besluit: 'herstel', reden: 'Ik probeer mijn eigen besluit te herzien.' }, sup, 403);
    const kantoor = await browser.newPage(); volg(kantoor); await kantoor.addInitScript(t => localStorage.setItem('rtg_office_token', t), office);
    await kantoor.goto(srv.base + '/apps/appstore-kantoor.html'); await kantoor.locator('#samenLaad').click();
    await kantoor.locator('[data-moderatie] [data-redenering]').fill('Onafhankelijk bekeken: deze bijdrage kan terug.');
    await kantoor.locator('[data-besluit="herstel"]').click();
    await kantoor.locator('#samenKantoor').filter({ hasText: 'geen meldingen of bezwaren open' }).waitFor();
    assert.equal((await brug(bob, 'samen.lijst', {})).uit.bijdragen.length, 1);
    assert.match((await api('/api/appstore/samen/mijn', { sleutel: 'samen-browser' }, bob)).meldingen[0].antwoord, /Onafhankelijk/);
    await brug(alice, 'samen.voorstel', { tekst: 'Een onderbroken, niet gedeeld voorstel.', verzoekId: 'onderbroken-voorstel' });
    await api('/api/appstore/weg', { sleutel: 'samen-browser' }, alice);
    await page.reload(); await openVolledigeMall(page); await page.locator('#asMijn').click();
    const downloadWacht = page.waitForEvent('download'); await page.locator('[data-sleutel="samen-browser"] .asExport').click();
    const download = await downloadWacht, eigenPad = path.join(dir, 'gedeelde-appgegevens.json');
    await download.saveAs(eigenPad);
    const data = JSON.parse(fs.readFileSync(eigenPad));
    assert.equal(data.samen.bijdragen[0].tekst, b.tekst);
    assert.equal(data.samen.voorstellen[0].tekst, 'Een onderbroken, niet gedeeld voorstel.');
    await page.locator('[data-sleutel="samen-browser"] .asSamen').click();
    await page.locator('[data-annuleer]').click();
    await page.locator('[data-annuleer]').waitFor({ state: 'detached' });
    assert.deepEqual((await api('/api/appstore/samen/mijn', { sleutel: 'samen-browser' }, alice)).voorstellen, []);
    page.once('dialog', d => d.accept()); await page.locator('[data-bijdrage] [data-wis]').click();
    await page.locator('[data-bijdrage]').filter({ hasText: 'Inhoud gewist' }).waitFor();
    assert.equal((await brug(bob, 'samen.lijst', {})).uit.bijdragen.length, 0);
    for (const route of ['/api/appstore/samen/publiceer', '/api/appstore/samen/annuleer', '/api/appstore/samen/bezwaar', '/api/appstore/kantoor/samen/besluit'])
      assert.ok(geslaagdePosts.has(route), 'De browser moet de handeling echt bij de server afronden: ' + route);

    // Dezelfde echte app krijgt nu foto-inhoud; upload, bevestiging, live lezen,
    // moderatie en de uitgang gebruiken de normale routes en cel.
    await api('/api/appstore/installeer', { sleutel: 'samen-browser', machtigingen: ['samen.deelnemen', 'media.eigen'] }, alice);
    await api('/api/appstore/verleen', { sleutel: 'samen-browser', machtigingen: ['samen.deelnemen', 'media.eigen'] }, bob);
    await page.goto(srv.base + '/apps/appcel.html?app=samen-browser');
    const kijker = await browser.newPage(); await kijker.addInitScript(t => localStorage.setItem('rtg_member_token', t), bob);
    await kijker.goto(srv.base + '/apps/appcel.html?app=samen-browser'); const andereCel = kijker.frameLocator('#cel-kader');
    await andereCel.getByRole('button', { name: 'Live volgen' }).click();
    await cel.getByRole('button', { name: 'Foto kiezen via RTG' }).click();
    const foto = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAADHRFWHRHUFMANTIuMSw0LjMwjiV2AAAAFUlEQVR4nGOokNP4D8IMJxZE/QdhAEXMCP2u5XZBAAAAAElFTkSuQmCC', 'base64');
    await page.locator('dialog input[type=file]').setInputFiles({ name: 'mijn-foto.png', mimeType: 'image/png', buffer: foto });
    await page.locator('dialog textarea').fill('Mijn gekleurde beeld'); await page.getByRole('button', { name: 'Bewaren in deze app' }).click();
    await cel.locator('#fotostand').filter({ hasText: 'klaar' }).waitFor();
    await cel.locator('#tekst').fill('Mijn beeld blijft van mij'); await cel.locator('#deel button').click();
    await page.locator('dialog img').waitFor(); await page.getByRole('button', { name: 'Niet delen', exact: true }).click();
    assert.equal((await brug(bob, 'samen.lijst', {})).uit.bijdragen.length, 0);
    // Verplaats de echte aanwijzer terug de cel in na het sluiten van de gastheerdialoog.
    await cel.locator('#deel button').hover();
    await cel.locator('#deel button').click(); await page.getByRole('button', { name: 'Deze tekst en foto delen' }).click();
    await andereCel.locator('#bijdragen').filter({ hasText: 'Mijn beeld blijft van mij' }).waitFor();
    await andereCel.getByRole('button', { name: 'Foto bekijken: Mijn gekleurde beeld' }).click();
    await andereCel.locator('img').waitFor(); assert.equal(await andereCel.locator('img').evaluate(i => i.complete && i.naturalWidth), 2);
    const gedeeld = (await brug(bob, 'samen.lijst', {})).uit.bijdragen[0], mediaId = gedeeld.media[0].id;
    await api('/api/appstore/media/lees', { sleutel: 'samen-browser', id: mediaId }, bob, 404);
    assert.ok((await api('/api/appstore/uitgever/samen/media', { sleutel: 'samen-browser', id: mediaId }, sup)).dataUrl);
    await api('/api/appstore/kantoor/samen/media', { sleutel: 'samen-browser', id: mediaId }, code, 403);
    assert.ok((await api('/api/appstore/kantoor/samen/media', { sleutel: 'samen-browser', id: mediaId }, office)).dataUrl);
    await api('/api/appstore/weg', { sleutel: 'samen-browser' }, alice);
    await page.goto(srv.base + '/apps/mall.html'); await openVolledigeMall(page); await page.locator('#asMijn').click();
    await page.locator('[data-sleutel="samen-browser"] .asSamen').click();
    await page.getByRole('button', { name: 'Foto bekijken en downloaden' }).click();
    const fotoDownload = page.waitForEvent('download'); await page.getByRole('link', { name: 'Download mijn foto' }).click();
    const fotoPad = path.join(dir, 'mijn-foto.png'); await (await fotoDownload).saveAs(fotoPad);
    assert.equal(fs.readFileSync(fotoPad).includes(Buffer.from('GPS')), false);
    page.once('dialog', d => d.accept()); await page.getByRole('button', { name: 'Deze foto wissen', exact: true }).click();
    await page.getByRole('button', { name: 'Foto bekijken en downloaden' }).waitFor({ state: 'detached' });
    await andereCel.locator('img').waitFor({ state: 'detached' });
    await api('/api/appstore/media/lees', { sleutel: 'samen-browser', id: mediaId }, alice, 404);
    assert.equal((await api('/api/appstore/media/wis', { sleutel: 'samen-browser', id: mediaId }, alice)).media.stand, 'gewist');
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); await stop(srv); fs.rmSync(dir, { recursive: true, force: true }); }
});
