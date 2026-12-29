/* ============================================================================
   DE BEURT VAN EEN HUISKLOK -- met een eigen vastlegging, en nooit stil.

   WAAROM DIT BESTAAT (gemeten op 28 december 2026). Op PostgreSQL hoort iedere
   wijziging bij een verzoek: dat legt haar vast vlak voor zijn antwoord. Een klok
   heeft geen verzoek. Riep hij gewoon save() aan, dan was dat een wijziging zonder
   eigenaar, en daarop sluit de opslag de schrijfpoort voor IEDEREEN tot zij is
   bijgelezen (../db/postgres-verzoeken.js). Een wekker van een lid, een
   veiligheidswacht die afging of een binnengekomen mail gaf zo wie op dat moment
   iets deed een 503. Op SQLite en JSON was er niets van te zien.

   Hier krijgt de beurt een eigen context en een eigen commit
   (../db/achtergrondverzoek.js), los van elk verzoek: een timer erft anders de
   context van wie hem zette (./losvanverzoek.js). Op de andere opslagen draait
   dezelfde functie, in dezelfde tik, zoals altijd.

   WAT DE AANROEPER MOET WETEN.
   - De beurt is EEN vastlegging. Gooit hij, dan is er niets van bewaard en doet de
     volgende beurt het opnieuw.
   - Botst hij met een ander, dan draait hij precies een keer opnieuw op de verse
     stand. Een beurt kijkt dus eerst wat er al staat, zoals elke veger hier.
   - Lees de rijen BINNEN de beurt uit db.data. Een object dat je van buiten
     meeneemt, hoort bij de stand van toen.

   Een klok die vaak komt en bijna nooit iets te doen heeft, geeft `als` mee: een
   goedkope blik in de kale stand. Pas als die ja zegt, komt er een beurt.

   DRIE KLOKKEN DOEN HIER MET OPZET NIET AAN MEE: de lastafworp van De Wacht
   (kern/wacht/flood.js) en de proefopening van de storingswachter
   (functies/wachter.js) moeten meteen gelden, ook als de opslag traag is, en de
   herhaling van SCIM (scim/user-sync.js) schrijft in de identiteitskluis met een
   eigen slot. Alle drie bewaren alleen na een storing.
   ========================================================================== */
'use strict';
const { voer } = require('../db/achtergrondverzoek');
const { huidige } = require('../db/verzoekcontext');
const { losVanVerzoek } = require('./losvanverzoek');

/* Voer uit en meld een fout, ook als hij pas in een belofte zit. Een klok die
   omvalt mag het proces niet raken en hoort niet stil te zijn. `klaar` komt pas
   als de beurt vaststaat; daar stempelt een bewaker zijn ronde. */
async function nooitStil(naam, doe, { als, klaar, fout } = {}) {
  try {
    if (als && !als()) return undefined;
    const uit = await doe();
    if (klaar) klaar(uit);
    return uit;
  } catch (e) {
    // faalt de melder zelf, dan hier: een belofte die niemand opvangt legt het proces neer
    try { if (fout) { fout(e); return undefined; } } catch (x) { /* dan de regel hieronder */ }
    console.warn('[' + naam + '] deze beurt is niet vastgelegd:', (e && e.message) || e);
  }
  return undefined;
}

const klokbeurt = (naam, fn, opties) => nooitStil(naam, () => losVanVerzoek(() => voer(fn)), opties);

/* WERK DAT OP BEIDE PLEKKEN KAN VALLEN: een opzoeking die iets bijwerkt, gevraagd door een verzoek, vlak voor een
   live bericht of na het antwoord. In een open verzoek gaat het met dat verzoek mee; anders krijgt het een beurt. */
const inVerzoek = () => { const c = huidige(); return !!c && c.open && !c.stroom; };
const inVerzoekOfBeurt = (naam, fn) => (inVerzoek() ? fn() : klokbeurt(naam, fn));

module.exports = { klokbeurt, nooitStil, inVerzoekOfBeurt };
