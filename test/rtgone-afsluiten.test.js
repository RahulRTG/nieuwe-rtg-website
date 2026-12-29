/* ============================================================================
   RTG ONE: DE TERUGWEG (server/kern/rtgone-afsluiten.js).

   Een intentie, een frictie, een voorbereide automatisering en een wachtend
   voorstel konden worden gemaakt en nooit afgesloten. Wat er moet kloppen:

     - afsluiten vraagt een reden en verwijdert niets;
     - een afgesloten frictie telt niet meer mee in de verborgen kosten;
     - een afgesloten intentie telt niet meer als actief, en bevestigen vraagt
       een nieuwe datum;
     - een voorbereide automatisering vervalt zonder dat de belofte verandert;
     - alleen de aanvrager trekt een wachtend voorstel in, en nooit een
       voorstel waarover al besloten is.

   MUTATIE GEZIEN ZAKKEN: in server/kern/rtgone.js het filter op open fricties
   weggehaald (`fr = frAlle`); de toets over de verborgen kosten zakte.

   Draai los: node --test test/rtgone-afsluiten.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop } = require('./helper');

let srv, base, token;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-one-af-'));
const api = (pad, body, auth = token) => fetch(base + '/api/rtgone/' + pad, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}) }, body: JSON.stringify(body || {})
}).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'ONE-AF-26' } });
  base = srv.base;
  const r = await fetch(base + '/api/office/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'ONE-AF-26' }) });
  token = (await r.json()).token;
});
test.after(() => { stop(srv && srv.child); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

test('de vier routes zijn dicht zonder kantooridentiteit', async () => {
  for (const pad of ['intentie/herzie', 'frictie/sluit', 'automatisering/vervalt', 'goedkeuring/intrek']) {
    assert.equal((await api(pad, { id: 'x' }, null)).status, 401, pad);
  }
});

test('een afgesloten frictie blijft staan en telt niet meer mee', async () => {
  const f = (await api('frictie', { huis: 'rtg', naam: 'Dubbel overtypen', minuten: 30, frequentie: 10, uurloon: 60 })).body.frictie;
  const voor = (await api('state', { huis: 'rtg' })).body.stats;
  assert.ok(voor.frictieEuro > 0);
  assert.equal((await api('frictie/sluit', { id: f.id, uitkomst: 'opgelost' })).status, 400, 'zonder reden gaat het niet dicht');
  assert.equal((await api('frictie/sluit', { id: f.id, uitkomst: 'weg', reden: 'x' })).status, 400);
  assert.equal((await api('frictie/sluit', { id: f.id, uitkomst: 'opgelost', reden: 'Het formulier vult nu zelf in.' })).status, 200);
  const na = (await api('state', { huis: 'rtg' })).body;
  assert.equal(na.stats.frictieEuro, 0, 'de verborgen kosten zakken');
  const rij = na.fricties.find(x => x.id === f.id);
  assert.equal(rij.status, 'opgelost'); assert.equal(rij.slotReden, 'Het formulier vult nu zelf in.');
  assert.equal((await api('frictie/sluit', { id: f.id, uitkomst: 'onjuist', reden: 'nog eens' })).status, 400, 'niet twee keer');
  assert.ok(na.audit.some(a => a.actie === 'frictie-opgelost' && a.object === f.id), 'het staat in het spoor');
});

test('een intentie wordt bevestigd met een nieuwe datum of afgesloten met een reden', async () => {
  const i = (await api('intentie', { huis: 'rtg', titel: 'Sneller antwoorden', waarom: 'Leden wachten te lang', herzieOp: '2026-12-01' })).body.intentie;
  assert.equal((await api('intentie/herzie', { id: i.id, uitkomst: 'bevestigd', herzieOp: 'volgende week' })).status, 400);
  const b = await api('intentie/herzie', { id: i.id, uitkomst: 'bevestigd', herzieOp: '2027-03-01' });
  assert.equal(b.status, 200); assert.equal(b.body.intentie.herzieOp, '2027-03-01'); assert.equal(b.body.intentie.status, 'actief');
  const actief = (await api('state', { huis: 'rtg' })).body.stats.intentiesActief;
  assert.equal((await api('intentie/herzie', { id: i.id, uitkomst: 'afgesloten' })).status, 400, 'zonder reden gaat het niet dicht');
  assert.equal((await api('intentie/herzie', { id: i.id, uitkomst: 'afgesloten', reden: 'Doel gehaald.' })).status, 200);
  const na = (await api('state', { huis: 'rtg' })).body;
  assert.equal(na.stats.intentiesActief, actief - 1, 'de teller daalt');
  assert.equal(na.intenties.find(x => x.id === i.id).slotReden, 'Doel gehaald.');
  assert.equal((await api('intentie/herzie', { id: i.id, uitkomst: 'bevestigd', herzieOp: '2027-06-01' })).status, 400, 'dicht is dicht');
});

test('een voorbereide automatisering vervalt zonder de belofte te raken', async () => {
  const bel = (await api('belofte', { huis: 'rtg', belofte: 'Offerte voor vrijdag' })).body.belofte;
  const a = (await api('automatisering/voorbereid', { huis: 'rtg', belofteId: bel.id })).body.automatisering;
  assert.equal((await api('automatisering/vervalt', { id: a.id })).status, 200);
  const na = (await api('state', { huis: 'rtg' })).body;
  assert.equal(na.automatiseringen.find(x => x.id === a.id).status, 'vervallen');
  assert.equal(na.beloften.find(x => x.id === bel.id).status, 'open', 'de belofte is niet afgerond');
  assert.equal((await api('automatisering/voer', { id: a.id })).status, 400, 'wat vervallen is voert niet meer uit');
  assert.equal((await api('automatisering/vervalt', { id: a.id })).status, 400);
});

test('alleen de aanvrager trekt een wachtend voorstel in', () => {
  const s = { goedkeuringen: [
    { id: 'dec-1', huis: 'rtg', status: 'wacht', aanvrager: 'user-1', stemmen: [] },
    { id: 'dec-2', huis: 'rtg', status: 'goedgekeurd', aanvrager: 'user-1', stemmen: [] }] };
  const spoor = []; let bewaard = 0;
  const { goedkeuringTrekIn } = require('../server/kern/rtgone-afsluiten')({ S: () => s, save: () => { bewaard++; },
    vind: (l, k) => l.find(x => x.id === String(k || '')), tekst: (v, n = 240) => String(v || '').trim().slice(0, n), nu: () => 1000, log: (...a) => spoor.push(a) });
  assert.equal(goedkeuringTrekIn({ id: 'dec-1', reden: 'x' }, { key: 'user-2', label: 'Ander' }).status, 403, 'een ander niet');
  assert.equal(goedkeuringTrekIn({ id: 'dec-1', reden: 'x' }, { key: null, label: 'Gedeelde kantoorcode' }).status, 403, 'de gedeelde code niet');
  assert.equal(goedkeuringTrekIn({ id: 'dec-1' }, { key: 'user-1', label: 'Aanvrager' }).status, 400, 'niet zonder reden');
  assert.equal(goedkeuringTrekIn({ id: 'dec-2', reden: 'x' }, { key: 'user-1', label: 'Aanvrager' }).status, 400, 'niet na het besluit');
  assert.equal(bewaard, 0);
  const r = goedkeuringTrekIn({ id: 'dec-1', reden: 'Niet meer nodig.' }, { key: 'user-1', label: 'Aanvrager' });
  assert.equal(r.ok, true); assert.equal(s.goedkeuringen[0].status, 'ingetrokken'); assert.equal(s.goedkeuringen[0].intrekReden, 'Niet meer nodig.');
  assert.equal(bewaard, 1); assert.equal(spoor[0][1], 'besluit-ingetrokken');
});
