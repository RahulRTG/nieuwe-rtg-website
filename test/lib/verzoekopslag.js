/* EEN VERZOEK OP POSTGRESQL, ZONDER POSTGRESQL. De echte opslaglaag draait hier: de werkkopie van het
   verzoek, de twee vroege commits, de poort die bij een storing sluit, de commit aan het eind en hun
   samenvoeging. Alleen de databaseverbinding is nagespeeld. Voor test/vroege-commit.test.js en
   test/betaalwaarheid-vast.test.js; met een echte HTTP-deur ervoor is het ./verzoekdeur.js. Tegen een
   echte database staan dezelfde wegen in de .pg-toetsen. */
'use strict';
const state = require('../../server/db/state');
const context = require('../../server/db/verzoekcontext');
const { merge3 } = require('../../server/db/merge');
const { onthoud } = require('../../server/pg/verzoekbasis');

const kopie = v => JSON.parse(JSON.stringify(v));

/* Een database van vier vragen: kv lezen, kv schrijven, een volgnummer, en de economische sleutels.
   Wat niet gecommit wordt, bestaat niet. `voorCommit` laat een toets iets doen terwijl de stap loopt,
   `faal` laat de database een vraag weigeren. `klaar()` is of de schrijfpoort openstaat, en zolang
   `wacht()` waar is leest LISTEN niet bij. */
function opslag(begin) {
  const stand = { voorCommit: null, faal: () => false, klaar: () => true, wacht: () => false };
  const kv = new Map(), sleutels = new Map(); let versie = 0;
  for (const [k, v] of Object.entries(begin)) kv.set(k, { val: JSON.stringify(v), ver: ++versie, weg: false });
  const weigert = sql => { if (stand.faal(sql)) throw new Error('proef: ' + sql + ' lukt niet'); };
  // wat het inlezen van andermans werk vraagt, los van een transactie: welke rijen zijn nieuwer, en een rij
  async function query(sql, args = []) {
    weigert(sql);
    if (sql.includes('WHERE ver > $1')) return { rows: [...kv].filter(([, r]) => r.ver > args[0]).map(([key, r]) => ({ key, ver: r.ver })) };
    if (sql.startsWith('SELECT val')) return { rows: kv.has(args[0]) ? [{ ...kv.get(args[0]) }] : [] };
    return { rows: [{ ok: 1 }] };
  }
  const pool = { query, connect: async () => {
    let klaar = [];
    weigert('CONNECT');
    return { release() {}, async query(sql, args = []) {
      weigert(sql);
      if (sql === 'BEGIN' || sql === 'ROLLBACK') { klaar = []; return { rows: [] }; }
      if (sql === 'COMMIT') {
        if (stand.voorCommit) { const doe = stand.voorCommit; stand.voorCommit = null; await doe(); }
        for (const doe of klaar) doe();
        klaar = [];
        // de database legde vast, maar haar antwoord kwam niet aan
        if (stand.antwoordWeg) { const code = stand.antwoordWeg; stand.antwoordWeg = null; throw Object.assign(new Error('proef: de lijn viel weg'), { code }); }
        return { rows: [] };
      }
      if (sql.startsWith('SELECT val')) {
        const eigen = klaar.filter(d => d.k === args[0]).pop();
        const rij = eigen ? eigen.rij : kv.get(args[0]);
        return { rows: rij ? [{ ...rij }] : [] };
      }
      if (sql.includes('nextval')) return { rows: [{ v: ++versie }] };
      if (sql.includes("current_setting('synchronous_commit')")) return { rows: [{ commit: 'on', fsync: 'on', pages: 'on' }] };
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
  const ctxPg = { pool, merge3, uitStore: x => x, naarStore: x => x, wacht: () => stand.wacht(), ...maps };
  const { commitVerzoek, openstaandeWijzigingen, schrijver } = require('../../server/pg/verzoektransactie')(ctxPg);
  const pg = { pool, commitVerzoek, openstaandeWijzigingen, ...require('../../server/pg/inlezen')(ctxPg),
    ...require('../../server/pg/collectietransactie')(ctxPg, schrijver), ...require('../../server/pg/economische-boeking')(ctxPg, schrijver),
    // alles opnieuw, zoals ../../server/pg/index.js bij het laden
    async laadAlles() {
      const data = {};
      for (const [k, r] of kv) {
        maps.toegepast.set(k, r.ver);
        if (r.weg) { maps.laatsteJson.delete(k); continue; }
        data[k] = onthoud(JSON.parse(r.val), r.val); maps.laatsteJson.set(k, r.val);
      }
      return data;
    } };
  state.setRuweData(kopie(begin));
  for (const [k, v] of Object.entries(state.getRuweData())) onthoud(v, JSON.stringify(v)); // zoals ../../server/pg/index.js bij het laden
  let rij = Promise.resolve();   // dezelfde commitrij als db/postgres.js
  const slot = fn => { const beurt = rij.then(fn); rij = beurt.catch(() => {}); return beurt; };
  // De poort die de opslag voor iedereen sluit als de database zelf hapert; `storingen` is wat zij hoort.
  const storingen = [];
  const deur = require('../../server/db/postgres-poorten')({ store: 'postgres', db: state.db, motor: () => pg, klaar: () => stand.klaar(),
    slot, onFout: (e, bron) => { storingen.push(bron + ': ' + e.message); if (stand.opFout) stand.opFout(e, bron); } });
  const eind = require('../../server/db/verzoekcommit')({ motor: () => pg, slot, state, gezond: () => true, reden: () => '', ongezond() {} });
  /* Een verzoek: de handler, en bij een goed antwoord de commit aan het eind. `geweigerd` zegt dat er geen
     goed antwoord is, of kijkt daarvoor naar wat de handler teruggaf. */
  async function verzoek(handler, { geweigerd } = {}) {
    const ctx = context.nieuw();
    return context.voer(ctx, async () => {
      try {
        const uit = await handler(ctx);
        if (!(typeof geweigerd === 'function' ? geweigerd(uit) : geweigerd)) { await eind.commit(ctx); ctx.verzoekGecommit = true; }
        return uit;
      } finally { context.sluit(ctx); }
    });
  }
  return { stand, verzoek, motor: pg, slot, ander: (k, doe) => { // een ander verzoek, op een andere server
    const v = kv.has(k) ? JSON.parse(kv.get(k).val) : {}; doe(v); kv.set(k, { val: JSON.stringify(v), ver: ++versie, weg: false }); },
  stap: deur.bewerkCollectiePostgres, boek: deur.economischeBoekingPostgres, ververs: deur.verversPostgres, storingen,
  bewaard: k => (kv.has(k) && !kv.get(k).weg ? JSON.parse(kv.get(k).val) : undefined),
  wis: k => { kv.set(k, { val: '', ver: ++versie, weg: true }); } };   // een andere server wist een hele collectie
}

/* Dezelfde opslag met de echte schrijfpoort ervoor (server/db/postgres-verzoeken.js), voor wat BUITEN een verzoek
   verandert: het herstel dat dat vastlegt, LISTEN en de huisklokken. `klus` is zo'n wijziging, met iets dat wacht
   tot zij vaststaat; `gevolgen` is wat daarvan doorging. */
function metPoort(t, begin) {
  const o = opslag(begin), gevolgen = [];
  const grens = require('../../server/db/postgres-verzoeken')({ store: 'postgres', db: state.db, state, motor: () => o.motor, slot: o.slot, basisKlaar: () => true });
  o.stand.klaar = () => grens.stand().writeHealthy; o.stand.wacht = grens.achtergrondOpen;   // zoals server/db/postgres.js
  t.after(() => grens.stop());
  grens.gestart();
  const klus = (naam, doe) => context.zonder(() => { doe(state.db.data); grens.achtergrondSave(); context.haakNaCommit(() => gevolgen.push(naam)); });
  return { ...o, grens, gevolgen, klus, luister: () => o.motor.haalNieuwer(state.getRuweData()) };
}

module.exports = { opslag, metPoort, db: state.db, kopie };
