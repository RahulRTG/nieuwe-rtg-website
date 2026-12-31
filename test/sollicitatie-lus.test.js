/* EEN SOLLICITATIE HEEFT EEN EINDE: terugtrekken, en bericht als de vacature dichtgaat.
   En wat nog openstaat valt nooit stil uit een lijst.
   Draai: node --test test/sollicitatie-lus.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop } = require('./helper');
const { sollicitatieErbij, houdOpen } = require('../server/kern/sollicitatiestand');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-soll-')), ZAAK = 'MERIDIAAN';
let srv, mgr;
const api = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const goed = async (...x) => { const r = await api(...x); assert.equal(r.status, 200, x[0] + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const vacature = async (func) => (await goed('/api/supplier/vacature', { func, soort: 'parttime', omschrijving: 'Werk bij de balie, in de ochtend.', minLeeftijd: 16 }, mgr)).vacatures[0].id;
let teller = 0;
async function lid(naam) {
  const r = await goed('/api/auth/register', { name: naam, email: 'soll' + (++teller) + '@example.test', password: 'Geheim-12345!', phone: '061234567' + teller, geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  await goed('/api/cv/save', { name: naam, contact: 'soll@example.test', headline: 'Balie', experience: 'Hotel', skills: 'gastvrij' }, r.token);
  return r.token;
}
const mijn = async (tok) => (await goed('/api/state', {}, tok)).state.myApplications;
const bel = async (tok, titel) => (await goed('/api/notifications', {}, tok)).notifications.filter(n => n.title === titel).length;
const zaakBel = async () => (await goed('/api/supplier/notifications', {}, mgr)).notifications.filter(n => n.title === 'Sollicitatie ingetrokken');

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  mgr = (await api('/api/supplier/login', { code: ZAAK, staffId: 99, pin: '1234' })).body.token;
});
test.after(() => { stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('terugtrekken: de zaak hoort het, er wordt niet meer besloten, en opnieuw solliciteren kan', async () => {
  const v = await vacature('Balie'), anna = await lid('Anna Kras'), ander = await lid('Bram Vos');
  await goed('/api/member/apply', { supplierCode: ZAAK, vacatureId: v }, anna);
  const id = (await mijn(anna))[0].id;
  assert.equal((await api('/api/member/apply/intrek', { id }, ander)).status, 404, 'niet die van een ander');
  await goed('/api/member/apply/intrek', { id }, anna);
  assert.equal((await api('/api/member/apply/intrek', { id, x: 1 }, anna)).status, 409);
  const gemeld = await zaakBel();
  assert.equal(gemeld.length, 1); assert.doesNotMatch(gemeld[0].body, /Anna/, 'geen naam in de melding');
  assert.equal((await mijn(anna))[0].status, 'ingetrokken');
  assert.equal((await api('/api/supplier/apply/decide', { id, action: 'aannemen' }, mgr)).status, 409);
  await goed('/api/member/apply', { supplierCode: ZAAK, vacatureId: v }, anna);
  assert.equal((await api('/api/member/apply', { supplierCode: ZAAK, vacatureId: v, x: 1 }, anna)).status, 409, 'maar niet twee keer tegelijk');
});

test('sluiten en weghalen: wie wacht hoort het een keer, wie is uitgenodigd blijft staan', async () => {
  const v = await vacature('Portier'), a = await lid('Cas Dijk'), b = await lid('Dana Emmer');
  for (const t of [a, b]) await goed('/api/member/apply', { supplierCode: ZAAK, vacatureId: v }, t);
  await goed('/api/supplier/apply/decide', { id: (await mijn(b))[0].id, action: 'uitnodigen' }, mgr);
  assert.equal((await goed('/api/supplier/vacature/verwijder', { id: v, action: 'sluit' }, mgr)).gemeld, 2);
  assert.equal((await mijn(a))[0].status, 'nieuw', 'sluiten is geen afwijzing');
  await goed('/api/supplier/vacature/verwijder', { id: v, action: 'open' }, mgr);
  assert.equal((await goed('/api/supplier/vacature/verwijder', { id: v, action: 'sluit', x: 1 }, mgr)).gemeld, 0, 'niet nog een keer');
  assert.equal(await bel(a, 'Vacature gesloten'), 1);
  assert.equal((await goed('/api/supplier/vacature/verwijder', { id: v }, mgr)).gemeld, 1, 'alleen wie nu echt eindigt');
  assert.equal((await mijn(a))[0].status, 'gesloten');
  assert.equal((await mijn(b))[0].status, 'uitgenodigd');
  assert.equal(await bel(a, 'Vacature gesloten'), 2);
  assert.equal(await bel(b, 'Vacature gesloten'), 1);
});

test('een gezinslid trekt zijn eigen sollicitatie terug', async () => {
  const v = await vacature('Afwasser');
  const g = await goed('/api/foundation/gezin/maak', { gezinsnaam: 'Werkfam', naam: 'Ouder', pin: '2020', groep: 'volw' });
  const wie = { code: g.code, token: g.token };
  await goed('/api/rtf/solliciteer', { ...wie, supplierCode: ZAAK, vacatureId: v, cv: { name: 'Sam', contact: 'sam@example.test', skills: ['netjes'] } });
  const lijst = async () => (await goed('/api/foundation/gezin/sollicitaties', wie)).sollicitaties[0];
  const { id } = await lijst();
  assert.equal((await api('/api/rtf/solliciteer/intrek', { code: g.code, token: 'fout', id })).status, 403);
  await goed('/api/rtf/solliciteer/intrek', { ...wie, id });
  assert.equal((await api('/api/rtf/solliciteer/intrek', { ...wie, id, x: 1 })).status, 409);
  assert.equal((await lijst()).status, 'ingetrokken');
});

test('de lijst laat alleen los wat dicht is, en zegt nee als alles open is', () => {
  const rij = (n, status) => Array.from({ length: n }, (_, i) => ({ id: status + i, status }));
  const vol = [...rij(90, 'afgewezen'), ...rij(30, 'nieuw')];
  const na = sollicitatieErbij(vol, { id: 'x', status: 'nieuw' }).lijst;
  assert.equal(na.length, 100); assert.equal(na[0].id, 'x');
  assert.equal(na.filter(a => a.status === 'nieuw').length, 31, 'de oudste kandidaat staat er nog');
  assert.equal(sollicitatieErbij(rij(150, 'nieuw'), { id: 'x', status: 'nieuw' }).lijst.length, 151);
  assert.equal(sollicitatieErbij(rij(1000, 'nieuw'), { id: 'x', status: 'nieuw' }).status, 409);
  assert.equal(houdOpen(rij(12, 'uitgenodigd'), 10).length, 12);
});
