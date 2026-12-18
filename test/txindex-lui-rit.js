/* Kindproces voor test/txindex-lui.test.js (GEEN .test.js). Een eigen proces,
   omdat de index, het grootboek en de opslag in modulescope leven.

   argv[2] 'lui'    : de productieweg (payBoekingenVoegToe zoals ./namen.js hem geeft);
           'gretig' : dezelfde code, maar elke toevoeging zonder `lui` -- de oude,
                      gretige weg, als tweeling om tegen te vergelijken.
   argv[3] 'kap'       : geen grootboek, TX_PAYBOEKINGEN_CAP=7 (de staart naar archief/);
           'grootboek' : het sqlite-grootboek actief (rijen in grootboek.db).

   Dezelfde geseede reeks boekingen in beide wijzen; de laatste regel van de
   uitvoer is JSON met alles wat de toets vergelijkt. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const [, , WIJZE, STAND] = process.argv;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-txlui-'));
Object.assign(process.env, { RTG_DATA_DIR: TMP, RTG_STORE: 'sqlite', DATABASE_URL: '', PG_URL: '',
  RTG_ENC_KEY: '', TX_VEEG_MS: '3600000' });
if (STAND === 'kap') process.env.TX_PAYBOEKINGEN_CAP = '7';
if (WIJZE === 'gretig') {
  // De tweeling: ./index.js haalt zijn namen pas bij het laden op, dus hier vooraf wikkelen.
  const pad = require.resolve('../server/db/tx/namen');
  const echt = require(pad);
  require.cache[pad].exports = deps =>
    echt({ ...deps, txVoegToe: (naam, t, o) => deps.txVoegToe(naam, t, o && { ...o, lui: false }) });
}
const slaap = ms => new Promise(r => setTimeout(r, ms));
console.warn = () => {};   // elke kap meldt zich; de uitvoer is alleen de JSON-regel

(async () => {
  const dbm = require('../server/db');
  const { db, load, startSqliteSync, txLedgerActief, payBoekingMetId, payBoekingenVoegToe, txStaartNa } = dbm;
  const { boekingenSamen } = require('../server/db/economische-identiteit');
  load();
  if (STAND === 'grootboek') {
    startSqliteSync();
    for (let i = 0; i < 80 && !txLedgerActief(); i++) await slaap(25);
  }
  db.data.payBoekingen = [];

  let zaad = 0x5eed1234;
  const kans = () => { zaad = (zaad + 0x6d2b79f5) >>> 0; let x = zaad;
    x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const BASIS = Date.parse('2026-03-01T00:00:00Z');
  let n = 0;
  // Een op de tien hergebruikt een oudere id met een ander bedrag: de nieuwste hoort te winnen.
  const rij = () => { const i = n++, id = i > 3 && kans() < 0.1 ? 'PB-' + Math.floor(kans() * i) : 'PB-' + i;
    return { id, soort: 'overdracht', van: 'lid:a', naar: 'lid:' + (i % 5), centen: 100 + i,
      ref: i % 4 ? null : 'R' + i, at: new Date(BASIS + i * 1000).toISOString() }; };

  /* Aanloop: een rij met een spion op `id`, dan tien keer de lijst vervangen
     (zoals de publicatie na elke betaling doet) en een boeking toevoegen. De
     gretige weg herbouwt bij elke toevoeging en leest dan de spion; de luie
     weg herbouwt niet. In stand 'kap' valt de spion bij de zevende toevoeging
     buiten de grens: het wegschrijven van de staart leest hem dan op beide
     wegen een keer, en daarna staat hij niet meer in de lijst. Gemeten: lui 1
     en gretig 8 in stand 'kap', lui 0 en gretig 10 in stand 'grootboek'. Aan
     dat verschil ziet de toets dat de tweeling echt de andere weg nam. */
  let spion = 0;
  db.data.payBoekingen = [{ get id() { spion++; return 'PB-SPION'; }, soort: 'overdracht', van: 'lid:s',
    naar: 'lid:s', centen: 1, ref: null, at: new Date(BASIS - 1000).toISOString() }];
  for (let i = 0; i < 10; i++) { db.data.payBoekingen = db.data.payBoekingen.slice(); payBoekingenVoegToe(rij()); }
  const spionAanloop = spion;

  const log = [];
  for (let stap = 0; stap < 400; stap++) {
    const r = kans(), lijst = db.data.payBoekingen;
    if (r < 0.40) payBoekingenVoegToe(rij());
    else if (r < 0.60) {
      // de geboekte sleutel: concept als collectie, boeking erin, live terug, dan samenvoegen
      const live = lijst;
      db.data.payBoekingen = JSON.parse(JSON.stringify(live));
      payBoekingenVoegToe(rij());
      const commit = JSON.parse(JSON.stringify(db.data.payBoekingen));
      db.data.payBoekingen = live;
      db.data.payBoekingen = boekingenSamen({ live: db.data.payBoekingen, commit });
    } else if (r < 0.70) {
      const ids = [lijst.length ? lijst[Math.floor(kans() * lijst.length)].id : 'PB-0', 'PB-' + (n - 1), 'PB-nooit'];
      for (const id of ids) log.push(['lees', id, JSON.stringify(payBoekingMetId(id) || null)]);
    } else if (r < 0.76) { const k = Math.floor(kans() * 9); log.push(['staart', k, JSON.stringify(txStaartNa('payBoekingen', k))]); }
    else if (r < 0.82) lijst.unshift(rij());              // buiten de helpers om erbij
    else if (r < 0.88) { if (lijst.length) lijst.pop(); }  // buiten de helpers om eraf
    else if (r < 0.94) db.data.payBoekingen = lijst.filter(x => x.centen % 3 !== 0);
    else db.data.payBoekingen = lijst.slice();
  }
  for (let i = 0; i < n; i += 7) log.push(['slot', 'PB-' + i, JSON.stringify(payBoekingMetId('PB-' + i) || null)]);

  let grootboek = null;
  if (STAND === 'grootboek') {
    const { DatabaseSync } = require('node:sqlite');
    const telling = () => { const d = new DatabaseSync(path.join(TMP, 'grootboek.db'), { readOnly: true });
      try { return d.prepare('SELECT soort, ref, klant, zaak, paid, status, totaal, at, data FROM tx_ledger ORDER BY soort, ref').all(); }
      finally { d.close(); } };
    let vorige = '';
    for (let i = 0; i < 40; i++) {
      await slaap(50);
      const nu = JSON.stringify(telling());
      if (nu === vorige) break;
      vorige = nu;
    }
    grootboek = JSON.parse(vorige);
  }
  const archiefPad = path.join(TMP, 'archief', 'payBoekingen-afgekapt.jsonl');
  const uit = { wijze: WIJZE, stand: STAND, grootboekActief: txLedgerActief(), spionAanloop, boekingen: n,
    data: JSON.stringify(db.data.payBoekingen), log: JSON.stringify(log),
    archief: fs.existsSync(archiefPad) ? fs.readFileSync(archiefPad, 'utf8') : null, grootboek };
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  // pas afsluiten als de pijp leeg is: een grote regel komt anders half aan
  process.stdout.write('\n' + JSON.stringify(uit) + '\n', () => process.exit(0));
})().catch(e => { console.error(e); process.exit(1); });
