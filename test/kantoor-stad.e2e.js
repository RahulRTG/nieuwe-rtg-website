/* STAD BEHEREN IN EEN ECHTE BROWSER: elke handeling uit de lijst wordt hier gebruikt.

   Het scherm is een lijst (public/apps/kantoor-stad/handelingen.js). Een lijst kan
   stil verkeerd zijn: een route die niet bestaat, een veld dat de server anders noemt,
   een keuze die hij niet kent. Daarom vult deze toets elk formulier in met wat het zelf
   aanbiedt en drukt op de knop, en telt alleen wat de server vastlegde.
   Draai los: node --test test/kantoor-stad.e2e.js */
'use strict';
process.env.RTG_MAGNAAT_TEST = '1';   // de voorbeeldstad
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten, kantoorAlsPersoon, kantoorKoppelBody } = require('./helper');
const { alleenDs, geenOverloop, beeld, edgeActies } = require('./lib/ds-toets');
const pw = laadPlaywright(), skip = geenBrowser(pw), PAD = '/apps/kantoor-stad.html';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kantoorstad-'));
let srv, browser, page, mens, collega;
const fouten = [];
const api = (pad, body, token) => fetch(srv.base + '/api/' + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));

async function plek(token, hash) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'nl-NL' });
  await ctx.addInitScript(t => { localStorage.setItem('rtg_office_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, token);
  const p = await ctx.newPage(); letOpFouten(p, fouten); p.setDefaultTimeout(20000);
  await p.goto(srv.base + PAD + (hash || ''), { waitUntil: 'domcontentloaded' });
  return p;
}
const deelVan = (p, route) => p.locator('[data-groep]:has(#doe-' + route.replace(/\//g, '-') + ')');
async function open(p, route) {
  const deel = deelVan(p, route);
  await deel.evaluate(e => { for (let x = e; x; x = x.parentElement) if (x.tagName === 'DETAILS') x.open = true; });
  await p.waitForFunction(e => ![...e.querySelectorAll('select')].some(s => s.options[0] && s.options[0].textContent === 'Laden…')
    && ![...e.querySelectorAll('[data-meer]')].some(m => !m.childElementCount), await deel.elementHandle());
  return deel;
}
/* Vult wat verplicht is met wat het formulier zelf aanbiedt; `eigen` gaat voor. */
async function doe(p, route, eigen) {
  const deel = await open(p, route);
  const kan = await deel.locator('form').evaluate((f, wens) => {
    const gezien = new Set();
    for (const e of f.elements) {
      if (!e.name || (gezien.has(e.name) && e.type === 'checkbox')) continue;
      gezien.add(e.name);
      const w = wens[e.name];
      if (e.tagName === 'SELECT') {
        const o = [...e.options].filter(x => x.value && !x.disabled);
        const kies = w != null ? o.find(x => x.value === String(w) || x.textContent.includes(String(w))) : e.required ? o[0] : null;
        if (!kies && (e.required || w != null)) return e.name + ': niets te kiezen';
        if (kies) e.value = kies.value;
      } else if (e.type === 'checkbox') {
        if (w === false) continue;
        const vak = typeof w === 'string' ? [...f.querySelectorAll('[name="' + e.name + '"]')].find(x => x.parentElement.textContent.includes(w)) : e;
        if (!vak) return e.name + ': ' + w + ' staat er niet bij';
        vak.checked = true;
      } else if (w != null || e.required) e.value = w != null ? String(w) : e.type === 'number' ? '3' : 'Proef ' + e.name;
    }
    return '';
  }, eigen || {});
  if (kan) return { fout: kan };
  const wacht = p.waitForResponse(r => r.url().endsWith('/api/office/weefsel/' + route));
  await deel.locator('[type=submit]').click();
  const r = await wacht, body = await r.json();
  await p.waitForFunction(e => !e.querySelector('[type=submit]').disabled, await deel.elementHandle());
  return { status: r.status(), body, tekst: await deel.locator('[data-antwoord]').innerText() };
}

test.before(async () => {
  if (skip) return;
  srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DATA_DIR: TMP, OFFICE_CODE: 'KS-1' } });
  srv.base = srv.base.replace('127.0.0.1', 'localhost');
  mens = await kantoorAlsPersoon(srv.base);
  const reg = await api('auth/register', { name: 'Tweede Mens', email: 'tweede@voorbeeld.nl', phone: '0612345678', password: 'geheim12345', geboortedatum: '1985-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.equal((await api('account/koppel', await kantoorKoppelBody(srv.base, reg.body.token), reg.body.token)).status, 200);
  collega = (await api('account/start', { rol: 'kantoor' }, reg.body.token)).body.token;
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => { if (browser) await browser.close(); stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('de gedeelde code ziet de weg naar inloggen, en niets van de stad', { skip }, async () => {
  const p = await plek((await api('office/login', { code: 'KS-1' })).body.token);
  await p.locator('#poort').waitFor();
  assert.equal(await p.locator('#werk').isVisible(), false);
  assert.match(await p.locator('#poortTekst').textContent(), /eigen RTG-account/);
  await p.context().close();
});

test('het scherm staat op het Design System en is aan de Edge verklaard', { skip }, async () => {
  page = await plek(mens);
  await page.locator('#beeld', { hasText: 'Open werkorders' }).waitFor();
  await page.waitForSelector('.ds-edge__balk', { state: 'attached' });
  await open(page, 'werk/maak');
  await alleenDs(page);
  for (const breed of [390, 820, 1440]) {
    await page.setViewportSize({ width: breed, height: 900 });
    await geenOverloop(page); await beeld(page, 'kantoor-stad-' + breed);
    assert.deepEqual(await page.locator('#werk :is(button,summary,.ds-invoer,.ds-vink)').evaluateAll(x => x.filter(e => e.getClientRects().length)
      .map(e => [e.textContent.trim().slice(0, 30), e.getBoundingClientRect().height]).filter(r => r[1] < 44)), [], 'elk doel is 44 hoog');
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await deelVan(page, 'werk/maak').scrollIntoViewIfNeeded();
  assert.match(await edgeActies(page), /Werkorder maken/);
});

/* In de volgorde waarin het werk gebeurt: wat later iets nodig heeft, staat later. */
const SCHRIJFT = [
  ['object/maak', { soort: 'pand', objectNaam: 'Proefpand' }], ['object/zet', { status: 'storing', conditie: '4' }],
  ['relatie/maak', { van: 'Proefpand', naar: 'Lantaarn', soort: 'hoort-bij' }], ['relatie/weg', { id: 'Proefpand' }],
  ['gebied/maak', { gebiedNaam: 'Proefstraat', niveau: 'straatsegment' }],
  ['waarneming', { tekst: 'De lamp op de hoek knippert' }], ['zaak/zet', { status: 'in-behandeling', ploeg: 'Ploeg Noord' }],
  ['werk/maak', { omschrijving: 'Proefklus A' }], ['werk/maak', { omschrijving: 'Proefklus B' }],
  ['werk/zet', { id: 'Proefklus A', uitvoerder: 'Ploeg Noord' }],
  ['contract/maak', { partij: 'Proefpartij', soorten: 'Lantaarnpaal', eind: '2031-01-01' }], ['contract/zet', { id: 'Proefpartij', actief: 'nee' }],
  ['klimaat/kenmerk', { lijst: 'Ligt laag' }], ['energie/opdracht', { reden: 'Proef' }], ['energie/intrek'], ['reeks/veeg', { akkoord: true }],
  ['doel/maak', { doelNaam: 'Proefdoel' }], ['project/maak', { doelId: 'Proefdoel', projectNaam: 'Proefproject', budget: 500 }],
  ['project/koppel', { projectId: 'Proefproject', werkorderId: 'Proefklus A' }],
  ['voorstel', { titel: 'Proefvoorstel' }], ['advies', { besluitId: 'Proefvoorstel', standpunt: 'voor' }],
  ['stem', { besluitId: 'Proefvoorstel', fractie: null, zetels: 5, voor: 'ja' }], ['besluit/sluit', { besluitId: 'Proefvoorstel' }],
  ['raadpleging/maak', { vraag: 'Wilt u hier een bank?', opties: 'Ja\nNee' }], ['raadpleging/sluit', { id: 'Wilt u hier een bank?' }],
  ['pand/zet', { objectId: 'Proefpand', leeg: 'ja', huur: 900 }],
  ['voorziening/maak', { voorzieningNaam: 'Proefhuis', plekken: 12 }], ['voorziening/zet', { id: 'Proefhuis', open: 'nee' }], ['telling'],
  ['terugval/zet', { soort: 'lantaarn', terugval: 'Blijft branden' }], ['oefening', { soort: 'lantaarn', gelukt: 'ja' }],
  ['werk/klaar', { id: 'Proefklus A', kosten: 40, uren: 1 }], ['project/sluit', { projectId: 'Proefproject' }]
];
test('elke wijziging uit de lijst komt aan bij de server', { skip }, async () => {
  const mis = [];
  const raad = (await api('office/weefsel/organen', {}, mens)).body.organen.find(o => o.soort === 'raad');
  for (const [route, eigen] of SCHRIJFT) {
    if (route === 'voorstel') eigen.orgaan = raad.id;
    if (route === 'stem') eigen.fractie = raad.fracties[0] ? raad.fracties[0].naam : 'Proeffractie';
    const r = await doe(page, route, eigen);
    if (r.status !== 200 || !/^Vastgelegd|tweede persoon/.test(r.tekst)) mis.push(route + ' ' + (r.fout || r.status + ' ' + r.tekst.slice(0, 160)));
  }
  assert.deepEqual(mis, []);
  const beeld = (await api('office/weefsel/objecten', { soort: 'pand' }, mens)).body.objecten.find(o => o.naam === 'Proefpand');
  assert.ok(beeld, 'het pand staat in het register');
  const contract = (await api('office/weefsel/contracten', {}, mens)).body.contracten.find(c => c.partij === 'Proefpartij');
  assert.equal(contract.actief, false, '"nee" komt aan als nee');
  assert.deepEqual(contract.soorten, ['lantaarn']);
});

test('elke vraag uit de lijst geeft een leesbaar antwoord', { skip }, async () => {
  const mis = [], eigen = { simuleer: { soort: 'klimaat', scenario: 'hittegolf' }, plaats: { lat: null, lng: null } };
  const g = (await api('office/weefsel/gebieden', {}, mens)).body.gebieden[0].centrum;
  eigen.plaats = { lat: g.lat, lng: g.lng };
  const routes = await page.evaluate(() => Object.values(window.RTGKantoorHandelingen).flat().map(h => [h[1], !!h[3]]));
  for (const [route] of routes.filter(r => r[1])) {
    const r = await doe(page, route, eigen[route]);
    if (r.status !== 200 || !r.tekst.trim()) mis.push(route + ' ' + (r.fout || r.status + ' ' + r.tekst.slice(0, 160)));
    else if (/\[object|undefined|NaN|\bnull\b|user-\d/.test(r.tekst)) mis.push(route + ' onleesbaar: ' + r.tekst.match(/.{0,60}(\[object|undefined|NaN|\bnull\b|user-\d).{0,40}/)[0]);
    if (process.env.RTG_TOON) console.log('### ' + route + '\n' + (r.tekst || '').slice(0, 700));
  }
  assert.deepEqual(mis, []);
  const gedaan = new Set(SCHRIJFT.map(x => x[0]).concat('onderhoud/gun'));
  assert.deepEqual(routes.filter(r => !r[1] && !gedaan.has(r[0])).map(r => r[0]), [], 'elke wijziging is hier ook echt gebruikt');
});

test('kritiek onderhoud wacht op een collega, en die bevestigt op hetzelfde scherm', { skip }, async () => {
  const gemaal = (await api('office/weefsel/objecten', { soort: 'gemaal' }, mens)).body.objecten[0];
  await api('office/weefsel/object/zet', { id: gemaal.id, status: 'storing', conditie: 6 }, mens);
  const r = await doe(page, 'onderhoud/gun', { objectIds: 'vraagt een tweede persoon' });
  assert.equal(r.status, 200, r.fout || JSON.stringify(r.body));
  assert.ok(r.body.needsAuth); assert.match(r.tekst, /tweede persoon/i);
  const teken = p => p.locator('#handLijst [data-teken]').first();
  await teken(page).click();
  await page.locator('#handUit', { hasText: /ander|zelf|collega/i }).waitFor();   // de aanvrager kan zichzelf niet bevestigen
  const p2 = await plek(collega);
  await teken(p2).click();
  await p2.locator('#handUit', { hasText: 'Bevestigd en uitgevoerd' }).waitFor();
  await p2.locator('#handtekeningen').waitFor({ state: 'hidden' });
  await p2.context().close();
});

test('Rahul en de Edge openen precies het juiste formulier, en drukken niets in', { skip }, async () => {
  const p = await plek(mens, '#doe-werk-klaar');
  await p.locator('#doe-werk-klaar').waitFor();
  assert.equal(await deelVan(p, 'werk/klaar').locator('[data-antwoord]').innerText(), '');
  await p.context().close();
});

test('geen fouten in de browser', { skip }, () => assert.deepEqual(fouten.filter(f => !/40[0-9]/.test(f)), []));
