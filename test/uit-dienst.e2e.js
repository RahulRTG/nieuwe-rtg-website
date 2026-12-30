/* Uit dienst en het zaakcontract op een telefoon van 390 px, met echte knoppen.
   Draai: node --test test/uit-dienst.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path');
const { letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const fixture = require('./lib/ondernemen'), verkoper = require('./lib/ondernemen-verkoper');
const { account, wordBeheerder, haalWeg, WACHTWOORD } = require('./lib/beheerders');
const pw = laadPlaywright(), FOTO = process.env.FOTO_MAP, ZAAK = 'KIKUNOI';

async function met(env, werk) {
  const f = await fixture(env), browser = await pw.chromium.launch(browserOpties(pw)), fouten = [];
  const pagina = async (opslag) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await ctx.addInitScript(o => { for (const k in o) localStorage.setItem(k, o[k]); }, { rtg_lang: 'nl', rtg_cookieinfo_v1: '1', ...opslag });
    const p = await ctx.newPage(); letOpFouten(p, fouten); return p;
  };
  const smal = async (p) => assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'geen zijwaarts schuiven');
  try { await werk({ f, pagina, smal }); assert.deepEqual(fouten, []); } finally { await browser.close(); await f.sluit(); }
}

test('de werkgever beeindigt, sluit de deur en ziet wat nog loopt', { skip: geenBrowser(pw), timeout: 240000 }, () =>
  met({ DEMO_SUPPLIER: ZAAK }, async ({ f, pagina, smal }) => {
    const v = await verkoper(f);
    const ves = (await f.api('/api/concern/vestiging/nieuw', { entiteit: v.entiteit, naam: 'Hoofdvestiging', plaats: 'Kyoto' }, v.token)).body.vestiging.id;
    assert.equal((await f.api('/api/concern/vestiging/zaak', { vestiging: ves, code: ZAAK }, v.token)).status, 200);
    for (const naam of ['Anna Kras', 'Bram Vos']) await wordBeheerder(f, v.supplier, await account(f, naam), 'staff');

    /* ---- RTG Concern: tonen, dan doen ---- */
    let c = await pagina({ rtg_member_token: v.token });
    await c.goto(f.base + '/apps/concern.html', { waitUntil: 'domcontentloaded' });
    await c.waitForSelector('[data-uitdienst]', { timeout: 30000 });
    const rij = c.locator('.regel', { has: c.locator('[data-uitdienst]') }).last();
    await rij.locator('[data-uitdienst]').click();
    await c.waitForSelector('#uitdienstDoe');
    if (FOTO) await c.locator('#uitdienstVak').screenshot({ path: path.join(FOTO, 'uitdienst.png') });
    await c.click('#uitdienstNiet');
    assert.equal(await c.locator('#uitdienstDoe').count(), 0, 'annuleren doet niets');
    await rij.locator('[data-uitdienst]').click();
    await c.click('#uitdienstDoe');
    await c.waitForFunction(() => /loopt t\/m/.test(document.querySelector('#hoofd').textContent));
    await smal(c); await c.context().close();

    /* ---- de dag erna staat de deur nog open; en wie bij de zaak wegging, loopt nog ---- */
    await f.herstart({ RTG_KLOK: '+2d' });
    const token = (await f.api('/api/auth/login', { login: v.login, password: WACHTWOORD })).body.token;
    const zaak = (await f.api('/api/supplier/login', { username: 'rahul', password: 'Imran' })).body.token;
    const wie = (await f.api('/api/concern/toegang', { entiteit: v.entiteit }, token)).body.nogToegang[0].naam;
    await haalWeg(f, ZAAK, zaak, wie === 'Anna Kras' ? 'Bram Vos' : 'Anna Kras');
    c = await pagina({ rtg_member_token: token });
    c.on('dialog', d => d.accept());
    await c.goto(f.base + '/apps/concern.html', { waitUntil: 'domcontentloaded' });
    await c.waitForSelector('[data-toegang-dicht]', { timeout: 30000 });
    if (FOTO) await c.locator('#uitdienstVak').screenshot({ path: path.join(FOTO, 'gelijk.png') });
    await smal(c);
    await c.click('[data-toegang-dicht]');
    await c.waitForFunction(() => !document.querySelector('[data-toegang-dicht]') && document.querySelector('[data-dienst-einde]'));
    await c.click('[data-dienst-einde]');
    await c.waitForFunction(() => document.querySelector('#uitdienstVak') && !document.querySelector('[data-dienst-einde]'));
    assert.deepEqual((await f.api('/api/concern/toegang', { entiteit: v.entiteit }, token)).body, { ok: true, nogToegang: [], nogDienst: [] });
  }));

test('de medewerker weigert een contract op zijn PDA; de zaak leest waarom en trekt een ander in', { skip: geenBrowser(pw), timeout: 240000 }, () =>
  met({}, async ({ f, pagina, smal }) => {
    const zaak = 'MERIDIAAN', mgr = (await f.api('/api/supplier/login', { code: zaak, staffId: 99, pin: '1234' })).body.token;
    const n = (await f.api('/api/supplier/staff/add', { name: 'Zora' }, mgr)).body;
    const wer = (await f.api('/api/supplier/login', { code: zaak, staffId: n.staff.id, pin: n.pin })).body.token;
    const m = await pagina({ rtg_sup_token: mgr });
    m.on('dialog', d => d.accept());
    await m.goto(f.base + '/apps/leverancier.html', { waitUntil: 'domcontentloaded' });
    const naarContract = async () => {
      await m.waitForSelector('[data-goto2="contract"]', { state: 'attached', timeout: 30000 });
      await m.locator('[data-goto2="contract"]').dispatchEvent('click');
      await m.waitForSelector('#ctMaak', { state: 'visible', timeout: 20000 });
    };
    await naarContract();
    for (const titel of ['Oproepcontract', 'Vergissing']) {
      await m.selectOption('#ctOntv', 'staff');
      await m.selectOption('#ctStaff', String(n.staff.id));
      await m.fill('#ctTitel', titel);
      await m.fill('#ctTekst', 'De afspraken staan hieronder en gelden voor allebei.');
      await m.click('#ctMaak');
      await m.waitForFunction(t => document.querySelector('#contractWrap').textContent.includes(t), titel);
    }
    await m.locator('#contractWrap .mitem', { hasText: 'Vergissing' }).locator('[data-ctintrek]').click();
    await m.waitForFunction(() => /ingetrokken/i.test(document.querySelector('#contractWrap').textContent));
    await smal(m);

    const p = await pagina({ rtg_pda_token: wer, rtg_pda_code: zaak });
    p.on('dialog', d => d.accept('Te weinig uren.'));
    await p.goto(f.base + '/apps/personeel.html', { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('[data-ctweiger]', { state: 'attached', timeout: 30000 });
    await p.locator('.trm-secundair[data-trm-diep="hulp"]').dispatchEvent('click');
    const open = async () => { // de kaarten van Hulp zijn dicht tot iemand ze opent
      const kaart = p.locator('#hulpWrap .card', { hasText: 'Mijn contracten' });
      await kaart.locator('.k').click();
      await kaart.locator('.task').first().waitFor({ state: 'visible', timeout: 20000 });
    };
    await open();
    await p.waitForSelector('[data-ctweiger]', { state: 'visible', timeout: 20000 });
    assert.match(await p.innerText('#hulpWrap'), /De zaak trok dit contract in/);
    if (FOTO) await p.locator('[data-ctweiger]').scrollIntoViewIfNeeded().then(() => p.screenshot({ path: path.join(FOTO, 'contract.png') }));
    await p.click('[data-ctweiger]');
    await p.waitForFunction(() => /U weigerde dit contract/.test(document.querySelector('#hulpWrap').textContent));
    await smal(p);

    await m.reload({ waitUntil: 'domcontentloaded' });
    await naarContract();
    await m.waitForFunction(() => /Te weinig uren/.test(document.querySelector('#contractWrap').textContent));
  }));
