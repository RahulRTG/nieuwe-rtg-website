/* DE WIDGETS DIE U NODIG HEEFT KOMEN VANZELF (EDGE.md par. 16.6). Met een echt lid en
   echte gegevens: rechts op een breed scherm, veegbaar en daarna als greep op de telefoon. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);

async function huis(breedte, hoogte, doe) {
  const srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1', DEMO_SUPPLIER: 'KIKUNOI' } });
  const browser = await pw.chromium.launch(browserOpties(pw));
  try {
    const post = (pad, body, token) => fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token && { Authorization: 'Bearer ' + token }), body: JSON.stringify(body) }).then(r => r.json());
    const mail = 'nn-' + Date.now() + '@voorbeeld.test';
    const { token } = await post('/api/auth/register', { name: 'Nu Nodig', email: mail, password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
    const ctx = await browser.newContext({ viewport: { width: breedte, height: hoogte }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'nl-NL' });
    await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, token);
    const page = await ctx.newPage(), fouten = letOpFouten(page, []); page.setDefaultTimeout(20000);
    await page.goto(srv.base + '/apps/muziek.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body.dataset.rtgDesktopState === 'ready' && window.RTGRahulBrengen && window.RTGMetgezel && window.RTGMetgezel.rahul && window.RTGRahulTabHelpers && window.RTGRahulSession && window.RTGRahulApproval && window.RTGLiveTwin);
    const vraag = q => page.evaluate(x => window.RTGMetgezel.rahul(x), q);
    const widgets = () => page.locator('.ds-nodig:visible [data-widget]').evaluateAll(l => l.map(e => e.dataset.widget));
    await doe({ post, token, mail, page, vraag, widgets, vak: page.locator('.ds-nodig') });
    assert.deepEqual(fouten, []);
  } finally { await browser.close(); stop(srv.child); }
}
const plek = vak => vak.evaluate(e => { const r = e.getBoundingClientRect(); return { links: r.left, rechts: innerWidth - r.right, onder: innerHeight - r.bottom, breed: r.width }; });

test('breed: de widget komt rechts, wisselt mee met de vraag en gaat weg als hij niet nodig is', { skip }, () => huis(1440, 900, async ({ page, vraag, widgets, vak }) => {
  assert.deepEqual(await widgets(), [], 'zonder vraag staat er niets');
  await vraag('Welke afspraken heb ik deze week?');
  await vak.locator('[data-widget="agenda"] [data-state="ready"], [data-widget="agenda"] .wd-widget-content[data-state="ready"]').first().waitFor();
  assert.deepEqual(await widgets(), ['agenda']);
  assert.ok((await plek(vak)).links > 900, 'in de rechterkolom van Rahul');
  await vraag('En hoe staat mijn saldo?');
  await vak.locator('[data-widget="geld"]').waitFor(); assert.deepEqual(await widgets(), ['geld'], 'de vervolgvraag wisselt de widget');
  await page.locator('.rtg-command-close').click();
  const p = await plek(vak); assert.ok(p.rechts < 40 && p.breed < 400, 'Rahul dicht: de widget blijft rechts in beeld');
  await vak.getByRole('button', { name: 'Leg weg' }).click(); assert.deepEqual(await widgets(), []);
  await vraag('Vertel eens een mop'); assert.deepEqual(await widgets(), [], 'niets nodig, niets getoond');
}));

test('telefoon: kaarten onder het antwoord, daarna een greep boven de Edge die open en dicht gaat', { skip }, () => huis(390, 844, async ({ page, vraag, widgets, vak }) => {
  await vraag('Welke afspraken en taken heb ik?');
  await vak.locator('[data-widget="notities"] .wd-widget-content[data-state="ready"]').waitFor();
  assert.deepEqual((await widgets()).sort(), ['agenda', 'notities']);
  const rij = vak.locator('.ds-nodig__rij');
  assert.ok(await rij.evaluate(e => e.scrollWidth > e.clientWidth), 'de kaarten zijn te vegen');
  await page.locator('.rtg-command-close').click();
  const greep = vak.locator('.ds-nodig__greep'); await greep.waitFor();
  assert.equal(await rij.isVisible(), false, 'dicht: alleen de greep, het scherm blijft vrij');
  const p = await plek(vak); assert.ok(p.onder > 60 && p.onder < 200, 'vlak boven de Edge: ' + p.onder);
  await greep.click(); assert.equal(await rij.isVisible(), true); assert.equal(await greep.getAttribute('aria-expanded'), 'true');
  const vak2 = await greep.boundingBox();
  await page.mouse.move(vak2.x + 40, vak2.y + 10); await page.mouse.down(); await page.mouse.move(vak2.x + 40, vak2.y + 70); await page.mouse.up();
  await rij.waitFor({ state: 'hidden' });
  /* Bedienen vanuit de kaart: naar de app zelf, waar u verder werkt. */
  await greep.click(); await vak.locator('[data-widget="agenda"]').getByRole('button', { name: 'Open uw agenda' }).click();
  await page.locator('.wd-focus iframe').first().waitFor();
}));

test('een ondernemer vraagt hoe zijn zaak ervoor staat en ziet zijn echte cijfers, en een ander niets', { skip }, () => huis(1440, 900, async ({ post, token, mail, page, vraag, widgets, vak }) => {
  const kaart = vak.locator('[data-widget="onderneming"]');
  await vraag('Hoe staat mijn bedrijf ervoor?');
  await kaart.getByText('Er staat nog geen onderneming op uw naam.').waitFor();
  const zaak = (await post('/api/supplier/login', { username: 'rahul', password: 'Imran' })).token;
  const uit = await post('/api/supplier/staff/invite', { name: 'Nu Nodig', role: 'manager', func: 'Directie' }, zaak);
  assert.equal((await post('/api/supplier/staff/join', { bedrijf: uit.bedrijf, kassacode: uit.invite.kassacode, login: mail, password: 'geheim12345' })).code, 'KIKUNOI');
  const o = (await post('/api/onderneming/nieuw', { naam: 'Mijn restaurant' }, token)).onderneming;
  assert.ok((await post('/api/onderneming/koppel', { id: o.id, code: 'KIKUNOI' }, token)).ok);
  const beeld = await post('/api/onderneming/dagbeeld', { id: o.id }, token), omzet = beeld.cijfers.find(c => c.id === 'omzet');
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: 'onderneming' } })));
  await kaart.getByText('Omzet deze maand').waitFor();
  assert.ok((await kaart.textContent()).replace(/\D/g, '').includes(String(omzet.waarde)), 'het getal van de server, niet van het scherm');
  await kaart.getByText('Voor vandaag is geen rooster vastgesteld.').waitFor();
  /* Rahul zegt hetzelfde bedrag, uit hetzelfde beeld. */
  const zegt = (await post('/api/fluister', { q: 'Hoe staat mijn bedrijf ervoor?' }, token)).antwoord;
  assert.ok(zegt.replace(/\D/g, '').includes(String(omzet.waarde)), zegt);
  /* Een kassabon telt mee, een keer. */
  assert.ok((await post('/api/supplier/pos/sale', { total: 41, desc: 'Proef', method: 'contant' }, zaak)).ok);
  assert.equal((await post('/api/onderneming/dagbeeld', { id: o.id }, token)).cijfers.find(c => c.id === 'omzet').waarde, omzet.waarde + 41);
  assert.ok((await post('/api/onderneming/personeelsbudget', { id: o.id, bedrag: 25000 }, token)).ok);
  const pb = async () => (await post('/api/onderneming/dagbeeld', { id: o.id }, token)).personeelsbudget, eerst = await pb();
  assert.equal(eerst.budget, 25000);
  /* Een gewerkte dienst van acht uur erbij: het budget beweegt mee, met hetzelfde bedrag als de boekhouding van de zaak.
     Een eindtijd in de toekomst telt niet als gewerkt; het budget telt per maand, dus op de eerste begint de dienst om middernacht. */
  const wie = (await post('/api/supplier/roster', { code: 'KIKUNOI' })).staff[0].id, nu = Date.now() - 1000, tijd = require('../server/kern/tijdzone');
  const maand = tijd.middernacht(tijd.datumIn(new Date(nu)).slice(0, 8) + '01').getTime(), begin = Math.max(maand, nu - 8 * 3600000), uren = (nu - begin) / 3600000;
  assert.ok((await post('/api/staff/klok/correctie', { staffId: wie, in: new Date(begin).toISOString(), uit: new Date(nu).toISOString() }, zaak)).ok);
  const daarna = await pb();
  assert.ok(daarna.gemeten && daarna.gebruikt > (eerst.gebruikt || 0) && daarna.uren >= uren - 0.1, JSON.stringify(daarna));
  assert.match((await post('/api/fluister', { q: 'Hoeveel van mijn personeelsbudget is op?' }, token)).antwoord, /Van uw personeelsbudget van € 25\.000 is € [\d.,]+ gebruikt/);
  /* De eigenaar stelt een rooster vast: daarna, en niet eerder, staat er een bezetting. */
  for (const [pad, body] of [['voorstel', {}], ['beslis', { actie: 'akkoord' }]]) assert.ok((await post('/api/supplier/rooster/' + pad, body, zaak)).ok);
  const ploeg = (await post('/api/onderneming/dagbeeld', { id: o.id }, token)).ploeg;
  await vraag('Hoe is de bezetting van mijn personeel?');
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: 'onderneming' } })));
  await kaart.getByText(ploeg.ingepland + ' van ' + ploeg.team + ' ingepland vandaag').waitFor();
  /* Verlopen facturen: de vorm van de server, met een te laat, een groei en een tekort erin. */
  await page.route('**/api/onderneming/dagbeeld', r => r.fulfill({ json: Object.assign({}, beeld, { cijfers: [Object.assign({}, omzet, { vorige: { waarde: 1000, tot: '2026-11-29', procent: 8.4 } })],
    personeelsbudget: { gemeten: true, budget: 25000, gebruikt: 21480, procent: 85.9 }, voorraad: { laag: 1, delen: [{ laag: 1, laagRijen: [{ naam: 'Zalm' }] }] }, debiteuren: { aantal: 4, bedrag: 4190.5, vervallenAantal: 1, posten: [{ nummer: '2026-081', totaal: 1250, dagenOver: 12 }, { nummer: '2026-099', totaal: 900, dagenOver: -3 }] } }) }));
  await page.locator('.rtg-command-close').click();
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: 'onderneming' } })));
  await kaart.getByText('2026-081 · 12 dagen te laat').waitFor();
  await kaart.getByText(/\+8,4% t\.o\.v\. .*1\.000 t\/m 29 november/).waitFor(); await kaart.getByText('1 onder het bestelpunt').waitFor(); await kaart.getByText('Zalm').waitFor(); await kaart.getByText(/Personeelskosten, 85,9% van/).waitFor();
  assert.equal(await kaart.getByText('2026-099').count(), 0, 'wat nog loopt is niet te laat');
  assert.match(await kaart.textContent(), /4 facturen, waarvan 1 te laat/);
  assert.deepEqual(await widgets(), ['onderneming']);
  /* Het budget stelt de ondernemer zelf in, op het scherm Onderneming. */
  await page.unroute('**/api/onderneming/dagbeeld');
  await page.goto(page.url().replace(/\/apps\/.*/, '/apps/onderneming.html'), { waitUntil: 'domcontentloaded' });
  await page.locator('#budgetIn').waitFor();
  assert.equal(await page.locator('#budgetIn').inputValue(), '25000');
  await page.locator('#budgetIn').fill('30000'); await page.locator('#budgetKnop').click();
  await page.waitForFunction(() => document.querySelector('#budgetIn').defaultValue === '30000');
  if (process.env.PROEFBEELD) await page.locator('#budgetVak').screenshot({ path: process.env.PROEFBEELD });
}));
