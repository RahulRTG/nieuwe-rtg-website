/* ============================================================================
   HET ANKERSTUK -- een los anker: zijn vorm, zijn hash en zijn handtekening, en of
   een rij ankers op elkaar aansluit. Raakt geen database en geen bestemming aan;
   het kiezen en wegzetten van een anker staat in ./anker.js.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const hybride = require('../../lib/hybride-handtekening');
const { kanoniek } = require('./regel');
const { DOMEIN } = require('./sleutels');

const FORMAAT = 'rtg-auditanker-v2';
const inhoud = v => { const z = { ...v }; delete z.handtekening; return kanoniek(z); };
const ankerHash = v => crypto.createHash('sha256').update(DOMEIN + '\0' + inhoud(v)).digest('hex');

/* `sleutels` komt uit laadSleutels(). Kan deze Node ML-DSA-87 niet tekenen of niet
   nakijken, dan gooien deze twee (hybride.isRuntimeFout): dat is geen "nee". */
function teken(v, { publiek, prive }) {
  return { ...v, handtekening: hybride.teken({ domein: DOMEIN, set: publiek, prive }, inhoud(v)) };
}
const controleerHandtekening = (v, publiek) => hybride.verifieer({ domein: DOMEIN, set: publiek }, inhoud(v), v.handtekening);

/* De lijst van één sink nalopen: handtekening, boek-id, volgnummers vanaf 1
   zonder gat, en de ketenhash. Geeft de klachten terug; leeg = in orde. Een anker
   van een ander formaat, ook het oude v1, telt niet mee.

   `alleenKop`: van de handtekeningen alleen de laatste. Die staat onder de hash van
   zijn voorganger, en zo verder terug, dus daarmee ligt de inhoud van de hele lijst
   vast. Genoeg om op voort te bouwen; het nakijken (./verifieer.js) wil ze allemaal. */
function controleerLijst(lijst, { boekId, publiek, alleenKop = false }) {
  const k = [];
  let vorige = null, verwacht = 1;
  for (const v of lijst) {
    if (!v || v.formaat !== FORMAAT) { k.push('anker met onbekend formaat'); continue; }
    if ((!alleenKop || v === lijst[lijst.length - 1]) && !controleerHandtekening(v, publiek)) { k.push('anker ' + v.ankerNr + ': handtekening klopt niet'); }
    if (v.boekId !== boekId) k.push('anker ' + v.ankerNr + ' hoort bij een ander boek');
    if (v.ankerNr !== verwacht) k.push('ankerketen heeft een gat: verwacht ' + verwacht + ', gevonden ' + v.ankerNr);
    if ((v.vorigeAnkerHash || null) !== vorige) k.push('anker ' + v.ankerNr + ' wijst niet naar zijn voorganger');
    verwacht = v.ankerNr + 1; vorige = ankerHash(v);
  }
  return k;
}

module.exports = { FORMAAT, teken, controleerHandtekening, controleerLijst, ankerHash };
