/* RTG Werk OS in een echte browser, wat over modules heen kijkt: waar was ik gebleven, wat hangt
   waaraan vast, hoe stond het toen, een onderwerp van een besluit terugtrekken, dochters optellen,
   en van een bericht in RTMail werk maken. Elke stap gaat langs het scherm en wordt daarna bij de
   server nagekeken. Draai los: node --test test/werksamenhang.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();
const skip = geenBrowser(pw);
let srv, browser;
const roep = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
  ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) }).then(r => r.json());
const api = (pad, body, tok) => roep('/api/bedrijf' + pad, body, tok);
async function ruimte(naam, extra) {
  const w = await api('/werkruimte/maak', { naam, land: 'NL', ...extra });
  return { werkruimte: w.werkruimte, beheerToken: w.beheerToken };
}
async function lid(beheer, naam, rollen) {
  const l = await api('/lid/aanmeld', { werkruimte: beheer.werkruimte, naam });
  await api('/lid/besluit', { ...beheer, lidId: l.lidId, akkoord: true }); await api('/lid/rollen', { ...beheer, lidId: l.lidId, rollen });
  return { werkruimte: beheer.werkruimte, lidToken: l.lidToken };
}
async function scherm(opslag, fouten) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'nl-NL' });
  await ctx.addInitScript(o => { for (const k in o) localStorage.setItem(k, o[k]); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, opslag);
  const page = await ctx.newPage(); letOpFouten(page, fouten); page.setDefaultTimeout(20000); return page;
}
test.before(async () => {
  if (skip) return;
  srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } }); browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => { if (browser) await browser.close(); if (srv) stop(srv.child); });

test('samenhang, geschiedenis en eigen werk op de telefoon', { skip }, async () => {
  const beheer = await ruimte('Alfa'), ik = await lid(beheer, 'Dina', ['directie']), fouten = [];
  const p = (await api('/project/maak', { ...ik, naam: 'Uitrol Utrecht' })).project;
  const t = (await api('/taak/maak', { ...ik, titel: 'Vergunning', wie: 'Dina', projectId: p.id })).taak;
  for (let i = 0; i < 8; i++) await api('/taak/maak', { ...ik, titel: 'Stap ' + i, projectId: p.id, wie: 'Wim' });
  const b = (await api('/besluit/maak', { ...ik, titel: 'Kassa vervangen', onderbouwing: 'Hij valt uit' })).besluit;
  await api('/besluit/raakt', { ...ik, besluitId: b.id, type: 'project', id: p.id });
  const page = await scherm({ rtg_werk_sessie: JSON.stringify(ik) }, fouten);
  await page.goto(srv.base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });

  const mijn = page.locator('#wMijn');
  await mijn.getByRole('link', { name: 'Vergunning' }).waitFor();
  assert.equal(await mijn.getByText('Stap 0').count(), 0, 'het werk van een ander staat er niet bij');

  for (const id of ['#wWaarschuwingen', '#wBeeld']) assert.ok(await page.locator(id).isVisible(), id + ' hoort ook op de telefoon te staan');

  /* De weg van Rahul, de Edge en de widgets: de vaste naam van de handeling. */
  await page.goto(srv.base + '/apps/werk.html#doe=werk.doe-wandel', { waitUntil: 'domcontentloaded' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'doe-wandel');
  const kaart = id => page.locator('.kaart', { has: page.locator('#' + id) }).last();
  await page.locator('#mLijst').getByText('projecten', { exact: true }).waitFor();
  const kies = async (k, naam, waarde) => { const s = k.getByLabel(naam, { exact: true }); await s.locator('option[value="' + waarde + '"]').waitFor({ state: 'attached' }); await s.selectOption(waarde); };
  const w = kaart('doe-wandel');
  await w.getByLabel('Soort').selectOption('taak'); await kies(w, 'Welke', t.id); await page.click('#doe-wandel');
  await w.getByRole('link', { name: 'Uitrol Utrecht' }).waitFor();

  const h = kaart('doe-toen-object'), vandaag = new Date().toISOString().slice(0, 10);
  await kies(h, 'Welke', p.id); await h.getByLabel('Op welke dag').fill('2020-01-01'); await page.click('#doe-toen-object');
  await h.getByText('Dit bestond op die dag nog niet.').waitFor();
  await h.getByLabel('Op welke dag').fill(vandaag); await page.click('#doe-toen-object');
  await h.locator('[data-antwoord]').getByText('Uitrol Utrecht').first().waitFor();

  await kaart('doe-herkomst-zet').getByLabel('Soort').selectOption('taak');
  await kies(kaart('doe-herkomst-zet'), 'Welk werk', t.id);
  await kaart('doe-herkomst-zet').getByRole('textbox').fill('rtg://zaak/KIKUNOI');
  await Promise.all([page.waitForResponse('**/api/bedrijf/herkomst/zet'), page.click('#doe-herkomst-zet')]);
  assert.equal((await api('/herkomst', { ...ik, soort: 'taak', id: t.id })).herkomst.ref, 'rtg://zaak/KIKUNOI');

  /* Terugtrekken: de lijst volgt het gekozen besluit, en zonder reden gebeurt er niets. */
  await page.selectOption('#mKeuze', 'besluit');
  const terug = kaart('doe-besluit-raakt-terug');
  await kies(terug, 'Besluit', b.id);
  await terug.getByLabel('Welk onderwerp').selectOption({ label: 'Uitrol Utrecht · project' });
  const druk = () => Promise.all([page.waitForResponse('**/api/bedrijf/besluit/raakt-terug'), page.click('#doe-besluit-raakt-terug')]);
  assert.equal((await druk())[0].status(), 400);
  await terug.getByLabel('Waarom hoort het er niet bij').fill('Verkeerd project');
  assert.equal((await druk())[0].status(), 200);
  assert.equal((await api('/besluit/geheugen', { ...ik, besluitId: b.id })).raakt[0].terug.reden, 'Verkeerd project');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), 'niets duwt het scherm open');
  assert.deepEqual(fouten, []);
});

test('een moeder telt alleen de dochter mee waarvan zij de sleutel geeft', { skip }, async () => {
  const moeder = await ruimte('Holding'), fouten = [];
  const page = await scherm({ rtg_werk_sessie: JSON.stringify(moeder) }, fouten);
  await page.goto(srv.base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
  const c = page.locator('#wConcern');
  await c.getByText('Dochterondernemingen').click();
  await c.getByLabel('Naam van de dochter').fill('Dochter Noord');
  await c.getByRole('button', { name: 'Dochterwerkruimte maken' }).click();
  const zin = await c.getByText('Beheersleutel, eenmalig getoond', { exact: false }).textContent();
  const code = /als (W\w+)\./.exec(zin)[1], sleutel = /getoond: (\S+)/.exec(zin)[1];
  await lid({ werkruimte: code, beheerToken: sleutel }, 'Noor', ['medewerker']);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await c.getByText('Dochterondernemingen').click();
  const mensen = c.locator('#cUit .item', { hasText: 'Mensen' });
  await c.getByRole('button', { name: 'Samen optellen' }).click();
  await c.getByText('1 dochter(s) tellen NIET mee', { exact: false }).waitFor();
  assert.match(await mensen.innerText(), /0/);
  await c.getByLabel('Beheersleutel van Dochter Noord').fill(sleutel);
  await c.getByRole('button', { name: 'Samen optellen' }).click();
  await c.getByText('Holding, Dochter Noord').waitFor();
  assert.match(await mensen.innerText(), /1/);
  assert.deepEqual(fouten, []);
});

test('van een bericht in RTMail een taak in de eigen werkruimte', { skip }, async () => {
  const beheer = await ruimte('Balie BV'), ik = await lid(beheer, 'Vera', ['verkoop', 'service', 'projectleider']), fouten = [];
  const meld = async (naam, n) => (await roep('/api/auth/register', { name: naam, email: 'wos' + n + '@x.nl', phone: '061234564' + n,
    password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
  const klant = await meld('Post Klant', 1), balie = await meld('Post Balie', 2);
  const van = (await roep('/api/member/rtmail/adres', {}, klant)).adres, naar = (await roep('/api/member/rtmail/adres', {}, balie)).adres;
  const concept = await roep('/api/member/rtmail/concept/bewaar', { naar, onderwerp: 'Terminal kapot', tekst: 'Hij doet niets.' }, klant);
  const bericht = (await roep('/api/member/rtmail/concept/verstuur', { id: concept.concept.id }, klant)).bericht;
  await api('/klant/zet', { ...ik, naam: 'Hotel X', contacten: [{ naam: 'R', email: van }] });
  const page = await scherm({ rtg_werk_sessie: JSON.stringify(ik), rtg_member_token: balie }, fouten);
  await page.goto(srv.base + '/apps/rtmail.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#rtmFocus').getByText('Terminal kapot').first().waitFor();
  await page.evaluate(() => document.querySelector('.rtm-nav [data-rtm-open="werk"]').click());
  const vak = page.locator('#rtmWos');
  await vak.getByText('Klant: Hotel X', { exact: false }).waitFor();
  assert.equal(await page.locator('#rtmWosTaak').isVisible(), false, 'eerst koppelen: anders weet de server niet van wie de post is');
  await vak.getByRole('button', { name: 'Mijn RTG-account koppelen' }).click();
  await vak.getByRole('button', { name: 'Verkoopkans maken van bericht' }).waitFor();
  assert.ok((await page.locator('#rtmWosContext').boundingBox()).width > 250, 'leesbaar op de telefoon en geen smalle strook');
  await vak.getByRole('button', { name: 'Taak maken van bericht' }).click();
  await vak.getByText('Er is een taak gemaakt in uw werkruimte.', { exact: false }).waitFor();
  await vak.getByText('Hier is al werk van gemaakt: taak.').waitFor();
  const taken = (await api('/taken', ik)).taken;
  assert.deepEqual(taken.map(x => x.titel), ['Terminal kapot']);
  assert.equal((await api('/post/herkomst', { ...ik, berichtId: bericht.id }, balie)).werk.length, 1);
  assert.deepEqual(fouten, []);
});
