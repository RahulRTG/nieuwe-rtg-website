/* DE TERUGKOOP OP HET KANTOORSCHERM: twee mensen in hun eigen browser, elk met een
   eigen vingerafdruk; de derde tekent en dan pas beweegt er geld. De regels zelf
   staan in ./assets-terugkoop.test.js. Draai los: node --test test/assets-terugkoop.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, stopNet, kantoorKoppelBody, keurLidGoed, kantoorAlsPersoon, maakBetaaldRtgTestaccount, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const { kantoorPasskey } = require('./kantoorpasskey');
const pw = laadPlaywright();

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-terugkoopscherm-'));
const ENV = { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'TERUGKOOP-1', RTG_STORE: 'json' };
let srv, pk, browser;
const api = (pad, body, token) => fetch(srv.base + '/api/' + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const ok = (r, wat) => { assert.equal(r.status, 200, wat + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const telefoon = () => '06' + String(10000000 + Math.floor(Math.random() * 8e7));

async function nieuw(naam) {
  const email = naam + Date.now() + '@voorbeeld.test';
  const r = ok(await api('auth/register', { name: 'Proef ' + naam, email, phone: telefoon(), password: 'Geheim123!', geboortedatum: '1990-01-01', pasApp: 'rtg' }), 'account');
  return { email, token: r.token, codenaam: r.state.user.codename };
}
async function medewerker(naam) {
  const m = await nieuw(naam);
  ok(await api('account/koppel', await kantoorKoppelBody(srv.base, m.token), m.token), 'kantoorrol');
  m.kantoor = ok(await api('account/start', { rol: 'kantoor' }, m.token), 'kantoor').token;
  return m;
}
async function metSleutel(m) {
  m.sleutel = await pk.zet(m.token, 'Geheim123!');
  m.vinger = (loket, body) => pk.ceremonie(m.sleutel, '/api/office/' + loket, body, m.kantoor);
  return m;
}
test.after(async () => { if (browser) await browser.close(); stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('aanvragen en risico nemen met een vingerafdruk, op het scherm', { skip: geenBrowser(pw) }, async () => {
  srv = await startServer({ env: ENV });
  const lid = await nieuw('lid');
  maakBetaaldRtgTestaccount(TMP, lid.email);
  await keurLidGoed(srv.base, lid.token, lid.codenaam, '1990-01-01');
  const villa = ok(await api('assets', {}, lid.token), 'aanbod').assets.find(a => a.soort === 'villa');
  const waarde = villa.ticketWaarde;
  assert.ok(waarde > 5000, 'boven wat RTG Pay per keer boekt');
  await stopNet(srv.child);
  const bestand = path.join(TMP, 'db.json');
  const data = JSON.parse(fs.readFileSync(bestand, 'utf8'));
  const { DatabaseSync } = require('node:sqlite');
  const kluis = new DatabaseSync(path.join(TMP, 'rtg.db'));
  const key = 'user-' + kluis.prepare('SELECT max(id) AS id FROM users').get().id; kluis.close();
  for (const id of ['t1', 't2']) data.assetTickets.push({ id, assetId: villa.id, assetNaam: villa.naam, smaak: 'asset', status: 'actief', key,
    codenaam: lid.codenaam, tier: 'rtg', prijs: waarde, vervaltOp: '2036-01-01', at: '2026-01-01T00:00:00.000Z', akkoord: '2026-01-01T00:00:00.000Z',
    betalingId: null, overname: { slot: 'proef-' + id, centen: waarde * 100, feeCenten: 0 } });
  fs.writeFileSync(bestand, JSON.stringify(data));
  srv = await startServer({ env: ENV });
  srv.base = srv.base.replace('127.0.0.1', 'localhost');
  pk = kantoorPasskey(srv.base);
  const uit = ok(await api('asset/uitstap', { ticketId: 't1' }, lid.token), 'uitstappen');
  assert.equal(uit.soort, 'terugkoop-aangevraagd');
  const verzoekId = uit.verzoek.id, vraag = { verzoekId, besluit: 'uitbetalen' };

  ok(await api('office/bank/leden', { aan: true, naam: 'RTG' }, await kantoorAlsPersoon(srv.base)), 'ledenbank');
  ok(await api('bank/akkoord', {}, lid.token), 'rekening');
  const saldo = async () => ok(await api('bank/overzicht', {}, lid.token), 'bank').rekeningen.reduce((s, r) => s + r.saldoCenten, 0);
  const voor = await saldo();
  browser = await pw.chromium.launch(browserOpties(pw));
  const fouten = [], gezegd = [];
  async function plek(m) { // een eigen browser met een eigen vingerafdruklezer
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
    await ctx.addInitScript(([l, k]) => { localStorage.setItem('rtg_member_token', l); localStorage.setItem('rtg_office_token', k);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [m.token, m.kantoor]);
    const page = await ctx.newPage(); letOpFouten(page, fouten); page.setDefaultTimeout(20000);
    page.on('dialog', d => { gezegd.push(d.message()); d.accept('Taxatie en betaling nagekeken, klopt.'); });
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal',
      hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    await page.goto(srv.base + '/apps/passkeys.html', { waitUntil: 'domcontentloaded' });
    await page.locator('#bNaam').fill('Virtuele vinger');
    await page.locator('#bMaak').click();
    await page.locator('#rtgHbWw').fill('Geheim123!');
    await page.getByRole('button', { name: 'Bevestig', exact: true }).click();
    await page.locator('#sleutels', { hasText: 'Virtuele vinger' }).waitFor();
    await page.goto(srv.base + '/apps/backoffice.html', { waitUntil: 'domcontentloaded' });
    await page.locator('[data-sa="' + verzoekId + '"]').waitFor({ state: 'attached' });
    if (!await page.locator('#sharedAssets').isVisible()) await page.locator('.panel', { has: page.locator('#sharedAssets') }).locator('h2').click();
    return page;
  }
  const [a, b, c] = [await medewerker('a'), await medewerker('b'), await metSleutel(await medewerker('c'))];
  const knop = doe => '[data-sa="' + verzoekId + '"] [data-sadoe="' + doe + '"]';
  const pa = await plek(a);
  await pa.click(knop('uit'));
  await pa.waitForSelector(knop('risico'));
  assert.match(gezegd.join(' | '), /eerst het risico/);
  const pb = await plek(b);
  if (process.env.AT_BEELD) await pb.locator('.panel', { has: pb.locator('#sharedAssets') }).screenshot({ path: process.env.AT_BEELD });
  await Promise.all([pb.waitForResponse(r => /terugkoop\/risico$/.test(r.url()) && r.status() === 200), pb.click(knop('risico'))]);
  const open = ok(await api('office/bank/handtekening/open', {}, c.kantoor), 'open handtekeningen').aanvragen.filter(x => x.actie === 'asset.terugkoop');
  assert.equal(open.length, 1);
  assert.equal(await saldo(), voor, 'er bewoog nog niets');
  const id = open[0].id;
  ok(await api('office/bank/handtekening/bevestig', { id, ...await c.vinger('bank/handtekening/opties', { id }) }, c.kantoor), 'derde mens');
  assert.equal(await saldo() - voor, waarde * 100);
  assert.deepEqual(fouten, [], 'geen scriptfouten');
});
