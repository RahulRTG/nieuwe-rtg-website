/* Echte SQLite/Pay/Trust/punten-opzet met een lokale provider en UI-doubles.
   De kill valt DIRECT na de lokale betaalcommit, voor factuur/keuken/seinen.
   Save-observatoren geven iedere aanroep ongewijzigd door. Een tweede SQLite-
   verbinding en daarna een nieuw proces controleren de opgeslagen toestand. */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const [soort, fase, tegoedArg, grens = 'lokaal', gedrag = 'gewoon'] = process.argv.slice(2);
let oudeHistorie;
const tegoedCenten = Number(tegoedArg) || 0, zelfCenten = 2000 - tegoedCenten;
assert.ok(['order', 'rit', 'rekening', 'boeking'].includes(soort));
assert.ok(['lokaal', 'geld'].includes(grens));
const collectie = soort === 'rit' ? 'rides' : soort === 'boeking' ? 'boekingen' : 'orders';
assert.ok(['heen', 'terug'].includes(fase));
const dbm = require('../../server/db');
const { db } = dbm;
const ref = 'RTG-PROEF-' + soort.toUpperCase(), idem = soort + ':' + ref;
const zaakIdem = 'zaakbetaling:ALFA:' + idem;
const oplaadIdem = 'oplaad:ALFA:' + idem + ':autolaad';
const eventId = 'evt-autolaad-' + soort;
const zaak = { code: 'PROEF', name: 'Proefzaak', type: soort === 'boeking' ? 'wellness' : 'taxi', settings: {},
  ...(soort === 'boeking' ? { services: [{ id: 'uur', name: 'Behandeling', price: 20, duurMin: 60 }],
    vakUren: { dagen: Array(7).fill(true), van: '09:00', tot: '10:00', capaciteit: 1 } } : {}) };
if (fase === 'heen') {
  const onderwerp = {
    ref, customerKey: 'k:ALFA', customerCodename: 'ALFA', customerTier: 'business',
    supplierCode: zaak.code, supplierName: zaak.name, status: 'wacht-op-betaling', paid: false,
    at: new Date().toISOString(), total: 20, quote: 20,
    ...(soort === 'boeking' ? { price: 20, service: { ...zaak.services[0] },
      wanneer: new Date(Date.now() + 100 * 864e5).toISOString().slice(0, 10) + ' 09:00' } : {}),
    betaalMoment: soort === 'rekening' ? 'achteraf' : 'vooraf',
    type: 'taxi', from: 'A', to: 'B', passengers: 1,
    items: [{ name: 'Proef', price: 20, qty: 1 }]
  };
  db.data = {
    suppliers: [zaak], orders: !['rit', 'boeking'].includes(soort) ? [onderwerp] : [],
    rides: soort === 'rit' ? [onderwerp] : [], boekingen: soort === 'boeking' ? [onderwerp] : [],
    punten: { 'k:ALFA': { saldo: 0, tegoedCenten, historie: [] } },
    paySaldi: {}, payBoekingen: [], vreemd: { waarde: 1 }
  };
  dbm.save();
} else {
  dbm.load();
  if (gedrag === 'conflict') db.data[collectie][0].total++;
  if (gedrag === 'afdruk') db.data.payIdemAfdruk[zaakIdem] = 'ongeldig';
  if (gedrag === 'partieel') db.data[collectie][0].paid = true;
  if (gedrag === 'puntenfout') { oudeHistorie = db.data.punten['k:ALFA'].historie; db.data.punten['k:ALFA'].historie = {}; }
  if (gedrag === 'verlopen') db.data[collectie][0].at = new Date(Date.now() - 31 * 60000).toISOString();
  if (gedrag === 'nieuwebon') db.data.orders.push({ ...db.data.orders[0], ref: 'RTG-EXTRA', total: 30 });
  if (['conflict', 'nieuwebon', 'verlopen', 'afdruk', 'partieel', 'puntenfout'].includes(gedrag)) dbm.save();
}

const lezer = new DatabaseSync(path.join(process.env.RTG_DATA_DIR, 'store.db'), { readOnly: true });
const kluis = require('../../server/kluis');
// een eigen lezer die ook lijsten in blokken kent
const opslag = require('../../server/db/sqlite-blokken')({ kv: lezer, versleutel: kluis.versleutel, ontsleutel: kluis.ontsleutel });
const lees = key => {
  const rij = opslag.lees.get(key);
  return rij && !rij.deleted ? JSON.parse(rij.val.json || kluis.ontsleutel(rij.val)) : null;
};
const saves = [], commits = [];
let meet = false, vreemdeScans = 0, providerAanroepen = 0, nevenwerk = 0, payAanroepen = 0;
Object.defineProperty(db.data.vreemd, 'toJSON', {
  value() { if (meet) vreemdeScans++; return { waarde: this.waarde }; }
});
function eigenaarSave(eigenaar) {
  const noteer = (methode, sleutels) => {
    if (meet) saves.push({
      eigenaar, methode, sleutels: sleutels === undefined ? null : [...sleutels],
      duurzaam: dbm.inBundel({ duurzaam: true })
    });
  };
  const save = Object.assign((...args) => {
    noteer('save', args[0]);
    return dbm.save(...args);
  }, dbm.save);
  for (const methode of ['sleutels', 'bestaande']) save[methode] = sleutels => {
    noteer(methode, sleutels);
    const bijdrage = eigenaar === 'lid' && sleutels.length === 1 && sleutels[0] === 'punten';
    if (meet && bijdrage) assert.equal(dbm.inBundel({ duurzaam: true }), true,
      'puntentegoed wordt binnen de duurzame betaalbundel geregistreerd');
    if (meet && fase === 'heen' && grens === 'lokaal' && eigenaar === 'lid' && !bijdrage) {
      assert.equal(dbm.inBundel(), false, 'de lokale opslag is geen nog open betaalbundel');
    }
    if (meet && bijdrage && gedrag === 'bijdragefout') throw new Error('proef: bijdrage-registratie faalt');
    const uit = dbm.save[methode](sleutels);
    if (meet && fase === 'heen' && grens === 'lokaal' && eigenaar === 'lid' && !bijdrage) {
      assert.equal(methode, 'bestaande');
      assert.deepEqual(sleutels, [collectie, 'punten']);
      assert.equal(nevenwerk, 0, 'geen handler-nevenwerk voor de lokale betaalcommit');
      const resultaat = { grens: 'direct-na-lid-save', providerAanroepen, nevenwerk, vreemdeScans,
        saves, commits, vast: vast() };
      // Synchroon schrijven: een stdout-callback zou de handler laten doorgaan.
      fs.writeSync(1, JSON.stringify(resultaat) + '\n');
      process.kill(process.pid, 'SIGKILL');
    }
    return uit;
  };
  return save;
}

const betaal = {
  AANBIEDER: 'simulatie',
  async maakBetaling(o) {
    providerAanroepen++;
    assert.equal(fase, 'heen', 'een replay mag de provider nooit opnieuw starten');
    assert.equal(o.bedrag, 2000);
    return {
      id: 'pi_' + soort, status: 'succeeded', aanbieder: 'stripe',
      bedrag: o.bedrag, valuta: 'eur', referentie: o.referentie
    };
  },
  async haalBetaling() {
    throw new Error('de definitief betaalde proef vraagt geen providerherstel');
  }
};
const { trustPlane } = require('../../server/opzet/trust-bewijs')({
  db, save: eigenaarSave('trust'), betaal, vindReservering: () => null
});
const { betaalWaarheid } = require('../../server/opzet/betaalketen')({
  db, save: eigenaarSave('waarheid'), crypto, betaal,
  nu: () => new Date().toISOString(), log: null, env: process.env
});
const { pay } = require('../../server/kern/pay')({
  db, save: eigenaarSave('pay'), bijeen: dbm.bijeen,
  economischeBoekingEenmaal: dbm.economischeBoekingEenmaal,
  payBoekingenVoegToe: dbm.payBoekingenVoegToe,
  betaalWaarheid, crypto, betaal, schoon: x => String(x || ''),
  vrijgave: require('../../scripts/lib/proefvrijgave').proefVrijgave(),
  keyVanCodenaam: c => c === 'ALFA' ? { key: 'k:ALFA' } : null,
  sseToCustomer() {}, betaaldienstKosten: () => 0,
  betaalOpdrachten: {
    registreerTeruggang() {}, maak: () => ({ id: 'p' }), dienIn: async () => ({})
  }
});
if (soort === 'boeking') {
  const betaalZaak = pay.betaalZaak;
  pay.betaalZaak = (...args) => { payAanroepen++; return betaalZaak(...args); };
}
if (fase === 'heen' && gedrag === 'historisch') {
  const betaalZaak = pay.betaalZaak;
  pay.betaalZaak = (args, opties) => {
    const { afhandeling, ...oudeOpties } = opties;
    return betaalZaak(args, oudeOpties);
  };
}
const punten = require('../../server/kern/ervaring/leden/punten')({
  db, save: eigenaarSave('punten'), nu: () => new Date().toISOString()
});
// Alleen boekingen gebruiken hier de echte factuureigenaar. De bestaande
// order-/rit-/rekeningproeven behouden hun oorspronkelijke nevenwerk-double.
const facturatie = soort === 'boeking'
  ? require('../../server/kern/facturatie').maakFacturatie({ db, save: eigenaarSave('facturatie'), crypto,
    bewerkCollectie: dbm.bewerkCollectie, findSupplier: code => db.data.suppliers.find(s => s.code === code),
    keyVanCodenaam: async c => c === 'ALFA' ? { key: 'k:ALFA', codename: c } : null,
    notify() { nevenwerk++; }, sseToCustomer() { nevenwerk++; }, sseToSupplier() { nevenwerk++; },
    automatisering: { factuurGeboekt() { nevenwerk++; } } })
  : { boekMetCodenaam() { nevenwerk++; } };
const lid = require('../../server/kern/lidacties')({
  db, save: eigenaarSave('lid'), crypto, pay,
  vakwerk: soort === 'boeking' ? require('../../server/kern/vakwerk').maakVakwerk({
    db, save: opslag => dbm.save(opslag), crypto, bewerkCollectie: dbm.bewerkCollectie,
    findSupplier: code => db.data.suppliers.find(s => s.code === code),
    boekingenVanZaak: dbm.boekingenVanZaak, ordersVanZaak: dbm.ordersVanZaak }).vakwerk : undefined,
  schoon: x => String(x || ''),
  findSupplier: code => db.data.suppliers.find(s => s.code === code),
  fooiUit: () => 0, ...punten, ledenvoordeelVoor: () => 0,
  liveCodename: () => 'ALFA',
  facturatie,
  keuken: { boekVerkoopAf() { nevenwerk++; } },
  notifySupplier() { nevenwerk++; }, sseToSupplier() { nevenwerk++; },
  sseToOffice() { nevenwerk++; }, pushLive() { nevenwerk++; }
});
const betaalLid = () => lid[{ order: 'betaalOrderVoor', rit: 'betaalRitVoor', rekening: 'betaalRekeningVoor', boeking: 'betaalBoekingVoor' }[soort]](
  { key: 'k:ALFA', tier: 'business' }, { ref, supplierCode: zaak.code }, { actueel: () => true });
const waarheid = () => Object.values(lees('betaalWaarheid') || {})[0];
const melding = () => {
  const w = waarheid();
  return betaalWaarheid.providerMelding({
    eventId, gebeurtenis: 'payment_intent.succeeded', aanbieder: 'stripe',
    providerId: w.providerId, status: 'succeeded', referentie: w.id,
    bedrag: 2000, valuta: 'eur'
  });
};
function financieel() {
  const w = waarheid();
  assert.ok(w && w.status === 'BEVESTIGD' && w.afgehandeldAt,
    'waarheid en afhandeling staan op schijf');
  const saldi = lees('paySaldi'), boekingen = lees('payBoekingen');
  assert.equal(saldi['lid:ALFA'], tegoedCenten);
  assert.equal(saldi['partner:PROEF'], 2000);
  assert.equal(saldi['extern:oplaad'], -2000);
  assert.equal(saldi['extern:treasury'] || 0, 0 - tegoedCenten);
  assert.equal(Object.values(saldi).reduce((a, b) => a + b, 0), 0);
  assert.equal(boekingen.filter(b => b.soort === 'oplaad' && b.ref === w.id).length, 1);
  assert.equal(boekingen.filter(b => b.ref === ref && b.centen === zelfCenten).length, 1);
  assert.equal(lees('punten')['k:ALFA'].tegoedCenten, 0,
    'verrekend puntentegoed staat in dezelfde duurzame betaalcommit');
  const ontvangsten = lees('payIdem'), afdrukken = lees('payIdemAfdruk');
  for (const k of [zaakIdem, oplaadIdem]) {
    assert.equal(ontvangsten[k].ok, true, 'financiële ontvangst: ' + k);
    assert.equal(typeof afdrukken[k], 'string', 'inhoudsafdruk: ' + k);
  }
  const trust = lees('trustEvidence');
  assert.ok(Object.values(trust.v3.evidence).some(e => e.subjectRef.id === w.id),
    'echt betaalbewijs staat op schijf');
  const sleutel = require('../../server/db/economische-identiteit')
    .maakSleutel('pay-oplaad', [w.id]);
  const economisch = lezer.prepare(
    'SELECT sleutel,afdruk,antwoord FROM economische_boekingen WHERE sleutel=?'
  ).get(sleutel);
  assert.ok(economisch, 'economische opladingssleutel staat naast de grootboekmutatie');
  return { w, saldi, boekingen, ontvangsten, afdrukken, trust, economisch: { ...economisch } };
}
function vast() {
  const geld = financieel();
  const onderwerp = lees(collectie).find(x => x.ref === ref);
  const puntenstand = lees('punten')['k:ALFA'];
  assert.equal(onderwerp.paid, true);
  assert.ok(Number.isFinite(Date.parse(onderwerp.paidAt)));
  assert.equal(onderwerp.status, ['rit', 'boeking'].includes(soort) ? 'aangevraagd' : 'nieuw');
  assert.equal(onderwerp.payBetaaldCenten, zelfCenten);
  assert.equal(onderwerp.payBijgelegdCenten, tegoedCenten);
  assert.equal(onderwerp.puntenKorting || 0, tegoedCenten / 100);
  if (soort !== 'rit') assert.equal(onderwerp.betaaldMet, 'app');
  assert.equal(puntenstand.saldo, Math.floor(zelfCenten / 1000));
  assert.equal(puntenstand.historie.length, tegoedCenten ? 2 : 1);
  return { ...geld, onderwerp, puntenstand };
}

async function controleerBoekingFactuur(uit) {
  const facturen = lees('facturen'), teller = lees('factuurTeller');
  assert.equal(uit.ok, true); assert.equal(uit.factuurOpen, undefined);
  assert.equal(facturen.length, 1, 'de echte factuureigenaar bewaart één document');
  assert.equal(teller, 1);
  const f = facturen[0], receipt = lees('payIdem')[zaakIdem];
  assert.equal(f.ref, ref); assert.equal(f.totaal, 20); assert.equal(f.betaald, true);
  assert.equal(f.koper.key, 'k:ALFA'); assert.equal(f.verkoper.code, zaak.code);
  assert.deepEqual(receipt.factuur, uit.factuur, 'de bestaande ontvangst draagt dezelfde factuurverwijzing');
  assert.equal(f.id, receipt.factuur.id); assert.equal(f.nummer, receipt.factuur.nummer);
  assert.equal(f.ontvangstBinding.opdracht, receipt.factuur.opdracht);
  assert.equal(f.ontvangstBinding.idem, idem);
  const voor = vast(), payVoor = payAanroepen, nevenwerkVoor = nevenwerk;
  const herhaling = await betaalLid();
  assert.equal(herhaling.ok, true); assert.equal(herhaling.herhaald, true);
  assert.deepEqual(herhaling.factuur, uit.factuur);
  assert.equal(herhaling.factuurOpen, undefined);
  assert.deepEqual(vast(), voor, 'factuurherhaling verandert geld, ontvangst, boeking of punten niet');
  assert.deepEqual(lees('facturen'), facturen); assert.equal(lees('factuurTeller'), teller);
  assert.equal(payAanroepen, payVoor, 'factuurherhaling roept Pay niet opnieuw aan');
  assert.equal(nevenwerk, nevenwerkVoor, 'factuurherhaling verzendt geen tweede bericht');
  return { facturen, teller, factuur: uit.factuur, herhaald: herhaling.herhaald,
    lidPayAanroepen: payAanroepen, extraNevenwerk: nevenwerk - nevenwerkVoor };
}

const sqlite = require('../../server/db/sqlite'), echteSave = sqlite.saveSqlite;
const proto = DatabaseSync.prototype;
const echteExec = proto.exec, echtePrepare = proto.prepare;
let fullCommits = 0, opslagGeweigerd = false;
proto.exec = function(sql) {
  const mode = sql === 'COMMIT'
    ? echtePrepare.call(this, 'PRAGMA synchronous').get().synchronous : null;
  if (mode === 2 && meet && fase === 'terug' && gedrag === 'opslagfout' && !opslagGeweigerd) {
    opslagGeweigerd = true;
    throw new Error('proef: lokale bevestiging kan niet committen');
  }
  const uit = echteExec.call(this, sql);
  if (mode === 2 && this !== lezer) fullCommits++;
  if (mode === 2 && meet && fase === 'heen' && grens === 'lokaal' &&
      lees(collectie)?.find(x => x.ref === ref)?.paid) {
    commits.push({ sleutels: [collectie, 'punten', 'payIdem', 'payIdemAfdruk'], fullCommits: 1, duurzaam: true });
    const resultaat = { grens: 'direct-na-lid-save', providerAanroepen, nevenwerk, vreemdeScans,
      saves, commits, vast: vast() };
    fs.writeSync(1, JSON.stringify(resultaat) + '\n');
    process.kill(process.pid, 'SIGKILL');
  }
  return uit;
};
sqlite.saveSqlite = Object.assign(function(force, sleutels, audit, duurzaam) {
  const fullVoor = fullCommits;
  const uit = echteSave(force, sleutels, audit, duurzaam);
  if (meet && duurzaam && db.data.payIdem?.[zaakIdem]) {
    // Vóór de handler zijn nevenwerk uitvoert: geen latere save kan dit repareren.
    financieel();
    commits.push({
      sleutels: sleutels === undefined ? null : [...sleutels],
      fullCommits: fullCommits - fullVoor, duurzaam: uit.duurzaam
    });
    if (fase === 'heen' && grens === 'geld') {
      const vast = { ...financieel(), onderwerp: lees(collectie).find(x => x.ref === ref),
        puntenstand: lees('punten')['k:ALFA'] };
      fs.writeSync(1, JSON.stringify({ grens: 'direct-na-pay-commit', providerAanroepen,
        nevenwerk, vreemdeScans, saves, commits, vast }) + '\n');
      process.kill(process.pid, 'SIGKILL');
    }
  }
  return uit;
}, echteSave);

(async () => {
  meet = true;
  if (fase === 'heen') {
    if (gedrag === 'bijdragefout') {
      await assert.rejects(betaalLid(), /proef: bijdrage-registratie faalt/);
      const uit = { grens: 'bekend-open-bijdrage-exception', saldi: lees('paySaldi'),
        ontvangst: lees('payIdem')?.[zaakIdem] || null, onderwerp: lees(collectie).find(x => x.ref === ref),
        punten: lees('punten')['k:ALFA'] };
      assert.equal(uit.saldi['partner:PROEF'], 2000);
      assert.equal(uit.ontvangst, null);
      assert.equal(uit.onderwerp.paid, false);
      fs.writeSync(1, JSON.stringify(uit) + '\n'); lezer.close(); return;
    }
    await betaalLid();
    throw new Error('de lokale betaalcommit heeft geen echte kill veroorzaakt');
  }
  const voor = grens === 'lokaal' ? vast() : { ...financieel(),
    onderwerp: lees(collectie).find(x => x.ref === ref), puntenstand: lees('punten')['k:ALFA'] }, inboxVoor = lees('betaalWaarheidMeldingen') || {};
  if (gedrag === 'dubbel') {
    fs.writeFileSync(path.join(process.env.RTG_DATA_DIR, 'ready-' + process.pid), 'klaar');
    const tot = Date.now() + 10000;
    while (fs.readdirSync(process.env.RTG_DATA_DIR).filter(x => x.startsWith('ready-')).length < 2) {
      assert.ok(Date.now() < tot, 'de andere eigen proefworker bereikt de herstelgrens');
      await new Promise(resolve => setTimeout(resolve, 5));
    }
  }
  let foutVoor = null;
  if (gedrag === 'opslagfout' || gedrag === 'puntenfout') {
    await assert.rejects(betaalLid(), gedrag === 'opslagfout' ? /proef: lokale bevestiging/ : /unshift/);
    foutVoor = { ...financieel(), onderwerp: lees(collectie).find(x => x.ref === ref), puntenstand: lees('punten')['k:ALFA'] };
    assert.deepEqual(foutVoor, voor, 'de mislukte transactie publiceert geen paid of punten');
    if (gedrag === 'puntenfout') { db.data.punten['k:ALFA'].historie = oudeHistorie; dbm.save(['punten']); }
  }
  const uit = await betaalLid();
  if (['conflict', 'afdruk', 'partieel'].includes(gedrag) || (gedrag === 'historisch' && (tegoedCenten || soort === 'rekening'))) {
    assert.equal(uit.status, 409);
    const na = { ...financieel(), onderwerp: lees(collectie).find(x => x.ref === ref), puntenstand: lees('punten')['k:ALFA'] };
    assert.deepEqual(na, voor);
    fs.writeSync(1, JSON.stringify({ lidStatus: uit.status || 200, voor, na, providerAanroepen, nevenwerk }) + '\n');
    lezer.close(); return;
  }
  const factuurHerstel = soort === 'boeking' ? await controleerBoekingFactuur(uit) : null;
  let herhaaldeBijdragen = 0;
  const herhaald = await pay.betaalZaak({
    codenaam: 'ALFA', supplierCode: zaak.code, centen: zelfCenten, bijlageCenten: tegoedCenten,
    soort: soort === 'order' ? 'bestelling' : soort, ref, idem
  }, { registreerBijdrage: () => { herhaaldeBijdragen++; } });
  const naHerhaling = vast();
  assert.equal(pay.ontvangstZaak({ codenaam: 'ALFA', supplierCode: zaak.code, idem, ref }).ok, true,
    'ook een gemigreerde historische ontvangst blijft intern leesbaar');
  if (gedrag === 'dubbel') {
    fs.writeSync(1, JSON.stringify({ lidStatus: uit.status || 200, providerAanroepen, naHerhaling }) + '\n');
    lezer.close(); return;
  }
  await melding(); await melding();
  await betaalWaarheid.ronde({ tot: Date.now() + 10 * 3600e3 });
  const inboxNa = lees('betaalWaarheidMeldingen');
  assert.equal(inboxNa[eventId].betalingId, waarheid().id);
  assert.ok(inboxNa[eventId].verwerktAt, 'de later ontvangen webhook is verwerkt');
  const resultaat = { providerAanroepen, nevenwerk, vreemdeScans, saves, herhaaldeBijdragen, lidStatus: uit.status || 200,
    payHerhaald: herhaald.herhaald, ...(factuurHerstel ? { factuurHerstel } : {}), foutVoor, extra: lees('orders').find(x => x.ref === 'RTG-EXTRA') || null, voor, naHerhaling, naWebhooks: vast(), inboxVoor, inboxNa };
  lezer.close();
  fs.writeSync(1, JSON.stringify(resultaat) + '\n');
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
