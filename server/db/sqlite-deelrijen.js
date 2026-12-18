'use strict';
/* De deelrijenkant van de SQLite-save (./sqlite-save.js) voor een
   geregistreerde collectie (./deelrijen.js).

   SAMENVOEGEN bij een externe wijziging: een ander proces schreef de collectie
   sinds onze laatste versie (rij.ver > toegepast). Net als bij een blob voegen
   we per item samen met merge3, in hetzelfde BEGIN IMMEDIATE-schrijfslot. De
   basis is wat wij het laatst op schijf wisten: het memo bij een omgezette
   collectie, laatsteJson bij een blob. Die van hen komt uit de rijen (of uit
   hun blob), in een momentopname. Het plan daarna rekent tegen wat er NU op
   schijf staat, dus tegen het memo uit die rijen; staat er bij hen een blob,
   dan is het een plan zonder memo, dat alles opnieuw schrijft. Zette een ander
   proces de collectie om terwijl wij haar als blob kenden, dan volgen wij:
   een blob over hun kopregel zou de trigger toch weigeren.
   Na de samenvoeging is de collectie een ANDER object: de voorcheck krijgt de
   maten van de nieuwe inhoud. Geeft { p, m } bij deelrijen, of { j } als het
   een blob blijft.

   NA DE COMMIT krijgt het memo het plan, in ./sqlite-save.js meteen naast
   laatsteJson (een ROLLBACK komt daar nooit). Als laatste legt het
   toetsorakel de schijf naast de bedoelde tekst: na een gewone save de tekst
   van de levende collectie, na een samenvoeging JSON.stringify van de
   samenvoeging. Getoetst met een vergeten rij (gewone save) en met een rij
   van dezelfde lengte (samenvoeging), in test/deelrijen-sqlite.test.js.

   DE COLLECTIEPOORT (./collectie-sqlite.js) leest en schrijft zo'n collectie
   door dezelfde codec, onder haar eigen BEGIN IMMEDIATE, en nooit JSON.parse
   op een kopregel (de tx-veegronde liep daar op stuk):
   - poortLees: de tekst op schijf met het memo dat erbij hoort. Is de kopregel
     die van laatsteJson, dan is dat het memo van dit proces (de versie in de
     kopregel maakt hem uniek); anders komen beide uit de rijen. null bij een
     blob of zonder rij: dan leest de poort zoals altijd.
   - basis: wat dit proces het laatst op schijf wist, als tekst (zoals de poll).
   - poortSchrijf: een geregistreerde collectie die op schijf geen blob is
     (omgezet, zonder rij of een grafsteen) wordt rijen plus de kopregel die de
     poort in de kv-rij zet. Het plan rekent tegen het memo van wat er nu op
     schijf staat, of zonder memo alles opnieuw, merk inbegrepen. Een blob
     blijft een blob (null): een omzetting halverwege doet alleen de migratie.
   - poortBevestig: na de COMMIT volgt het memo de schijf, maar alleen als de
     publicatie ook laatsteJson bijwerkte. Daarna het orakel: de schijf stelt
     de committekst samen. */
const deelrijen = require('./deelrijen');
const { melder } = require('./botsing'); // C6: een botsing is hoorbaar

function samenvoeg({ kvdb, db, k, p, m, laatsteJson, merge3, ser, voorcheck }) {
  const hun = deelrijen.lees(kvdb, k);
  const base = p ? m && deelrijen.memoTekst(k, m) : laatsteJson.get(k);
  const samen = merge3(base === undefined ? undefined : JSON.parse(base), db.data[k], JSON.parse(hun.tekst), melder(k));
  db.data[k] = samen;
  if (!p && !hun.memo) {
    const j = JSON.stringify(samen);
    voorcheck.onthoud(k, j.length, samen);
    return { j };
  }
  const uit = { m: hun.memo, p: deelrijen.plan(k, samen, hun.memo, ser) };
  // de bedoelde tekst is hier die van de samenvoeging zelf, zoals bij een blob
  uit.p.bedoeld = () => JSON.stringify(samen);
  voorcheck.onthoud(k, uit.p.lengte, samen);
  return uit;
}

// vastgelegd: [k, kopregel of json, versie, plan, memo] uit de save
function orakel(vastgelegd, kvdb, db, mutaties) {
  for (const [k, , , p] of vastgelegd)
    if (p) deelrijen.orakel(kvdb, k, p.bedoeld || (() => mutaties.serialiseerVoorOpslag(db.data[k], k)), p.lengte);
}

/* Zonder deelMemo (een poort die in een toets los is opgebouwd) kent dit proces
   niets uit het geheugen en leest de codec de rijen uit de DB. */
function poortLees(kvdb, k, rij, laatsteJson, deelMemo) {
  if (!rij || !deelrijen.isKop(rij.val)) return null;
  const m = laatsteJson.get(k) === rij.val && deelMemo?.get(k);
  return { kop: rij.val, ...(m ? { tekst: deelrijen.memoTekst(k, m), memo: m } : deelrijen.lees(kvdb, k)) };
}
function basis(k, laatsteJson, deelMemo) {
  const lj = laatsteJson.get(k), m = deelMemo?.get(k);
  return deelrijen.isKop(lj) ? m && deelrijen.memoTekst(k, m) : lj;
}
/* s: de stand van de poort (k, gevonden, grafsteen, deel, jsonNa); v: de verse
   versie; waarde: die na de bewerker, waar jsonNa JSON.stringify van is. Het
   plan rekent op die waarde en niet op de ontlede jsonNa: een JSON.rawJSON
   ('1.0') bleef daar niet letterlijk, en dan zou de schijf iets anders
   samenstellen dan de committekst. Zo ziet het plan zo'n tekst en splitst het
   hem niet (./deelrijen-plan.js). */
function poortSchrijf(kvdb, s, v, waarde) {
  if (!deelrijen.geregistreerd(s.k) || (s.gevonden && !s.grafsteen && !s.deel)) return null;
  s.plan = deelrijen.plan(s.k, waarde, s.deel?.memo);
  deelrijen.schrijf(kvdb, s.plan);
  return deelrijen.maakKop(v, s.plan.delen);
}
function poortBevestig(kvdb, s, deelMemo, bijgewerkt) {
  if (bijgewerkt && deelMemo) {
    if (s.plan) deelMemo.set(s.k, deelrijen.bevestig(s.deel?.memo, s.plan));
    else if (s.deel) deelMemo.set(s.k, s.deel.memo);
    else deelMemo.delete(s.k);
  }
  if (s.plan) deelrijen.orakel(kvdb, s.k, () => s.jsonNa, s.plan.lengte);
}
// Kent dit proces een van deze sleutels als omgezet? Dan weigert het snelpad.
const omgezet = (sleutels, laatsteJson) => sleutels.some(k => deelrijen.isKop(laatsteJson.get(k)));

module.exports = { samenvoeg, orakel, poortLees, basis, poortSchrijf, poortBevestig, omgezet };
