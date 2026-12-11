/* DE KANTOORBANK, PER ROUTE VERKLAARD -- twee vragen en niet een.

   1. KAN DEZE HANDELING NA COMMIT EEN GELDPOSITIE WIJZIGEN? Dat is de scherpe vraag, met
      zijn eigen toets, en alleen een `true` levert GELD_BEWEGEN.
   2. EN WAT DOET ZIJ DAN WEL? Een leesroute of een regel-instelling die in het bankdomein
      woont, beweegt geen geld -- maar zij doet wel iets, en dat hoort een NAAM te hebben
      in plaats van een leeg vak. Sinds 13 september kan dat: ./effectwoorden.js heeft er
      vier werkwoorden bij (LEZEN_ANDERMANS, PLAFOND_WIJZIGEN, VOORSTEL_MAKEN,
      CONFIGUREREN), en per werkwoord is in ./standsluiting.js besloten of hij ook in de
      beschermstand dichtgaat.

   DAT IS WAAROM DIT BESTAND NIET MEER `geldpositie.js` HEET: een tabel die ook
   CONFIGUREREN draagt, is geen geldtabel.

   DE VRAAG IS MET OPZET DEZE EN NIET "zit deze route in het bankdomein". Dat tweede
   vermengt handelingstype met domeincontext, en dan wordt het effectmodel juist minder
   waar op het moment dat je het voor causaliteit wilt gebruiken (zie punt 2).

   WAT DEZE TABEL REPAREERT, en het was een echte vervalsing in twee richtingen. Van de
   39 kantoor-bankroutes droegen er vier GELD_BEWEGEN -- /draai, /leden, /mislukking en
   /nood -- en geen van die vier verplaatst een euro. Ze kregen het omdat de collectie
   `bankregie` ("de bediening van de bankkant") als geld was ingedeeld; dat is inmiddels
   BEVEILIGING_VERZWAKKEN, wat zij werkelijk zijn. Tegelijk stonden de routes die WEL
   een geldpositie wijzigen op `onbekend`, want de idempotentieproef komt er niet langs:
   /handtekening/bevestig eist twee kantoormensen op naam, en een script kan de tweede
   niet zijn. Verklaring is daar de enige weg, en dan hoort er per regel een grond te
   staan die een tweede lezer kan betwisten.

   DE GRENS TUSSEN JA EN NEE: JA is "na deze handeling staat er een ander bedrag op een
   positie", NEE is "zij verandert wat er MAG of KAN". Een rood-limiet verhogen maakt geld
   MOGELIJK en verplaatst het niet; wie die twee samenvoegt kan later niet meer zien welke
   handeling het geld bewoog. De ENABLER en de BEWEGING zijn twee dingen.

   DE DERDE KOLOM IS EEN LIJST EN MAG LEEG ZIJN, en dat is geen slordigheid: /gezond leest
   een SYSTEEMstand en geen gegevens van iemand, en /bevoegdheid leest een matrix per land.
   Daar past geen van de zeventien werkwoorden, en er een uitkiezen dat er bijna op lijkt
   zou semantiek verzinnen op precies de plek waar dat niet mag.

   EN DE TABEL IS GESLOTEN OVER ZIJN BEREIK. test/kantoorbank.test.js eist dat ELKE
   /api/office/bank/-route hier een antwoord heeft: een nieuwe route zakt dus tot iemand
   de vraag beantwoordt (de reden staat in die toets). */
'use strict';
const { KANTOORBANK } = require('./kantoorbank-effecten');

/* Per pad: kan het na commit een geldpositie wijzigen, en waarom. De grond is geen
   sier -- hij is wat een tweede lezer nodig heeft om de indeling te betwisten. */


/* Het bereik waarover deze tabel GESLOTEN is. Buiten dit bereik zegt hij niets, en dat
   is iets anders dan `false` -- vandaar een expliciete grens in plaats van een lege
   uitslag (BESTUUR.md: `niet vast te stellen` is een eersteklas uitslag). */
const BEREIK = /^\/api\/office\/bank\//;

function geldpositieVan(pad) {
  const rij = KANTOORBANK[String(pad || '')];
  if (rij) return { binnenBereik: true, kan: rij[0], grond: rij[1] };
  return { binnenBereik: BEREIK.test(String(pad || '')), kan: null,
    grond: BEREIK.test(String(pad || ''))
      ? 'deze route valt binnen het bereik van de tabel maar heeft er geen antwoord: de vraag is ' +
        'niet beantwoord, en dat is geen nee'
      : 'buiten het bereik van deze tabel; zij zegt hier niets, en dat is geen nee' };
}

/* DE KLASSEN VAN EEN ROUTE -- wat zij WEL doet, als er een woord voor is.

   GEEFT `null` BUITEN DE TABEL EN EEN LIJST ERBINNEN, en die twee mogen nooit op elkaar
   gaan lijken: `null` betekent "hierover is niets verklaard", `[]` betekent "verklaard, en
   geen van de zeventien werkwoorden past" (een systeemstand lezen, een matrix per land).
   Wie beide als leeg leest, heeft een bron gebouwd die zwijgen als antwoord geeft. */
function klassenVan(pad) {
  const rij = KANTOORBANK[String(pad || '')];
  if (!rij) return null;
  return Array.isArray(rij[2]) ? rij[2].slice() : [];
}

module.exports = { KANTOORBANK, BEREIK, geldpositieVan, klassenVan };
