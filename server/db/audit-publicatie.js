'use strict';
/* De SQL-COMMIT mag niet gevolgd worden door een door de caller ingevoerde
   getter/setter. Bereid resultaatpublicatie en opslagbewaking vóór COMMIT voor;
   de synchrone publicatie daarna bevat uitsluitend bekende data-eigenschappen. */
const { isProxy } = require('node:util').types;
const { Nieuw, Alleen } = require('./audit-vallen');

function bereidResultaat(doel, waarde) {
  if (!doel || typeof doel !== 'object' || isProxy(doel)
      || ![Object.prototype, null].includes(Object.getPrototypeOf(doel)))
    throw new Error('Auditresultaat vereist een gewoon schrijfbaar data-object.');
  const bron = Object(waarde);
  if (isProxy(bron)) throw new Error('Auditresultaat mag geen Proxy-bron bevatten.');
  /* Zonder push: een index-setter op Array.prototype zou zo een eigen getter
     op `velden` kunnen leggen, en die liep dan na COMMIT. map zet ieder veld
     als eigen data-eigenschap neer (null voor een niet-opsombaar veld),
     zonder een setter te raadplegen. */
  const sleutels = Reflect.ownKeys(bron), velden = sleutels.map(sleutel => {
    const van = Object.getOwnPropertyDescriptor(bron, sleutel);
    if (!van.enumerable) return null;
    const naar = Object.getOwnPropertyDescriptor(doel, sleutel);
    if (!Object.hasOwn(van, 'value') || (naar && (!Object.hasOwn(naar, 'value') || !naar.writable))
        || (!naar && !Object.isExtensible(doel)))
      throw new Error('Auditresultaat bevat een accessor of niet-schrijfbaar veld.');
    return naar ? new Alleen(van.value) : new Nieuw(van.value);
  });
  return () => {
    // Geen Object.assign: ook een eigen __proto__-veld is gewone data. De
    // descriptors erven van GEEN (./audit-vallen.js), dus defineProperty leest
    // na COMMIT geen get, set of value van Object.prototype. sleutels en
    // velden hebben elke plek als eigen data: de lus leest geen index-getter.
    for (let i = 0; i < velden.length; i++) if (velden[i] !== null) Object.defineProperty(doel, sleutels[i], velden[i]);
  };
}

/* db.data[naam] zetten. Een eigen veld krijgt een gewone toewijzing (via de
   begroting en de mutatietracker). Heeft db.data de naam niet, dan
   defineProperty met een descriptor zonder prototype: een setter ERBIJ op
   Object.prototype voor die naam wordt niet geroepen en krijgt db.data niet
   (getoetst bij open, laad, lezing, save en naCommit). Geeft terug of het
   veld daarna een eigen dataveld met die waarde is. `eigen`: de aanroeper
   las de naam net als eigen dataveld (dataveld); dan geen tweede hasOwn.

   Open: een GETTER ERBIJ voor die naam krijgt db.data nog wel. publiceer
   (hieronder) leest db.data[naam] voor zijn hasOwn-controle als de
   naam geen eigen dataveld is, en de vallen van de begroting en de
   mutatietracker lezen doel[sleutel]. Zet die getter zelf een eigen veld op
   db.data, dan neemt de volgende save dat als lokaal werk en vervangt hij
   het spoor in SQL. */
function zetEigen(data, naam, w, eigen) {
  if (eigen || Object.hasOwn(data, naam)) data[naam] = w;
  else Object.defineProperty(data, naam, { __proto__: null, value: w, writable: true, enumerable: true, configurable: true });
  const d = Object.getOwnPropertyDescriptor(data, naam);
  return Boolean(d && Object.hasOwn(d, 'value') && d.value === w);
}
// De descriptor van een eigen dataveld, anders undefined.
function dataveld(data, naam) {
  const d = Object.getOwnPropertyDescriptor(data, naam);
  return d && Object.hasOwn(d, 'value') ? d : undefined;
}
function plaats(data, naam, w, eigen) { if (!zetEigen(data, naam, w, eigen)) throw new Error('db.data houdt ' + naam + ' niet vast.'); }

module.exports = ({ db, cache, leesBinnen, projectie }) => {
  let begroting = null; // pas bij gebruik, niet bij het laden van de module (audit-haakpunten)
  function publicaties(results) {
    const snapshots = [...new Set(results.map(r => r.op.naam))].map(naam => {
      const nieuw = leesBinnen(naam);
      (begroting ||= require('../opzet/begroting')).toetsOpslag(db.data, naam, nieuw.waarde);
      return [naam, nieuw];
    });
    // Als een caller zijn preview intussen heeft bevroren of van accessors
    // voorzien, faalt de transactie hier, vóór de native COMMIT.
    return { snapshots, resultaten: results.map(r => bereidResultaat(r.op.resultaat, r.resultaat)) };
  }
  function naCommit(_results, doos, voorbereid) {
    const { resultaten, snapshots } = voorbereid;
    for (let i = 0; i < resultaten.length; i++) resultaten[i]();
    /* De doos van ./bijeen.js heeft geen prototype. Ook bij een doos met
       prototype leest naCommit alleen eigen velden: een getter ERBIJ op
       Object.prototype voor auditOps, auditViews of auditBeelden loopt na
       COMMIT niet. */
    if (doos && Object.hasOwn(doos, 'auditOps')) {
      doos.auditOps.length = 0;
      if (Object.hasOwn(doos, 'auditViews')) doos.auditViews.clear();
      if (Object.hasOwn(doos, 'auditBeelden')) doos.auditBeelden.clear();
    }
    /* Na COMMIT gooit dit niet om een veld dat geen stand hield: slikt een
       eigen accessor op db.data de toewijzing, dan zet naCommit het journaal
       alsnog als eigen dataveld (defineProperty, descriptor zonder
       prototype). Open: de setter van die eigen accessor loopt hier na
       COMMIT. Gooit hij, of slikt hij terwijl de accessor niet
       configureerbaar is, dan gooit naCommit na COMMIT; de rijen staan dan
       in SQL. */
    for (let i = 0; i < snapshots.length; i++) {
      const naam = snapshots[i][0], nieuw = snapshots[i][1];
      if (!zetEigen(db.data, naam, nieuw.waarde))
        Object.defineProperty(db.data, naam, { __proto__: null, value: nieuw.waarde, writable: true, enumerable: true, configurable: true });
      nieuw.root = db.data; nieuw.pending = null; cache.set(naam, nieuw);
    }
  }
  /* Een lezing op db.data zetten (vernieuw en poll in ./audit-sqlite.js).
     Staat het journaal er al als eigen schrijfbaar dataveld met precies die
     waarde, op dezelfde db.data waar de lezing in de cache al lag (root),
     dan niet opnieuw: plaats zou hetzelfde zetten en hetzelfde nakijken (de
     descriptor d is die controle). Op een andere db.data loopt plaats dus,
     ook als het journaal er al staat ('een nieuwe db.data die het journaal
     al draagt') of een descriptorval dat meldt ('een nieuwe db.data krijgt
     het journaal bij view()'); een alleen-lezen veld met precies de lezing
     laat view() gooien ('een alleen-lezen veld met precies de lezing'). d
     komt door de Proxy's om db.data, en een val getOwnPropertyDescriptor
     ERBIJ op Object.prototype wordt hun val: hangt er een als publiceer
     begint, dan slaat het niets over, ook niet op dezelfde db.data en ook
     niet als de val zichzelf weghaalt ('een descriptorval ERBIJ (blijvend)
     ...' en '(eenmalig) die het journaal op dezelfde db.data weghaalt').
     Gevolg: een lezing zonder wijziging geeft de mutatietracker geen
     melding meer, en zijn waarnemers (de effectmeter,
     ../opzet/handeling.js) zien er dus niets van
     (test/sqlite-audit-publicatie.test.js, 'view() zonder wijziging'), ook
     niet de eerste na een noteer of na een save ('na een noteer en na een
     save'). Na een nieuwe db.data meldt alleen de eerste view() iets, omdat
     publiceer daar root zet ('na een nieuwe db.data meldt alleen de eerste
     view()'). */
  /* De versie die een save van lokaal werk verwacht (vervangingen in
     ./audit-sqlite.js): die van de pending van precies dit lokale werk,
     anders die van de lezing op de ingang. Beide komen uit de herkomst van
     de vaste lezing (./audit-stukken.js), niet uit c.meta: een accessor op
     de metarij (als veld of als getter meta ERBIJ) of op haar versie (in
     zo'n metarij) bepaalt dus niet wat de save verwacht
     (test/sqlite-audit-rijen.test.js, 'de versie die de save verwacht komt
     niet van de metarij (...)' en 'een accessor op de versie die eerst de
     echte geeft (...)'). */
  const versieVan = c => projectie.van(c.waarde)?.versie;
  const verwacht = (c, data, waarde) => c.pending?.root === data && c.pending?.waarde === waarde ? c.pending.versie : versieVan(c);
  const VAL = 'getOwnPropertyDescriptor';
  function publiceer(naam, nieuw) {
    if (!nieuw) return;
    const erbij = Object.hasOwn(Object.prototype, VAL); // voor d: een val die zichzelf weghaalt
    const oud = cache.get(naam), data = db.data, d = data && dataveld(data, naam);
    if (data && (!oud || (d ? d.value === oud.waarde : data[naam] === oud.waarde || !Object.hasOwn(data, naam)))) {
      if (!(d && d.value === nieuw.waarde && d.writable && oud?.root === data && !erbij)) plaats(data, naam, nieuw.waarde, d);
      nieuw.root = data;
      nieuw.pending = null;
    } else if (data && oud) {
      nieuw.pending = oud.pending?.root === data && oud.pending?.waarde === data[naam]
        ? oud.pending : { root: data, waarde: data[naam], versie: versieVan(oud) };
    }
    cache.set(naam, nieuw);
  }
  return { publicaties, naCommit, plaats, publiceer, verwacht,
    resultaat: (doel, waarde) => bereidResultaat(doel, waarde)() };
};
// Zonder [[Set]]: een setter van voor het laden krijgt de export niet.
require('./audit-vorm').zet(module.exports, 'bereidResultaat', bereidResultaat);
