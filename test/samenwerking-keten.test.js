'use strict';
/* Echte HTTP-keten en echte facturatiemotor, uitsluitend in een wegwerpopslag.
   Externe publicatie en bankbetaling worden NIET nagebootst als bewijs. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop } = require('./helper');
let srv, base, maker, klant, buiten, medewerker;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-makersketen-'));
async function post(pad, body, token) {
  const res = await fetch(base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
    ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  return { status: res.status, body: await res.json() };
}
async function login(code, rol = 'manager') {
  const r = await post('/api/supplier/roster', { code });
  const wie = r.body.staff.find(x => x.role === rol);
  if (!wie) return null;
  return (await post('/api/supplier/login', { code, staffId: wie.id, pin: rol === 'manager' ? '1234' : '5678' })).body.token;
}
async function open() {
  srv = await startServer({ env: { RTG_DATA_DIR: dir, SMTP_URL: '' } }); base = srv.base;
  maker = await login('LUMINA'); klant = await login('KIKUNOI'); buiten = await login('PONTO'); medewerker = await login('LUMINA', 'staff');
}
test.before(open);
test.after(() => stop(srv && srv.child));

test('complete makersketen met echte factuur, herstart, isolatie en terugweg', async () => {
  const v = await post('/api/supplier/samenwerking/voorstel', { naarCode: 'KIKUNOI', bericht: 'Gezamenlijke filmproductie', budget: 120 }, maker);
  assert.equal(v.status, 200); const id = v.body.id;
  assert.equal((await post('/api/supplier/samenwerking/beslis', { id, actie: 'accepteren' }, klant)).status, 200);
  const lees = async token => (await post('/api/supplier/samenwerking/dossier', { id }, token || maker)).body.dossier;
  async function actie(token, actie, invoer = {}) {
    const d = await lees(token);
    return post('/api/supplier/samenwerking/uitvoering', { id, actie, revisie: d.revisie, idempotencyKey: crypto.randomUUID(), ...invoer }, token);
  }
  assert.equal((await post('/api/supplier/samenwerking/dossier', { id }, buiten)).status, 404);
  assert.equal((await post('/api/supplier/samenwerking/afschrift', { id }, buiten)).status, 404);
  if (medewerker) assert.equal((await post('/api/supplier/samenwerking/uitvoering', { id, actie: 'afspraak' }, medewerker)).status, 403);
  const a = await actie(maker, 'afspraak', { doel: 'Film voor première', afspraak: 'Eén montage, één herziening. Beide partijen beoordelen de afgesproken versie.',
    uitvoerder: 'LUMINA', beoordelaar: 'KIKUNOI', bedragCenten: 12000, gebruik: ['publicatie'], kanalen: 'Eigen website', gebied: 'Nederland',
    credits: 'Lumina: productie', bronverklaring: 'Eigen werk; verklaring door de maker, geen onafhankelijke verificatie.' });
  assert.equal(a.status, 200, JSON.stringify(a.body));
  let d = await lees();
  for (const t of [maker, klant]) {
    const r = await actie(t, 'akkoord', { versie: 1, hash: d.afspraak.hash, bevestig: true });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
  assert.equal((await actie(maker, 'opleveren', { versie: 1, bron: 'https://voorbeeld.test/montage', beschrijving: 'Definitieve montage' })).status, 200);
  assert.equal((await actie(maker, 'beoordelen', { versie: 1, levering: 1, keuze: 'aanvaarden', toelichting: 'Eigen werk' })).status, 403);
  assert.equal((await actie(klant, 'beoordelen', { versie: 1, levering: 1, keuze: 'aanvaarden', toelichting: 'Voldoet aan afspraak' })).status, 200);
  assert.equal((await actie(maker, 'publicatie', { versie: 1, levering: 1, gebruik: 'publicatie', bron: 'https://voorbeeld.test/premiere', kanaal: 'Eigen website', bevestig: true })).status, 200);
  d = await lees();
  const boek = { id, actie: 'factureren', revisie: d.revisie, idempotencyKey: crypto.randomUUID(), versie: 1, bevestig: true };
  let f = await post('/api/supplier/samenwerking/uitvoering', boek, maker);
  assert.equal(f.status, 200, JSON.stringify(f.body));
  d = await lees(); assert.equal(d.financieel.status, 'openstaand');
  const fid = d.financieel.factuurId;
  const facturen = (await post('/api/supplier/facturen/mijn', {}, maker)).body;
  assert.equal(facturen.verkocht.filter(x => x.ref === id + ':v1').length, 1);
  assert.equal(facturen.verkocht.find(x => x.id === fid).totaal, 120);
  await stop(srv.child); await open();
  f = await post('/api/supplier/samenwerking/uitvoering', boek, maker);
  assert.equal(f.status, 200); assert.equal(f.body.herhaald, true, 'herhaling na procesherstart');
  assert.equal((await lees()).financieel.factuurId, fid);
  assert.equal((await post('/api/supplier/facturen/betaald', { id: fid, betaald: true }, klant)).status, 403);
  assert.equal((await post('/api/supplier/facturen/betaald', { id: fid, betaald: true }, maker)).status, 200);
  assert.equal((await lees()).financieel.status, 'ontvangst-verklaard');
  await post('/api/supplier/facturen/betaald', { id: fid, betaald: false }, maker);
  assert.equal((await lees()).financieel.status, 'openstaand');
  assert.equal((await actie(klant, 'intrekken', { versie: 1, reden: 'Gebruik wordt betwist' })).status, 200);
  assert.equal((await lees()).gebruik.beschikbaar, false);
  const af = await post('/api/supplier/samenwerking/afschrift', { id }, maker);
  assert.equal(af.body.dossier.intrekkingen.length, 1);
  assert.equal(af.body.dossier.financieel.status, 'openstaand');
});
