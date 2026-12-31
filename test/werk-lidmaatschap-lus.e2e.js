/* Sollicitatie en lidmaatschap op 390 px, met echte knoppen: het lid trekt terug, de zaak
   sluit de vacature, het kantoor keurt een stuk af en tekent een termijn af, en het lid ziet het.
   Draai: node --test test/werk-lidmaatschap-lus.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path');
const fs = require('fs'), os = require('os');
const { randomUUID } = require('node:crypto');
const { startServer, stopHard, kantoorAlsPersoon, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright(), FOTO = process.env.FOTO_MAP;

async function met(werk) {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-werklid-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const browser = await pw.chromium.launch(browserOpties(pw)), fouten = [];
  const api = async (pad, body, tok) => {
    const r = await fetch(base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) });
    const uit = await r.json(); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(uit).slice(0, 200)); return uit;
  };
  const pagina = async (opslag) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await ctx.addInitScript(o => { for (const k in o) localStorage.setItem(k, o[k]); }, { rtg_lang: 'nl', rtg_cookieinfo_v1: '1', ...opslag });
    // het welkomstgesprek hoort bij een nieuw account en staat hier los van
    await ctx.route('**/api/onboarding/status', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ klaar: true }) }));
    const p = await ctx.newPage(); letOpFouten(p, fouten); return p;
  };
  const lid = async (n) => (await api('/api/auth/register', { name: 'Lid ' + n, email: 'wl' + n + '@example.test', password: 'Geheim-12345!', phone: '061234567' + n,
    geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
  const smal = async (p) => assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'geen zijwaarts schuiven');
  const foto = (el, naam) => FOTO ? el.screenshot({ path: path.join(FOTO, naam + '.png') }) : null;
  try { await werk({ base, api, pagina, lid, smal, foto }); assert.deepEqual(fouten, []); }
  finally { await browser.close(); await stopHard(child); fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
}

test('een sollicitatie terugtrekken en een vacature sluiten', { skip: geenBrowser(pw), timeout: 180000 }, () => met(async ({ base, api, pagina, lid, smal, foto }) => {
  const zaak = 'MERIDIAAN', mgr = (await api('/api/supplier/login', { code: zaak, staffId: 99, pin: '1234' })).token;
  const v = (await api('/api/supplier/vacature', { func: 'Balie', soort: 'parttime', omschrijving: 'Werk bij de balie, in de ochtend.', minLeeftijd: 16 }, mgr)).vacatures[0].id;
  const tokens = [await lid(1), await lid(2)];
  for (const t of tokens) {
    await api('/api/cv/save', { name: 'Lid', contact: 'x@example.test', headline: 'Balie', experience: 'Hotel', skills: 'gastvrij' }, t);
    await api('/api/member/apply', { supplierCode: zaak, vacatureId: v }, t);
  }
  const p = await pagina({ rtg_member_token: tokens[0] });
  p.on('dialog', d => d.accept());
  await p.goto(base + '/apps/app.html', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-apterug]', { state: 'attached', timeout: 30000 });
  await p.evaluate(() => document.querySelector('.tabbar button[data-tab="salon"]').click());
  await p.waitForSelector('[data-apterug]', { state: 'visible', timeout: 20000 });
  await foto(p.locator('#homeCv'), 'sollicitatie');
  await p.click('[data-apterug]');
  await p.waitForFunction(() => /ingetrokken/i.test(document.querySelector('#homeCv').textContent) && !document.querySelector('[data-apterug]'));
  await smal(p);

  const m = await pagina({ rtg_sup_token: mgr });
  await m.goto(base + '/apps/leverancier.html', { waitUntil: 'domcontentloaded' });
  await m.waitForSelector('[data-goto2="team"]', { state: 'attached', timeout: 30000 });
  await m.locator('[data-goto2="team"]').first().dispatchEvent('click');
  await m.waitForFunction(() => /trok zich terug/.test(document.body.textContent));
  const klaar = m.waitForResponse(r => r.url().endsWith('/api/supplier/vacature/verwijder'));
  await m.click('[data-vactoggle="' + v + '"]');
  assert.equal((await (await klaar).json()).gemeld, 1, 'alleen wie nog wacht krijgt bericht');
  await smal(m);
}));

test('kantoor en lid: stuk niet goed, opnieuw indienen, termijn aftekenen', { skip: geenBrowser(pw), timeout: 180000 }, () => met(async ({ base, api, pagina, lid, smal, foto }) => {
  const office = await kantoorAlsPersoon(base, 'RTG-OFFICE');
  const vraag = async (t, extra) => (await api('/api/aanmelding/aanvraag', { idem: randomUUID(), pas: 'rtg', naam: 'Lid Lus', contact: 'lus@example.test', ...extra }, t)).ontvangst.aanvraagId;
  const a = await lid(1), b = await lid(2);
  const stuk = await vraag(a, { pas: 'business', bedrijf: { naam: 'Opvang De Lus', type: 'kinderopvang', plaats: 'Utrecht' } });
  const gewoon = await vraag(b);
  await api('/api/aanmelding/beslis', { id: gewoon, besluit: 'geaccepteerd' }, office);

  const p = await pagina({ rtg_member_token: a }), dien = async (nummer) => {
    await p.waitForSelector('[data-lm-stuk]', { timeout: 30000 });
    await p.fill('[data-lm-stuk] [name=nummer]', nummer);
    await p.click('[data-lm-stuk] button');
    await p.waitForSelector('[data-lm-bewijs="ingediend"]');
  };
  const open = async () => { await p.goto(base + '/apps/geld.html#lidmaatschap', { waitUntil: 'domcontentloaded' }); };
  await open();
  await p.waitForSelector('[data-lm-stuk]', { timeout: 30000 });
  await foto(p.locator('#lmAanmelding'), 'lid-stuk');
  await dien('1'); await smal(p);

  const k = await pagina({ rtg_office_token: office });
  k.on('dialog', d => d.accept(d.type() === 'prompt' ? (/maandbedrag/.test(d.message()) ? '' : 'Het nummer klopt niet') : undefined));
  await k.goto(base + '/apps/backoffice.html', { waitUntil: 'domcontentloaded' });
  await k.waitForSelector('[data-stukno]', { state: 'attached', timeout: 30000 });
  await k.locator('#lidmaatschappen').scrollIntoViewIfNeeded();
  await foto(k.locator('#lidmaatschappen'), 'kantoor');
  await k.click('[data-stukno]');
  await k.waitForFunction(() => !document.querySelector('[data-stukno]'));
  await k.click('[data-voldaan="1"]');
  await k.waitForFunction(() => !document.querySelector('[data-voldaan]') && document.querySelector('#lidmaatschappen .empty'));

  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-lm-bewijs="afgewezen"]', { timeout: 30000 });
  assert.match(await p.innerText('#lmAanmelding'), /Het nummer klopt niet\./);
  await dien('123456789');

  const q = await pagina({ rtg_member_token: b });
  await q.goto(base + '/apps/geld.html#lidmaatschap', { waitUntil: 'domcontentloaded' });
  await q.waitForSelector('#lmTermijnen', { timeout: 30000 });
  await q.click('#lmTermijnen summary');
  assert.match(await q.innerText('#lmTermijnen'), /Er staat niets open[\s\S]*voldaan op/);
  await foto(q.locator('#lmTermijnen'), 'termijnen'); await smal(q);
}));
