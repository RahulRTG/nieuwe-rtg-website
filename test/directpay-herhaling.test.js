/* EEN HERHAALDE BETALING AAN EEN PARTNER KLOPT MET WAT ER GEBOEKT STAAT.

   "Al betaald" gaat over de lijst met betalingen en over niets anders: ook op een server die de eerste poging niet
   zag, en ook als de vastlegging van een eerder verzoek niet doorging. Directpay, de betaalwaarheid en de
   afwikkeling zijn de echte modules op de echte opslaglaag; alleen de bank en de databaseverbinding zijn nagespeeld
   (./lib/verzoekopslag.js). Met twee echte servers op een echte database: ./directpay-workers.pg.test.js.
   Draai los: node --test test/directpay-herhaling.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const tx = require('../server/db');
const context = require('../server/db/verzoekcontext');
const { opslag, db } = require('./lib/verzoekopslag');
const { maakDirectpay } = require('../server/kern/directpay');
const { maakSettlement } = require('../server/kern/settlement');

const save = () => context.noteerSave(), niets = () => {};
const goed = { geweigerd: (r) => r.status !== 200 };

function winkel(begin) {
  const o = opslag({ suppliers: [{ code: 'PROEF', name: 'Een zaak' }], directBetalingen: [], directOntvangsten: {},
    betaalVerzoeken: [], betaalWaarheid: {}, betaalWaarheidMeldingen: {}, ...begin });
  const gebeld = [];
  const betaal = { AANBIEDER: 'simulatie',
    maakBetaling: async (v) => { gebeld.push(v.referentie);
      return { id: 'p-' + v.referentie, status: 'betaald', aanbieder: 'simulatie', bedrag: v.bedrag, valuta: 'eur' }; },
    haalBetaling: async (aanbieder, id) => ({ id, status: 'betaald', aanbieder }) };
  /* Een server: eigen modules met een eigen geheugen, op dezelfde gegevens. */
  function server() {
    const { betaalWaarheid } = require('../server/opzet/betaalketen')({ db, save, crypto, betaal, env: {},
      bewerkCollectie: o.stap, log: { uitzondering: niets } });
    const dp = maakDirectpay({ ...tx, db, save, crypto, betaal, betaalWaarheid, bewerkCollectie: o.stap,
      findSupplier: (code) => db.data.suppliers.find((s) => s.code === code), notifySupplier: niets, logActivity: niets,
      sseToSupplier: niets, sseToCustomer: niets, sseToOffice: niets });
    require('../server/kern/betaalwaarheid/inkomend')({ betaalWaarheid,
      settleFactuur: maakSettlement({ db, save, dpRegistreerMunt: dp.dpRegistreerMunt, dpRegistreerBevestigd: dp.dpRegistreerBevestigd }) });
    const betaalt = (wie, idem) => dp.dpBetaalDirect({ key: wie, codename: wie.toUpperCase(), supplierCode: 'PROEF', bedragCenten: 731, idem, bron: 'app' });
    const vraagt = (idem) => dp.dpVerzoekMaak({ supplierCode: 'PROEF', actorName: 'Balie', naarCodename: 'ADA', bedragCenten: 500, idem });
    return { betaalWaarheid, betaalt, vraagt };
  }
  const klopt = (aantal, waarom) => {
    const rijen = o.bewaard('directBetalingen'), teller = o.bewaard('directOntvangsten').PROEF || { som: 0, aantal: 0 };
    assert.deepEqual([rijen.length, teller.aantal, teller.som], [aantal, aantal, aantal * 731], waarom);
    assert.equal(Object.values(o.bewaard('betaalWaarheid')).filter((w) => w.afgehandeldAt).length, aantal, 'afgehandeld is geboekt');
  };
  return { o, gebeld, server, klopt };
}
/* Ada en Bram betalen dezelfde zaak tegelijk. Dat kan naast elkaar (server/pg/verzoekdirectpay.js); hier raken hun
   verzoeken ook allebei het briefje van de zaak, en dan moet Ada het overdoen. */
const briefje = (tekst) => { db.data.suppliers[0].briefje = tekst; save(); };
async function overdoen(w, s) {
  await assert.rejects(w.o.verzoek(async () => {
    const uit = await s.betaalt('ada', 'a1'); briefje('ada');
    assert.equal((await w.o.verzoek(() => { briefje('bram'); return s.betaalt('bram', 'b1'); }, goed)).status, 200);
    return uit;
  }, goed), (e) => e.code === 'PG_REQUEST_CONFLICT');
  w.klopt(1, 'alleen Bram staat geboekt');
}

test('twee leden betalen dezelfde zaak op hetzelfde moment: allebei geboekt, niemand hoeft iets over te doen', async () => {
  const w = winkel(), s = w.server();
  const ada = await w.o.verzoek(async () => {
    const uit = await s.betaalt('ada', 'a1');
    assert.equal((await w.o.verzoek(() => s.betaalt('bram', 'b1'), goed)).status, 200);
    return uit;
  }, goed);
  assert.equal(ada.status, 200);
  w.klopt(2, 'beide betalingen, en de teller telt ze allebei');
  const nog = await w.o.verzoek(() => s.betaalt('ada', 'a1'), goed);
  assert.deepEqual([nog.herhaald, nog.betaling.ref], [true, ada.betaling.ref]);
  w.klopt(2);
});

test('moet iemand zijn betaling overdoen, dan staat zij daarna echt in de boeken', async () => {
  const w = winkel(), s = w.server();
  await overdoen(w, s);
  const weer = await w.o.verzoek(() => s.betaalt('ada', 'a1'), goed);
  assert.deepEqual([weer.status, weer.herhaald], [200, undefined]);
  w.klopt(2, 'beide betalingen');
  assert.equal(w.gebeld.length, 2, 'de bank is voor elke betaling een keer gebeld');
  const nog = await w.o.verzoek(() => s.betaalt('ada', 'a1'), goed);
  assert.deepEqual([nog.status, nog.herhaald, nog.betaling.ref], [200, true, weer.betaling.ref], 'en nu is het een herhaling');
  w.klopt(2);
});

test('doet niemand het over, dan boekt de herstelronde haar alsnog', async () => {
  const w = winkel(), s = w.server();
  await overdoen(w, s);
  await w.o.verzoek(() => s.betaalWaarheid.ronde({ tot: Date.now() + 3600000 }));
  w.klopt(2, 'beide betalingen');
  assert.equal((await w.o.verzoek(() => s.betaalt('ada', 'a1'), goed)).herhaald, true);
  w.klopt(2);
});

test('een andere server geeft op dezelfde sleutel hetzelfde bonnetje terug', async () => {
  const w = winkel(), een = w.server(), twee = w.server();
  await w.o.verzoek(() => twee.betaalt('bram', 'b1'), goed);
  const hier = await w.o.verzoek(() => een.betaalt('ada', 'a1'), goed);
  const daar = await w.o.verzoek(() => twee.betaalt('ada', 'a1'), goed);
  assert.deepEqual([daar.status, daar.herhaald, daar.betaling.ref], [200, true, hier.betaling.ref]);
  w.klopt(2);
});

test('ook als deze server de boeking van de andere nog niet heeft ingelezen', async () => {
  const daar = winkel(), bon = await daar.o.verzoek(() => daar.server().betaalt('ada', 'a1'), goed);
  const rijen = daar.o.bewaard('directBetalingen'), teller = daar.o.bewaard('directOntvangsten');
  const w = winkel({ betaalWaarheid: daar.o.bewaard('betaalWaarheid') }), s = w.server();
  w.o.ander('directBetalingen', (l) => { l.unshift(...rijen); });
  w.o.ander('directOntvangsten', (k) => { Object.assign(k, teller); });
  const hier = await w.o.verzoek(() => s.betaalt('ada', 'a1'), goed);
  assert.deepEqual([hier.status, hier.betaling && hier.betaling.ref], [200, bon.betaling.ref], hier.error);
  assert.equal(w.gebeld.length, 0, 'de bank wordt niet nog eens gebeld');
  w.klopt(1);
});

test('een betaalverzoek: een keer bij de klant, op welke server de balie ook herhaalt', async () => {
  const w = winkel(), een = w.server(), twee = w.server();
  await w.o.verzoek(() => twee.vraagt('v0'), goed);
  const eerste = await w.o.verzoek(() => een.vraagt('v1'), goed);
  const weer = await w.o.verzoek(() => twee.vraagt('v1'), goed);
  assert.deepEqual([weer.herhaald, weer.verzoek.ref], [true, eerste.verzoek.ref]);
  assert.equal(w.o.bewaard('betaalVerzoeken').length, 2);
  // ging de vastlegging niet door, dan bestaat het verzoek nog niet en komt het er bij de volgende tik
  await w.o.verzoek(() => een.vraagt('v2'), { geweigerd: true });
  assert.equal((await w.o.verzoek(() => een.vraagt('v2'), goed)).herhaald, undefined);
  assert.equal(w.o.bewaard('betaalVerzoeken').length, 3);
});
