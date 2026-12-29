'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop, elevateTier } = require('./helper');
const { beleidVoor, NIVEAUS } = require('../server/kern/stuur/beleid');
const { resolveer } = require('../server/kern/stuur/resolver');

const LIJST = '/api/member/bureau/lus/zaken';
const LID = '/api/member/bureau/lus/zaak';
const ZAAK = '/api/supplier/concierge/opdrachten';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-stuur-concierge-'));
let srv, office, lid, ander, gratis, zaakA, zaakB, id, key;
async function api(pad, body = {}, token) {
  const r = await fetch(srv.base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}
const doe = (rol, token, pad, body = {}) => api('/api/' + rol + '/doe', { pad, body }, token);
const kantoor = (pad, body = {}) => api('/api/office/bureau/lus' + pad, { key, id, ...body }, office);
async function nieuwLid(naam, premium = true) {
  const r = await api('/api/auth/register', { name: naam, email: naam + '@voorbeeld.test',
    password: 'geheim123', geboortedatum: '1980-05-05', tier: 'rtg' });
  assert.equal(r.status, 200);
  assert.ok(r.body.token);
  if (premium) await elevateTier(srv.base, r.body.token, 'lifestyle', office);
  return r.body.token;
}
async function leverancier(code) {
  const r = await api('/api/supplier/roster', { code });
  const manager = r.body.staff.find(s => s.role === 'manager');
  assert.ok(manager);
  const login = await api('/api/supplier/login', { code, staffId: manager.id, pin: '1234' });
  assert.ok(login.body.token);
  return login.body.token;
}
test.before(async () => {
  srv = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '', OFFICE_CODE: 'CONCIERGE-TEST' } });
  office = (await api('/api/office/login', { code: 'CONCIERGE-TEST' })).body.token;
  lid = await nieuwLid('concierge-eigen'); ander = await nieuwLid('concierge-ander');
  gratis = await nieuwLid('concierge-zonder-pas', false);
  zaakA = await leverancier('KIKUNOI'); zaakB = await leverancier('ESVEDRA');
  const intake = await api('/api/member/bureau/lus/intake', {
    zin: 'Een verrassingsdiner morgen om 20 uur voor twee personen.',
    sleutel: 'stuur-concierge-case-0123456789'
  }, lid);
  assert.equal(intake.status, 200, JSON.stringify(intake.body));
  id = intake.body.zaak.id;
  const desk = await api('/api/office/bureau', {}, office);
  key = desk.body.zaken.find(z => z.id === id).key;
  assert.equal((await kantoor('/onderdeel', { wat: 'Diner', zaak: 'KIKUNOI', van: '20:00', duurMin: 90 })).status, 200);
  assert.equal((await kantoor('/onderdeel', { wat: 'Boottocht', zaak: 'ESVEDRA', van: '18:00', duurMin: 60 })).status, 200);
});
test.after(() => { stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('conciërgelezen is rolgebonden; menselijke beslissingen blijven buiten Rahul', () => {
  for (const [pad, rol] of [[LID, 'member'], [LIJST, 'member'], [ZAAK, 'supplier']]) {
    assert.equal(beleidVoor(pad, rol).niveau, NIVEAUS.lezen,
      'De aangesloten conciërgeroute moet bereikbaar blijven voor de juiste rol.');
    for (const andereRol of ['member', 'supplier', 'staff', 'office'].filter(r => r !== rol))
      assert.equal(beleidVoor(pad, andereRol).niveau, NIVEAUS.verboden);
  }
  for (const pad of ['/api/member/bureau/lus/beslis', '/api/member/bureau/lus/intake',
    '/api/member/bureau/delegatie/zet', '/api/office/bureau/lus/verstuur', '/api/office/bureau/voortgang'])
    for (const rol of ['member', 'supplier', 'staff', 'office'])
      assert.equal(beleidVoor(pad, rol).niveau, NIVEAUS.verboden, pad + ' / ' + rol);
});

test('Rahul vindt eigen conciërgezaken zonder vooraf bekend zaaknummer of volledig dossier', async () => {
  const voor = (await kantoor('')).body;
  const r = await doe('member', lid, LIJST, { key: 'vreemde-key' });
  assert.equal(r.body.status, 200);
  assert.deepEqual(r.body.antwoord, (await api(LIJST, {}, lid)).body);
  const rij = r.body.antwoord.zaken.find(z => z.id === id);
  assert.ok(rij);
  assert.deepEqual(Object.keys(rij).sort(), ['id', 'titel', 'status'].sort());
  assert.equal((await doe('member', lid, LID, { id: rij.id })).body.antwoord.id, id);
  const leeg = await doe('member', ander, LIJST, { key, id });
  assert.deepEqual(leeg.body.antwoord.zaken, []);
  assert.equal((await doe('member', gratis, LIJST, { tier: 'lifestyle' })).body.status, 403);
  assert.equal((await doe('member', null, LIJST)).status, 401);
  assert.equal((await doe('supplier', zaakA, LIJST)).status, 403);
  assert.deepEqual((await kantoor('')).body, voor);
  assert.equal((await doe('member', lid, LIJST, { offset: -1 })).body.status, 400);
  const kaart = await api('/api/member/doe/kaart', {}, lid);
  assert.ok(kaart.body.paden.includes(LIJST));
});

test('via Rahul dezelfde eigen zaak lezen als rechtstreeks, zonder wijziging of bevestigingsclaim', async () => {
  const voor = (await kantoor('')).body;
  const direct = await api(LID, { id }, lid);
  const via = await doe('member', lid, LID, { id });
  assert.equal(via.status, 200); assert.equal(via.body.status, 200);
  assert.equal(via.body.ok, true);
  assert.deepEqual(via.body.antwoord, direct.body);
  assert.equal(via.body.antwoord.bericht.alles, false, 'geplande onderdelen zijn niet geregeld');
  assert.equal(via.body.goedkeuring, undefined);
  const opnieuw = await doe('member', lid, LID, { id });
  assert.deepEqual(opnieuw.body.antwoord, direct.body);
  assert.deepEqual((await kantoor('')).body, voor, 'lezen mag de zaak niet wijzigen');
  const kaart = await api('/api/member/doe/kaart', {}, lid);
  assert.ok(kaart.body.paden.includes(LID));
  assert.ok(resolveer('Toon de status van mijn conciërgezaak', kaart.body.paden).paden.includes(LID));
});

test('andermans zaak en een ontbrekende zaak zijn gelijk geweigerd; sessie en pas blijven leidend', async () => {
  const vreemde = await doe('member', ander, LID, { id, key, wereld: 'office', tier: 'lifestyle' });
  const ontbreekt = await doe('member', ander, LID, { id: 'bestaat-niet', key });
  assert.equal(vreemde.body.status, 404); assert.equal(vreemde.body.ok, false);
  assert.deepEqual(vreemde.body.antwoord, ontbreekt.body.antwoord);
  const zonderPas = await doe('member', gratis, LID, { id, key, tier: 'lifestyle' });
  assert.equal(zonderPas.body.status, 403); assert.equal(zonderPas.body.ok, false);
  assert.equal((await doe('member', null, LID, { id })).status, 401);
  assert.equal((await doe('supplier', zaakA, LID, { id, key })).status, 403);
});

test('uitvoerders lezen alleen hun eigen projectie, ook bij vervalste organisatievelden', async () => {
  const voor = (await kantoor('')).body;
  for (const [token, eigen, nietEigen, code] of [[zaakA, 'Diner', 'Boottocht', 'ESVEDRA'],
    [zaakB, 'Boottocht', 'Diner', 'KIKUNOI']]) {
    const direct = await api(ZAAK, {}, token);
    const via = await doe('supplier', token, ZAAK, { code, supplierCode: code, key, id });
    assert.equal(via.status, 200); assert.equal(via.body.status, 200); assert.equal(via.body.ok, true);
    assert.deepEqual(via.body.antwoord, direct.body);
    const mijn = via.body.antwoord.opdrachten.filter(o => o.caseRef === id);
    assert.equal(mijn.length, 1); assert.equal(mijn[0].wat, eigen);
    assert.deepEqual(Object.keys(mijn[0]).sort(), ['caseRef', 'onderdeel', 'wat', 'datum', 'van',
      'duurMin', 'personen', 'wensen', 'gelegenheid', 'discreet', 'stand'].sort());
    const tekst = JSON.stringify(via.body.antwoord);
    for (const geheim of [key, nietEigen, 'concierge-eigen@voorbeeld.test']) assert.ok(!tekst.includes(geheim));
    const kaart = await api('/api/supplier/doe/kaart', {}, token);
    assert.ok(kaart.body.paden.includes(ZAAK));
    assert.ok(resolveer('Toon mijn concierge opdrachten', kaart.body.paden).paden.includes(ZAAK));
  }
  assert.deepEqual((await kantoor('')).body, voor);
});

test('Rahul kan geen zaak sluiten, berichten verzenden of een voorstel accepteren', async () => {
  const voor = (await kantoor('')).body;
  for (const pad of ['/api/member/bureau/lus/beslis', '/api/office/bureau/voortgang', '/api/office/bureau/lus/verstuur']) {
    const r = await doe('member', lid, pad, { id, key, status: 'geregeld', akkoord: true });
    assert.equal(r.status, 403);
  }
  assert.deepEqual((await kantoor('')).body, voor);
});


test('herstel blijft zichtbaar in dezelfde zaak; intrekken sluit de uitvoerdersprojectie', async () => {
  const voor = (await kantoor('')).body;
  const onderdeel = voor.zaak.onderdelen.find(o => o.wat === 'Diner');
  assert.equal((await kantoor('/kapot', { onderdeel: onderdeel.id, reden: 'Uitvoerder niet beschikbaar' })).status, 200);
  const eigen = await doe('member', lid, LID, { id });
  assert.equal(eigen.body.antwoord.id, id);
  assert.equal(eigen.body.antwoord.status, 'in herstel');
  assert.equal(eigen.body.antwoord.bericht.alles, false);
  const uitvoerder = await doe('supplier', zaakA, ZAAK);
  const zichtbaar = uitvoerder.body.antwoord.opdrachten.filter(o => o.caseRef === id);
  assert.equal(zichtbaar.length, 1);
  assert.equal(zichtbaar[0].stand, 'kapot', 'historie blijft zichtbaar zonder uitvoeringsbelofte');
  assert.deepEqual(eigen.body.antwoord, (await api(LID, { id }, lid)).body);
  assert.equal((await api('/api/member/bureau/zaak/intrek', { id }, lid)).status, 200);
  const terug = await doe('member', lid, LID, { id });
  assert.equal(terug.body.antwoord.status, 'ingetrokken');
  assert.equal(terug.body.antwoord.bericht.alles, false);
  assert.match(terug.body.antwoord.bericht.tekst, /ingetrokken/);
  assert.match(terug.body.antwoord.bericht.tekst, /niet automatisch geannuleerd/);
  const ingetrokken = await doe('supplier', zaakA, ZAAK);
  assert.equal(ingetrokken.body.antwoord.opdrachten.filter(o => o.caseRef === id).length, 0);
});

test('een eerder geslaagde lezing blijft geen recht na sessie-intrekking', async () => {
  assert.equal((await doe('member', lid, LID, { id })).body.status, 200);
  assert.equal((await api('/api/logout', {}, lid)).status, 200);
  assert.equal((await doe('member', lid, LID, { id })).status, 401);
  assert.equal((await api(LID, { id }, lid)).status, 401);
  assert.equal((await doe('member', lid, LIJST)).status, 401);
});
