/* EEN OPZEGGING INTREKKEN TOT DE EINDDATUM (rand van 30 december 2026).

   Het lid doet het zelf en dezelfde afspraak loopt door: zelfde bedrag, zelfde termijnen,
   ook de termijnen die bij het opzeggen verdwenen. Daarna wordt de pas dus geen gastpas.
   Te laat, van een ander lid, of als de pas al gast is: dan niet, met de reden erbij.
   Echte server, echte routes, de klok via RTG_KLOK.
   Draai: node --test test/opzegging-intrekken.test.js */
'use strict';
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, kantoorAlsPersoon } = require('./helper');
const historischAccount = require('./lib/historisch-account');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-intrek-'));
const NAMEN = ['Bedenk Terug', 'Vreemd Lid', 'Gast Nu'];
let srv;
const api = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const goed = async (...x) => { const r = await api(...x); assert.equal(r.status, 200, x[0] + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const met = async (dagen) => { if (srv) await stop(srv);
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, NAARGAST_RONDE_MS: '0', ...(dagen ? { RTG_KLOK: '+' + dagen + 'd' } : {}) } }); };
const mail = i => 'intrek' + i + '@example.test';
const login = async (i, pasApp) => goed('/api/auth/login', { login: mail(i), password: 'geheim123', pasApp: pasApp || 'rtg' });
const baas = async () => (await goed('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).token;
const titels = async (tok, t) => (await goed('/api/notifications', {}, tok)).notifications.filter(n => n.title === t);
const abo = async (tok) => (await goed('/api/mijn/abonnement', {}, tok)).abonnement;
const voorbeeld = (tok) => goed('/api/mijn/abonnement/opzegvoorbeeld', {}, tok);
const zegOp = async (tok) => { const v = await voorbeeld(tok); await goed('/api/mijn/abonnement/opzeggen', v, tok); return v; };
const intrek = (b, tok) => api('/api/mijn/abonnement/opzegging/intrekken', b, tok);
const dagenTot = iso => Math.ceil((Date.parse(iso) - Date.now()) / 86400000);

async function lidMetPas(i, kantoor) {
  historischAccount(TMP, { name: NAMEN[i], email: mail(i), tier: 'rtg' });
  const l = await login(i);
  const a = await goed('/api/aanmelding/aanvraag', { idem: randomUUID(), pas: 'rtg', naam: NAMEN[i], contact: mail(i) }, l.token);
  await goed('/api/aanmelding/beslis', { id: a.ontvangst.aanvraagId, besluit: 'geaccepteerd' }, kantoor);
  return { token: l.token, codenaam: l.state.user.codename, aanvraag: a.ontvangst.aanvraagId };
}

let lid, vreemd;
test.before(() => met());
test.after(async () => { await stop(srv); fs.rmSync(TMP, { recursive: true, force: true }); });

test('intrekken: dezelfde afspraak loopt door, een keer, met bericht aan lid en kantoor', async () => {
  const kantoor = await kantoorAlsPersoon(srv.base);
  lid = await lidMetPas(0, kantoor); vreemd = await lidMetPas(1, kantoor);
  const voor = await abo(lid.token);
  assert.equal(voor.kan.intrekken, false, 'er is nog niets in te trekken');
  assert.equal((await intrek({}, lid.token)).status, 409);
  await zegOp(lid.token);
  assert.equal((await abo(lid.token)).kan.intrekken, true);
  const v = await voorbeeld(lid.token);
  assert.equal(v.intrekken.kan, true);
  assert.equal((await abo(lid.token)).stand, 'OPZEGGEND', 'lezen verandert niets');
  assert.equal((await intrek(v)).status, 401);
  assert.equal((await intrek(v, vreemd.token)).status, 409, 'een ander lid komt er niet bij');
  assert.equal((await intrek({ ...v, opzegVersie: 'oud' }, lid.token)).status, 409, 'een oud scherm ook niet');
  assert.equal((await abo(lid.token)).stand, 'OPZEGGEND');
  const samen = await Promise.all([1, 2].map(x => intrek({ ...v, x }, lid.token)));
  assert.deepEqual(samen.map(r => r.status), [200, 200]);
  assert.equal(samen.filter(r => r.body.alIngetrokken).length, 1, 'de tweede klik doet niets');
  assert.deepEqual(await abo(lid.token), voor, 'bedrag, termijnen en looptijd zijn precies als voor het opzeggen');
  assert.equal((await titels(lid.token, 'Opzegging ingetrokken')).length, 1);
  const post = await titels(await baas(), 'Opzegging ingetrokken');
  assert.equal(post.length, 1);
  assert.ok(post[0].body.includes(lid.codenaam), 'het kantoor leest de codenaam');
  assert.doesNotMatch(JSON.stringify(post), /Bedenk|example\.test/, 'en geen naam of adres');
});

test('is de pas al een gastpas, dan geeft intrekken hem niet terug', async () => {
  const l = await lidMetPas(2, await kantoorAlsPersoon(srv.base));
  await goed('/api/mijn/pas/gast', { wanneer: 'nu', ...(await voorbeeld(l.token)) }, l.token);
  const gast = (await login(2, 'guest')).token, v = await voorbeeld(gast);
  assert.deepEqual([v.alOpgezegd, v.intrekken.kan], [true, false]);
  assert.match(v.intrekken.reden, /intussen een gastpas/);
  assert.equal((await intrek(v, gast)).status, 409);
  assert.equal((await login(2, 'guest')).state.user.tier, 'guest');
});

test('was de pas bij het opzeggen al gast, dan loopt alleen de afspraak door', async () => {
  const kantoor = await kantoorAlsPersoon(srv.base);
  const reg = await goed('/api/auth/register', { name: 'Nog Gast', email: 'noggast@example.test', phone: '0612345678',
    password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  const a = await goed('/api/aanmelding/aanvraag', { idem: randomUUID(), pas: 'rtg', naam: 'Nog Gast', contact: 'noggast@example.test' }, reg.token);
  await goed('/api/aanmelding/beslis', { id: a.ontvangst.aanvraagId, besluit: 'geaccepteerd' }, kantoor);
  // Sinds 30 december 2026 zet de goedkeuring de pas meteen om. Wie ervoor is goedgekeurd, kan
  // nog een gastpas hebben; die stand van toen staat hier in de opslag.
  const { DatabaseSync } = require('node:sqlite'), opslag = new DatabaseSync(path.join(TMP, 'rtg.db'));
  try { assert.equal(opslag.prepare("UPDATE users SET tier = 'guest' WHERE id = (SELECT MAX(id) FROM users)").run().changes, 1); } finally { opslag.close(); }
  const pas = async () => (await goed('/api/auth/login', { login: 'noggast@example.test', password: 'geheim123', pasApp: 'guest' })).state.user.tier;
  assert.equal(await pas(), 'guest', 'het uitgangspunt: lang geleden goedgekeurd, maar de pas is nooit omgezet');
  const v = await zegOp(reg.token);
  assert.equal((await voorbeeld(reg.token)).intrekken.kan, true);
  assert.equal((await intrek(v, reg.token)).status, 200);
  assert.equal((await abo(reg.token)).stand, 'ACTIEF');
  assert.equal(await pas(), 'guest', 'intrekken geeft geen pas');
});

test('termijnen die bij het opzeggen verdwenen, komen onveranderd terug; daarna volgt er geen gastpas', async () => {
  await met(330);
  await goed('/api/aanmelding/verleng', { id: lid.aanvraag }, await kantoorAlsPersoon(srv.base));
  let tok = (await login(0)).token;
  const voor = await abo(tok), v = await zegOp(tok);
  assert.ok(v.vervallenTermijnen > 0, 'er vielen termijnen weg');
  assert.ok((await abo(tok)).termijnen.length < voor.termijnen.length);
  const kan = (await voorbeeld(tok)).intrekken;
  assert.equal(kan.termijnenTerug, v.vervallenTermijnen, 'het scherm zegt vooraf hoeveel er terugkomen');
  assert.equal((await intrek(v, tok)).status, 200);
  assert.deepEqual(await abo(tok), voor);
  const eind = dagenTot(v.eindigtOp);

  await met(eind + 1);
  assert.equal((await goed('/api/office/pas/gast/ronde', {}, await baas())).afgelopen, 0);
  const na = await login(0); tok = na.token;
  assert.equal(na.state.user.tier, 'rtg', 'de ingetrokken opzegging maakt niemand gast');
  // opnieuw opzeggen kan gewoon; na die einddatum is het te laat om zich te bedenken
  const tweede = await zegOp(tok);
  assert.ok(Date.parse(tweede.eindigtOp) > Date.parse(v.eindigtOp));
  await met(dagenTot(tweede.eindigtOp) + 1);
  tok = (await login(0)).token;
  const laat = await voorbeeld(tok);
  assert.deepEqual([laat.intrekken.kan, (await abo(tok)).kan.intrekken], [false, false]);
  const r = await intrek(laat, tok);
  assert.equal(r.status, 409);
  assert.match(r.body.error, /einddatum is voorbij/);
});
