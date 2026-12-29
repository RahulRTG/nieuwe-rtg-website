'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/db/collectie-bewerken');
const contract = { aanvragen: 'lijst', ontvangsten: 'kaart' };
function fixture(data = {}, save = () => {}) {
  const db = { data, writable: true };
  return { db, bewerk: maak({ db, store: 'memory', save }) };
}
function voegToe(s) { s.aanvragen.push({ id: 'a' }); s.ontvangsten.x = 'a'; return { ok: true }; }

test('expliciete duurzaamheid wordt doorgegeven of vóór iedere mutatie geweigerd', () => {
  const opties = { duurzaam: true };
  for (const store of ['json', 'memory']) {
    let aanroepen = 0;
    const db = { data: {}, writable: true };
    const bewerk = maak({ store, db, save: () => { aanroepen++; },
      postgres: { bewerkCollectiePostgres: () => { aanroepen++; } } });
    assert.throws(() => bewerk(contract, () => { aanroepen++; }, opties), /ondersteunt nog geen/);
    assert.equal(aanroepen, 0); assert.deepEqual(db.data, {});
  }
  const werk = () => 'antwoord';
  const bewerk = maak({ store: 'sqlite', sqlite: { bewerkCollectieSqlite: (c, w, o) => {
    assert.equal(c, contract); assert.equal(w, werk); assert.equal(o, opties); return w();
  } } });
  assert.equal(bewerk(contract, werk, opties), 'antwoord');
});

test('getypeerde lijst en kaart delen één save; de stringinterface blijft gelijk', () => {
  let saves = 0; const f = fixture({}, () => saves++);
  assert.deepEqual(f.bewerk(contract, voegToe), { ok: true });
  assert.deepEqual(f.db.data, { aanvragen: [{ id: 'a' }], ontvangsten: { x: 'a' } });
  assert.equal(saves, 1);
  f.bewerk('legacy', s => { s.x = 1; });
  assert.deepEqual(f.db.data.legacy, { x: 1 }); assert.equal(saves, 2);
});

test('alleen verversen kost op een los proces niets: niemand anders schrijft, dus er wordt niets gekopieerd', () => {
  const kast = { toJSON: () => assert.fail('hier hoort geen kopie van gemaakt te worden') };
  const f = fixture({ ontvangsten: kast }, () => assert.fail('en er valt niets te bewaren'));
  assert.equal(f.bewerk({ ontvangsten: 'kaart' }, f.bewerk.alleenVerversen), undefined);
  assert.equal(f.db.data.ontvangsten, kast);
});

test('JSON bevestigt een expliciete commit en herhaling via de duurzame schrijver', () => {
  const db = { data: {}, writable: true }; let gewone = 0, duurzame = 0;
  const bewerk = maak({ store: 'json', db, save: () => { gewone++; }, saveDuurzaam: () => {
    duurzame++; assert.deepEqual(db.data.ontvangsten, { x: 'a' }); return { duurzaam: true };
  } });
  assert.deepEqual(bewerk(contract, voegToe, { duurzaam: true }), { ok: true });
  assert.equal(duurzame, 1); assert.equal(gewone, 0);
  assert.equal(bewerk(contract, s => s.ontvangsten.x, { duurzaam: true }), 'a');
  assert.equal(duurzame, 2); assert.equal(gewone, 0);
});

test('PG-duurzaamheidsoptie bereikt door de opslagrij en verzoekpoort de echte transactielaag', async () => {
  const opties = { duurzaam: true }, db = { writable: true }, werk = () => 'klaar';
  let sloten = 0, aanroepen = 0;
  const postgres = require('../server/db/postgres-poorten')({ store: 'postgres', db,
    klaar: () => true, slot: async fn => { sloten++; return fn(); }, motor: () => ({
      bewerkCollectie: async (c, data, w, spoor, o) => {
        aanroepen++; assert.equal(c, contract); assert.equal(w, werk);
        assert.equal(o, opties); assert.equal(spoor, null); return w();
      }
    }) });
  const bewerk = maak({ store: 'postgres', db, postgres });
  assert.equal(await bewerk(contract, werk, opties), 'klaar');
  assert.equal(sloten, 1); assert.equal(aanroepen, 1);
});

test('JSON weigert onbevestigde commits en herstelt oude én ontbrekende collecties', () => {
  for (const uit of [null, {}, { duurzaam: false }, { duurzaam: true, afgewezen: true }, 'gooi']) {
    const oud = [{ id: 'bestaand' }], db = { data: { aanvragen: oud }, writable: true };
    const bewerk = maak({ store: 'json', db, save: () => assert.fail('geen gewone save'),
      saveDuurzaam: () => { if (uit === 'gooi') throw Error('disk'); return uit; } });
    assert.throws(() => bewerk(contract, voegToe, { duurzaam: true }), /bevestigd|disk/);
    assert.equal(db.data.aanvragen, oud); assert.deepEqual(oud, [{ id: 'bestaand' }]);
    assert.equal(Object.hasOwn(db.data, 'ontvangsten'), false);
  }
});

test('typed bestaanscontext onderscheidt nieuw van bestaand leeg en is onveranderlijk', () => {
  const f = fixture({ ontvangsten: {} });
  f.bewerk(contract, (s, meta) => {
    assert.deepEqual(meta.bestaat, { aanvragen: false, ontvangsten: true });
    assert.ok(Object.isFrozen(meta)); assert.ok(Object.isFrozen(meta.bestaat));
    assert.throws(() => { meta.bestaat.ontvangsten = false; }, TypeError);
  });
  f.bewerk('oud', function () { assert.equal(arguments.length, 1); });
});

test('no-op maakt geen lege collecties; callback/save-fout herstelt ook ontbrekende sleutels', () => {
  const f = fixture(); f.bewerk(contract, () => ({ ok: true }));
  assert.deepEqual(f.db.data, {});
  assert.throws(() => f.bewerk(contract, s => { voegToe(s); throw Error('callback'); }), /callback/);
  assert.deepEqual(f.db.data, {});
  const g = fixture({}, () => { throw Error('disk'); });
  assert.throws(() => g.bewerk(contract, voegToe), /disk/); assert.deepEqual(g.db.data, {});
});

test('descriptor weigert ongeldige eigen sleutels, accessors en containertypen', () => {
  const f = fixture(); let geraakt = 0;
  const accessor = {}; Object.defineProperty(accessor, 'aanvragen', { enumerable: true, get() { geraakt++; return 'lijst'; } });
  for (const d of [{}, ['aanvragen'], { aanvragen: 'array' }, { ' a': 'kaart' },
    { constructor: 'kaart' }, { toString: 'kaart' }, { hasOwnProperty: 'lijst' }, JSON.parse('{"__proto__":"kaart"}'),
    { [Symbol('s')]: 'kaart', aanvragen: 'lijst' }, accessor, Object.create({ aanvragen: 'lijst' })])
    assert.throws(() => f.bewerk(d, () => { geraakt++; }), { code: 'COLLECTIE_CONTRACT' });
  assert.equal(geraakt, 0); assert.deepEqual(f.db.data, {});
});

test('corrupt bestaande waarden en ongeldige callbackuitvoer schrijven niets', () => {
  for (const waarde of [null, undefined, {}, 'lijst', 1]) {
    const f = fixture({ aanvragen: waarde });
    assert.throws(() => f.bewerk(contract, voegToe), { code: 'COLLECTIE_TYPE' });
    assert.equal(f.db.data.aanvragen, waarde); assert.equal(Object.hasOwn(f.db.data, 'ontvangsten'), false);
  }
  for (const werk of [s => { s.aanvragen = {}; }, s => { delete s.ontvangsten; },
    s => { s.extra = {}; }, s => { s.aanvragen.ontvangst = { x: 1 }; },
    s => { s.ontvangsten = new Date(); }, s => { s.ontvangsten.x = undefined; },
    s => { s.ontvangsten.x = () => 1; }, s => { s.ontvangsten.x = NaN; },
    s => { s.aanvragen.length = 2; }, s => { s.ontvangsten.x = s.ontvangsten; },
    async s => { voegToe(s); }]) {
    const f = fixture(); assert.throws(() => f.bewerk(contract, werk)); assert.deepEqual(f.db.data, {});
  }
});

// Een gecontroleerde PG-commitbarrière toetst de orchestration; de afzonderlijke
// .pg.test.js toetst echte locks/rollback. Deze fake is geen databasebewijs.
function pgFixture(bijLezen = () => {}, beleid = { commit: 'on', fsync: 'on', pages: 'on' }) {
  const calls = [], data = {}, maps = Object.fromEntries(['toegepast','laatsteJson','laatsteGrootte','laatsteLengte','laatsteCheck'].map(k => [k,new Map()]));
  let los, begonnen; const poort = new Promise(r => { los = r; }); const wacht = new Promise(r => { begonnen = r; });
  let fail = false, versie = 0;
  const client = { release() {}, async query(sql, args) {
    calls.push([sql, args]);
    if (sql.startsWith('SELECT current_setting')) return { rows: beleid ? [beleid] : [] };
    if (sql.startsWith('SELECT val')) bijLezen(data, args[0]);
    if (sql === 'COMMIT') { begonnen(); await poort; if (fail) throw Error('commit faalt'); }
    if (sql.includes('nextval')) return { rows: [{ v: ++versie }] };
    return { rows: [] };
  } };
  const schrijver = { sorteer: x => x, schrijfIn: async () => { calls.push(['AUDIT']); return [{ ok: true }]; },
    publiceer: () => { calls.push(['PUBLICATIE_AUDIT']); } };
  const pg = require('../server/pg/collectietransactie')({ pool: { connect: async () => client },
    uitStore: x => x, naarStore: x => x, ...maps }, schrijver);
  return { data, calls, maps, pg, wacht, los: () => los(), faal: () => { fail = true; } };
}

test('PG bevestigt accountdeelnemers met de claim; rollback en onbekende commit publiceren niets', async () => {
  for (const fout of [null, 'account', 'commit']) {
    const f = pgFixture(), events = [];
    const deelnemer = { naam: 'accounts', fase: 'open', heeftWerk: () => true,
      pasToe: async () => {
        assert.ok(f.calls.some(([sql]) => sql.startsWith('INSERT INTO kv')), 'collecties vóór accountlocks');
        assert.equal(f.calls.some(([sql]) => sql === 'COMMIT'), false);
        events.push('toegepast'); if (fout === 'account') throw Error('accountwrite geweigerd');
      },
      publiceer: () => { assert.equal(f.data.aanvragen.length, 1); events.push('gepubliceerd'); },
      annuleer: () => events.push('geannuleerd'), onzeker: () => events.push('onzeker') };
    const p = f.pg.bewerkCollectie(contract, f.data, voegToe, null, {}, [deelnemer]);
    if (fout === 'account') await assert.rejects(p, /accountwrite geweigerd/);
    else {
      await f.wacht; assert.deepEqual(events, ['toegepast']); assert.deepEqual(f.data, {});
      if (fout === 'commit') f.faal();
      f.los();
      if (fout) await assert.rejects(p, /commit faalt/); else await p;
    }
    if (fout) {
      assert.deepEqual(f.data, {}); assert.equal(f.maps.laatsteJson.size, 0);
      assert.ok(f.calls.some(([sql]) => sql === 'ROLLBACK'));
      assert.deepEqual(events, ['toegepast', 'geannuleerd', ...(fout === 'commit' ? ['onzeker'] : [])]);
      assert.equal(deelnemer.fase, 'geannuleerd');
    } else { assert.deepEqual(events, ['toegepast', 'gepubliceerd']); assert.equal(deelnemer.fase, 'klaar'); }
  }
});

test('PG vraagt duurzaam beleid vóór lezen en weigert ontbrekende garanties zonder mutatie', async () => {
  const opties = { duurzaam: true };
  const f = pgFixture();
  const p = f.pg.bewerkCollectie(contract, f.data, voegToe, null, opties);
  await f.wacht;
  assert.equal(f.calls[1][0], 'SET LOCAL synchronous_commit = on');
  assert.match(f.calls[2][0], /^SELECT current_setting/);
  assert.deepEqual(f.data, {}); f.los(); assert.deepEqual(await p, { ok: true });
  for (const beleid of [null, { commit: 'off', fsync: 'on', pages: 'on' },
    { commit: 'on', fsync: 'off', pages: 'on' }, { commit: 'on', fsync: 'on', pages: 'off' }]) {
    const g = pgFixture(() => assert.fail('geen leesactie'), beleid);
    await assert.rejects(g.pg.bewerkCollectie(contract, g.data, () => assert.fail('geen callback'), null, opties), /schrijfbeleid/);
    assert.deepEqual(g.data, {}); assert.equal(g.maps.laatsteJson.size, 0);
    assert.ok(g.calls.some(([sql]) => sql === 'ROLLBACK'));
  }
});

test('PG sorteert domein- en auditsloten; publiceert geen collectie vóór gezamenlijke commit', async () => {
  const f = pgFixture(), spoor = { wijzigingen: [{ sleutel: 'zzAudit' }, { sleutel: 'aaAudit' }] };
  const p = f.pg.bewerkCollectie({ ontvangsten: 'kaart', aanvragen: 'lijst' }, f.data, voegToe, spoor);
  await f.wacht;
  assert.deepEqual(f.data, {}); assert.equal(f.maps.laatsteJson.size, 0);
  assert.equal(spoor.geschreven, false);
  const sloten = f.calls.filter(([sql]) => sql.includes('pg_advisory_xact_lock')).map(([, args]) => args[0]);
  assert.deepEqual(sloten, ['aaAudit', 'aanvragen', 'ontvangsten', 'zzAudit']);
  assert.equal(f.calls.filter(([sql]) => sql.startsWith('INSERT INTO kv')).length, 2);
  assert.equal(f.calls.some(([sql]) => sql === 'PUBLICATIE_AUDIT'), false);
  f.los(); assert.deepEqual(await p, { ok: true });
  assert.equal(spoor.geschreven, true); assert.equal(f.data.aanvragen.length, 1);
  assert.deepEqual(f.data.ontvangsten, { x: 'a' });
});

test('PG commitfout publiceert noch domeincollectie noch audit/cache', async () => {
  const f = pgFixture(), spoor = { wijzigingen: [{ sleutel: 'audit' }] };
  const p = f.pg.bewerkCollectie(contract, f.data, voegToe, spoor);
  await f.wacht; f.faal(); f.los(); await assert.rejects(p, /commit faalt/);
  assert.deepEqual(f.data, {}); assert.equal(f.maps.laatsteJson.size, 0); assert.equal(spoor.geschreven, false);
  assert.equal(f.calls.some(([sql]) => sql === 'PUBLICATIE_AUDIT'), false);
  assert.equal(f.calls.some(([sql]) => sql === 'ROLLBACK'), true);
});

test('PG kopieert lokale collecties samen na alle SELECTs en bewaart later onafhankelijk werk', async () => {
  const f = pgFixture((data, k) => {
    if (k === 'ontvangsten') { data.aanvragen = [{ id: 'lokaal' }]; data.ontvangsten = { lokaal: 'lokaal' }; }
  });
  const p = f.pg.bewerkCollectie(contract, f.data, s => {
    assert.equal(s.aanvragen.length, 1); assert.equal(s.ontvangsten.lokaal, 'lokaal');
    voegToe(s);
  });
  await f.wacht;
  f.data.aanvragen.push({ id: 'later' }); f.data.ontvangsten.later = 'later';
  f.los(); await p;
  assert.deepEqual(f.data.aanvragen.map(x => x.id).sort(), ['a', 'later', 'lokaal']);
  assert.deepEqual(f.data.ontvangsten, { lokaal: 'lokaal', x: 'a', later: 'later' });
  assert.equal(JSON.parse(f.maps.laatsteJson.get('aanvragen')).length, 2, 'cachebasis is commit, niet later lokaal werk');
});

test('PG commit lokale beginstand zonder KV-rij mee met een nieuwe receipt', async () => {
  const f = pgFixture(); f.data.aanvragen = [{ id: 'al-lokaal' }];
  const p = f.pg.bewerkCollectie(contract, f.data, s => { s.ontvangsten.k = { id: s.aanvragen[0].id }; });
  await f.wacht;
  const writes = f.calls.filter(([sql]) => sql.startsWith('INSERT INTO kv')).map(([, args]) => args[0]);
  assert.deepEqual(writes, ['aanvragen', 'ontvangsten']);
  f.los(); await p;
});
