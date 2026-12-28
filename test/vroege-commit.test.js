/* EEN VROEGE COMMIT LAAT NIETS VAN HET VERZOEK VALLEN.

   Op PostgreSQL werkt een verzoek op een eigen kopie, die aan het eind in een keer wordt
   vastgelegd. Twee soorten stappen leggen al halverwege vast: een collectietransactie en een
   economische boeking. Had het verzoek zelf al iets in dezelfde collectie gezet, dan zag die stap
   dat niet, en daarna was het weg. Een pakket met twee betalingen, waarvan de tweede eerst het
   saldo aanvulde, bewaarde zo maar een van de twee; het pakket stond op betaald en het antwoord
   was 200. Op de JSON-opslag kan dat niet, want daar werkt zo'n stap op dezelfde stand.

   Hier draait de echte opslaglaag: de werkkopie, de twee vroege commits, de commit aan het eind en
   hun samenvoeging. Alleen de databaseverbinding is nagespeeld. Tegen een echte PostgreSQL en
   langs de echte deur: test/care.test.js met DATABASE_URL.
   Draai los: node --test test/vroege-commit.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const state = require('../server/db/state');
const context = require('../server/db/verzoekcontext');
const { merge3 } = require('../server/db/merge');
const { maakSleutel } = require('../server/db/economische-identiteit');

const kopie = v => JSON.parse(JSON.stringify(v));

/* Een database van vier vragen: kv lezen, kv schrijven, een volgnummer, en de economische sleutels.
   Wat niet gecommit wordt, bestaat niet. `voorCommit` laat een toets iets doen terwijl de stap loopt. */
function opslag(begin) {
  const kv = new Map(), sleutels = new Map(), stand = { voorCommit: null }; let versie = 0;
  for (const [k, v] of Object.entries(begin)) kv.set(k, { val: JSON.stringify(v), ver: ++versie, weg: false });
  const pool = { connect: async () => {
    let klaar = [];
    return { release() {}, async query(sql, args = []) {
      if (sql === 'BEGIN' || sql === 'ROLLBACK') { klaar = []; return { rows: [] }; }
      if (sql === 'COMMIT') {
        if (stand.voorCommit) { const doe = stand.voorCommit; stand.voorCommit = null; await doe(); }
        for (const doe of klaar) doe();
        klaar = []; return { rows: [] };
      }
      if (sql.startsWith('SELECT val')) {
        const eigen = klaar.filter(d => d.k === args[0]).pop();
        const rij = eigen ? eigen.rij : kv.get(args[0]);
        return { rows: rij ? [{ ...rij }] : [] };
      }
      if (sql.includes('nextval')) return { rows: [{ v: ++versie }] };
      if (sql.startsWith('INSERT INTO kv')) {
        const rij = { val: args[1], ver: args[2], weg: false };
        klaar.push(Object.assign(() => kv.set(args[0], rij), { k: args[0], rij }));
      }
      if (sql.startsWith('SELECT afdruk')) return { rows: sleutels.has(args[0]) ? [sleutels.get(args[0])] : [] };
      if (sql.startsWith('INSERT INTO economische_boekingen'))
        klaar.push(() => sleutels.set(args[0], { afdruk: args[1], antwoord: args[2] }));
      return { rows: [] };
    } };
  } };
  const maps = Object.fromEntries(['toegepast', 'laatsteJson', 'laatsteGrootte', 'laatsteLengte', 'laatsteCheck'].map(k => [k, new Map()]));
  for (const [k, r] of kv) { maps.toegepast.set(k, r.ver); maps.laatsteJson.set(k, r.val); }
  const ctxPg = { pool, merge3, uitStore: x => x, naarStore: x => x, ...maps };
  const { commitVerzoek, schrijver } = require('../server/pg/verzoektransactie')(ctxPg);
  const pg = { commitVerzoek, ...require('../server/pg/collectietransactie')(ctxPg, schrijver),
    ...require('../server/pg/economische-boeking')(ctxPg, schrijver) };
  state.setRuweData(kopie(begin));
  let rij = Promise.resolve();   // dezelfde commitrij als db/postgres.js
  const slot = fn => { const beurt = rij.then(fn); rij = beurt.catch(() => {}); return beurt; };
  const deur = { store: 'postgres', db: state.db, motor: () => pg, klaar: () => true };
  const stap = require('../server/db/collectie-postgres')(deur), boek = require('../server/db/economische-boeking-postgres')(deur);
  const eind = require('../server/db/verzoekcommit')({ motor: () => pg, slot, state, gezond: () => true, reden: () => '', ongezond() {} });
  /* Een verzoek: de handler, en bij een goed antwoord de commit aan het eind. */
  async function verzoek(handler, { geweigerd } = {}) {
    const ctx = context.nieuw();
    return context.voer(ctx, async () => {
      try {
        const uit = await handler(ctx);
        if (!geweigerd) { await eind.commit(ctx); ctx.verzoekGecommit = true; }
        return uit;
      } finally { context.sluit(ctx); }
    });
  }
  return { stand, verzoek, ander: (k, doe) => { // een ander verzoek, op een andere server
    const v = JSON.parse(kv.get(k).val); doe(v); kv.set(k, { val: JSON.stringify(v), ver: ++versie, weg: false }); },
  stap: (...a) => slot(() => stap(...a)), boek: (...a) => slot(() => boek(...a)),
  bewaard: k => (kv.has(k) ? JSON.parse(kv.get(k).val) : undefined) };
}
const db = state.db;

/* Een boeking zoals kern/pay/boeking.js hem doet: twee saldi en een regel. */
function boekRij(id, van, naar, centen) {
  if ((db.data.paySaldi[van] || 0) < centen && !van.startsWith('extern:')) return { ok: false, status: 402 };
  const rij = { id, van, naar, centen, soort: 'zaak', ref: id };
  db.data.paySaldi[van] = (db.data.paySaldi[van] || 0) - centen;
  db.data.paySaldi[naar] = (db.data.paySaldi[naar] || 0) + centen;
  db.data.payBoekingen.unshift(rij);
  context.noteerSave();
  return { ok: true, boeking: rij };
}
const metSleutel = (o, id, van, naar, centen) => o.boek({ sleutel: maakSleutel('pay-oplaad', [id]), afdruk: 'a'.repeat(64),
  identiteit: { domein: 'pay', van, naar, centen, soort: 'zaak', ref: id }, collecties: ['paySaldi', 'payBoekingen'] },
() => boekRij(id, van, naar, centen));
const GELD = { paySaldi: { 'lid:a': 100 }, payBoekingen: [] };

test('twee betalingen in een verzoek, met een aanvulling ertussen: alle drie staan vast', async () => {
  const o = opslag(GELD);
  await o.verzoek(async () => {
    assert.equal(boekRij('B1', 'lid:a', 'partner:zorg', 80).ok, true);
    const op = await metSleutel(o, 'OP', 'extern:kaart', 'lid:a', 50);
    assert.equal(op.ok, true);
    assert.equal(db.data.paySaldi['lid:a'], 70, 'het verzoek ziet beide');
    assert.equal(boekRij('B2', 'lid:a', 'partner:hotel', 60).ok, true);
  });
  assert.deepEqual(o.bewaard('paySaldi'), { 'lid:a': 10, 'partner:zorg': 80, 'extern:kaart': -50, 'partner:hotel': 60 });
  assert.deepEqual(o.bewaard('payBoekingen').map(r => r.id).sort(), ['B1', 'B2', 'OP']);
  assert.deepEqual(state.getRuweData().paySaldi, o.bewaard('paySaldi'), 'en de gedeelde stand zegt hetzelfde');
});

test('de tweede betaling ziet de eerste: er gaat nooit meer af dan er is', async () => {
  const o = opslag(GELD);
  await o.verzoek(async () => {
    boekRij('B1', 'lid:a', 'partner:zorg', 80);
    assert.equal((await metSleutel(o, 'B2', 'lid:a', 'partner:hotel', 60)).ok, false, '100 - 80 is geen 60');
  });
  assert.deepEqual(o.bewaard('paySaldi'), { 'lid:a': 20, 'partner:zorg': 80 }, 'de weigering nam de eerste betaling niet mee');
  assert.deepEqual(o.bewaard('payBoekingen').map(r => r.id), ['B1']);
});

test('een sleutel die al bekend is: het eigen werk wordt pas aan het eind vastgelegd, en een keer', async () => {
  const o = opslag(GELD);
  await o.verzoek(() => metSleutel(o, 'OP', 'extern:kaart', 'lid:a', 50));
  await o.verzoek(async () => {
    boekRij('B1', 'lid:a', 'partner:zorg', 80);
    const nog = await metSleutel(o, 'OP', 'extern:kaart', 'lid:a', 50);
    assert.equal(nog.herhaald, true);
    assert.equal(state.getRuweData().paySaldi['partner:zorg'], undefined, 'nog niet gecommit, dus nog niet voor een ander te zien');
  });
  assert.deepEqual(o.bewaard('paySaldi'), { 'lid:a': 70, 'extern:kaart': -50, 'partner:zorg': 80 });
});

test('de collectiestap ziet het eigen werk van het verzoek, en legt het samen met het zijne vast', async () => {
  const o = opslag({ kamers: [{ id: 'k1', vol: false }] });
  await o.verzoek(async () => {
    db.data.kamers.push({ id: 'k2', vol: false }); context.noteerSave();
    assert.equal(await o.stap('kamers', bak => { bak.find(k => k.id === 'k2').vol = true; return bak.length; }), 2);
    assert.deepEqual(o.bewaard('kamers'), [{ id: 'k1', vol: false }, { id: 'k2', vol: true }], 'samen, in een transactie');
  }, { geweigerd: true });
  assert.equal(o.bewaard('kamers').length, 2);
});

test('wijzigt de collectiestap niets, dan legt hij ook niets vast: het eigen werk volgt het antwoord', async () => {
  for (const geweigerd of [true, false]) {
    const o = opslag({ kamers: [{ id: 'k1' }], los: { n: 1 } });
    await o.verzoek(async () => {
      db.data.kamers.push({ id: 'k2' }); db.data.los.n = 2; context.noteerSave();
      assert.equal(await o.stap('kamers', bak => (bak.length > 1 ? 'vol' : bak.push({ id: 'x' }))), 'vol');
      assert.equal(o.bewaard('kamers').length, 1, 'nog niet vastgelegd');
      assert.equal(state.getRuweData().kamers.length, 1, 'en nog niet voor een ander te zien');
      assert.equal(db.data.kamers.length, 2, 'het verzoek ziet zijn eigen werk nog');
    }, { geweigerd });
    assert.deepEqual([o.bewaard('kamers').length, o.bewaard('los').n], geweigerd ? [1, 1] : [2, 2]);
  }
});

test('twee collecties in een stap: verandert er een, dan gaat het eigen werk van allebei mee', async () => {
  const o = opslag({ vragen: [{ id: 'v1' }], bonnen: {} });
  await o.verzoek(async () => {
    db.data.vragen.push({ id: 'v2' }); context.noteerSave();
    await o.stap({ vragen: 'lijst', bonnen: 'kaart' }, s => { s.bonnen.b = s.vragen.length; });
  }, { geweigerd: true });
  assert.deepEqual([o.bewaard('vragen').length, o.bewaard('bonnen')], [2, { b: 2 }]);
});

test('een rij die de handler vasthoudt krijgt na de tussenstap nog haar eindstand, nieuw of bestaand', async () => {
  const o = opslag({ taken: [{ id: 't1', stand: 'open' }] });
  await o.verzoek(async () => {
    const oud = db.data.taken.find(t => t.id === 't1'), nieuw = { id: 't2', stand: 'open' };
    oud.stand = 'bezig'; db.data.taken.push(nieuw); context.noteerSave();
    await o.stap('taken', bak => { bak.push({ id: 't3', stand: 'open' }); });
    assert.equal(oud.stand, 'bezig', 'de vastgehouden rij leest nog wat het verzoek erop zette');
    oud.stand = 'klaar'; nieuw.stand = 'klaar'; context.noteerSave();
    assert.equal(oud.stand, 'klaar');
  });
  assert.deepEqual(o.bewaard('taken'), [{ id: 't1', stand: 'klaar' }, { id: 't2', stand: 'klaar' }, { id: 't3', stand: 'open' }]);
});

test('een verse lezing na de tussenstap en een vastgehouden rij wijzigen allebei: samen, en een botsing is luid', async () => {
  const o = opslag({ taken: [{ id: 't1', stand: 'open', n: 5, gezien: 0 }] });
  const doe = werk => o.verzoek(async () => {
    const oud = db.data.taken[0]; oud.stand = 'bezig'; context.noteerSave();
    await o.stap('taken', bak => { bak[0].gezien += 1; });
    werk(oud, db.data.taken[0]); context.noteerSave();
  });
  await doe((oud, vers) => { oud.stand = 'klaar'; vers.door = 'b'; });
  assert.deepEqual(o.bewaard('taken'), [{ id: 't1', stand: 'klaar', n: 5, gezien: 1, door: 'b' }]);
  // twee keer een eraf is geen een eraf
  await assert.rejects(doe((oud, vers) => { oud.n -= 1; vers.n -= 1; delete vers.door; }), { code: 'PG_REQUEST_CONFLICT' });
  assert.equal(o.bewaard('taken')[0].n, 5);
});

test('een stap die niet wordt afgewacht: wat er intussen bijkomt, landt aan het eind, en niets dubbel', async () => {
  const o = opslag({ log: [{ id: 'a' }] });
  await o.verzoek(async () => {
    db.data.log.push({ id: 'b' }); context.noteerSave();
    o.stand.voorCommit = () => { db.data.log.push({ id: 'c' }); context.noteerSave(); };
    o.stap('log', bak => { bak.push({ id: 'stap' }); });   // met opzet niet afgewacht
  });
  assert.deepEqual(o.bewaard('log').map(r => r.id).sort(), ['a', 'b', 'c', 'stap']);
});

test('een tussenstap die na de eindcommit aan de beurt komt, biedt het werk van het verzoek niet nog eens aan', async () => {
  const o = opslag({ log: [{ n: 1 }] }); let later;   // rijen zonder nummer: twee keer aanbieden zou botsen
  await o.verzoek(async () => {
    db.data.log.push({ n: 2 }); context.noteerSave();
    o.stand.voorCommit = () => { later = o.stap('log', bak => { bak.push({ n: 3 }); }); };
  });
  await later;
  assert.deepEqual(o.bewaard('log'), [{ n: 1 }, { n: 2 }, { n: 3 }]);
});

test('veranderde een ander intussen hetzelfde, dan botst de stap en staat er niets', async () => {
  const o = opslag({ kamers: [{ id: 'k1', door: null }] });
  await assert.rejects(o.verzoek(async () => {
    db.data.kamers[0].door = 'ik'; context.noteerSave();
    o.ander('kamers', bak => { bak[0].door = 'een ander'; });
    await o.stap('kamers', bak => { bak.push({ id: 'k2' }); });
  }), { code: 'PG_REQUEST_CONFLICT' });
  assert.deepEqual(o.bewaard('kamers'), [{ id: 'k1', door: 'een ander' }]);
});

test('haalde het verzoek de collectie zelf weg, dan begint de stap met een lege', async () => {
  const o = opslag({ kamers: { a: 1 } });
  await o.verzoek(async () => {
    delete db.data.kamers; context.noteerSave();
    await o.stap('kamers', bak => { assert.deepEqual(bak, {}); bak.b = 2; });
  });
  assert.deepEqual(o.bewaard('kamers'), { b: 2 });
});
