'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { voorzieningVoor } = require('../scripts/lib/idemwereld');
const { draaiIdemproef } = require('../scripts/lib/idemproef');

function wereld() {
  const db = { data: { suppliers: [{ code: 'ECHTE-ZAAK', name: 'Zaak uit de catalogus' }] } };
  const routes = new Map(), gezien = [];
  const app = { post: (pad, ...handlers) => routes.set(pad, handlers) };
  const auth = (req, res, next) => req.session ? next() : res.status(401).json({ error: 'Geen lid' });
  const kern = { app, auth, db, save() {}, crypto: require('node:crypto'),
    findSupplier: code => db.data.suppliers.find(s => s.code === code),
    notifySupplier() {}, sseToSupplier() {}, liveCodename: s => s.key,
    idGeverifieerd: () => { throw new Error('Zorgdeur valt buiten de locatieproef'); },
    fluister: {}, ervaringLid: { isFavoriet: () => false }, transactiesLid: {},
    publicSupplier: s => s, salonZichtbaar: () => true };
  Object.assign(kern, require('../server/kern/gastzorg')(kern));
  require('../server/routes/member/persoonlijk')(kern);
  require('../server/routes/member/boeken')(kern);
  const snapshot = () => JSON.stringify(db.data.locatieDelen || []);
  const post = async (pad, lijf, tok, koppen = {}) => {
    const rij = { pad, lijf, tok, koppen, voor: snapshot() };
    gezien.push(rij);
    const req = { body: lijf, session: ['member', 'business', 'ander'].includes(tok) ? { key: tok, tier: 'rtg' } : null };
    const antwoord = { status: 200 };
    const res = { status: n => { antwoord.status = n; return res; }, json: data => { antwoord.data = structuredClone(data); } };
    const handlers = routes.get(pad);
    assert.ok(handlers, 'onbekende fixture-route ' + pad);
    const loop = i => handlers[i] && handlers[i](req, res, () => loop(i + 1));
    await loop(0);
    rij.antwoord = antwoord; rij.na = snapshot();
    return { ...antwoord, staat: rij.na };
  };
  return { db, gezien, post, tokenVoor: rol => rol, snapshot };
}

for (const pad of ['/api/locatie/deel', '/api/locatie/stop']) {
  test(pad + ': verse toestemming na de ijkoproep, via echte routes en producent', async () => {
    const w = wereld();
    const oud = await w.post('/api/locatie/deel', { supplierCode: 'ECHTE-ZAAK' }, 'member');
    const vreemd = await w.post('/api/locatie/deel', { supplierCode: 'ECHTE-ZAAK' }, 'ander');
    w.gezien.length = 0;
    let ijkpunt = w.snapshot();
    const uit = await draaiIdemproef({ post: w.post, tokenVoor: w.tokenVoor,
      routes: [{ methode: 'POST', pad, rol: 'member' }], pasladder: ['member', 'business'],
      lijfVoor: () => ({ supplierCode: 'ECHTE-ZAAK', id: oud.data.deel.id, onbekend: true }),
      voorzieningVoor,
      herijk: r => { ijkpunt = r.staat; },
      staatVan: r => { const d = r.staat === ijkpunt ? {} : { locatieDelen: 'gewijzigd' }; ijkpunt = r.staat; return d; }
    });
    const rij = uit.perRoute['POST ' + pad];
    assert.equal(rij.voorziening.stand, 'gelukt');
    const metingen = w.gezien.filter(r => r.pad === pad && r.koppen['Idempotency-Key']);
    assert.equal(metingen.length, 3);
    const eerste = metingen[0];
    assert.equal(eerste.antwoord.status, 200);
    assert.notEqual(eerste.antwoord.data.deel.id, oud.data.deel.id);
    assert.notEqual(eerste.voor, eerste.na, 'de echte meting maakt of stopt een deling');
    assert.deepEqual(rij.opslag.a, { locatieDelen: 'gewijzigd' });
    assert.equal(eerste.lijf.onbekend, undefined);
    assert.equal(w.gezien[0].pad, pad, 'de ijking komt vóór de voorziening');
    assert.equal(w.gezien[1].pad, '/api/suppliers');
    assert.equal(w.db.data.locatieDelen.find(d => d.id === vreemd.data.deel.id).status, 'actief', 'deling ander lid blijft ongemoeid');
  });
}

test('herhaalde stopvoorziening maakt verschillende delingen voor de gekozen actor', async () => {
  const w = wereld(), ctx = { ...w, rol: 'business' }, maak = voorzieningVoor('/api/locatie/stop');
  const a = await maak(ctx), b = await maak(ctx);
  assert.notEqual(a.id, b.id);
  assert.ok(w.db.data.locatieDelen.every(d => d.key === 'business'));
  assert.equal(w.db.data.locatieDelen.find(d => d.id === a.id).status, 'gestopt');
  assert.equal(w.db.data.locatieDelen.find(d => d.id === b.id).status, 'actief');
  const sleutels = w.gezien.filter(r => r.lijf.idem).map(r => r.lijf.idem);
  assert.equal(new Set(sleutels).size, sleutels.length);
});

test('zonder actor, bestaande zaak of leesbare delingen komt geen deelsucces terug', async () => {
  const zonderActor = await voorzieningVoor('/api/locatie/deel')({ tokenVoor: () => null, post: async () => { throw new Error('geen route verwacht'); } });
  assert.match(zonderActor.fout, /sessie/);
  for (const [pad, antwoord] of [
    ['/api/suppliers', { status: 200, data: { suppliers: [] } }],
    ['/api/suppliers', { status: 503, data: { error: 'Dicht', suppliers: [{ code: 'NEP' }] } }],
    ['/api/locatie/mijn', { status: 200, data: {} }],
    ['/api/locatie/mijn', { status: 401, data: { actief: [] } }]
  ]) {
    const w = wereld(), echt = w.post;
    const v = await voorzieningVoor('/api/locatie/deel')({ ...w, post: (p, ...args) => p === pad ? antwoord : echt(p, ...args) });
    assert.ok(v.fout?.includes(pad));
    assert.equal(v.supplierCode, undefined);
    assert.equal(w.db.data.locatieDelen, undefined);
  }
});

test('onbevestigde opruiming geeft geen toestemming om door te meten', async () => {
  for (const antwoord of [null, { status: 503, data: { error: 'Dicht' } },
    { status: 200, data: { ok: true, deel: { id: 'vreemd', status: 'gestopt' } } }]) {
    const w = wereld();
    await w.post('/api/locatie/deel', { supplierCode: 'ECHTE-ZAAK' }, 'member');
    const echt = w.post;
    const v = await voorzieningVoor('/api/locatie/stop')({ ...w, post: (p, ...args) => p === '/api/locatie/stop' ? antwoord : echt(p, ...args) });
    assert.match(v.fout, /locatie\/stop/);
    assert.equal(v.id, undefined);
    assert.equal(w.db.data.locatieDelen.length, 1);
  }
});

test('een ontbrekende, verkeerde of hergebruikte deel-ID is geen vers stoponderwerp', async () => {
  for (const mode of ['ontbreekt', 'zaak', 'status', 'hergebruikt']) {
    const w = wereld();
    const oud = await w.post('/api/locatie/deel', { supplierCode: 'ECHTE-ZAAK' }, 'member');
    const echt = w.post;
    const v = await voorzieningVoor('/api/locatie/stop')({ ...w, post: (p, ...args) => p === '/api/locatie/deel'
      ? { status: 200, data: { ok: true, deel: { id: mode === 'ontbreekt' ? null : mode === 'hergebruikt' ? oud.data.deel.id : 'nieuw',
        supplierCode: mode === 'zaak' ? 'VREEMD' : 'ECHTE-ZAAK', status: mode === 'status' ? 'gestopt' : 'actief' } } }
      : echt(p, ...args) });
    assert.match(v.fout, /locatie\/deel/);
    assert.equal(v.id, undefined);
  }
});
