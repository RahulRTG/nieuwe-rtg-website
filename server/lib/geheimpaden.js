/* ============================================================================
   GEHEIMPADEN -- van welke verzoeken het handelingsspoor GEEN afdruk bewaart.

   De afdruk van een lijf (./handelingwie.js) laat zien dat twee handelingen
   hetzelfde verzoek waren. Bij een inlog is dat precies het verkeerde bewijs:
   het lijf is een wachtwoord, een pincode of een code, en die zijn kort genoeg
   om te raden. Wie de afdruk kan narekenen, gokt voortaan op zijn eigen
   computer, zonder de remmen van de inlog en zonder scrypt. De sleutel op de
   afdruk houdt dat tegen zolang de sleutel geheim blijft; hier staat er
   daarnaast helemaal geen afdruk, dus ook niets om later alsnog na te rekenen.

   HET PAD BESLIST, EN NIET DE VELDNAAM. Een herstelcode heet `code`, een bewijs
   van de eerste stap `bewijs` en een stil codewoord `zin`: gewone woorden, die
   op een ander pad iets onschuldigs dragen. Een wachtwoordveld is daarnaast de
   achtervang (draagtWachtwoord, dezelfde als die van de Zaakdoos), voor de
   route die er morgen bij komt en de client die te veel meestuurt.

   WAT ER NIET OP STAAT: een pad waarvan het lijf een token of code van 128 bits
   draagt (een capability, een personeelscode, een passkey-antwoord bij een
   zware handeling). Daar valt niet op te gokken, en de afdruk onder de sleutel
   volstaat.

   DE INLOGDEUREN STAAN HIER NIET NOG EENS. Die lijst woont in
   ../middleware/remmen.js (INLOG_PADEN) en wordt hier gelezen.

   test/geheimpaden.test.js leest de broncode van server/ na: een bestand dat
   een geheim uit een lijf haalt en waarvan het pad hier ontbreekt, zakt daar.
   ========================================================================== */
'use strict';

const { isInlogPad } = require('../middleware/remmen');
const { vastePaden } = require('../web/routeindex');
const { draagtWachtwoord } = require('../kern/zaakdoos/journaal');

/* Een BOOM: het pad zelf en alles eronder. */
const BOMEN = Object.freeze([
  '/api/auth',                      // wachtwoord wijzigen en herstellen, tweede stap, mailbevestiging
  '/api/webauthn',                  // passkeys; de eerste passkey vraagt het wachtwoord
  '/api/sso',                       // het inlogbewijs van een identiteitsaanbieder
  '/api/scim/v2/Users',             // een aanbieder mag er een wachtwoord bij zetten
  '/api/kantoor/gesprek',           // de kantoorcode en de tweede factor, als gewone tekst
  '/api/techniek/sso',              // het clientgeheim van een koppeling
  '/api/herstel',                   // de hersteldelen van de eigenaar
  '/api/pin',                       // de algemene pincode
  '/api/sleutelwoorden',            // inloggen met eigen woorden
  '/api/veiligheid/codewoord',      // de zin waarmee een lid stil alarm slaat
  '/api/mijn/tweefactor',           // huidig wachtwoord, authenticator- en herstelcodes
  '/api/mijn/herstelkanaal',        // huidig wachtwoord bij een nieuw adres of nummer
  '/api/werving',                   // de code van de werkgever en de gekozen pincode
  '/api/foundation/gezin',          // gezinscode en profielsleutel in elk lijf, op veel deuren de pincode
  '/api/foundation/school/personeel', // uitnodiging en inloglink van schoolpersoneel
  '/api/member/pin',                // de contactpin van een ander lid
  '/api/rtf/social/pin'             // idem, tussen gezinnen
]);

/* Een LOS pad: ernaast of eronder ligt gewoon werk, en dat houdt zijn afdruk. */
const LOS = new Set([
  '/api/staff',                     // demo-inlog en personeelscode; /api/staff/clock is werk
  '/api/account/koppel',            // personeelspin, bedrijfsinlog, tweede factor
  '/api/account/start',             // de algemene pincode bij het openen van een werk-app
  '/api/techniek/inloggen',         // wachtwoord en code van de technische pagina
  '/api/techniek/eigenaar',         // het wachtwoord bij het overdragen van het eigenaarschap
  '/api/mijn/toestel/bind',         // het wachtwoord als herbevestiging
  '/api/rtgid/bevestig',            // een inlog elders, bevestigd met een passkey
  '/api/rtf/eigen-gezin/koppel',    // gezinscode en pincode van de beheerder
  '/api/rtf/social/oudervoeg',      // de contactpin, ingevuld door een ouder
  '/api/member/rendezvous/encounter' // de contactpin van wie je ontmoet
]);

/* Is dit een pad waarvan het lijf een geheim draagt? Een los pad wordt gelezen
   zoals de router het leest (vastePaden: met of zonder slash erachter), anders
   kwam /api/staff/ er alsnog langs. */
function isGeheimpad(pad) {
  const p = String(pad || '');
  return isInlogPad(p) || vastePaden(p).some(v => LOS.has(v))
    || BOMEN.some(b => p === b || p.startsWith(b + '/'));
}

/* Mag van dit verzoek een afdruk worden gemaakt? */
const magAfdruk = (pad, lijf) => !isGeheimpad(pad) && !draagtWachtwoord(lijf);

module.exports = { BOMEN, LOS, isGeheimpad, magAfdruk };
