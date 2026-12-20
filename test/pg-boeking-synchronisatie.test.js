/* SQL-protocolfixture met fakepool en echte schrijflanen/inlezer/merge.
   Geen echte PG-lock-, crash- of capaciteitsproef. De bundelvariant hieronder
   verandert niet welke collecties productie in de snelle rijstrook plaatst. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { merge3 } = require('../server/db/merge');
const kopie = v => JSON.parse(JSON.stringify(v));
const rij = (ref, extra = {}) => ({ ref, status: 'aangevraagd', paid: false,
  wanneer: '2027-01-04 09:00', ...extra });
const conflict = { code: 'BOEKING_MERGE_CONFLICT' };

function fixture(basis, lokaal, actueel, opties = {}) {
  const key = opties.sleutel || 'boekingen', calls = [], data = { [key]: kopie(lokaal) };
  let rows = new Map(), versie = 2, haak = () => {};
  if (!opties.mist) rows.set(key, { val: opties.gewist ? '' : JSON.stringify(actueel), ver: 2, weg: !!opties.gewist });
  const laatsteJson = new Map(), toegepast = new Map(), laatsteSchrijf = new Map();
  if (basis !== undefined) { laatsteJson.set(key, JSON.stringify(basis)); toegepast.set(key, 1); }
  const lees = (sql, args, bron) => {
    if (sql === 'SELECT key, ver FROM kv WHERE ver > $1')
      return { rows: [...bron].filter(([, r]) => r.ver > args[0]).map(([key, r]) => ({ key, ver: r.ver })) };
    if (/^SELECT val, ver, weg FROM kv WHERE key\s*=\s*\$1(?: FOR UPDATE)?$/.test(sql))
      return { rows: bron.has(args[0]) ? [kopie(bron.get(args[0]))] : [] };
    throw Error('Onbekende fakepool-leesquery: ' + sql);
  };
  const pool = {
    async query(sql, args = []) {
      calls.push([sql, kopie(args)]); await haak(sql, args); return lees(sql, args, rows);
    },
    async connect() {
      let pending;
      return { release() {}, async query(sql, args = []) {
        sql = sql.trim().replace(/\s+/g, ' '); calls.push([sql, kopie(args)]); await haak(sql, args);
        if (sql === 'BEGIN') pending = new Map(kopie([...rows]));
        else if (sql === 'ROLLBACK') pending = undefined;
        else if (sql === 'COMMIT') { assert.ok(pending); rows = pending; pending = undefined; }
        else {
          assert.ok(pending, 'een nagebootste write vereist BEGIN');
          if (sql.startsWith('SELECT pg_advisory_xact_lock') || sql.startsWith('SELECT pg_notify')) return { rows: [] };
          if (sql === "SELECT nextval('kv_ver_seq') AS v") return { rows: [{ v: ++versie }] };
          if (sql.startsWith('INSERT INTO kv(')) pending.set(args[0], { val: args[1], ver: args[2], weg: false });
          else return lees(sql, args, pending);
        }
        return { rows: [] };
      } };
    }
  };
  const ctx = { pool, merge3, uitStore: x => x, naarStore: x => x, laatsteJson, toegepast };
  const { schrijfLanen } = require('../server/pg/schrijflanen')(ctx, laatsteSchrijf);
  const { haalNieuwer } = require('../server/pg/inlezen')(ctx);
  return { data, calls, laatsteJson, toegepast, laatsteSchrijf,
    hook: fn => { haak = fn; },
    remote: waarde => rows.set(key, { val: JSON.stringify(waarde), ver: ++versie, weg: false }),
    fysiek: () => kopie([...rows]),
    staat: () => kopie({ data, json: [...laatsteJson], versies: [...toegepast], schrijf: [...laatsteSchrijf] }),
    schrijf: (bundel = false) => schrijfLanen(data, Object.entries(data).map(([k, v]) => [k, JSON.stringify(v)]), bundel),
    poll: () => haalNieuwer(data),
    herlaad() {
      for (const [k, r] of rows) {
        if (r.weg) { delete data[k]; laatsteJson.delete(k); }
        else { data[k] = JSON.parse(r.val); laatsteJson.set(k, r.val); }
        toegepast.set(k, r.ver);
      }
    }
  };
}

for (const bundel of [false, true]) {
  test('PG-boekingsync (fakepool): zelfde-refconflict vóór write bewaart bron en caches; bundel=' + bundel, async () => {
    const basis = [rij('A', { id: 'legacy-id' })];
    const f = fixture(basis, [{ ...basis[0], status: 'geannuleerd' }], [{ ...basis[0], paid: true }]);
    const voor = f.staat(), fysiek = f.fysiek();
    await assert.rejects(f.schrijf(bundel), conflict);
    assert.deepEqual(f.staat(), voor); assert.deepEqual(f.fysiek(), fysiek);
    assert.equal(f.calls.some(([sql]) => /INSERT INTO|nextval|pg_notify|^COMMIT$/.test(sql)), false);
    assert.equal(f.calls.filter(([sql]) => sql === 'ROLLBACK').length, 1);
  });

  test('PG-boekingsync (fakepool): rollback na merge bewaart open werk; bundel=' + bundel, async () => {
    const basis = [rij('A'), rij('B')], ons = [rij('A', { notitie: 'lokaal' }), basis[1]];
    const hun = [basis[0], rij('B', { paid: true })], verwacht = [ons[0], hun[1]];
    const f = fixture(basis, ons, hun), voor = f.staat(), fysiek = f.fysiek();
    f.hook(sql => { if (sql === 'COMMIT') throw Error('fakepool commit geweigerd vóór vastlegging'); });
    await assert.rejects(f.schrijf(bundel), /fakepool commit geweigerd/);
    assert.deepEqual(f.staat(), voor); assert.deepEqual(f.fysiek(), fysiek);
    f.hook(() => {}); assert.equal(await f.schrijf(bundel), 1);
    assert.deepEqual(f.data.boekingen, verwacht);
    assert.deepEqual(JSON.parse(f.fysiek()[0][1].val), verwacht);
    assert.equal(f.laatsteJson.get('boekingen'), JSON.stringify(verwacht));
  });

  test('PG-boekingsync (fakepool): onafhankelijke late ref blijft boven de commitbasis staan; bundel=' + bundel, async () => {
    const basis = [rij('A'), rij('B')], ons = [rij('A', { notitie: 'lokaal' }), basis[1]];
    const hun = [basis[0], rij('B', { paid: true })], commit = [ons[0], hun[1]], later = rij('LATER');
    const f = fixture(basis, ons, hun);
    f.hook(sql => { if (sql === 'COMMIT') f.data.boekingen.unshift(later); });
    await f.schrijf(bundel);
    assert.deepEqual(f.data.boekingen, [later, ...commit]);
    assert.deepEqual(JSON.parse(f.fysiek()[0][1].val), commit);
    assert.equal(f.laatsteJson.get('boekingen'), JSON.stringify(commit));
    f.hook(() => {}); await f.schrijf(bundel);
    assert.deepEqual(JSON.parse(f.fysiek()[0][1].val), [later, ...commit]);
  });

  test('PG-boekingsync (fakepool): conflict ná COMMIT blijft hangen tot herladen zonder tweede SQL; bundel=' + bundel, async () => {
    const basis = [rij('A'), rij('B')], ons = [rij('A', { notitie: 'lokaal' }), basis[1]];
    const hun = [basis[0], rij('B', { paid: true })], commit = [ons[0], hun[1]];
    const f = fixture(basis, ons, hun);
    f.hook(sql => { if (sql === 'COMMIT') f.data.boekingen[1].status = 'geannuleerd'; });
    await assert.rejects(f.schrijf(bundel), conflict);
    assert.deepEqual(JSON.parse(f.fysiek()[0][1].val), commit, 'de nagebootste COMMIT staat vast');
    assert.equal(f.calls.at(-1)[0], 'COMMIT', 'geen schijnrollback na bevestigde commit');
    assert.equal(f.data.boekingen[1].status, 'geannuleerd', 'late lokale keuze wordt niet stil weggegooid');
    assert.equal(f.toegepast.get('boekingen'), 1);
    assert.equal(f.laatsteJson.get('boekingen'), JSON.stringify(basis));
    const voor = f.staat(), fysiek = f.fysiek(), aantal = f.calls.length;
    f.hook(() => {}); await assert.rejects(f.schrijf(bundel), conflict);
    assert.equal(f.calls.length, aantal); assert.deepEqual(f.fysiek(), fysiek); assert.deepEqual(f.staat(), voor);
    f.herlaad(); f.data.boekingen[0].notitie = 'na herladen';
    await f.schrijf(bundel);
    assert.deepEqual(JSON.parse(f.fysiek()[0][1].val), [{ ...commit[0], notitie: 'na herladen' }, commit[1]]);
    assert.equal(f.calls.filter(([sql]) => sql === 'COMMIT').length, 2);
  });
}

test('PG-boekingsync (fakepool): twee polls rebaseren alleen de actuele DB-basis en flush bewaren beide refs', async () => {
  const basis = [rij('A'), rij('B')], ons = [rij('A', { notitie: 'lokaal' }), basis[1]];
  const hun = [basis[0], rij('B', { paid: true })], f = fixture(basis, ons, hun);
  await f.poll();
  assert.deepEqual(f.data.boekingen, [ons[0], hun[1]]);
  assert.equal(f.laatsteJson.get('boekingen'), JSON.stringify(hun));
  const nieuw = [basis[0], { ...hun[1], status: 'afgerond' }]; f.remote(nieuw);
  await f.poll();
  assert.deepEqual(f.data.boekingen, [ons[0], nieuw[1]]);
  assert.equal(f.laatsteJson.get('boekingen'), JSON.stringify(nieuw));
  await f.schrijf(); assert.deepEqual(JSON.parse(f.fysiek()[0][1].val), [ons[0], nieuw[1]]);
});

test('PG-boekingsync (fakepool): conflicterende poll publiceert noch rij noch basis/versie', async () => {
  const basis = [rij('A')], f = fixture(basis, [rij('A', { status: 'geannuleerd' })], [rij('A', { paid: true })]);
  const voor = f.staat(), fysiek = f.fysiek();
  await assert.rejects(f.poll(), conflict);
  assert.deepEqual(f.staat(), voor); assert.deepEqual(f.fysiek(), fysiek);
  assert.equal(f.calls.some(([sql]) => /INSERT|COMMIT|BEGIN/.test(sql)), false);
});

test('PG-boekingsync (fakepool): verse grafsteen wint van oude lokale boekingen bij poll en flush', async () => {
  for (const pad of ['poll', 'schrijf']) {
    const basis = [rij('A')], f = fixture(basis, [rij('A', { paid: true })], [], { gewist: true });
    const fysiek = f.fysiek(); await f[pad]();
    assert.equal(Object.hasOwn(f.data, 'boekingen'), false); assert.equal(f.laatsteJson.has('boekingen'), false);
    assert.equal(f.toegepast.get('boekingen'), 2); assert.deepEqual(f.fysiek(), fysiek);
    assert.equal(f.calls.some(([sql]) => /INSERT|nextval|pg_notify/.test(sql)), false);
  }
});

test('PG-boekingsync (fakepool): ontbrekende basis behoudt bestaande bronkeuze en weigert strijdige nieuwe ref', async () => {
  const remote = [rij('EXTERN')], p = fixture(undefined, [rij('OUD-RAM')], remote);
  await p.poll();
  assert.deepEqual(p.data.boekingen, remote, 'zonder bekende basis blijft poll de DB kiezen; geen lokale herstelclaim');
  assert.equal(p.laatsteJson.get('boekingen'), JSON.stringify(remote));
  const nieuw = fixture(undefined, [rij('NIEUW')], [], { mist: true });
  await nieuw.schrijf(); assert.deepEqual(JSON.parse(nieuw.fysiek()[0][1].val), [rij('NIEUW')]);
  const samen = fixture(undefined, [rij('LOKAAL')], remote);
  await samen.schrijf(); assert.deepEqual(samen.data.boekingen, [rij('LOKAAL'), ...remote]);
  const botsing = fixture(undefined, [rij('A')], [rij('A', { paid: true })]);
  const voor = botsing.staat(), fysiek = botsing.fysiek();
  await assert.rejects(botsing.schrijf(), conflict);
  assert.deepEqual(botsing.staat(), voor); assert.deepEqual(botsing.fysiek(), fysiek);
});

test('PG-boekingsync (fakepool): andere collectie en geneste boekingen houden de generieke keuze', async () => {
  const basis = [rij('A')], ons = [rij('LOKAAL'), ...basis], hun = [rij('EXTERN'), ...basis];
  for (const [b, o, h] of [[basis, ons, hun], [{ boekingen: basis }, { boekingen: ons }, { boekingen: hun }]]) {
    const f = fixture(b, o, h, { sleutel: 'andere' });
    await f.poll(); assert.deepEqual(f.data.andere, o);
    assert.equal(f.laatsteJson.get('andere'), JSON.stringify(b), 'basisbeleid van andere collecties blijft gelijk');
    await f.schrijf(); assert.deepEqual(JSON.parse(f.fysiek()[0][1].val), o);
  }
});
