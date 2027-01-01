/* Eén bouwdoek voor drie schermen (public/shared/bouwdoek*.js): de website-maker van een lid,
   de website-studio van het kantoor en de homepage van de redactie. De drie kopieën die er
   stonden liepen stil uiteen; hier wordt elk scherm bediend, bewaard en bij de server
   nagekeken. Draai los: node --test test/bouwdoek.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopHard, laadPlaywright, browserOpties, geenBrowser, letOpFouten, wachtOpSchil } = require('./helper');
const { haalSessies } = require('../scripts/lib/proefsessies');
const pw = laadPlaywright(), skip = geenBrowser(pw);
let srv, browser, data, sessies;
const roep = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (tok || '') }, body: JSON.stringify(body || {}) }).then(r => r.json());

test.before(async () => {
  if (skip) return;
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bouwdoek-'));
  srv = await startServer({ env: { RTG_DATA_DIR: data, SMTP_URL: '', PG_URL: '', DATABASE_URL: '' } });
  const r = await haalSessies(srv.base, ['lid', 'kantoor'], { betaaldeTestDatamap: data });
  assert.deepEqual(r.overgeslagen, []); sessies = r.sessies;
  const { staff } = await roep('/api/supplier/roster', { code: 'BODE' });
  const krant = await roep('/api/supplier/login', { code: 'BODE', staffId: staff.find(x => x.role === 'manager').id, pin: '1234' });
  sessies.zaak = { sleutel: 'rtg_sup_token', waarde: krant.token };
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => { if (browser) await browser.close(); if (srv) await stopHard(srv.child); if (data) fs.rmSync(data, { recursive: true, force: true }); });

const KNOPPEN = ['Omhoog', 'Omlaag', 'Dupliceren', 'Verbergen op desktop', 'Verwijderen'];
/* De handelingen die op elk scherm hetzelfde horen te doen; geeft de soorten op het doek terug. */
async function bewerk(page, blok) {
  const doek = page.locator('#doek'), op = n => doek.locator('section').nth(n);
  await doek.locator('section').first().waitFor();
  const voor = await doek.locator('section').count();
  await page.locator(blok).click();
  await page.locator('#blokkies button', { hasText: 'uitspraak' }).click();
  assert.equal(await doek.locator('section').count(), voor + 1);
  const citaat = op(voor);
  assert.deepEqual(await citaat.locator('.bwbalk button').evaluateAll(l => l.map(b => b.getAttribute('aria-label'))), KNOPPEN, 'elke blokknop heeft een naam');

  const doelen = await citaat.locator('.bwbalk button').evaluateAll(es => es.map(e => {
    const r = e.getBoundingClientRect(); return { naam: e.getAttribute('aria-label'), breed: r.width, hoog: r.height };
  }));
  assert.ok(doelen.every(r => r.breed >= 48 && r.hoog >= 48), 'Alle blokacties behouden het DS-doel van 48px: ' + JSON.stringify(doelen));
  await page.locator('#blokkies button').first().waitFor({ state: 'hidden' });
  const tekst = citaat.locator('.q .bew');
  await tekst.fill('Overal dezelfde tekst'); await tekst.blur();
  await citaat.getByRole('button', { name: 'Omhoog' }).click();
  assert.equal(await op(voor - 1).locator('.q').textContent(), 'Overal dezelfde tekst');

  /* De toestelknoppen staan in de bestaande ontwerpinstellingen. */
  const instellingen = page.locator('.ds-studio-instellingen');
  if (await instellingen.count() && !await instellingen.evaluate(e => e.open)) await instellingen.locator('summary').click();
  /* Op de telefoon een eigen tekst: desktop blijft de basis. */
  await page.locator('#apparaten [data-a=telefoon]').click();
  const mobiel = op(voor - 1).locator('.q .bew');
  await mobiel.fill('Kort'); await mobiel.blur();
  await page.locator('#apparaten [data-a=desktop]').click();
  assert.equal(await op(voor - 1).locator('.q').textContent(), 'Overal dezelfde tekst');
  await page.locator('#apparaten [data-a=telefoon]').click();
  assert.equal(await op(voor - 1).locator('.q').textContent(), 'Kort');
  await op(voor - 1).getByRole('button', { name: 'Verbergen op telefoon' }).click();
  assert.match(await op(voor - 1).locator('.vlabel').textContent(), /Verborgen op telefoon/);
  await page.locator('#apparaten [data-a=desktop]').click();
}
function klopt(blokken) {
  const c = blokken.find(b => b.type === 'citaat');
  assert.ok(c, 'het citaat is bewaard'); assert.equal(c.tekst, 'Overal dezelfde tekst');
  assert.equal(c.varianten.telefoon.tekst, 'Kort'); assert.deepEqual(c.verberg, ['telefoon']);
}
async function open(rol, pad, doe) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'nl-NL' });
  await ctx.addInitScript(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sessies[rol].sleutel, sessies[rol].waarde]);
  const page = await ctx.newPage(), fouten = []; letOpFouten(page, fouten); page.setDefaultTimeout(15000);
  try { await page.goto(srv.base + pad, { waitUntil: 'domcontentloaded', timeout: 45000 });
    /* De schil verhuist de inhoud bij het opbouwen; typen dwars daardoorheen verliest de selectie. */
    await wachtOpSchil(page); await doe(page); assert.deepEqual(fouten, []); } finally { await ctx.close(); }
}

test('website-maker: zelfde doek, met de eigen blokken en kleuren van een ledensite', { skip }, () => open('lid', '/apps/sitemaker.html', async page => {
  await bewerk(page, '#blokKnop');
  await page.locator('#blokKnop').click();
  await page.locator('#blokkies button', { hasText: 'wat het kost' }).click();
  await page.locator('#doek').getByText('Eerste dienst').waitFor();
  await page.locator('#themaKnop').click();
  assert.equal(await page.locator('#themaKnop').textContent(), 'Licht');
  assert.equal(await page.locator('#kBg').inputValue(), '#f5f1ea');
  await page.locator('#titel').fill('Proefsite');
  await page.locator('#bewaarKnop').click(); await page.locator('#melding', { hasText: 'Bewaard.' }).waitFor();
  const mijn = await roep('/api/site/mijn', {}, sessies.lid.waarde);
  const site = await roep('/api/site/haal', { id: mijn.lijst.find(s => s.titel === 'Proefsite').id }, sessies.lid.waarde);
  klopt(site.design.blokken); assert.equal(site.design.thema, 'licht'); assert.ok(site.design.blokken.some(b => b.type === 'prijzen'));
}));

test('website-studio: zelfde doek op een kantoorsessie, en de export draagt het blok', { skip }, () => open('kantoor', '/apps/websitestudio.html', async page => {
  await bewerk(page, '#blokKnop');
  await page.locator('#titel').fill('Proefsjabloon');
  await page.locator('#bewaarKnop').click(); await page.locator('#melding', { hasText: 'Opgeslagen.' }).waitFor();
  const lijst = await roep('/api/office/atelierweb/lijst', {}, sessies.kantoor.waarde);
  const s = await roep('/api/office/atelierweb/haal', { id: lijst.lijst.find(x => x.titel === 'Proefsjabloon').id }, sessies.kantoor.waarde);
  klopt(s.design.blokken);
  const [bestand] = await Promise.all([page.waitForEvent('download'), page.locator('#exportKnop').click()]);
  const pad = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-export-')), 'proefsjabloon.html'); await bestand.saveAs(pad);   // path() kan niet met de gedeelde browser van de CI
  const html = fs.readFileSync(pad, 'utf8');
  assert.match(html, /Overal dezelfde tekst/); assert.match(html, /--ds-webblok-accent:#7F1634;/); assert.doesNotMatch(html, /<[^>]+\sstyle=/i);
}));

test('redactie: zelfde doek voor de homepage, in de huisstijl van de krant', { skip }, () => open('zaak', '/apps/redactie.html', async page => {
  await page.locator('#tabs [data-t=huisstijl]').click();
  await page.locator('#b_blok').click(); await page.locator('#blokkies button', { hasText: 'alinea' }).click();
  await bewerk(page, '#b_blok');
  await page.locator('#b_voorbeeld').click();
  assert.equal(await page.locator('#b_voorbeeld').textContent(), 'Bewerken');
  assert.equal(await page.locator('#doek .bwbalk').count(), 0, 'in het voorbeeld staan geen knoppen');
  await page.locator('#b_bewaar').click(); await page.locator('#melding', { hasText: 'Site bewaard.' }).waitFor();
  klopt((await roep('/api/supplier/redactie/staat', {}, sessies.zaak.waarde)).site.blokken);
}));
