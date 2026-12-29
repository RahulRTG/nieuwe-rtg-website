/* RTG Airport op het RTG Design System: het bewijs uit TRAVELOS-MIGRATIE.md
   par. 3, in een echte browser tegen een echte server (stroom E, de
   werklaag uit par. 1b).

   Wat deze toets eist, en waarom elk punt:
     1. geen stijlblad buiten /ds/ en /fonts/, ook niet in de stijlbundel; de
        ds-poort van de basis klopt; de Edge staat, en de operatienavigatie
        van Travel OS (vroeger .tos-opsnav) staat als chips met deze plek
        als huidige;
     2. de kernhandeling slaagt tegen de echte luchthavenkern: een medewerker
        kiest zichzelf uit het rooster, tikt zijn pincode, ziet de cockpit,
        zet een vlucht op het bord en zet hem een stap verder; de server
        heeft beide;
     3. zonder werkinlog blijft de operatie dicht (alleen de inlog), en
        "Wissel" brengt een ingelogde dienst terug naar de inlog;
     4. ingebed (?embed=1) draagt de ouder de navigatie: geen kop, geen Edge,
        geen operatienavigatie;
     5. op 390, 820 en 1440 px loopt niets horizontaal over, en in het
        Arabisch staat dir="rtl" zonder overloop. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten, volgVerzoeken, wachtOpRust, wachtOpWaarde } = require('./helper');
const { alleenDs, edgeLabels, edgeActies, geenOverloop, beeld, houdVast } = require('./lib/ds-toets');

const pw = laadPlaywright(), skip = geenBrowser(pw);
let srv, browser, baas, baasId;

async function post(url, data, auth) {
  const r = await fetch(srv.base + url, { method: 'POST', headers: { 'Content-Type': 'application/json',
    ...(auth ? { Authorization: 'Bearer ' + auth } : {}) }, body: JSON.stringify(data || {}) });
  const body = await r.json(); assert.equal(r.status, 200, url + ': ' + JSON.stringify(body)); return body;
}
async function open(breedte, hoogte, { taal = 'nl', token = baas, zoek = '' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: breedte, height: hoogte }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript(([t, l]) => {
    if (sessionStorage.getItem('rtg_toets_opslag')) return;
    sessionStorage.setItem('rtg_toets_opslag', '1');
    localStorage.setItem('rtg_lang', l); localStorage.setItem('rtg_cookieinfo_v1', '1');
    if (t) localStorage.setItem('rtg_werk_lucht', t); else localStorage.removeItem('rtg_werk_lucht');
  }, [token, taal]);
  const page = await ctx.newPage();
  const fouten = letOpFouten(page, []);
  await volgVerzoeken(page);
  await page.goto(srv.base + '/apps/luchthaven.html' + zoek, { waitUntil: 'domcontentloaded' });
  if (!zoek) await page.waitForSelector('.ds-edge__balk [data-ds-edge="rahul"]', { state: 'attached' });
  return { ctx, page, fouten };
}
const cockpit = page => page.waitForFunction(() => /Vluchten vandaag/.test(document.querySelector('#app').textContent));

test.before(async () => {
  if (skip) return;
  srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
  browser = await pw.chromium.launch(browserOpties(pw));
  const roster = await post('/api/supplier/roster', { code: 'LUCHT' });
  baasId = roster.staff.find(x => x.role === 'manager').id;
  baas = (await post('/api/supplier/login', { code: 'LUCHT', staffId: baasId, pin: '1234' })).token;
});
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv.child); });

test('alleen het Design System: geen erfenisblad, de ds-poort klopt, de Edge en de operatienavigatie staan', { skip }, async () => {
  const { ctx, page, fouten } = await open(390, 844, { token: null });
  await alleenDs(page);
  assert.deepEqual(await edgeLabels(page), ['Home', 'Werelden', 'Persoonlijk commandocentrum', 'Acties', 'Menu']);
  assert.match(await edgeActies(page), /Inloggen/, 'Acties toont de inlog van dit scherm');
  const ops = await page.locator('[data-ds-opsnav] .ds-chip').evaluateAll(x => x.map(a => [a.textContent, a.getAttribute('aria-current')]));
  assert.deepEqual(ops.map(o => o[0]), ['Reiziger', 'Chauffeur', 'Luchthaven', 'Regie']);
  assert.deepEqual(ops.find(o => o[1] === 'page'), ['Luchthaven', 'page']);
  assert.equal(await page.locator('body').getAttribute('data-rtg-context-bron'), 'luchthaven', 'het scherm zegt nog zelf waar je bent');
  assert.deepEqual(fouten, []);
  await ctx.close();
});

test('inloggen met de pincode, de cockpit en een vlucht op het bord lopen over de echte luchthavenkern', { skip }, async () => {
  const { ctx, page, fouten } = await open(390, 844, { token: null });
  assert.equal(await page.locator('#app').isHidden(), true, 'zonder werkinlog is de operatie dicht');
  await page.waitForFunction(id => !!document.querySelector('#wie option[value="' + id + '"]'), baasId);
  await page.selectOption('#wie', String(baasId));
  await page.fill('#pin', '1234');
  await beeld(page, 'luchthaven-390-inlog');
  await page.locator('#loginGo').click();
  await cockpit(page);
  assert.equal(await page.locator('#login').isHidden(), true);
  assert.equal(await page.locator('#wissel').isVisible(), true, 'een ingelogde dienst kan wisselen');
  assert.equal(await page.evaluate(() => localStorage.getItem('rtg_werk_lucht') !== null), true, 'de dienst blijft op dit toestel staan');
  await beeld(page, 'luchthaven-390');

  await page.locator('[data-rol="vluchtleiding"]').click();
  await page.waitForSelector('#nMaak');
  const nr = 'RT' + String(Date.now()).slice(-3);
  await page.fill('#nNr', nr);
  await page.fill('#nBest', 'Formentera');
  await page.locator('#nMaak').click();
  await page.waitForFunction(n => document.querySelector('#vlLijst').textContent.includes(n), nr);
  assert.match(await edgeActies(page), /Op het bord/, 'de handeling van de werkplek staat onder Acties');
  const rij = page.locator('#vlLijst .ds-lijst__rij', { hasText: nr });
  await rij.locator('[data-stap]').click();
  await page.waitForFunction(n => [...document.querySelectorAll('#vlLijst .ds-lijst__rij')]
    .some(r => r.textContent.includes(n) && /inchecken/.test(r.querySelector('.ds-lijst__tijd').textContent)), nr);
  const bord = await post('/api/lucht/bord', {}, baas);
  const v = bord.vluchten.find(x => x.nummer === nr);
  assert.ok(v, 'de vlucht staat op het bord van de server');
  assert.equal(v.status, 'inchecken', 'en de stap is op de server gezet');
  await beeld(page, 'luchthaven-390-bord');

  await page.locator('#terug').click();
  await cockpit(page);
  await page.locator('#wissel').click();
  await page.waitForFunction(() => !document.querySelector('#login').hidden && document.querySelector('#app').hidden);
  assert.equal(await page.evaluate(() => localStorage.getItem('rtg_werk_lucht')), null, 'wisselen meldt de dienst af');
  assert.deepEqual(fouten, []);
  await ctx.close();
});

/* De verkoop: wie een prijs aanpast, mag de rest niet kwijtraken. En een vlucht
   heeft een dag: zonder dag annuleert iemand de verkeerde. */
test('de verkoop begint met wat er staat, het bord noemt de dag, en stoppen is stoppen', { skip }, async () => {
  const over = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), nr = 'VK' + String(Date.now()).slice(-3);
  const maak = async (n, tijd) => (await post('/api/lucht/vlucht/maak', { nummer: nr, bestemming: 'Bergen', datum: over(n), tijd }, baas)).vlucht.id, een = await maak(3, '09:00'), twee = await maak(4, '09:00');
  const opzet = { airline: 'Duinlijn', samen: 'Zeelijn', minOverstap: 60, terugDeel: 50, valuta: { code: 'NOK', bedrag: '990.00' }, aankomst: { label: 'Bergen Flesland', minuten: 100, lat: 60.29, lng: 5.22, zone: 'Europe/Oslo' } };
  await post('/api/lucht/verkoop/zet', Object.assign({ id: een, stoelen: 42, prijs: 8000 }, opzet), baas);
  const staat = async id => (await post('/api/lucht/orders', {}, baas)).verkoop.find(v => v.id === id);
  const { ctx, page, fouten } = await open(390, 844); await cockpit(page);
  await page.locator('[data-rol="verkoop"]').click(); await page.waitForSelector('#vkZet');
  await page.waitForFunction(id => !!document.querySelector('#vkVlucht option[value="' + id + '"]') && document.querySelector('#vkLijst .ds-lijst__rij'), een);
  const veld = n => page.locator('#vk' + n).inputValue();
  await page.locator('#vkVlucht').selectOption(een); assert.deepEqual([await veld('Stoelen'), await veld('Prijs'), await veld('Plek'), await veld('Duur'), await veld('Punt'), await veld('Zone'), await veld('Airline'), await veld('Samen'), await veld('Min'), await veld('Terug'), await veld('Munt'), await veld('Bedrag')],
    ['42', '80,00', 'Bergen Flesland', '100', '60.29, 5.22', 'Europe/Oslo', 'Duinlijn', 'Zeelijn', '60', '50', 'NOK', '990.00']);
  await page.locator('#vkVlucht').selectOption(twee); assert.deepEqual([await veld('Stoelen'), await veld('Prijs'), await veld('Airline'), await veld('Punt')], ['180', '', '', ''], 'een andere vlucht erft niets');
  await page.locator('#vkVlucht').selectOption(een); await page.fill('#vkPrijs', '85,50'); await page.locator('#vkZet').click();
  await page.waitForFunction(() => /85,50/.test(document.querySelector('#vkLijst').textContent));
  const na = await staat(een); assert.deepEqual([na.prijs, na.stoelen, na.opzet], [8550, 42, Object.assign({ vertrek: null }, opzet)], 'alleen de prijs is anders');
  await beeld(page, 'luchthaven-390-verkoop'); await geenOverloop(page);
  /* het bord: twee keer hetzelfde nummer, elk met zijn dag; en vanaf een dag begint het later */
  await page.locator('#terug').click(); await cockpit(page); await page.locator('[data-rol="vluchtleiding"]').click();
  const rijen = page.locator('#vlLijst .ds-lijst__rij').filter({ hasText: nr }); await rijen.nth(1).waitFor(); assert.equal(await rijen.count(), 2);
  await page.locator('#vlVanaf').fill(over(4)); await page.locator('#vlVanaf').dispatchEvent('change'); await page.waitForFunction(n => [...document.querySelectorAll('#vlLijst .ds-lijst__rij')].filter(r => r.textContent.includes(n)).length === 1, nr);
  /* een vertraging zonder minuten of met een gestopte reden doet niets, en annuleren noemt vlucht, dag en tijd */
  const vragen = []; let antwoord = [null]; page.on('dialog', d => { vragen.push(d.message()); const a = antwoord.shift(); return a == null ? d.dismiss() : d.accept(a); });
  antwoord = ['30', null]; await rijen.locator('[data-ver]').click(); antwoord.push(null); await rijen.locator('[data-ann]').click(); await wachtOpRust(page, '#vlLijst', { rondes: 2 });
  const bord = (await post('/api/lucht/bord', { vanaf: over(4) }, baas)).vluchten.find(v => v.id === twee); assert.deepEqual([bord.status, bord.vertraging], ['gepland', null], 'gestopt is gestopt');
  assert.match(vragen.at(-1), new RegExp(nr + '.*' + Number(over(4).slice(8)) + '.*09:00'), 'de vraag noemt vlucht, dag en tijd: ' + vragen.at(-1));
  assert.deepEqual(fouten, []); await ctx.close();
});

test('valt de gekozen aansluiting weg, dan toont het formulier de vlucht die er staat; een andere laat uw invoer met rust', { skip }, async () => {
  const dag = new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10), nr = 'W' + String(Date.now()).slice(-3);
  const vlucht = (await post('/api/lucht/vlucht/maak', { nummer: nr + 'A', bestemming: 'Wenen', datum: dag, tijd: '09:00' }, baas)).vlucht.id;
  await post('/api/lucht/verkoop/zet', { id: vlucht, stoelen: 12, prijs: 32000, airline: 'Duinlijn', terugDeel: 80, aankomst: { label: 'Wenen Schwechat', minuten: 105, lat: 48.11, lng: 16.57 } }, baas);
  const el = {}; for (const x of ['E', 'F']) el[x] = (await post('/api/lucht/elders/maak', { wijze: 'trein', nummer: nr + x, bestemming: 'Graz', datum: dag, tijd: '14:00', stoelen: 200, prijs: 2500, airline: 'Bergspoor', terugDeel: 0, vertrek: { plaats: 'Wenen', label: 'Wien Hbf', lat: 48.18, lng: 16.37 }, aankomst: { label: 'Graz Hbf', lat: 47.07, lng: 15.42, minuten: 160 } }, baas)).vluchtId;
  const { ctx, page, fouten } = await open(390, 844); await cockpit(page); page.on('dialog', d => d.accept());
  await page.locator('[data-rol="verkoop"]').click(); await page.waitForSelector('#vkZet'); await page.locator('#vkVanaf').fill(dag); await page.locator('#vkVanaf').dispatchEvent('change');
  await page.waitForFunction(ids => ids.every(id => document.querySelector('#vkVlucht option[value="' + id + '"]')) && document.querySelector('#vkVlucht').options[0].value === ids[0], [vlucht, el.E, el.F]);
  const veld = async () => { const uit = [await page.locator('#vkVlucht').inputValue()]; for (const n of ['Prijs', 'Stoelen', 'Airline', 'Terug', 'Plek']) uit.push(await page.locator('#vk' + n).inputValue()); return uit; };
  const annuleer = async x => { await page.locator('[data-el-ann="' + el[x] + '"]').click(); await page.waitForFunction(id => !document.querySelector('#vkVlucht option[value="' + id + '"]'), el[x]); };
  await page.locator('#vkVlucht').selectOption(el.E); await page.locator('#vkPrijs').fill('26,00'); await annuleer('F'); assert.deepEqual(await veld(), [el.E, '26,00', '200', 'Bergspoor', '0', 'Graz Hbf'], 'wat u intypte blijft staan');
  await annuleer('E'); const hoort = [vlucht, '320,00', '12', 'Duinlijn', '80', 'Wenen Schwechat']; assert.deepEqual(await veld(), hoort, 'geen prijs en stoelen van de trein bij de vlucht');
  await page.locator('#vkZet').click(); await page.waitForFunction(() => /In de verkoop\./.test(document.body.textContent)); const na = (await post('/api/lucht/orders', {}, baas)).verkoop.find(v => v.id === vlucht); assert.deepEqual([na.prijs, na.stoelen, na.opzet.airline, na.opzet.terugDeel], [32000, 12, 'Duinlijn', 80]);
  assert.deepEqual(fouten, []); await ctx.close();
});

test('wat u intypt blijft staan: bij een andere begindag, en bij de volgende vlucht terwijl de vorige nog wordt opgeslagen', { skip }, async () => {
  const over = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), nr = 'Y' + String(Date.now()).slice(-3), ids = [];
  for (const x of ['A', 'B']) { ids.push((await post('/api/lucht/vlucht/maak', { nummer: nr + x, bestemming: 'Riga', datum: over(12), tijd: x === 'A' ? '09:00' : '15:00' }, baas)).vlucht.id); await post('/api/lucht/verkoop/zet', { id: ids.at(-1), stoelen: 9, prijs: 10000 }, baas); }
  const { ctx, page, fouten } = await open(390, 844), rust = () => wachtOpRust(page, '#app', { rondes: 2 }); await cockpit(page);
  await page.locator('[data-rol="verkoop"]').click(); await page.waitForSelector('#vkZet'); await rust();
  const vul = async (id, prijs, stoelen) => { await page.locator('#vkVlucht').selectOption(id); await page.locator('#vkPrijs').fill(prijs); await page.locator('#vkStoelen').fill(stoelen); }, vorm = async () => [await page.locator('#vkVlucht').inputValue(), await page.locator('#vkPrijs').inputValue(), await page.locator('#vkStoelen').inputValue()];
  await page.locator('#vkVanaf').fill(over(11)); await page.locator('#vkVanaf').dispatchEvent('change'); await rust(); await vul(ids[1], '149,00', '120');
  await page.locator('#vkVanaf').fill(over(12)); await page.locator('#vkVanaf').dispatchEvent('change'); await rust(); assert.deepEqual(await vorm(), [ids[1], '149,00', '120'], 'een andere begindag');
  const zet = await houdVast(page, '/api/lucht/verkoop/zet'); await vul(ids[0], '110,00', '50'); await page.locator('#vkZet').click(); const laat = await zet.volgende(); await vul(ids[1], '149,00', '120'); await laat.continue();
  await page.waitForFunction(() => /In de verkoop\./.test(document.body.textContent)); await rust(); assert.deepEqual(await vorm(), [ids[1], '149,00', '120'], 'de volgende vlucht'); zet.los();
  await page.locator('#vkZet').click(); await page.waitForFunction(() => /149,00/.test(document.querySelector('#vkLijst').textContent)); const staat = (await post('/api/lucht/orders', {}, baas)).verkoop;
  assert.deepEqual(ids.map(id => staat.find(v => v.id === id)).map(v => [v.prijs, v.stoelen]), [[11000, 50], [14900, 120]], 'elke vlucht heeft zijn eigen prijs en stoelen');
  /* en bij dezelfde vlucht: een nieuwe prijs die u typt terwijl de vorige wordt opgeslagen */
  const nog = await houdVast(page, '/api/lucht/verkoop/zet'); await page.locator('#vkZet').click(); const traag = await nog.volgende(); await page.locator('#vkPrijs').fill('139,00'); await traag.continue(); await page.waitForFunction(() => /In de verkoop\./.test(document.body.textContent)); await rust();
  assert.deepEqual(await vorm(), [ids[1], '139,00', '120'], 'dezelfde vlucht'); nog.los(); assert.deepEqual(fouten, []); await ctx.close();
});

test('kwam het antwoord op een vertraging niet door, dan telt dezelfde tik een keer; staat er iets nieuws, dan is het een nieuwe', { skip }, async () => {
  const dag = new Date(Date.now() + 17 * 86400000).toISOString().slice(0, 10), nr = 'Q' + String(Date.now()).slice(-3), sleutels = [];
  const vlucht = (await post('/api/lucht/vlucht/maak', { nummer: nr, bestemming: 'Bergen', datum: dag, tijd: '10:00' }, baas)).vlucht.id, erbij = async () => ((await post('/api/lucht/bord', { vanaf: dag }, baas)).vluchten.find(v => v.id === vlucht).vertraging || { minuten: 0 }).minuten;
  const el = (await post('/api/lucht/elders/maak', { wijze: 'trein', nummer: nr + 'T', bestemming: 'Voss', datum: dag, tijd: '14:00', stoelen: 200, prijs: 2500, airline: 'Fjordspoor', terugDeel: 0, vertrek: { plaats: 'Bergen', label: 'Bergen stasjon', lat: 60.39, lng: 5.33 }, aankomst: { label: 'Voss stasjon', lat: 60.63, lng: 6.41, minuten: 75 } }, baas)).vluchtId;
  const { ctx, page, fouten } = await open(390, 844); await cockpit(page); await page.locator('[data-rol="vluchtleiding"]').click(); await page.locator('#vlVanaf').fill(dag); await page.locator('#vlVanaf').dispatchEvent('change');
  const rij = page.locator('#vlLijst .ds-lijst__rij').filter({ hasText: nr }), met = m => page.waitForFunction(([n, w]) => [...document.querySelectorAll('#vlLijst .ds-lijst__rij')].some(r => r.textContent.includes(n) && r.textContent.includes(w)), [nr, m]); await met('10:00');
  page.on('dialog', d => d.accept(/minuten/.test(d.message()) ? '30' : 'mist'));
  let stuk = '', gelezen = 0; await page.route('**/api/lucht/vlucht/vertraag', async r => { sleutels.push(r.request().postDataJSON().idem); if (!stuk) return r.continue(); assert.equal((await r.fetch()).status(), 200); return r.abort(); });
  await page.route('**/api/lucht/bord', r => { gelezen++; return stuk === 'alles' ? r.abort() : r.continue(); });
  /* Doorgegeven en door een collega weer teruggezet: daarna is dezelfde vertraging een nieuwe. */
  await rij.locator('[data-ver]').click(); await met('+30 min'); await post('/api/lucht/vlucht/vertraag', { id: vlucht, minuten: -30, reden: 'mist weg' }, baas); await page.locator('#vlVanaf').dispatchEvent('change');
  await page.waitForFunction(n => ![...document.querySelectorAll('#vlLijst .ds-lijst__rij')].some(r => r.textContent.includes(n) && /\+30/.test(r.textContent)), nr); await wachtOpRust(page, '#vlLijst', { rondes: 2 }); gelezen = 0; stuk = 'alles';
  /* Het antwoord valt weg nadat het vastligt, en ook het bord opnieuw lezen lukt niet. */
  await rij.locator('[data-ver]').click(); await wachtOpWaarde(() => gelezen, { ms: 20000, wat: 'het bord opnieuw lezen' }); await wachtOpRust(page, '#vlLijst', { rondes: 2 }); assert.doesNotMatch(await rij.textContent(), /\+30/, 'het scherm weet van niets');
  stuk = ''; await rij.locator('[data-ver]').click(); await met('+30 min'); assert.equal(await erbij(), 30, 'twee keer getikt, een keer geteld'); assert.ok(sleutels[1]); assert.equal(sleutels[2], sleutels[1]); assert.notEqual(sleutels[1], sleutels[0]);
  /* Nu lukt het lezen wel: de vertraging staat er al, en wie dan nog eens tikt geeft een nieuwe door. */
  stuk = 'antwoord'; await rij.locator('[data-ver]').click(); await met('+60 min'); stuk = ''; await rij.locator('[data-ver]').click(); await met('+90 min'); assert.equal(await erbij(), 90); assert.equal(new Set(sleutels).size, 4, 'vier vertragingen, vier sleutels');
  /* en een aansluiting elders loopt langs dezelfde weg */
  await page.locator('#terug').click(); await cockpit(page); await page.locator('[data-rol="verkoop"]').click(); const trein = page.locator('[data-el-ver="' + el + '"]'); stuk = 'antwoord'; await trein.click();
  await page.waitForFunction(n => [...document.querySelectorAll('#vkLijst .ds-lijst__rij')].some(r => r.textContent.includes(n) && r.textContent.includes('+30 min')), nr + 'T'); assert.equal(new Set(sleutels).size, 5);
  assert.deepEqual(fouten, []); await ctx.close();
});

test('ingebed draagt de ouder de navigatie: geen kop, geen Edge, geen operatienavigatie', { skip }, async () => {
  const { ctx, page, fouten } = await open(1300, 900, { zoek: '?embed=1' });
  await cockpit(page);
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-ds-ingebed'));
  assert.equal(await page.locator('.ds-kop:visible').count(), 0);
  assert.equal(await page.locator('.ds-edge').count(), 0);
  assert.equal(await page.locator('[data-ds-opsnav]').isHidden(), true);
  assert.deepEqual(fouten, []);
  await ctx.close();
});

for (const [naam, b, h, taal] of [['820', 820, 1180, 'nl'], ['1440', 1440, 900, 'nl'], ['390-ar', 390, 844, 'ar']]) {
  test('geen horizontale overloop op ' + naam, { skip }, async () => {
    const { ctx, page, fouten } = await open(b, h, { taal });
    if (taal === 'ar') await page.waitForFunction(() => document.documentElement.dir === 'rtl');
    await cockpit(page);
    await geenOverloop(page);
    for (const rol of ['vluchtleiding', 'vip']) {
      await page.locator('[data-rol="' + rol + '"]').click();
      await page.waitForSelector('#terug');
      await page.waitForFunction(() => document.querySelector('.ds-lijst .ds-lijst__rij, .ds-lijst .ds-meta'));
      await geenOverloop(page);
      await page.locator('#terug').click();
      await cockpit(page);
    }
    await beeld(page, 'luchthaven-' + naam);
    assert.deepEqual(fouten, []);
    await ctx.close();
  });
}
