/* BEWIJS: echte tijdelijke SQLite en bestaande Pay/facturatie/collectiepoort.
   IPC bepaalt de procesvolgorde. Kennisgevingen, de fout-/killgrens en ongebruikte
   externe opdrachtregistratie zijn doubles; externe uitvoering weigert expliciet.
   Geen HTTP, provider, stroomuitval of productieclusterbewijs. */
'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { fork } = require('node:child_process');
const assert = require('node:assert/strict');
const ROOT = path.join(__dirname, '../..');
const REF = 'RTG-FACTUUR-1', KLANT = 'k:ALFA', ZAAK = 'FACTUUR-ZAAK';
const ONTVANGST = 'zaakbetaling:ALFA:boeking:' + REF;
const kopie = x => JSON.parse(JSON.stringify(x));
function start(dir, actie, invoer = {}) {
  const env = { ...process.env, RTG_STORE: 'sqlite', RTG_DATA_DIR: dir, NODE_ENV: 'test',
    DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: '', RTG_BETALEN_UIT: '0',
    RTG_MOTOR_GELD: '', RTG_MOTOR_GELD_URL: '', RTG_MOTOR_SHADOW: '', NODE_NO_WARNINGS: '1' };
  const p = fork(__filename, [actie, JSON.stringify(invoer)], { cwd: ROOT, env, silent: true });
  let uitvoer = '', fouten = '', gelezen;
  const berichten = [], wachters = [];
  p.stdout.on('data', x => { uitvoer += x; }); p.stderr.on('data', x => { fouten += x; });
  p.on('message', b => { berichten.push(b); wachters.splice(0).forEach(f => f()); });
  const klaar = new Promise((resolve, reject) => {
    p.on('error', reject);
    p.on('exit', (code, signal) => resolve({ code, signal, uitvoer, fouten, berichten }));
  });
  async function wacht(soort) {
    while (!(gelezen = berichten.find(b => b.soort === soort))) {
      await Promise.race([new Promise(resolve => wachters.push(resolve)), klaar.then(r => { throw Error('Kind eindigde vóór ' + soort + ': ' + r.fouten); })]);
    }
    return gelezen;
  }
  return { p, klaar, wacht };
}
async function draai(dir, actie, invoer = {}) {
  const r = await start(dir, actie, invoer).klaar;
  assert.equal(r.code, 0, r.fouten + r.uitvoer);
  return r.berichten.find(b => b.soort === 'klaar').uit;
}
async function kind(actie, invoer) {
  const dbm = require('../../server/db'), { db } = dbm;
  assert.equal(dbm.STORE, 'sqlite');
  if (actie === 'seed') {
    const zaak = { code: ZAAK, name: 'Factuurproef', type: 'wellness', land: 'NL', settings: {},
      services: [{ id: 'uur', name: 'Behandeling', price: 24.20, duurMin: 60 }],
      vakUren: { dagen: Array(7).fill(true), van: '09:00', tot: '12:00', capaciteit: 1 } };
    db.data = { suppliers: [zaak], facturen: [], factuurTeller: 0, punten: {}, payIdem: {}, payIdemAfdruk: {},
      paySaldi: { 'lid:ALFA': 10000, 'extern:proefbeginstand': -10000 }, payBoekingen: [],
      boekingen: [{ ref: REF, customerKey: KLANT, customerTier: 'business', customerCodename: 'ALFA',
        supplierCode: ZAAK, supplierName: zaak.name, status: 'wacht-op-betaling', paid: false,
        at: new Date().toISOString(), price: 24.20, service: { ...zaak.services[0] }, betaalMoment: 'vooraf',
        wanneer: new Date(Date.now() + 100 * 864e5).toISOString().slice(0, 10) + ' 09:00' }] };
    dbm.save();
  } else dbm.load();
  const { DatabaseSync } = require('node:sqlite');
  const lezer = new DatabaseSync(path.join(process.env.RTG_DATA_DIR, 'store.db'));
  const kluis = require('../../server/kluis');
  // een eigen lezer die ook lijsten in blokken kent (server/db/sqlite-blokken.js)
  const opslag = require('../../server/db/sqlite-blokken')({ kv: lezer, versleutel: kluis.versleutel, ontsleutel: kluis.ontsleutel });
  const lees = k => { const r = opslag.lees.get(k); return r && !r.deleted ? JSON.parse(r.val.json || kluis.ontsleutel(r.val)) : null; };
  let meldingen = 0, payAanroepen = 0;
  const stand = () => ({ facturen: lees('facturen'), teller: lees('factuurTeller'), receipt: lees('payIdem')?.[ONTVANGST] || null,
    boekingen: lees('boekingen'), geld: lees('payBoekingen'), saldi: lees('paySaldi'), punten: lees('punten') });
  const zend = b => { if (process.send) process.send(b); };
  const kill = grens => {
    // Synchrone stdout is het bewijs vóór SIGKILL; IPC is daarvoor niet zeker.
    fs.writeSync(1, JSON.stringify({ grens, stand: stand() }) + '\n');
    process.kill(process.pid, 'SIGKILL');
  };
  const poort = (vorm, werk, opties) => {
    if (invoer.grens === 'voor-factuurcommit') kill(invoer.grens);
    const r = dbm.bewerkCollectie(vorm, (w, meta) => {
      const uit = werk(w, meta);
      if (invoer.grens === 'rollback') throw Error('gecontroleerde worp vóór COMMIT');
      return uit;
    }, opties);
    if (invoer.grens === 'na-factuurcommit') kill(invoer.grens);
    if (invoer.grens === 'onzeker') throw Error('gecontroleerde worp na COMMIT');
    return r;
  };
  const findSupplier = code => db.data.suppliers.find(s => s.code === code);
  const facturatie = require('../../server/kern/facturatie').maakFacturatie({ db, save: dbm.save, crypto,
    findSupplier, bewerkCollectie: poort, bijeen: dbm.bijeen, inBundel: dbm.inBundel,
    keyVanCodenaam: async c => ({ key: KLANT, codename: c }),
    notify() { meldingen++; }, sseToCustomer() { meldingen++; }, sseToSupplier() { meldingen++; } });
  const teruggangen = new Set(); let externeOpdrachten = 0;
  const weigerExterneOpdracht = () => {
    externeOpdrachten++;
    assert.fail('Deze factuurproef mag geen externe betaalopdracht aanmaken of indienen');
  };
  const betaalOpdrachten = {
    registreerTeruggang(soort, fn) {
      assert.ok(['pay-uit', 'pay-terug'].includes(soort), 'Alleen de bestaande Pay-teruggangen worden gemonteerd');
      assert.equal(typeof fn, 'function');
      assert.equal(teruggangen.has(soort), false, 'Een teruggang wordt eenmaal gemonteerd');
      teruggangen.add(soort);
    },
    maak: weigerExterneOpdracht, dienIn: weigerExterneOpdracht
  };
  const { pay } = require('../../server/kern/pay')({ db, save: dbm.save, bijeen: dbm.bijeen,
    economischeBoekingEenmaal: dbm.economischeBoekingEenmaal, bewerkCollectie: dbm.bewerkCollectie,
    payBoekingenVoegToe: dbm.payBoekingenVoegToe, crypto, schoon: x => String(x || ''),
    betaal: { AANBIEDER: 'simulatie', async maakBetaling() { throw Error('Geen externe provider in deze proef'); } },
    vrijgave: require('../../scripts/lib/proefvrijgave').proefVrijgave(),
    keyVanCodenaam: async () => ({ key: KLANT }), sseToCustomer() {}, betaalOpdrachten });
  assert.deepEqual([...teruggangen].sort(), ['pay-terug', 'pay-uit']);
  const betalen = pay.betaalZaak;
  pay.betaalZaak = (...args) => { payAanroepen++; return betalen(...args); };
  const punten = require('../../server/kern/ervaring/leden/punten')({ db, save: dbm.save, nu: () => new Date().toISOString() });
  const vakwerk = require('../../server/kern/vakwerk').maakVakwerk({ db, save: dbm.save, crypto,
    bewerkCollectie: dbm.bewerkCollectie, findSupplier, boekingenVanZaak: dbm.boekingenVanZaak,
    ordersVanZaak: dbm.ordersVanZaak }).vakwerk;
  const session = { key: KLANT, tier: 'business' };
  const ctx = { db, save: dbm.save, crypto, pay, vakwerk, facturatie, ...punten,
    findSupplier, liveCodename: () => 'ALFA', ledenvoordeelVoor: () => 0,
    zorgContact() { meldingen++; }, notifySupplier() { meldingen++; }, sseToSupplier() { meldingen++; }, sseToOffice() { meldingen++; } };
  const lid = require('../../server/kern/lidacties')(ctx);
  if (actie === 'wacht-boek' || actie === 'wacht-herstel' || actie === 'wacht-credit') {
    zend({ soort: 'gelezen', stand: stand() });
    await new Promise(resolve => process.once('message', b => { assert.equal(b, 'ga'); resolve(); }));
  }
  const voor = stand(); let antwoord;
  if (['pay', 'herstel', 'wacht-herstel'].includes(actie))
    antwoord = await lid.betaalBoekingVoor(session, { ref: REF }, { actueel: () => invoer.gezag !== false });
  else if (['boek', 'wacht-boek'].includes(actie)) antwoord = await facturatie.boek({ verkoperCode: ZAAK,
    koper: { key: KLANT, codenaam: 'ALFA' }, ref: invoer.ref || 'HAND', totaal: 12.10, btw: 21, betaald: false });
  else if (['credit', 'wacht-credit'].includes(actie)) antwoord = await facturatie.metCollecties({}, {}, (w, motor) => {
    const f = w.facturen.find(x => x.ref === (invoer.ref || 'HAND') && x.documentSoort !== 'creditnota');
    const b = { factuurId: f?.id, verkoperCode: ZAAK, actor: 'fixture-manager', reden: 'Afgesproken correctie',
      creditregels: [{ bronRegel: 0, bedragMinor: 100 }], terugbetaalDatum: '2027-01-01' };
    const p = motor.creditnotaVoorbeeld(b); if (p.error) return p;
    return motor.crediteerInBundel({ ...b, akkoord: true, bronVersie: p.bronVersie });
  });
  else if (actie === 'dirty-teller') {
    db.data.factuurTeller++;
    try { antwoord = await facturatie.boek({ verkoperCode: ZAAK, totaal: 12.10, btw: 21, ref: 'ONBEVESTIGD' }); }
    catch (e) { antwoord = { code: e.code, error: e.message }; }
  }
  else if (actie === 'corrupt') {
    const key = invoer.key || 'factuurTeller';
    if (invoer.wis) lezer.prepare('DELETE FROM kv WHERE key=?').run(key);
    else lezer.prepare('UPDATE kv SET val=?, deleted=? WHERE key=?').run(kluis.versleutel(JSON.stringify(invoer.waarde)), invoer.grafsteen ? 1 : 0, key);
  }
  else if (actie === 'wijzig-tarief') {
    db.data.suppliers[0].land = 'DE'; db.data.suppliers[0].name = 'Gewijzigde naam';
    db.data.boekingen[0].service.name = 'Later veranderd'; dbm.save(['suppliers', 'boekingen']);
  }
  assert.equal(externeOpdrachten, 0, 'Ook een opgevangen fout mag geen externe betaalopdracht verbergen');
  const na = stand(); lezer.close();
  return { antwoord, voor, na, meldingen, payAanroepen };
}
if (require.main === module) kind(process.argv[2], JSON.parse(process.argv[3] || '{}'))
  .then(uit => process.send({ soort: 'klaar', uit }, () => process.exit(0)))
  .catch(e => { console.error(e.stack || e); process.exit(1); });
module.exports = { start, draai, REF, KLANT, ZAAK, ONTVANGST, kopie };
