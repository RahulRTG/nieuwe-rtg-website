/* De enige manager staat zelf in de loonrun: hij wijst op zijn telefoon iemand aan, de
   accountant tekent bij Mijn loon, en RTG tekent na akkoord op het getoonde bedrag.
   Echte knoppen, 390 px. Draai: node --test test/loon-vervanger.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, kantoorAlsPersoon, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser, keurLidGoed } = require('./helper');
const pw = laadPlaywright(), FOTO = process.env.FOTO_MAP;

test('een code voor de accountant en RTG tegen het getoonde bedrag, door de schermen heen', { skip: geenBrowser(pw), timeout: 240000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-loonvervangscherm-')), ZAAK = 'MERIDIAAN';
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: dir } });
  const post = async (pad, body, token) => { const r = await fetch(srv.base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
    const j = await r.json(); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(j).slice(0, 200)); return j; };
  const lid = async (naam, mail, tel) => (await post('/api/auth/register', { name: naam, email: mail, password: 'Geheim123!', phone: tel, geboortedatum: '1985-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
  const browser = await pw.chromium.launch(browserOpties(pw)), fouten = [];
  const pagina = async (opslag) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await ctx.addInitScript(o => { for (const k in o) localStorage.setItem(k, o[k]); }, { rtg_lang: 'nl', rtg_cookieinfo_v1: '1', ...opslag });
    const p = await ctx.newPage(); letOpFouten(p, fouten); return p;
  };
  const smal = async (p) => assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'geen zijwaarts schuiven');
  const foto = async (p, sel, naam) => { if (FOTO) await p.locator(sel).screenshot({ path: path.join(FOTO, naam) }); };
  try {
    const kantoor = await kantoorAlsPersoon(srv.base);
    const demo = (await post('/api/supplier/login', { code: ZAAK, staffId: 99, pin: '1234' })).token;
    const baasLid = await lid('Bo Baas', 'bo-baas@example.test', '0612345673'), acc = await lid('Ans Rekening', 'ans@example.test', '0612345672');
    // tekenen vraagt een gekeurde identiteit, van de manager en van wie tekent
    const keur = async (tok, datum) => keurLidGoed(srv.base, tok, (await post('/api/state', {}, tok)).state.user.codename, datum);
    await keur(baasLid, '1985-01-01');
    const n = await post('/api/supplier/staff/add', { name: 'Bo Baas', role: 'manager', func: 'Directie' }, demo);
    await post('/api/account/koppel', { soort: 'personeel', code: ZAAK, staffId: n.staff.id, pin: n.pin }, baasLid);
    const baas = (await post('/api/account/start', { rol: 'personeel', code: ZAAK, staffId: n.staff.id }, baasLid)).token;
    await post('/api/supplier/staff/remove', { staffId: 99 }, baas);
    await post('/api/office/payroll/contract', { code: ZAAK, staffId: n.staff.id, vanaf: '2026-01-01', soort: 'vast', uurloonCenten: 2500, urenPerWeek: 32 }, kantoor);
    const maart = (await post('/api/office/payroll/run/open', { code: ZAAK, periode: '2026-03' }, kantoor)).run.id;
    const april = (await post('/api/office/payroll/run/open', { code: ZAAK, periode: '2026-04' }, kantoor)).run.id;

    const m = await pagina({ rtg_sup_token: baas, rtg_sup_station: 'kantoor' });
    await m.goto(srv.base + '/apps/leverancier.html', { waitUntil: 'domcontentloaded' });
    await m.waitForSelector('[data-ksec="hr"]', { state: 'attached', timeout: 30000 });
    await m.locator('[data-ksec="hr"]').click();
    await m.locator('[data-hlrun="' + maart + '"]').click();
    await m.waitForSelector('[data-hlwie="accountant"]', { timeout: 20000 });
    assert.match(await m.innerText('#hrLoonruns'), /Niemand tekent zijn eigen loon/);
    assert.match(await m.innerText('#hrLoonruns'), /5,00 zonder btw, €\s6,05 met btw/, 'het bedrag staat er voor de knop');
    assert.equal(await m.locator('[data-hlkeur]').count(), 0, 'geen knop die toch weigert');
    await m.locator('[data-hlwie="accountant"]').click();
    await m.waitForSelector('#hlCode');
    const code = await m.inputValue('#hlCode');
    await foto(m, '#hrLoonruns', 'loon-vervanger-code.png');
    await smal(m);

    const p = await pagina({ rtg_member_token: acc });
    await p.goto(srv.base + '/apps/loonstrook.html', { waitUntil: 'domcontentloaded' });
    await p.getByRole('button', { name: 'Loonrun tekenen' }).click();
    await p.fill('#ltCode', 'LOON.FOUT');
    await p.click('#ltOpen');
    await p.waitForFunction(() => /werkt niet/.test((document.querySelector('#ltMelding') || {}).textContent || ''));
    await foto(p, '#tekenen', 'loon-tekenen-fout.png');
    await p.fill('#ltCode', code);
    await p.click('#ltOpen');
    await p.waitForFunction(() => /identiteit nog niet gekeurd/.test((document.querySelector('#ltMelding') || {}).textContent || ''));
    assert.equal(await p.locator('#ltTeken').count(), 0, 'zonder keuring geen loongegevens en geen tekenknop');
    await foto(p, '#tekenen', 'loon-tekenen-keuring.png');
    await keur(acc, '1979-05-05');
    await p.click('#ltOpen');
    await p.waitForSelector('#ltTeken');
    assert.match(await p.innerText('#tekenen'), /U tekent als accountant voor/);
    await foto(p, '#tekenen', 'loon-tekenen.png');
    await smal(p);
    await p.click('#ltTeken');
    await p.waitForFunction(() => /^Getekend/.test((document.querySelector('#ltMelding') || {}).textContent || ''));

    await m.locator('[data-hlrun="' + april + '"]').click();
    await m.locator('[data-hlwie="rtg"]').click();
    await m.waitForFunction(() => /Wacht op RTG. U ging akkoord met/.test((document.querySelector('#hlWacht') || {}).textContent || ''));
    await foto(m, '#hrLoonruns', 'loon-vervanger-rtg.png');

    const k = await pagina({ rtg_office_token: kantoor });
    await k.setViewportSize({ width: 1280, height: 1000 });
    await k.goto(srv.base + '/apps/payroll.html', { waitUntil: 'domcontentloaded' });
    await k.click('nav [data-tab="os"]');
    await k.waitForFunction(z => [...document.querySelectorAll('#osZaak option')].some(o => o.value === z), ZAAK);
    await k.selectOption('#osZaak', ZAAK);
    await k.click('#osLijst');
    await k.waitForFunction(() => /de zaak vraagt RTG om te tekenen/.test(document.querySelector('#osRuns').textContent));
    await k.click('[data-osrun="' + april + '"]');
    await k.click('#osNamens');
    await k.waitForFunction(() => /manager \(rtg\)/.test(document.querySelector('#osRunTitel').textContent));
    assert.equal(await k.isHidden('#osNamens'), true, 'een keer');
    assert.deepEqual(fouten, []);
  } finally { await browser.close(); stop(srv.child); fs.rmSync(dir, { recursive: true, force: true }); }
});
