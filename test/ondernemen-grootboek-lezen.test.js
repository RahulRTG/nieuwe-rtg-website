'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto'), { EventEmitter } = require('node:events');
const { DatabaseSync } = require('node:sqlite');
const V = require('../server/kern/onderneming/grootboek-vorm');
const PAD = '/api/bedrijf/ondernemen/grootboek/beeld';
const S = require('../server/accounts/state'), oudDb = S.db;
S.db = new DatabaseSync(':memory:');
require('../server/scim/user-sync').geblokkeerd('user-1');
test.after(() => { S.db.close(); S.db = oudDb; });
const bevries = x => { if (x && typeof x === 'object') { Object.values(x).forEach(bevries); Object.freeze(x); } return x; };
const data = () => ({
  tenants: {}, werkruimtes: { A: { code: 'A', entiteitId: 'E1', leden: {
    L1: { id: 'L1', rtgKey: 'user-1', status: 'actief', rollen: [{ id: 'financieel' }] }
  }, uitgaven: {} } },
  concern: { entiteiten: { E1: { id: 'E1', onderneming: 'O1', eigenaar: 'user-1' } } },
  ondernemingen: [{ id: 'O1', supplierCode: 'S1', eigenaar: 'user-1' }],
  suppliers: [{ code: 'S1', name: 'Zaak' }], facturen: [], bankBoekingen: [],
  bankRekeningen: { IBAN1: { iban: 'IBAN1', codenaam: 'entiteit:E1' } }, bankSaldi: { IBAN1: 0 }
});
function omgeving(d = data(), productie = true) {
  const routes = new Map(), verversingen = [], app = { post: (pad, fn) => routes.set(pad, fn) };
  const db = { data: d, verversVerzoekCollectie: async (naam, opties) => {
    verversingen.push({ naam, opties }); if (o.bijVervers) o.bijVervers(naam);
  } };
  const save = () => assert.fail('Een grootboeklezing schrijft geen domeinbron');
  const schoon = (s, n) => String(s || '').slice(0, n);
  const findSupplier = code => db.data.suppliers.find(s => s.code === code);
  // user-1 staat in het personeelsregister als beheerder van S1 (kern/onderneming/zaakband.js)
  const deps = { db, save, crypto, schoon, findSupplier, beheertZaak: (code, key) => code === 'S1' && key === 'user-1', ordersVanZaak: () => [], boekingenVanZaak: () => [],
    betaalOpdrachten: { registreerTeruggang() {} } };
  const kern = { ...require('../server/kern/bank')(deps),
    ...require('../server/kern/onderneming')({ ...deps, bankAfschrift: b => kern.bank.entiteitBoekhoudAfschrift(b) }),
    concernWerk: require('../server/kern/concern')(deps), findSupplier };
  const identiteit = require('../server/bedrijf/productie-identiteit')({ db, productie });
  const oudEnv = process.env.NODE_ENV; process.env.NODE_ENV = productie ? 'production' : 'test';
  let ctx;
  try {
    const deuren = require('../server/bedrijf/deuren')({ kern, W: () => db.data.werkruimtes,
      eigenVeld: (x, k) => Object.hasOwn(x, k) ? x[k] : null,
      sleutels: { beheerVan: () => true, lidVan: w => ({ l: w.leden.L1 }) } });
    ctx = { app, db, kern, save, schoon, ...deuren, productieIdentiteit: identiteit,
      dag: () => '2026-12-16', nu: () => '2026-12-16T12:00:00Z' };
    Object.assign(ctx, require('../server/bedrijf/rollen')(ctx));
  } finally { if (oudEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oudEnv; }
  require('../server/bedrijf/ondernemen-grootboek')(ctx);
  const caches = [require('../server/lib/idem-poort')(),
    require('../server/lib/dubbeltik').maakDubbeltik({ overslaan: req => require('../server/opzet/geldwegen').slaOver(req.path) }).middleware(),
    require('../server/middleware/idempotentie')()];
  const o = { db, kern, ctx, routes, verversingen, bijVervers: null,
    async lees(body = {}, sessie = { key: 'user-1', account: { actief: 1 } }) {
      const req = { body: { werkruimte: 'A', periode: '2026-01', idem: 'zelfde-leesvraag', ...body },
        path: PAD, url: PAD, method: 'POST', session: sessie, ip: '127.0.0.1',
        get: naam => ({ 'idempotency-key': 'dezelfde-header', authorization: 'test-sessie' })[naam.toLowerCase()] };
      const res = new EventEmitter(); res.statusCode = 200; res.headers = {};
      res.set = (naam, waarde) => { res.headers[naam.toLowerCase()] = waarde; return res; };
      res.get = naam => res.headers[naam.toLowerCase()];
      res.status = status => { res.statusCode = status; return res; };
      res.json = antwoord => { res.body = antwoord; res.emit('finish'); return res; };
      let n = 0;
      const route = () => productie ? identiteit.laadContext(req, res, () => routes.get(PAD)(req, res)) : routes.get(PAD)(req, res);
      const next = () => n < caches.length ? caches[n++](req, res, next) : route();
      await next(); return res;
    }
  };
  return o;
}
const factuur = extra => ({ id: 'F1', nummer: '2026-1', datum: '2026-01-01', totaal: 121,
  subtotaal: 100, btwBedrag: 21, betaald: false, verkoper: { code: 'S1' }, ...extra });
function voeg(gb, inhoud) {
  const r = { ...inhoud, id: 'G' + gb.journaal.length, at: '2026-03-01T00:00:00Z', vorigeHash: gb.journaal.at(-1)?.hash || null };
  r.hash = V.hash(r); gb.journaal.push(r); return r;
}

test('werkelijke domeinmontage leest via geldpoort en eigenaar; acht bronnen vers en geen schrijf-API', async () => {
  const d = data(), o = omgeving(d); bevries(d);
  const r = await o.lees();
  assert.equal(r.statusCode, 200); assert.equal(r.body.entiteitId, 'E1');
  assert.equal(r.body.magSchrijven, false); assert.equal(r.headers['cache-control'], 'private, no-store');
  assert.ok(r.body.controle.open.some(x => x.soort === 'opening-ontbreekt'));
  assert.deepEqual(o.verversingen.filter(x => x.opties?.bewaarLezing).map(x => x.naam),
    ['werkruimtes', 'concern', 'ondernemingen', 'suppliers', 'facturen', 'bankBoekingen', 'bankSaldi', 'bankRekeningen']);
  assert.equal(o.kern.ondernemingGrootboekBoek, undefined); assert.equal(o.kern.ondernemingGrootboekVoorbeeld, undefined);
  assert.equal(o.routes.has(PAD.replace('/beeld', '/boek')), false);
  assert.equal(o.routes.has(PAD.replace('/beeld', '/voorbeeld')), false);
  assert.equal(Object.hasOwn(d.ondernemingen[0], 'grootboek'), false);
});

test('geldrecht, rolvenster, intern lidmaatschap en persoonlijke eigenaar zijn elk verplicht', async () => {
  for (const verander of [d => { d.werkruimtes.A.leden.L1.rollen = []; },
    d => { d.werkruimtes.A.leden.L1.rollen[0].tot = '2026-12-15'; },
    d => { d.werkruimtes.A.leden.L1.extern = true; },
    d => { d.concern.entiteiten.E1.eigenaar = d.ondernemingen[0].eigenaar = 'user-2'; }]) {
    const d = data(); verander(d); const r = await omgeving(bevries(d)).lees();
    assert.equal(r.statusCode, 403); assert.equal(r.body.bronnen, undefined);
  }
  assert.equal((await omgeving(data(), false).lees({ beheerToken: 'gedeeld' })).statusCode, 403);
});

test('verkeerde, verdwenen en dubbelzinnige ketenschakels geven geen gegevens prijs', async () => {
  for (const verander of [d => { d.werkruimtes.A.entiteitId = 'E2'; },
    d => { d.concern.entiteiten.E1.eigenaar = 'user-2'; },
    d => { d.ondernemingen.push({ ...d.ondernemingen[0] }); },
    d => { delete d.concern; }, d => { delete d.ondernemingen; }]) {
    const d = data(); verander(d); const r = await omgeving(bevries(d)).lees();
    assert.equal(r.statusCode, 409); assert.equal(r.body.bronnen, undefined);
  }
  // een zaak waar hij geen beheerder (meer) van is, en een zaak die weg is: geweigerd, met uitleg en zonder boeken
  for (const verander of [d => { d.ondernemingen[0].supplierCode = 'S2'; }, d => { d.suppliers = []; }]) {
    const d = data(); verander(d); const r = await omgeving(bevries(d)).lees();
    assert.equal(r.statusCode, 403); assert.match(r.body.error, /beheerder/); assert.equal(r.body.bronnen, undefined);
  }
  const d = data(); d.facturen.push(factuur(), factuur({ id: 'GEHEIM', verkoper: { code: 'S2' } }));
  const r = await omgeving(bevries(d)).lees({ ondernemingId: 'O2', entiteitId: 'E2', code: 'S2' });
  assert.deepEqual(r.body.bronnen.map(x => x.id), ['f:F1']); assert.equal(r.body.ondernemingId, 'O1');
});

test('een tijdens bronverversing ingetrokken rol of lidstatus overschrijft oude productiecontext', async () => {
  for (const status of ['rol', 'lid', 'tenant']) {
    const o = omgeving(); let n = 0;
    o.bijVervers = naam => { if (naam !== 'werkruimtes' || ++n !== 2) return;
      const nieuw = structuredClone(o.db.data);
      if (status === 'rol') nieuw.werkruimtes.A.leden.L1.rollen = [];
      if (status === 'lid') nieuw.werkruimtes.A.leden.L1.status = 'uitdienst';
      if (status === 'tenant') nieuw.tenants.T1 = { werkruimtes: ['A'], actief: false };
      o.db.data = bevries(nieuw);
    };
    assert.equal((await o.lees()).statusCode, 403);
  }
});

test('drie antwoordcaches bewaren geen eerdere toegang bij dezelfde header en body', async () => {
  const o = omgeving(); assert.equal((await o.lees()).statusCode, 200);
  o.db.data.werkruimtes.A.leden.L1.rollen = [];
  const r = await o.lees(); assert.equal(r.statusCode, 403); assert.equal(r.body.herhaald, undefined);
});

test('account, dubbele lididentiteit, SCIM-intrekking en onleesbare bron sluiten de route', async () => {
  const o = omgeving(); assert.equal((await o.lees({}, { key: 'user-1', account: { actief: 0 } })).statusCode, 401);
  o.db.data.werkruimtes.A.leden.L2 = { ...o.db.data.werkruimtes.A.leden.L1 };
  assert.equal((await o.lees()).statusCode, 403); delete o.db.data.werkruimtes.A.leden.L2;
  S.db.prepare('INSERT INTO scim_user_deprovision (org,user_id,created_at,updated_at) VALUES (?,?,?,?)').run('T1', '1', 'nu', 'nu');
  try { assert.equal((await o.lees()).statusCode, 403); }
  finally { S.db.prepare('DELETE FROM scim_user_deprovision').run(); }
  o.bijVervers = naam => { if (naam === 'facturen') throw new Error('opslag onbereikbaar'); };
  assert.equal((await o.lees()).statusCode, 503);
});

test('factuur- en uitgaveopgaven volgen de maandgrens van het huis zonder betaalstatus te veranderen', async () => {
  const d = data(); d.facturen = [factuur({ betaald: true, betaaldAt: '2026-02-01T00:30:00Z' })];
  d.werkruimtes.A.uitgaven.U1 = { id: 'U1', at: '2026-01-10T00:00:00Z', waardeCenten: 500,
    betaald: { at: '2026-02-01T00:30:00+01:00' } };
  const voor = structuredClone(d), o = omgeving(bevries(d));
  const jan = (await o.lees()).body, feb = (await o.lees({ periode: '2026-02' })).body;
  assert.equal(jan.controle.aansluitingen.find(x => x.rekening === '1100').bronSaldo, 12100);
  assert.equal(feb.controle.aansluitingen.find(x => x.rekening === '1100').bronSaldo, 0);
  // half een 's nachts op 1 februari in Nederland is nog 31 januari in UTC; de Nederlandse dag telt, net als bij f.datum
  assert.equal(jan.controle.aansluitingen.find(x => x.rekening === '1600').bronSaldo, 500);
  assert.equal(feb.controle.aansluitingen.find(x => x.rekening === '1600').bronSaldo, 0);
  assert.deepEqual(d, voor);
});

test('ongeldige betaald.at wordt nooit 1970, volledig betaald of een ongecontroleerde uitzondering', async () => {
  for (const at of [undefined, null, 0, true, [], {}, '', '2026-02-30T00:00:00Z', '2026-01-10', '2025-12-31T23:59:59Z']) {
    const d = data(); d.werkruimtes.A.uitgaven.U1 = { id: 'U1', at: '2026-01-10T00:00:00Z', waardeCenten: 500, betaald: { at } };
    const r = await omgeving(bevries(d)).lees(); assert.equal(r.statusCode, 200);
    assert.equal(r.body.controle.aansluitingen.find(x => x.rekening === '1600').bronSaldo, null);
    assert.ok(r.body.controle.open.some(x => x.soort === 'subadministratieverschil'));
  }
});

test('afgerond, ontbrekend of afwijkend banksaldo levert in de aangesloten keten geen volledig afschrift', async () => {
  for (const saldo of [undefined, null, 0.1, '0', 1]) {
    const d = data(); d.bankSaldi.IBAN1 = saldo;
    const r = await omgeving(bevries(d)).lees();
    assert.equal(r.statusCode, 200); assert.ok(r.body.controle.open.some(x => x.soort === 'bankverschil'));
    assert.equal(r.body.controle.banken[0].bronEind, null);
  }
});

test('beschadigd journaal en verkeerde entiteitsbinding worden vóór berekening geweigerd', async () => {
  for (const grootboek of [{ entiteitId: 'E2', journaal: [] }, { entiteitId: 'E1', journaal: [null] },
    { entiteitId: 'E1', journaal: [{ id: 'G1', soort: 'opening', datum: null, regels: [] }] },
    { entiteitId: 'E1', journaal: 'geen lijst' }]) {
    const d = data(); d.ondernemingen[0].grootboek = grootboek;
    assert.equal((await omgeving(bevries(d)).lees()).statusCode, 409);
  }
});

test('late tegenboeking wist de oorspronkelijke maand niet uit', async () => {
  const d = data(), gb = { entiteitId: 'E1', journaal: [] }; d.ondernemingen[0].grootboek = gb;
  voeg(gb, { soort: 'opening', datum: '2026-01-01', regels: [], nulsaldo: true });
  const eerste = voeg(gb, { soort: 'boeking', datum: '2026-01-10', regels: [
    { rekening: '1100', debetMinor: 100, creditMinor: 0 }, { rekening: '8000', debetMinor: 0, creditMinor: 100 } ] });
  voeg(gb, { soort: 'boeking', datum: '2026-02-01', tegenboekingVan: eerste.id,
    regels: eerste.regels.map(x => ({ ...x, debetMinor: x.creditMinor, creditMinor: x.debetMinor })) });
  const o = omgeving(bevries(d)), jan = (await o.lees()).body, feb = (await o.lees({ periode: '2026-02' })).body;
  assert.equal(jan.controle.balans.find(x => x.code === '1100').saldoMinor, 100);
  assert.equal(feb.controle.balans.find(x => x.code === '1100').saldoMinor, 0);
  assert.deepEqual(V.actief(gb, '2026-01').map(x => x.id), ['G0', 'G1']);
  assert.ok(jan.journaal.every(x => x.magTegenboeken === false));
});

test('een aansluitend grootboek verbindt factuur, ontvangst en bankbron zonder mutaties', async () => {
  const d = data(); d.facturen = [factuur({ betaald: true, betaaldAt: '2026-01-20T12:00:00Z' })];
  d.bankBoekingen = [{ id: 'B1', van: 'extern:sepa', naar: 'IBAN1', centen: 12100, at: Date.parse('2026-01-20T12:00:00Z') }];
  d.bankSaldi.IBAN1 = 12100;
  const o = omgeving(d), gb = { entiteitId: 'E1', journaal: [] }; d.ondernemingen[0].grootboek = gb;
  const bronnen = require('../server/kern/onderneming/grootboek-bronnen').grootboekBronnen({
    facturen: d.facturen, werkruimtes: [d.werkruimtes.A], code: 'S1', entiteitId: 'E1', tot: '2026-01-31',
    bank: o.kern.bank.entiteitBoekhoudAfschrift({ entiteitId: 'E1', van: '2026-01-01', tot: '2026-12-16' })
  });
  voeg(gb, { soort: 'opening', datum: '2026-01-01', regels: [], nulsaldo: true });
  const onaf = await o.lees();
  assert.ok(onaf.body.controle.open.length >= 1, 'zonder de boekingen staan dezelfde bronnen nog open');
  for (const s of bronnen) voeg(gb, { soort: 'boeking', datum: s.datum,
    bron: { id: s.id, bronVersie: s.bronVersie }, regels: s.soort === 'factuur' ? s.regels : [
      { rekening: '1000', debetMinor: 12100, creditMinor: 0 }, { rekening: '1100', debetMinor: 0, creditMinor: 12100 }
    ] });
  const voor = structuredClone(d); bevries(d);
  const r = await o.lees(); assert.equal(r.statusCode, 200);
  assert.deepEqual(r.body.controle.open, []); assert.equal(r.body.controle.integriteit, true);
  assert.equal(r.body.controle.banken[0].bronEind, 12100);
  assert.equal(r.body.controle.aansluitingen.find(x => x.rekening === '1100').verschil, 0);
  assert.equal(r.body.controle.balans.find(x => x.code === '8000').saldoMinor, -10000);
  assert.deepEqual(d, voor);
});

test('onmogelijke maanden, toekomstige maanden en ongeldige paginaposities worden geweigerd', async () => {
  const o = omgeving(bevries(data()));
  for (const b of [{ periode: '2026-13' }, { periode: '9999-12' }, { periode: '1899-12' },
    { periode: '' }, { offset: -1 }, { bronOffset: '0' }]) assert.equal((await o.lees(b)).statusCode, 400);
});

test('opening begrenst de historie; bestaande externe afschriftopgaven blijven leesbaar', async () => {
  const d = data(), gb = { entiteitId: 'E1', journaal: [] }; d.ondernemingen[0].grootboek = gb;
  voeg(gb, { soort: 'opening', datum: '2026-01-01', regels: [
    { rekening: '1010', debetMinor: 100, creditMinor: 0 }, { rekening: '2000', debetMinor: 0, creditMinor: 100 }
  ] });
  const vooraf = await omgeving(d).lees();
  assert.ok(vooraf.body.controle.open.length >= 1, 'voor het afsluiten is er nog iets open');
  voeg(gb, { soort: 'afsluiten', periode: '2026-01', controle: { bronVersie: 'bewaarde-bronversie' },
    opgaven: [{ rekening: '1010', beginMinor: 100, eindMinor: 100, referentie: 'Afschrift-2026-01' }] });
  const o = omgeving(d); assert.equal((await o.lees({ periode: '2025-12' })).statusCode, 400);
  const r = await o.lees(); assert.equal(r.statusCode, 200); assert.equal(r.body.gesloten, true);
  assert.deepEqual(r.body.controle.open, []);
  voeg(gb, { soort: 'opening', datum: '2026-02-01', regels: [], nulsaldo: true });
  assert.equal((await o.lees()).statusCode, 409);
});
