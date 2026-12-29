'use strict';
/* Kleine voorzieningproeven met de echte agenda en routes, zonder server,
   wereldopbouw of een vervangend oordeel over idempotentie. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { voorzieningVoor } = require('../scripts/lib/idemwereld');
const { draaiIdemproef } = require('../scripts/lib/idemproef');

function wereld() {
  const db = { data: {} }, routes = new Map(), gezien = [];
  const sessies = {
    member: { key: 'demo', codename: 'Gemeten Lid', tier: 'rtg' },
    ander: { key: 'ander', codename: 'Tweede Lid', tier: 'rtg' },
    business: { key: 'zakelijk', codename: 'Zakelijk Lid', tier: 'business' }
  };
  const deps = { db, save() {}, bijeen: async fn => fn(), crypto: require('node:crypto'),
    keyVanCodenaam: async naam => Object.values(sessies).find(s => s.codename === naam),
    codenaamVan: key => Object.values(sessies).find(s => s.key === key)?.codename,
    sseToCustomer() {} };
  const agenda = require('../server/kern/agenda-samenstelling')(deps);
  const app = { post: (pad, ...handlers) => routes.set(pad, handlers) };
  const auth = (req, res, next) => req.session ? next() : res.status(401).json({ error: 'Geen lid' });
  require('../server/routes/agenda')({ app, agenda, auth,
    geenGast: () => false, managerOnly: () => true,
    supplierAuth: (req, res, next) => req.supplier ? next() : res.status(401).json({ error: 'Geen zaak' }) });
  app.post('/api/state', auth, (req, res) => res.json({ state: { user: { codename: req.session.codename } } }));
  const snapshot = () => JSON.stringify(db.data.agendas || {});
  const post = async (pad, lijf, tok, koppen = {}) => {
    const rij = { pad, lijf, tok, koppen, voor: snapshot() };
    gezien.push(rij);
    const req = { body: lijf, session: sessies[tok], supplier: tok === 'supplier' ? { code: 'ZAAK' } : null };
    const antwoord = { status: 200 };
    const res = { status: n => { antwoord.status = n; return res; },
      json: data => { antwoord.data = structuredClone(data); } };
    const handlers = routes.get(pad);
    assert.ok(handlers, 'onbekende fixture-route ' + pad);
    const loop = i => handlers[i] && handlers[i](req, res, () => loop(i + 1));
    await loop(0);
    rij.antwoord = antwoord;
    rij.na = snapshot();
    return { ...antwoord, staat: rij.na };
  };
  return { db, agenda, gezien, post, tokenVoor: rol => rol, w: { anderToken: 'ander', cn1: 'VERKEERD GELDLID', cn2: 'VEROUDERD' }, snapshot };
}

for (const pad of ['/api/agenda/antwoord', '/api/agenda/bewaar', '/api/agenda/uitnodig',
  '/api/agenda/wijzig', '/api/agenda/bereik', '/api/supplier/agenda/wijzig']) {
  test(pad + ': de echte producent krijgt na ijking een geldig vers onderwerp', async () => {
    const w = wereld(), rol = pad.includes('/supplier/') ? 'supplier' : 'member';
    let ijkpunt = w.snapshot();
    const uit = await draaiIdemproef({ post: w.post, tokenVoor: w.tokenVoor,
      routes: [{ methode: 'POST', pad, rol }], pasladder: ['member', 'business'],
      lijfVoor: () => ({ id: 'bestaat-niet', van: 'ongeldig', tot: 'ongeldig', gedaan: true }),
      voorzieningVoor, wereld: w.w,
      herijk: r => { ijkpunt = r.staat; },
      staatVan: r => { const d = r.staat === ijkpunt ? {} : { agendas: 'gewijzigd' }; ijkpunt = r.staat; return d; }
    });
    const rij = uit.perRoute['POST ' + pad];
    assert.equal(rij.voorziening.stand, 'gelukt');
    const metingen = w.gezien.filter(r => r.pad === pad && r.koppen['Idempotency-Key']);
    assert.equal(metingen.length, 3);
    const eerste = metingen[0];
    assert.equal(eerste.antwoord.status, 200, JSON.stringify(eerste.antwoord));
    assert.equal(eerste.tok, rol);
    assert.equal(eerste.lijf.gedaan, undefined, 'plausibele restvelden vervuilen de opdracht niet');
    const maken = w.gezien.findIndex(r => r.pad.endsWith('/agenda/toevoegen'));
    assert.ok(maken >= 0 && maken < w.gezien.indexOf(eerste));
    if (rol === 'member') assert.equal(w.gezien[0].pad, pad, 'de ijkoproep gaat vooraf aan de voorziening');
    if (pad.endsWith('/bereik')) {
      assert.equal(eerste.antwoord.data.items.length, 1);
      assert.deepEqual(rij.opslag.a, {}, 'voorbereiding is geen gemeten gevolg van de leesroute');
    } else {
      assert.notEqual(eerste.voor, eerste.na, 'de eerste meting doet werkelijk agenda-werk');
      assert.deepEqual(rij.opslag.a, { agendas: 'gewijzigd' });
    }
    if (pad.endsWith('/antwoord')) {
      assert.equal(w.db.data.agendas['lid:ander'][0].deelnemers[0].status, 'ja');
      assert.equal(w.db.data.agendas['lid:demo'][0].status, 'ja');
      assert.notEqual(eerste.lijf.id, w.db.data.agendas['lid:ander'][0].id, 'antwoord gebruikt de kopie-ID');
    }
    if (rol === 'supplier') assert.equal(w.db.data.agendas['sup:ZAAK'][0].id, eerste.lijf.id);
  });
}

test('uitnodigingen volgen de werkelijk gekozen actor en niet cn1/cn2 uit de geldwereld', async () => {
  const w = wereld(), ctx = { ...w, rol: 'business' };
  const v = await voorzieningVoor('/api/agenda/antwoord')(ctx);
  assert.equal(v.fout, undefined);
  assert.equal((await w.post('/api/agenda/antwoord', v, 'business')).status, 200);
  assert.equal(w.db.data.agendas['lid:zakelijk'][0].id, v.id);
  assert.equal(w.db.data.agendas['lid:demo'], undefined);
});

test('herhaalde voorbereiding krijgt nieuwe onderwerpen en unieke schrijfsleutels', async () => {
  const w = wereld();
  const maak = voorzieningVoor('/api/agenda/wijzig');
  const a = await maak(w), b = await maak(w);
  assert.notEqual(a.id, b.id);
  const sleutels = w.gezien.filter(r => r.lijf.idem).map(r => r.lijf.idem);
  assert.equal(new Set(sleutels).size, sleutels.length);
});

test('mislukte of ambigue aanmaak levert geen verzonnen ID', async () => {
  for (const antwoord of [() => null, () => ({ status: 503, data: { error: 'Opslag dicht' } }),
    () => ({ status: 200, data: { ok: true, items: [{ id: 'oud', titel: 'oud' }] } }),
    (pad, lijf) => ({ status: 200, data: { ok: true, items: [1, 2].map(n => ({ ...lijf, id: 'dubbel-' + n })) } })]) {
    const v = await voorzieningVoor('/api/agenda/wijzig')({ tokenVoor: () => 'member', post: async (...args) => antwoord(...args) });
    assert.match(v.fout, /agenda\/toevoegen/);
    assert.equal(v.id, undefined);
  }
});

test('ontbrekende actor of tweede lid breekt vóór het schrijven af', async () => {
  const post = async () => { throw new Error('mag niet worden aangeroepen'); };
  assert.match((await voorzieningVoor('/api/agenda/wijzig')({ post, tokenVoor: () => null })).fout, /sessie/);
  for (const w of [{}, { anderToken: 'member' }]) {
    assert.match((await voorzieningVoor('/api/agenda/antwoord')({ post, tokenVoor: () => 'member', w })).fout, /verschillende/);
  }
});

test('ontbrekende codenaam, geweigerde uitnodiging en verkeerde kopie blijven een zichtbare fout', async () => {
  for (const foutPad of ['/api/state', '/api/agenda/uitnodig', '/api/agenda/bereik']) {
    const w = wereld(), echt = w.post;
    w.post = async (pad, ...args) => pad === foutPad
      ? { status: 200, data: { ok: true, items: [{ id: 'vreemd', titel: 'Anders', status: 'uitgenodigd' }] } }
      : echt(pad, ...args);
    if (foutPad === '/api/agenda/uitnodig') w.post = async (pad, ...args) => pad === foutPad
      ? { status: 403, data: { error: 'Geweigerd' } } : echt(pad, ...args);
    const v = await voorzieningVoor('/api/agenda/antwoord')(w);
    assert.ok(v.fout?.includes(foutPad), JSON.stringify(v));
    assert.equal(v.id, undefined);
  }
});
