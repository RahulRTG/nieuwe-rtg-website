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

const paarType = { ontvangst: 'kaart', binding: 'kaart' };
const paarBegin = { ontvangst: { k: { id: 'r', stand: 1 }, ander: 'blijft' }, binding: { k: { ref: 'r' } } };
const paarOpties = () => ({ duurzaam: true, vergelijk: { entries: { ontvangst: 'k', binding: 'k' },
  verwacht: [Object.fromEntries(Object.keys(paarType).map(k => [k, { aanwezig: true, waarde: paarBegin[k].k }]))] } });
const kopiePaar = x => JSON.parse(JSON.stringify(x));

test('fysieke vergelijking: expliciet native, duurzaam en geldige losse paarinvoer vóór een callback', () => {
  let aangeroepen = 0;
  for (const store of ['json', 'memory', 'onbekend']) {
    const bewerk = maak({ store, db: { data: {}, writable: true }, save() { aangeroepen++; }, saveDuurzaam() { aangeroepen++; } });
    assert.throws(() => bewerk(paarType, () => aangeroepen++, paarOpties()), { code: 'COLLECTIE_VERGELIJK_OPSLAG' });
  }
  const bewerk = maak({ store: 'sqlite', sqlite: { bewerkCollectieSqlite() { aangeroepen++; } } });
  const getter = paarOpties();
  Object.defineProperty(getter.vergelijk.verwacht[0].ontvangst, 'waarde', { enumerable: true, get() { aangeroepen++; return {}; } });
  const proxy = paarOpties(); proxy.vergelijk = new Proxy({}, { ownKeys() { aangeroepen++; return []; } });
  const fout = [getter, proxy, { ...paarOpties(), duurzaam: false }, { ...paarOpties(), onbekend: true },
    { duurzaam: true, vergelijk: { onbekend: true } },
    { duurzaam: true, vergelijk: { ...paarOpties().vergelijk, entries: { ontvangst: 'k' } } }];
  for (const o of fout) assert.throws(() => bewerk(paarType, () => aangeroepen++, o), { code: 'COLLECTIE_VERGELIJK_CONTRACT' });
  assert.throws(() => bewerk('ontvangst', () => aangeroepen++, paarOpties()), { code: 'COLLECTIE_VERGELIJK_CONTRACT' });
  assert.throws(() => bewerk({ ontvangst: 'lijst', binding: 'kaart' }, () => aangeroepen++, paarOpties()), { code: 'COLLECTIE_VERGELIJK_CONTRACT' });
  assert.equal(aangeroepen, 0);
});

test('fysieke vergelijking: verwachting en type zijn los vóór een uitgestelde PG-aanroep', async () => {
  const invoer = { ...paarType }, opties = paarOpties(); let start;
  const later = new Promise(r => { start = r; });
  const bewerk = maak({ store: 'postgres', postgres: { async bewerkCollectiePostgres(type, werk, o) {
    await later;
    assert.deepEqual(type, paarType); assert.deepEqual(o, paarOpties());
    assert.notEqual(o, opties); return 'los';
  } } });
  const p = bewerk(invoer, () => {}, opties);
  invoer.ontvangst = 'lijst'; opties.vergelijk.entries.ontvangst = 'ander';
  opties.vergelijk.verwacht[0].ontvangst.waarde = { id: 'veranderd' };
  start(); assert.equal(await p, 'los');
});

test('fysieke vergelijking: open PG-request weigert aan beide bestaande ingangen vóór SQL', async () => {
  const context = require('../server/db/verzoekcontext'); let sql = 0;
  const db = { writable: true }, motor = { bewerkCollectie: () => { sql++; } };
  const adapter = require('../server/db/collectie-postgres')({ store: 'postgres', db, motor: () => motor, klaar: () => true });
  const bewerk = maak({ store: 'postgres', db, postgres: { bewerkCollectiePostgres: adapter } });
  await context.voer(context.nieuw(), async () => {
    assert.throws(() => bewerk(paarType, () => sql++, paarOpties()), { code: 'COLLECTIE_VERGELIJK_VERZOEK' });
    await assert.rejects(adapter(paarType, () => sql++, paarOpties()), { code: 'COLLECTIE_VERGELIJK_VERZOEK' });
  });
  assert.equal(sql, 0);
});

// Alleen protocolbewijs: deze pool levert bekende rijen en een COMMIT-barrière;
// de SQLite- en .pg.test.js-bestanden meten de echte fysieke opslag afzonderlijk.
function paarProtocol(fout, opnieuw) {
  const calls = [], data = {}, maps = Object.fromEntries(['toegepast', 'laatsteJson', 'laatsteGrootte', 'laatsteLengte', 'laatsteCheck'].map(k => [k, new Map()]));
  let los, begonnen, versie = 10;
  const wacht = new Promise(r => { begonnen = r; }), door = new Promise(r => { los = r; });
  const client = { release() {}, async query(sql, args) {
    calls.push(sql);
    if ((fout === 'begin-oud' && sql === 'BEGIN') || (fout === 'select-oud' && sql.startsWith('SELECT val'))) throw opnieuw;
    if (sql.startsWith('SELECT current_setting')) return { rows: [{ commit: 'on', fsync: 'on', pages: 'on' }] };
    if (sql.startsWith('SELECT val')) return { rows: [{ val: JSON.stringify(paarBegin[args[0]]), ver: fout === 'bron' ? 0 : 1, weg: false }] };
    if (sql.includes('nextval')) return { rows: [{ v: ++versie }] };
    if (sql === 'COMMIT') { begonnen(); await door; if (fout === 'commit') throw Error('protocol: COMMIT-antwoord verloren'); if (fout === 'commit-oud') throw opnieuw; }
    if (sql === 'ROLLBACK' && fout === 'rollback') throw Error('protocol: ROLLBACK niet bevestigd');
    return { rows: [] };
  } };
  const pg = require('../server/pg/collectietransactie')({ pool: { connect: async () => { if (fout === 'connect-oud') throw opnieuw; return client; } }, uitStore: x => x, naarStore: x => x, ...maps });
  return { pg, data, maps, calls, wacht, los };
}

test('fysieke vergelijking: geen verborgen derde writer via audit of accountdeelnemer', async () => {
  for (const [spoor, deelnemers] of [
    [{ wijzigingen: [{ sleutel: 'andereKaart' }] }, []],
    [{ wijzigingen: [{ sleutel: 'handelingLog' }] }, []], // deze protocolfixture heeft geen auditschrijver
    [null, [{ naam: 'accounts', pasToe() { assert.fail('geen deelnemer'); } }]]
  ]) {
    const f = paarProtocol();
    await assert.rejects(f.pg.bewerkCollectie(paarType, f.data, () => assert.fail('geen callback'), spoor, paarOpties(), deelnemers),
      { code: 'COLLECTIE_VERGELIJK_CONTRACT' });
    assert.deepEqual(f.calls, []); assert.deepEqual(f.data, {});
  }
});

test('fysieke vergelijking: callbackworp, thenable en buiten-schrijfsetwerk komen niet bij SQL-writes', async () => {
  for (const werk of [() => { throw Error('callback'); }, () => Promise.resolve('later'),
    w => { w.ontvangst.ander = 'gewijzigd'; }, w => { delete w.binding.k; },
    w => { w.extra = {}; }, w => { w.binding.k = undefined; }]) {
    const f = paarProtocol();
    await assert.rejects(f.pg.bewerkCollectie(paarType, f.data, werk, null, paarOpties()), e => e.collectieCommit === 'afgewezen');
    assert.equal(f.calls.some(s => s.startsWith('INSERT') || s === 'COMMIT'), false);
    assert.ok(f.calls.includes('ROLLBACK')); assert.deepEqual(f.data, {});
    for (const map of Object.values(f.maps)) assert.equal(map.size, 0);
  }
});

test('fysieke vergelijking: no-op bindt hele entries en bewaart onafhankelijk lokaal werk tijdens I/O', async () => {
  const f = paarProtocol(), opties = paarOpties();
  const p = f.pg.bewerkCollectie(paarType, f.data, (w, meta) => {
    assert.equal(meta.vergelijking, 0); return kopiePaar(w.ontvangst.k);
  }, null, opties);
  await f.wacht;
  f.data.ontvangst = { k: { id: 'r', stand: -1, oudVeld: true }, later: { id: 'lokaal' } };
  f.data.binding = { k: { ref: 'fout' }, later: 'lokaal' };
  f.los(); assert.deepEqual(await p, paarBegin.ontvangst.k);
  assert.deepEqual(f.data.ontvangst.k, paarBegin.ontvangst.k); assert.deepEqual(f.data.binding.k, paarBegin.binding.k);
  assert.deepEqual(f.data.ontvangst.later, { id: 'lokaal' }); assert.equal(f.data.binding.later, 'lokaal');
  for (const k of Object.keys(paarType)) {
    assert.deepEqual(JSON.parse(f.maps.laatsteJson.get(k)), paarBegin[k]);
    assert.ok(f.maps.toegepast.get(k) > 10, 'echte na-commitversie uit het protocol');
  }
});

test('fysieke vergelijking: asymmetrisch nieuwere versie publiceert geen helft van het paar', async () => {
  const f = paarProtocol();
  const p = f.pg.bewerkCollectie(paarType, f.data, w => { w.ontvangst.k.stand = 2; }, null, paarOpties());
  const afwijzing = assert.rejects(p, { code: 'COLLECTIE_PUBLICATIE_ONZEKER', collectieCommit: 'bevestigd', herlezen: true });
  await f.wacht;
  f.data.binding = { k: { ref: 'nieuwer' } }; f.maps.toegepast.set('binding', 100);
  f.maps.laatsteJson.set('binding', JSON.stringify(f.data.binding));
  const voor = kopiePaar({ data: f.data, versies: [...f.maps.toegepast], json: [...f.maps.laatsteJson] });
  f.los(); await afwijzing;
  assert.deepEqual({ data: f.data, versies: [...f.maps.toegepast], json: [...f.maps.laatsteJson] }, voor);
});

test('fysieke vergelijking: een ongeldige tweede projectie geeft geen eerste RAM- of cachepublicatie', async () => {
  const f = paarProtocol();
  const p = f.pg.bewerkCollectie(paarType, f.data, w => { w.ontvangst.k.stand = 2; }, null, paarOpties());
  const geweigerd = assert.rejects(p, { collectieCommit: 'bevestigd', herlezen: true });
  await f.wacht;
  f.data.binding = { k: { ref: 'tijdelijk' } };
  Object.defineProperty(f.data, 'ontvangst', { configurable: true, enumerable: true, get() { assert.fail('geen accessor uitlezen'); } });
  f.los(); await geweigerd;
  assert.deepEqual(f.data.binding, { k: { ref: 'tijdelijk' } });
  assert.equal(typeof Object.getOwnPropertyDescriptor(f.data, 'ontvangst').get, 'function');
  for (const map of Object.values(f.maps)) assert.equal(map.size, 0);
});

test('fysieke vergelijking: publieke PG-montage houdt alleen de bewezen vergelijkingsweigering buiten onFout', async () => {
  // Echte poorten/transactielaag, gecontroleerde protocolpool: geen fysiek PG-bewijs.
  const state = require('../server/db/state'), vorige = state.getRuweData();
  try {
    for (const grens of ['mismatch', 'bron', 'rollback', 'callbackcode', 'commit', 'publicatie']) {
      const f = paarProtocol(grens), fouten = []; let callbacks = 0, gezond = true;
      state.setRuweData(f.data);
      const db = { writable: true }, postgres = require('../server/db/postgres-poorten')({
        store: 'postgres', db, motor: () => f.pg, klaar: () => gezond,
        slot: async fn => fn(), onFout: (e, pad) => { gezond = false; fouten.push({ e, pad }); }
      });
      const bewerk = maak({ store: 'postgres', db, postgres }), opties = paarOpties();
      if (grens === 'mismatch' || grens === 'rollback') opties.vergelijk.verwacht[0].ontvangst.waarde = { id: 'ander' };
      const p = bewerk(paarType, w => {
        callbacks++;
        if (grens === 'callbackcode') throw Object.assign(Error('callback met nagebootste vergelijking'), {
          code: 'COLLECTIE_VERGELIJK_CONFLICT', collectieCommit: 'afgewezen', herlezen: false, voorBewerker: true
        });
        w.ontvangst.k.stand = 2;
      }, opties);
      const geweigerd = p.then(() => assert.fail('deze grens moet de caller bereiken'), e => e);
      if (grens === 'commit' || grens === 'publicatie') {
        await Promise.race([f.wacht, geweigerd.then(() => assert.fail('COMMIT-barrière niet bereikt'))]);
        if (grens === 'publicatie') {
          f.data.binding = { k: { ref: 'nieuwere-publicatie' } };
          f.maps.toegepast.set('binding', 100); f.maps.laatsteJson.set('binding', JSON.stringify(f.data.binding));
        }
        f.los();
      }
      const e = await geweigerd;
      assert.equal(callbacks, ['callbackcode', 'commit', 'publicatie'].includes(grens) ? 1 : 0);
      const writes = f.calls.filter(s => s.startsWith('INSERT')).length;
      assert.equal(writes, ['commit', 'publicatie'].includes(grens) ? 2 : 0);
      assert.equal(f.calls.includes('COMMIT'), ['commit', 'publicatie'].includes(grens));
      if (grens === 'mismatch') {
        assert.equal(e.code, 'COLLECTIE_VERGELIJK_CONFLICT'); assert.equal(e.collectieCommit, 'afgewezen');
        assert.equal(e.herlezen, false); assert.equal(e.voorBewerker, true);
        assert.deepEqual(fouten, []); assert.equal(gezond, true); assert.equal(f.calls.includes('COMMIT'), false);
        assert.ok(f.calls.includes('ROLLBACK')); assert.deepEqual(f.data, {});
        for (const m of Object.values(f.maps)) assert.equal(m.size, 0);
        // Dezelfde publieke poort blijft bruikbaar na de normale afwijzing.
        f.los(); assert.equal(await bewerk(paarType, () => 'verder', paarOpties()), 'verder');
        assert.deepEqual(fouten, []);
      } else {
        // Een worp van de bewerker zelf, na een bevestigde ROLLBACK, is geen storing: de aanroeper krijgt hem, meer niet.
        const eigen = grens === 'callbackcode';
        assert.deepEqual(fouten, eigen ? [] : [{ e, pad: 'collectietransactie' }]); assert.equal(gezond, eigen);
        if (grens === 'bron') assert.equal(e.code, 'COLLECTIE_VERGELIJK_BRON');
        if (grens === 'rollback' || grens === 'callbackcode') assert.equal(e.voorBewerker, false);
        if (grens === 'commit' || grens === 'publicatie') {
          assert.equal(e.collectieCommit, grens === 'commit' ? 'onbekend' : 'bevestigd'); assert.equal(e.herlezen, true);
        }
      }
    }
  } finally { state.setRuweData(vorige); }
});

test('expliciete PG-afwijzing: alleen een bevestigde rollback houdt de schrijfpoort open', async () => {
  const state = require('../server/db/state'), vorige = state.getRuweData();
  const afwijzing = require('../server/db/collectie-afwijzing');
  let eerder;
  try {
    for (const grens of ['normaal', 'rollback', 'nagebootst', 'hergebruikt']) {
      const f = paarProtocol(['rollback', 'hergebruikt'].includes(grens) ? 'rollback' : undefined), fouten = [];
      state.setRuweData(f.data);
      let gezond = true;
      const db = { writable: true }, postgres = require('../server/db/postgres-poorten')({
        store: 'postgres', db, motor: () => f.pg, klaar: () => gezond,
        slot: async fn => fn(), onFout: e => { gezond = false; fouten.push(e); }
      });
      const bewerk = maak({ store: 'postgres', db, postgres });
      const resultaat = await bewerk(paarType, s => {
        s.ontvangst.k.stand = 99;
        if (grens === 'nagebootst') throw Object.assign(Error('nagemaakt'), { bevestigd: true, status: 409 });
        if (grens === 'hergebruikt') throw eerder;
        try { afwijzing.weiger({ status: 409, error: 'Andere aankoop.' }); }
        catch (e) { if (grens === 'normaal') eerder = e; throw e; }
      }, { duurzaam: true }).then(uit => ({ uit }), e => ({ e }));
      const e = resultaat.e;
      assert.equal(f.calls.includes('COMMIT'), false); assert.ok(f.calls.includes('ROLLBACK'));
      assert.equal(f.calls.filter(s => s.startsWith('INSERT')).length, 0);
      assert.deepEqual(f.data, {}); for (const m of Object.values(f.maps)) assert.equal(m.size, 0);
      if (grens === 'normaal') {
        assert.deepEqual(afwijzing.uitkomst(resultaat.uit), { status: 409, error: 'Andere aankoop.' });
        assert.equal(gezond, true); assert.deepEqual(fouten, []);
        f.los(); assert.equal(await bewerk(paarType, () => 'verder'), 'verder');
      } else {
        // 'nagebootst' gooide zelf, en dat is bevestigd teruggedraaid: een fout voor de aanroeper, geen storing.
        const eigen = grens === 'nagebootst';
        assert.equal(afwijzing.uitkomst(e), null); assert.equal(gezond, eigen); assert.deepEqual(fouten, eigen ? [] : [e]);
      }
    }
  } finally { state.setRuweData(vorige); }
});

for (const grens of ['connect-oud', 'begin-oud', 'select-oud', 'commit-oud', 'publicatie-oud'])
  test('PG-afwijzing: hergebruik bij ' + grens + ' is een opslagfout', async () => {
    const state = require('../server/db/state'), vorige = state.getRuweData();
    const afwijzing = require('../server/db/collectie-afwijzing');
    let oud;
    try {
      const eerste = paarProtocol();
      const r = await eerste.pg.bewerkCollectie(paarType, eerste.data, () => {
        try { afwijzing.weiger({ status: 409 }); } catch (e) { oud = e; throw e; }
      });
      assert.equal(afwijzing.uitkomst(r).status, 409);
      const f = paarProtocol(grens, oud), fouten = [];
      if (grens === 'publicatie-oud') f.maps.laatsteCheck.set = () => { throw oud; };
      state.setRuweData(f.data);
      const postgres = require('../server/db/postgres-poorten')({
        store: 'postgres', db: { writable: true }, motor: () => f.pg, klaar: () => fouten.length === 0,
        slot: async fn => fn(), onFout: e => fouten.push(e)
      });
      f.los();
      await assert.rejects(postgres.bewerkCollectiePostgres(paarType, s => { s.ontvangst.k.stand = 2; }), e => e === oud);
      assert.deepEqual(fouten, [oud]); assert.equal(afwijzing.uitkomst(oud), null);
      assert.equal(f.calls.includes('COMMIT'), ['commit-oud', 'publicatie-oud'].includes(grens));
    } finally { state.setRuweData(vorige); }
  });

for (const grens of ['motor', 'klaar', 'na-commit'])
  test('PG-afwijzing: buitenste poort houdt oude fout uit ' + grens + ' blokkerend', async () => {
    const afwijzing = require('../server/db/collectie-afwijzing'), context = require('../server/db/verzoekcontext');
    const oudeEigenCommit = context.eigenCommit;
    let oud;
    const eerste = paarProtocol();
    const geweigerd = await eerste.pg.bewerkCollectie(paarType, eerste.data, () => {
      try { afwijzing.weiger({ status: 409 }); } catch (e) { oud = e; throw e; }
    });
    assert.equal(afwijzing.uitkomst(geweigerd).status, 409);
    const fouten = [], pg = require('../server/db/postgres-poorten')({
      store: 'postgres', db: { writable: true },
      motor: () => { if (grens === 'motor') throw oud; return { bewerkCollectie: async () => 'klaar' }; },
      klaar: () => { if (grens === 'klaar') throw oud; return true; },
      slot: async fn => fn(), onFout: e => fouten.push(e)
    });
    if (grens === 'na-commit') context.eigenCommit = () => { throw oud; };
    try {
      await assert.rejects(pg.bewerkCollectiePostgres(paarType, () => {}), e => e === oud);
      assert.deepEqual(fouten, [oud]); assert.equal(afwijzing.uitkomst(oud), null);
      assert.equal(afwijzing.uitkomst(geweigerd).status, 409, 'vorige resultaatswaarheid verandert niet');
    } finally { context.eigenCommit = oudeEigenCommit; }
  });

test('PG-afwijzing: gelijktijdig hergebruik deelt geen bevestigingsstatus', async () => {
  const afwijzing = require('../server/db/collectie-afwijzing'); let e;
  try { afwijzing.weiger({ status: 409, error: 'Afgewezen.' }); } catch (x) { e = x; }
  const goed = paarProtocol(), fout = paarProtocol('rollback');
  const [a, b] = await Promise.allSettled([
    goed.pg.bewerkCollectie(paarType, goed.data, () => { throw e; }),
    fout.pg.bewerkCollectie(paarType, fout.data, () => { throw e; })
  ]);
  assert.equal(a.status, 'fulfilled'); assert.equal(afwijzing.uitkomst(a.value).status, 409);
  assert.equal(b.status, 'rejected'); assert.equal(b.reason, e); assert.equal(afwijzing.uitkomst(e), null);
});

test('PG-afwijzing: oud resultaat uit callback wordt geen commit, en is geen storing', async () => {
  const state = require('../server/db/state'), vorige = state.getRuweData();
  try {
  const afwijzing = require('../server/db/collectie-afwijzing');
  const eerste = paarProtocol();
  const oud = await eerste.pg.bewerkCollectie(paarType, eerste.data, () => afwijzing.weiger({ status: 409 }));
  const f = paarProtocol(), fouten = [], pg = require('../server/db/postgres-poorten')({
    store: 'postgres', db: { writable: true }, motor: () => f.pg, klaar: () => true,
    slot: async fn => fn(), onFout: e => fouten.push(e)
  });
  state.setRuweData(f.data);
  await assert.rejects(pg.bewerkCollectiePostgres(paarType, s => { s.ontvangst.k.stand = 99; return oud; }), /geen eerdere afwijzingsuitkomst/);
  assert.equal(fouten.length, 0); assert.equal(f.calls.includes('COMMIT'), false);
  assert.equal(f.calls.filter(s => s.startsWith('INSERT')).length, 0); assert.ok(f.calls.includes('ROLLBACK'));
  } finally { state.setRuweData(vorige); }
});
