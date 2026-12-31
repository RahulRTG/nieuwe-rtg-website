/* Uren nakijken, de loonrun tekenen en de berichten van de medewerker, op een
   telefoon van 390 px en met echte knoppen. Draai: node --test test/loon-uren.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, kantoorAlsPersoon, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser, wachtOpWaarde } = require('./helper');
const pw = laadPlaywright(), FOTO = process.env.FOTO_MAP;

test('de medewerker geeft zijn eindtijd door, de manager kijkt na en tekent de loonrun, het kantoor corrigeert', { skip: geenBrowser(pw), timeout: 240000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-loonscherm-'));
  let srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: dir } });
  const post = async (pad, body, token) => { const r = await fetch(srv.base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
    const j = await r.json(); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(j).slice(0, 200)); return j; };
  const browser = await pw.chromium.launch(browserOpties(pw)), fouten = [];
  const pagina = async (opslag) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await ctx.addInitScript(o => { for (const k in o) localStorage.setItem(k, o[k]); }, { rtg_lang: 'nl', rtg_cookieinfo_v1: '1', ...opslag });
    const p = await ctx.newPage(); letOpFouten(p, fouten); return p;
  };
  const smal = async (p) => assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'geen zijwaarts schuiven');
  try {
    const ZAAK = 'MERIDIAAN', kantoor = await kantoorAlsPersoon(srv.base);
    const mgr = (await post('/api/supplier/login', { code: ZAAK, staffId: 99, pin: '1234' })).token;
    const n = await post('/api/supplier/staff/add', { name: 'Zora' }, mgr);
    const wer = (await post('/api/supplier/login', { code: ZAAK, staffId: n.staff.id, pin: n.pin })).token;

    // de medewerker klokt in en vergeet uit; de manager ziet de open dienst
    await post('/api/staff/clock', { action: 'in' }, wer);
    const sinds = Date.now(), id = (await post('/api/staff/mine', {}, wer)).herstel[0].id;
    // een dienst duurt minstens een seconde
    await wachtOpWaarde(() => Date.now() - sinds > 1000, { wat: 'een dienst van een seconde' });
    await post('/api/staff/klok/voorstel', { id, uit: new Date().toISOString() }, wer);

    const m = await pagina({ rtg_sup_token: mgr, rtg_sup_station: 'kantoor' });
    const naarHr = async () => {
      await m.goto(srv.base + '/apps/leverancier.html', { waitUntil: 'domcontentloaded' });
      await m.waitForSelector('[data-ksec="hr"]', { state: 'attached', timeout: 30000 });
      await m.locator('[data-ksec="hr"]').click();
      await m.waitForSelector('#hrUren', { state: 'visible', timeout: 20000 });
    };
    await naarHr();
    await m.locator('[data-hlopen="' + id + '"]').click();
    await m.fill('#hlReden', 'Je ging eerder weg.');
    if (FOTO) await m.locator('#hrUren').screenshot({ path: path.join(FOTO, 'uren.png') });
    await m.click('[data-hlnee]');
    await m.waitForFunction(() => /wacht niets op u/.test(document.querySelector('#hrUren').textContent));
    await smal(m);

    // de medewerker leest de afwijzing en geeft een nieuwe tijd door
    const p = await pagina({ rtg_pda_token: wer, rtg_pda_code: ZAAK });
    await p.goto(srv.base + '/apps/personeel.html', { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.trm-aandacht [data-trm-diep="vandaag"]', { state: 'visible', timeout: 30000 });
    await p.click('.trm-aandacht [data-trm-diep="vandaag"]');
    await p.waitForSelector('#pdKlokherstel', { state: 'visible', timeout: 20000 });
    assert.match(await p.innerText('#pdKlokherstel'), /Je ging eerder weg/);
    assert.match(await p.innerText('#pdBerichten'), /Uw uren zijn afgekeurd/);
    if (FOTO) await p.screenshot({ path: path.join(FOTO, 'pda.png') });
    // het veld telt in minuten en deze dienst duurde een seconde: daarom hier met seconden
    await p.locator('[data-herstel="' + id + '"]').evaluate(e => { e.step = '1'; const d = new Date(Date.now() - 1000); e.value = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19); });
    await p.click('[data-herstelzet="' + id + '"]');
    await p.waitForFunction(() => /Je manager kijkt dit na/.test((document.querySelector('#pdKlokherstel') || {}).textContent || ''));
    await p.click('#pdBerichtenGezien');
    await p.waitForFunction(() => !document.querySelector('#pdBerichten'));
    await smal(p);

    await naarHr();
    await m.click('[data-hlgoed="' + id + '"]');
    await m.waitForFunction(() => /wacht niets op u/.test(document.querySelector('#hrUren').textContent));

    // de medewerker past zijn eindtijd aan terwijl de manager kijkt: de knop keurt niets goed wat er niet stond
    await post('/api/staff/clock', { action: 'in' }, wer);
    const begin = Date.now(), twee = (await post('/api/staff/mine', {}, wer)).herstel[0].id;
    const geefDoor = async na => { await wachtOpWaarde(() => Date.now() - begin > na, { wat: 'de dienst' }); await post('/api/staff/klok/voorstel', { id: twee, uit: new Date().toISOString() }, wer); };
    await geefDoor(1000); await naarHr();
    const gezien = await m.getAttribute('[data-hlgoed="' + twee + '"]', 'data-gezien');
    await geefDoor(2000);
    // het scherm ververst meestal vanzelf; hier staat de oude tijd er nog op het moment van de klik
    await m.locator('[data-hlgoed="' + twee + '"]').evaluate((b, g) => { b.dataset.gezien = g; b.click(); }, gezien);
    await m.waitForFunction(([i, g]) => { const b = document.querySelector('[data-hlgoed="' + i + '"]'); return b && b.dataset.gezien !== g; }, [twee, gezien]);
    // afgewezen, en de manager stelt de tijd daarna zelf vast
    await m.click('[data-hlopen="' + twee + '"]'); await m.fill('#hlReden', 'Dit klopt niet.'); await m.click('[data-hlnee]');
    await m.waitForFunction(() => /afgekeurd: Dit klopt niet/.test(document.querySelector('#hrUren').textContent));
    await m.click('[data-hlopen="' + twee + '"]'); await m.fill('#hlReden', 'Volgens het rooster.');
    await m.locator('#hlUit').evaluate(e => { e.step = '1'; const d = new Date(); e.value = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19); });
    if (FOTO) await m.locator('#hrUren').screenshot({ path: path.join(FOTO, 'vaststellen.png') });
    await smal(m);
    await m.click('[data-hlanders="' + twee + '"]');
    await m.waitForFunction(() => !/afgekeurd/.test(document.querySelector('#hrUren').textContent));
    fouten.splice(0, fouten.length, ...fouten.filter(f => !/409/.test(f)));   // de geweigerde klik hierboven hoort zo

    // de loonrun: het kantoor opent, de manager tekent op zijn telefoon
    const PERIODE = '2026-03';
    const pk = (await post('/api/office/payroll/regels', { land: 'NL' }, kantoor)).pakketten.find(x => x.geldigVan <= PERIODE + '-15' && x.geldigTot >= PERIODE + '-15');
    await post('/api/office/payroll/regels/keur', { land: 'NL', versie: pk.versie, ondanks: true, reden: 'toets' }, kantoor);
    await post('/api/office/payroll/contract', { code: ZAAK, staffId: n.staff.id, vanaf: '2026-01-01', soort: 'vast', uurloonCenten: 1800, urenPerWeek: 32 }, kantoor);
    const run = await post('/api/office/payroll/run/open', { code: ZAAK, periode: PERIODE }, kantoor);
    for (const b of run.bevindingen.filter(x => x.ernst === 'hoog')) await post('/api/office/payroll/run/verklaar', { runId: run.run.id, soort: b.soort, staffId: b.staffId, verklaring: 'nagelopen in de toets' }, kantoor);
    await naarHr();
    await m.click('[data-hlrun="' + run.run.id + '"]');
    await m.waitForSelector('[data-hlkeur]');
    if (FOTO) await m.locator('#hrLoonruns').screenshot({ path: path.join(FOTO, 'loonrun.png') });
    await m.click('[data-hlkeur]');
    await m.waitForFunction(() => /door u getekend/.test(document.querySelector('#hrLoonruns').textContent));
    await smal(m);

    // het kantoor: de bestaande run terugvinden, tekenen, definitief, en een correctie
    const k = await pagina({ rtg_office_token: kantoor });
    await k.setViewportSize({ width: 1200, height: 900 });
    await k.goto(srv.base + '/apps/payroll.html', { waitUntil: 'domcontentloaded' });
    await k.click('[data-tab="os"]');
    await k.waitForSelector('#osZaak option[value="' + ZAAK + '"]', { state: 'attached', timeout: 20000 });
    await k.selectOption('#osZaak', ZAAK);
    await k.click('#osLijst');
    await k.click('[data-osrun="' + run.run.id + '"]');
    await k.click('#osKeur');
    await k.waitForFunction(() => /manager \+ administrateur/.test(document.querySelector('#osRunTitel').textContent));
    await k.click('#osDef');
    await k.waitForSelector('#osCorrigeer', { state: 'visible' });
    await k.fill('#osReden', 'een dienst vergeten');
    await k.click('#osCorrigeer');
    await k.waitForFunction(() => /correctie/.test(document.querySelector('#osRuns').textContent) && /concept/.test(document.querySelector('#osRunTitel').textContent));
    if (FOTO) await k.locator('#tabOs').screenshot({ path: path.join(FOTO, 'kantoor.png') });
    assert.deepEqual(fouten, []);
  } finally { await browser.close(); await stop(srv.child); fs.rmSync(dir, { recursive: true, force: true }); }
});
