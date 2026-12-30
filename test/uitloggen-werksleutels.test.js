/* UITLOGGEN IS UIT, OOK UIT HET WERK (public/apps/app-main/app-main-04.js).

   Geen browser hier: de test voert doLogout zelf uit tegen een nagemaakte
   localStorage en kijkt wat er overblijft. De lijst van sessiesleutels komt uit
   shared/adaptief/register.js, zodat een NIEUWE werksleutel die niemand bij het
   uitloggen wist deze test laat zakken. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const lees = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

function logoutBron(bron) {
  const begin = bron.indexOf('async function doLogout(){');
  assert.ok(begin >= 0, 'doLogout bestaat');
  let diep = 0, i = bron.indexOf('{', begin);
  for (; i < bron.length; i++) { if (bron[i] === '{') diep++; else if (bron[i] === '}' && --diep === 0) break; }
  return bron.slice(begin, i + 1);
}

async function logUit(bron) {
  const opslag = new Map(Object.entries({
    rtg_member_token: 'lid', rtg_pda_token: 'kassa', rtg_pda_code: 'ZAAK', rtg_sup_token: 'leverancier',
    rtg_sup_station: 'bar', rtg_office_token: 'kantoor', rtg_werk_sessie: '{"lidToken":"werklid"}',
    rtf_sessie: 'foundation', rtg_taal: 'nl' }));
  const ctx = { personalOSLaadnummer: 0, personalOSComposition: 1, personalOSPreferences: 1,
    window: {}, RTGApp: { meldAf: async lijst => { ctx.afgemeld = [...lijst]; ctx.nogOpToestel = opslag.has('rtg_pda_token'); } }, API: { live: false, call: async () => {} }, location: { reload() { ctx.herladen = true; } },
    localStorage: { removeItem: k => opslag.delete(k), getItem: k => opslag.get(k) || null } };
  vm.createContext(ctx);
  vm.runInContext(logoutBron(bron) + '\nthis.klaar = doLogout();', ctx);
  await ctx.klaar;
  assert.equal(ctx.herladen, true);
  // ZAKT OP: zonder meldAf in doLogout blijven de sleutels op de server gewoon werken
  assert.deepEqual(ctx.afgemeld, ['kassa', 'leverancier', 'kantoor', 'werklid']);
  assert.equal(ctx.nogOpToestel, true, 'eerst afmelden, dan wissen');
  return opslag;
}

test('na uitloggen staat er geen enkele werksessie meer op het toestel', async () => {
  const over = await logUit(lees('public/apps/app-main/app-main-04.js'));
  // ZAKT OP: de oude doLogout wiste alleen rtg_member_token
  for (const k of ['rtg_member_token', 'rtg_pda_token', 'rtg_sup_token', 'rtg_office_token', 'rtg_werk_sessie'])
    assert.equal(over.has(k), false, k + ' is weg');
  assert.equal(over.get('rtg_taal'), 'nl', 'een voorkeur is geen sessie en blijft');
  assert.equal(over.get('rtf_sessie'), 'foundation', 'de Foundation heeft een eigen inlog en een eigen uitlog (vaak een ander gezinslid)');
});

test('elke sessiesleutel die het huis kent wordt bij uitloggen gewist, ook in de bundel', async () => {
  const register = lees('public/shared/adaptief/register.js');
  const lijst = /\['rtg_member_token'[^\]]*\]/.exec(register);
  assert.ok(lijst, 'de lijst van sessiesleutels staat in het register');
  const sleutels = lijst[0].match(/'[a-z_]+'/g).map(s => s.slice(1, -1)).filter(k => k !== 'rtf_sessie');
  assert.ok(sleutels.length >= 5);
  const over = await logUit(lees('public/apps/app-main.js'));
  for (const k of sleutels) assert.equal(over.has(k), false, k + ' overleeft het uitloggen niet (bundel)');
});

/* ---- en de server gelooft het ook (besluit eigenaar, 29 december 2026) ---- */
const bronVan = lees;
const { startServer, stop } = require('./helper');
test('afmelden trekt precies deze werksessie in: een ander toestel van dezelfde zaak werkt door', async t => {
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: fs.mkdtempSync(path.join(require('os').tmpdir(), 'rtg-uit-')), DEMO_SUPPLIER: 'MAISON', OFFICE_CODE: 'KANTOOR-UIT-1' } });
  t.after(() => stop(srv.child));
  const post = (pad, body, token) => fetch(srv.base + pad, { method: 'POST', body: JSON.stringify(body || {}),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
  const login = async (pad) => (await (await post(pad, pad.includes('office') ? { code: 'KANTOOR-UIT-1' } : { username: 'rahul', password: 'Imran' })).json()).token;
  // de echte clientfunctie, met alleen fetch vervangen door een absoluut adres
  const w = {}; vm.runInNewContext(bronVan('public/shared/appshell.js'), { window: w, fetch: (p, o) => fetch(srv.base + p, o), Promise });
  // tegelijk afmelden: gelijke lege verzoeken mogen niet als dubbele tik samenvallen
  const samen = [await login('/api/supplier/login'), await login('/api/supplier/login'), await login('/api/office/login')];
  await w.RTGApp.meldAf(samen);
  assert.deepEqual(await Promise.all(samen.map(async (k, i) => (await post(i < 2 ? '/api/supplier/state' : '/api/office/state', {}, k)).status)), [401, 401, 401]);
  for (const [inlog, lees] of [['/api/supplier/login', '/api/supplier/state'], ['/api/office/login', '/api/office/state']]) {
    const hier = await login(inlog), kassa = await login(inlog);
    assert.ok(hier && kassa && hier !== kassa, inlog);
    assert.equal((await post(lees, {}, hier)).status, 200);
    // een werksessie komt verder nergens door de ledenpoort
    assert.equal((await post('/api/state', {}, hier)).status, 401);
    // en als gewone inlogkop doet hij ook op het uitlogadres niets
    assert.equal((await post('/api/logout', {}, hier)).status, 401);
    // de afmeldkop opent niets anders dan het afmelden
    assert.equal((await fetch(srv.base + '/api/state', { method: 'POST', body: '{}',
      headers: { 'Content-Type': 'application/json', 'RTG-Meld-Af': hier } })).status, 401);
    assert.equal((await post(lees, {}, hier)).status, 200);
    await w.RTGApp.meldAf([hier, hier, null, '']);
    // ZAKT OP: zonder de uitlogregel in server/opzet/lid-auth.js blijft `hier` geldig
    assert.equal((await post(lees, {}, hier)).status, 401, inlog + ': deze sleutel is dood');
    assert.equal((await post(lees, {}, kassa)).status, 200, inlog + ': het andere toestel werkt door');
  }
  assert.equal((await post('/api/logout', {}, 'verzonnen')).status, 401);
});
