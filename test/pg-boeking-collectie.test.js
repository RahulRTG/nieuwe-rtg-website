/* Protocolproeven met een fakepool: echte collectie-/auditcode, nagebootste
   SQL-transacties. Dit bewijst geen PG-slotsluiting, duurzaamheid of crashherstel.
   De afzonderlijke boeking-collectie.pg.test.js gebruikt echte PostgreSQL. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const kopie = v => JSON.parse(JSON.stringify(v));
const keten = require('../server/lib/keten');
const rij = (ref, extra = {}) => ({ ref, supplierCode: 'PG-VAK', customerKey: 'lid:' + ref,
  service: { id: 'uur', duurMin: 60 }, wanneer: '2027-01-04 09:00', price: 25,
  status: 'wacht-op-betaling', paid: false, ...extra });

function spoor(data, wat) {
  const lijst = kopie(data.handelingLog);
  keten.noteerIn(lijst, { at: '2026-12-20T12:00:00.000Z', wie: 'fixture',
    pad: '/api/boeking-collectieproef', stand: 'vastgelegd', wat }, 50000);
  return { geschreven: false, wijzigingen: [{ sleutel: 'handelingLog', basisBestaat: true,
    basisJson: JSON.stringify(data.handelingLog), waardeBestaat: true, waardeJson: JSON.stringify(lijst) }] };
}

function fixture(basis, lokaal, actueel, sleutel = 'boekingen') {
  const calls = [], data = { [sleutel]: kopie(lokaal), handelingLog: [] };
  const maps = Object.fromEntries(['toegepast', 'laatsteJson', 'laatsteGrootte',
    'laatsteLengte', 'laatsteCheck'].map(k => [k, new Map()]));
  let fysiek = new Map([[sleutel, { val: JSON.stringify(actueel), ver: 2, weg: false }],
    ['handelingLog', { val: '[]', ver: 1, weg: false }]]), transactie, versie = 10, vrij = 0;
  const fout = { audit: false };
  for (const [k, waarde] of [[sleutel, basis], ['handelingLog', []]]) {
    const json = JSON.stringify(waarde);
    maps.toegepast.set(k, 1); maps.laatsteJson.set(k, json);
    maps.laatsteGrootte.set(k, json.length); maps.laatsteLengte.set(k, Object.keys(waarde).length);
    maps.laatsteCheck.set(k, 17);
  }
  const client = {
    release() { vrij++; },
    async query(sql, args = []) {
      sql = sql.trim().replace(/\s+/g, ' '); calls.push([sql, kopie(args)]);
      if (sql === 'BEGIN') { assert.equal(transactie, undefined); transactie = new Map(kopie([...fysiek])); }
      else if (sql === 'ROLLBACK') transactie = undefined;
      else if (sql === 'COMMIT') { assert.ok(transactie); fysiek = transactie; transactie = undefined; }
      else {
        assert.ok(transactie, 'alle opslag-I/O hoort bij de nagebootste transactie');
        if (sql.startsWith('SELECT pg_advisory_xact_lock')) return { rows: [] };
        if (/^SELECT val, ver, weg FROM kv WHERE key\s*=\s*\$1 FOR UPDATE$/.test(sql))
          return { rows: transactie.has(args[0]) ? [kopie(transactie.get(args[0]))] : [] };
        if (sql === "SELECT nextval('kv_ver_seq') AS v") return { rows: [{ v: ++versie }] };
        if (sql.startsWith('INSERT INTO kv(')) {
          if (args[0] === 'handelingLog' && fout.audit) throw Error('fakepool auditwrite geweigerd');
          transactie.set(args[0], { val: args[1], ver: args[2], weg: false });
        } else if (!sql.startsWith('SELECT pg_notify')) throw Error('Niet gemodelleerde SQL: ' + sql);
      }
      return { rows: [] };
    }
  };
  const ctx = { pool: { connect: async () => client }, uitStore: v => v, naarStore: v => v, ...maps };
  const { schrijver } = require('../server/pg/verzoektransactie')(ctx);
  const pg = require('../server/pg/collectietransactie')(ctx, schrijver);
  return { pg, data, maps, calls, fout, vrij: () => vrij,
    fysiek: () => kopie([...fysiek]), lees: k => JSON.parse(fysiek.get(k).val),
    lokaal: () => kopie({ data, maps: Object.fromEntries(Object.entries(maps).map(([k, v]) => [k, [...v]])) }) };
}

const gevallen = [
  ['actuele capaciteitsclaim', {}, { wanneer: '2027-01-04 10:00' }, { status: 'aangevraagd' }],
  ['actuele betaalstand', {}, { status: 'geannuleerd' },
    { status: 'aangevraagd', paid: true, paidAt: '2026-12-20T11:00:00.000Z' }],
  ['actuele annulering', {}, { wanneer: '2027-01-04 10:00' }, { status: 'geannuleerd' }],
  ['rij met zowel id als ref krijgt geen hybride toestand', { id: 'legacy-id' },
    { status: 'geannuleerd' }, { paid: true }]
];
for (const [naam, basisExtra, ons, hun] of gevallen) {
  test('PG-boekingenprotocol (fakepool): ' + naam + ' weigert stale delta vóór callback', async () => {
    const basis = rij('A', basisExtra), f = fixture([basis], [{ ...basis, ...ons }], [{ ...basis, ...hun }]);
    const fysiekVoor = f.fysiek(), lokaalVoor = f.lokaal(), audit = spoor(f.data, naam); let callbacks = 0;
    await assert.rejects(f.pg.bewerkCollectie({ boekingen: 'lijst' }, f.data, () => { callbacks++; }, audit),
      { code: 'BOEKING_MERGE_CONFLICT' });
    assert.equal(callbacks, 0); assert.equal(audit.geschreven, false);
    assert.deepEqual(f.fysiek(), fysiekVoor); assert.deepEqual(f.lokaal(), lokaalVoor);
    assert.equal(f.calls.some(([sql]) => /INSERT INTO|nextval|pg_notify|^COMMIT$/.test(sql)), false);
    assert.equal(f.calls.filter(([sql]) => sql === 'ROLLBACK').length, 1);
    assert.equal(f.vrij(), 1);
  });
}

test('PG-boekingenprotocol (fakepool): stringinterface weigert lokale verwijdering tegenover actuele betaling', async () => {
  const basis = [rij('A')], f = fixture(basis, [], [rij('A', { paid: true })]);
  const voor = f.lokaal(), fysiekVoor = f.fysiek(); let callbacks = 0;
  await assert.rejects(f.pg.bewerkCollectie('boekingen', f.data, () => { callbacks++; }),
    { code: 'BOEKING_MERGE_CONFLICT' });
  assert.equal(callbacks, 0); assert.deepEqual(f.lokaal(), voor); assert.deepEqual(f.fysiek(), fysiekVoor);
});

test('PG-boekingenprotocol (fakepool): onafhankelijke refs blijven heel vóór callback en commit', async () => {
  const basis = [rij('A'), rij('B')];
  const ons = [rij('LOKAAL'), rij('A', { wanneer: '2027-01-04 10:00' }), basis[1]];
  const hun = [rij('EXTERN'), basis[0], rij('B', { status: 'aangevraagd', paid: true })];
  const verwacht = [ons[0], hun[0], ons[1], hun[2]], f = fixture(basis, ons, hun);
  const audit = spoor(f.data, 'onafhankelijke refs'); let callbacks = 0;
  assert.equal(await f.pg.bewerkCollectie({ boekingen: 'lijst' }, f.data, w => {
    callbacks++; assert.deepEqual(w.boekingen, verwacht);
    w.boekingen[1].notitie = verwacht[1].notitie = 'gezien'; return 'samengevoegd'; // wie niets doet, legt niets vast
  }, audit), 'samengevoegd');
  assert.equal(callbacks, 1); assert.deepEqual(f.lees('boekingen'), verwacht);
  assert.deepEqual(f.data.boekingen, verwacht); assert.equal(audit.geschreven, true);
  assert.equal(f.maps.laatsteJson.get('boekingen'), JSON.stringify(verwacht));
  assert.equal(f.maps.toegepast.get('boekingen'), f.fysiek().find(([k]) => k === 'boekingen')[1].ver);
  assert.equal(f.lees('handelingLog').length, 1); assert.equal(keten.verifieer(f.lees('handelingLog')).ok, true);
});

test('PG-boekingenprotocol (fakepool): ongewijzigde stale en identieke delta lezen de actuele rij zonder write', async () => {
  const basis = [rij('A')], actueel = [rij('A', { status: 'aangevraagd', paid: true })];
  for (const lokaal of [basis, actueel]) {
    const f = fixture(basis, lokaal, actueel), fysiekVoor = f.fysiek();
    const audit = spoor(f.data, 'geen nieuwe wijziging');
    await f.pg.bewerkCollectie('boekingen', f.data, w => assert.deepEqual(w, actueel), audit);
    assert.deepEqual(f.data.boekingen, actueel); assert.deepEqual(f.fysiek(), fysiekVoor);
    assert.equal(f.maps.toegepast.get('boekingen'), 2); assert.equal(audit.geschreven, false);
    assert.equal(f.calls.some(([sql]) => /INSERT INTO|nextval|pg_notify/.test(sql)), false);
  }
});

test('PG-boekingenprotocol (fakepool): in een andere collectie, of genest, geldt wat de ander vastlegde', async () => {
  const basis = [rij('A')], ons = [rij('LOKAAL'), ...basis], hun = [rij('EXTERN'), ...basis];
  for (const [b, o, h, soort] of [[basis, ons, hun, 'lijst'],
    [{ boekingen: basis }, { boekingen: ons }, { boekingen: hun }, 'kaart']]) {
    const f = fixture(b, o, h, 'andere');
    await f.pg.bewerkCollectie({ andere: soort }, f.data, w => assert.deepEqual(w.andere, h));
    assert.deepEqual(f.lees('andere'), h); assert.deepEqual(f.data.andere, h);
  }
});

test('PG-boekingenprotocol (fakepool): auditfout rolt samengestelde rijwrite terug zonder cachepublicatie', async () => {
  const basis = [rij('A'), rij('B')], ons = [rij('A', { status: 'geannuleerd' }), basis[1]];
  const hun = [basis[0], rij('B', { paid: true })], verwacht = [ons[0], hun[1]];
  const f = fixture(basis, ons, hun), fysiekVoor = f.fysiek(), lokaalVoor = f.lokaal();
  const audit = spoor(f.data, 'auditrollback'); let callbacks = 0;
  const werk = w => {
    callbacks++; assert.deepEqual(w.boekingen, verwacht);
    w.boekingen[0].notitie = 'gezien'; return 'vast'; // wie niets doet, legt niets vast
  };
  f.fout.audit = true;
  await assert.rejects(f.pg.bewerkCollectie({ boekingen: 'lijst' }, f.data, werk, audit), /fakepool auditwrite geweigerd/);
  assert.equal(callbacks, 1); assert.equal(audit.geschreven, false);
  assert.ok(f.calls.some(([sql, args]) => sql.startsWith('INSERT INTO kv(') && args[0] === 'boekingen'));
  assert.deepEqual(f.fysiek(), fysiekVoor); assert.deepEqual(f.lokaal(), lokaalVoor);
  assert.equal(f.calls.some(([sql]) => sql === 'COMMIT'), false);
  assert.equal(f.calls.filter(([sql]) => sql === 'ROLLBACK').length, 1);
  f.fout.audit = false;
  assert.equal(await f.pg.bewerkCollectie({ boekingen: 'lijst' }, f.data, werk, audit), 'vast');
  assert.equal(callbacks, 2); assert.equal(audit.geschreven, true);
  verwacht[0] = { ...verwacht[0], notitie: 'gezien' };
  assert.deepEqual(f.data.boekingen, verwacht); assert.deepEqual(f.lees('boekingen'), verwacht);
  assert.equal(f.lees('handelingLog').length, 1); assert.equal(keten.verifieer(f.lees('handelingLog')).ok, true);
  assert.equal(f.vrij(), 2);
});
