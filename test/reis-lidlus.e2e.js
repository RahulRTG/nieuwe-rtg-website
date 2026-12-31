/* DE REIS VAN HET LID TOT HET EINDE, op 390 px in het bestaande scherm "Mijn aanvragen"
   (public/apps/reisbureau-aanvragen.js): betalen, weer thuis melden, en lezen wat er
   met een teruggave is gebeurd. De routes bestonden; er zat geen knop aan.

   De uitvoering van een teruggave vraagt een passkey van het kantoor en staat in
   test/reisteruggave.test.js; dat het lid ook dan bericht krijgt, staat hier in de
   laatste toets tegen de kern.
   Draai los: node --test test/reis-lidlus.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, letOpFouten, kantoorAlsPersoon, keurLidGoed, maakBetaaldRtgTestaccount, browserOpties, geenBrowser, laadPlaywright } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-reislidlus-'));
let srv, browser, lid, kantoor;
const roep = async (pad, body, token) => {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const goed = async (...a) => { const r = await roep(...a); assert.equal(r.status, 200, a[0] + ' ' + JSON.stringify(r.body).slice(0, 250)); return r.body; };
const saldo = async () => (await goed('/api/pay/overzicht', {}, lid)).saldo;
const mijn = async ref => (await goed('/api/reisbureau/mijn', {}, lid)).aanvragen.find(a => a.ref === ref);
const post = async () => ((await goed('/api/privacy/export', {}, lid)).notifications || []);
async function reis(vertrek) {
  const { ref } = (await goed('/api/reisbureau/boek', { tripId: 'ibiza-jetset', personen: 1, vertrek }, lid)).aanvraag;
  await goed('/api/office/reisbureau/besluit', { ref, besluit: 'bevestigd', bericht: 'Staat.' }, kantoor);
  return ref;
}
const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DATA_DIR: TMP, OFFICE_CODE: 'KANTOOR-LL-1' } });
  const reg = await goed('/api/auth/register', { name: 'Echte Reiziger', email: 'reislus@example.test', phone: '0612345641', password: 'Geheim123!', geboortedatum: '1990-01-01', pasApp: 'rtg' });
  lid = reg.token; maakBetaaldRtgTestaccount(TMP, 'reislus@example.test');
  await keurLidGoed(srv.base, lid, reg.state.user.codename, '1990-01-01');
  await goed('/api/pay/oplaad', { centen: 300000, idem: 'll-1' }, lid);
  kantoor = await kantoorAlsPersoon(srv.base, 'KANTOOR-LL-1');
  if (!skip) browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => {
  try { if (browser) await browser.close(); } finally { if (srv) await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});

test('betalen met een dubbele tik boekt een keer; na vertrek meldt het lid zich thuis', { skip }, async () => {
  const ref = await reis(dag(0)), voor = await saldo();
  assert.equal((await mijn(ref)).teBetalenCenten, 220000);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, lid);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  await page.goto(srv.base + '/apps/reisbureau.html', { waitUntil: 'domcontentloaded' });
  const kaart = page.locator('[data-aanvraag="' + ref + '"]'), betaal = kaart.locator('[data-doe="betaal"]');
  await betaal.waitFor({ timeout: 30000 });
  assert.match(await betaal.innerText(), /2200,00/);
  const maat = await betaal.boundingBox(); assert.ok(maat.x >= 0 && maat.x + maat.width <= 390);
  await betaal.dblclick();
  await kaart.getByText('Betaald: € 2200,00').waitFor();
  assert.equal(await betaal.count(), 0); assert.equal(await saldo(), voor - 220000);
  await kaart.locator('[data-doe="thuis"]').click();
  await kaart.getByText('Deze reis is afgerond.').waitFor();
  assert.equal((await mijn(ref)).status, 'thuis');
  assert.deepEqual(fouten, []); await ctx.close();
});

test('teruggave afgewezen: het lid krijgt bericht en leest de reden bij zijn reis, zonder kantoornaam', { skip }, async () => {
  await goed('/api/pay/oplaad', { centen: 300000, idem: 'll-2' }, lid);
  const ref = await reis(dag(40)); await goed('/api/reisbureau/betaal', { ref }, lid);
  await goed('/api/reisbureau/afzeggen', { ref, reden: 'Ik kan niet meer reizen.' }, lid);
  const recht = (await goed('/api/office/reisbureau/teruggaven', {}, kantoor)).open.find(r => r.ref === ref);
  assert.equal((await mijn(ref)).teruggaven[0].stand, 'open');
  await goed('/api/office/reisbureau/teruggave', { id: recht.id, besluit: 'afgewezen', reden: 'De reis was niet meer kosteloos te annuleren.' }, kantoor);
  const [t] = (await mijn(ref)).teruggaven;
  assert.equal(t.stand, 'afgewezen'); assert.deepEqual(Object.keys(t).sort(), ['at', 'centen', 'reden', 'stand']);
  assert.equal((await post()).filter(n => /Teruggave/.test(n.title) && /niet terug/.test(n.body)).length, 1);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block' });
  await ctx.addInitScript(k => { localStorage.setItem('rtg_member_token', k); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, lid);
  const page = await ctx.newPage(); await page.goto(srv.base + '/apps/reisbureau.html', { waitUntil: 'domcontentloaded' });
  await page.locator('[data-aanvraag="' + ref + '"]').getByText('niet meer kosteloos te annuleren').waitFor({ timeout: 30000 });
  await ctx.close();
});

test('teruggave uitgevoerd: een melding aan de reiziger, en een tweede poging meldt niets', async () => {
  const bak = { reisTeruggaven: [] }, seinen = [];
  const t = require('../server/kern/reisbureau-teruggave').maakTeruggave({ KAS: 'rtg:reisbureau', save() {}, klok: () => 'nu', nieuwId: () => 'RTG-1', rijenVan: () => [],
    eigen: { kijk: k => bak[k], bak: k => bak[k] }, bureau: () => ({ reizigerVan: ref => (ref === 'R1' ? { key: 'user-9', titel: 'Ibiza' } : null) }),
    pay: () => ({ terugGave: async () => ({ ok: true, delen: [] }) }), meldLid: (key, n) => seinen.push([key, n.title, n.body]) });
  t.klaarzetten({ ref: 'R1', bron: 'n1', centen: 12550, codenaam: 'Codenaam', grond: 'x' });
  assert.equal((await t.uitvoeren({ id: 'RTG-1', door: 'mens' })).ok, true);
  assert.equal((await t.uitvoeren({ id: 'RTG-1', door: 'mens' })).status, 409);
  assert.deepEqual(seinen, [['user-9', 'Teruggave Ibiza', '€ 125,50 staat terug op uw RTG Pay-tegoed.']]);
});
