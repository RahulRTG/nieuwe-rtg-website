/* Kind voor test/deelrijen-poort.test.js (geen .test.js: draait als eigen
   proces, want het grootboek en zijn timers leven in modulescope).

   DE ECHTE TX-VEEGRONDE OP OMGEZETTE COLLECTIES. 'orders' en 'payBoekingen'
   worden hier, en alleen hier, als lijst geregistreerd; de eerste save zet ze
   om naar kopregel plus rijen. Daarna kapt txVeegNu het RAM-venster via de
   collectiepoort (server/db/tx/vegen.js -> bewerkCollectie(naam,
   plan.verwijder)). Voor deze tranche deed die poort JSON.parse op de
   kopregel en mislukte de veegronde stil ('[tx] veegronde mislukt'). Het kind
   meldt op zijn laatste regel wat de ouder nodig heeft; de omgeving (datamap,
   sleutel, orakel) zet de ouder. */
'use strict';
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

Object.assign(process.env, { TX_RAM_ORDERS: '10', TX_RAM_PAYBOEKINGEN: '12', TX_KOP: '3', TX_KAP: '1000' });
const wacht = ms => new Promise(r => setTimeout(r, ms));
const waarschuwingen = [];
console.warn = (...a) => waarschuwingen.push(a.join(' '));

(async () => {
  const deelrijen = require('../../server/db/deelrijen');
  for (const naam of ['orders', 'payBoekingen']) deelrijen.registreer(naam, { '': 'lijst' });
  const { db, load, save, startSqliteSync, ordersVoegToe, payBoekingenVoegToe, txVeegNu, txLedgerActief, txLedgerTel } =
    require('../../server/db');
  const lezer = require('../../server/db/kv-lezer');
  load();
  startSqliteSync();
  // begrensd: het grootboek start asynchroon
  for (let i = 0; i < 400 && !txLedgerActief(); i++) await wacht(10);
  const BASIS = Date.parse('2026-12-01T00:00:00Z');
  db.data.orders = []; db.data.payBoekingen = [];
  for (let i = 0; i < 30; i++) ordersVoegToe({ ref: 'RTG-O-DR' + i, supplierCode: 'KIKUNOI', customerKey: 'lid-1',
    customerTier: 'rtg', total: 10 + i, paid: true, status: 'geserveerd', at: new Date(BASIS + i * 1000).toISOString() });
  for (let i = 0; i < 40; i++) payBoekingenVoegToe({ id: 'PB-DR' + i, van: 'lid:a', naar: 'lid:b', centen: 100 + i,
    soort: 'boeking', oms: 'rit', ref: null, at: BASIS + i * 1000 });
  save();
  const kv = new DatabaseSync(path.join(process.env.RTG_DATA_DIR, 'store.db'), { readOnly: true });
  const vorm = naam => {
    const r = kv.prepare('SELECT val FROM kv WHERE key = ?').get(naam);
    return { kop: !!r && deelrijen.isKop(r.val), rijen: kv.prepare('SELECT count(*) AS n FROM kv_deel WHERE sleutel = ?').get(naam).n };
  };
  const voor = { orders: vorm('orders'), payBoekingen: vorm('payBoekingen') };
  await txVeegNu();
  const uit = { actief: txLedgerActief(), voor, waarschuwingen };
  for (const naam of ['orders', 'payBoekingen']) {
    uit[naam] = { ram: db.data[naam].length, na: vorm(naam), grootboek: await txLedgerTel(naam),
      // wat er op schijf staat, samengesteld, is letterlijk het RAM-venster
      gelijk: lezer.leesKvTekst(kv, naam) === JSON.stringify(db.data[naam]),
      eerste: db.data[naam][0] && (db.data[naam][0].ref || db.data[naam][0].id) };
  }
  kv.close();
  console.log(JSON.stringify(uit));
  process.exit(0);
})().catch(e => { console.log(JSON.stringify({ fout: e.stack })); process.exit(1); });
