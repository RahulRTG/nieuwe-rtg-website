/* De ledenpoort van de communicatiekern.

   De vriendenchat (/api/member/dm/send) en het bellen weigeren een
   geblokkeerde en houden de 9+-tekstpoort aan. Hetzelfde gesprek is ook via
   /api/comm/* te beschrijven, en daar stond geen van beide: blokkeren hield
   de ander dus niet tegen zodra hij de communicatie-app opende.

   Dit is die ene poort, voor de schrijfroutes van /api/comm. Hij geldt alleen
   voor gesprekken tussen leden (personal en group); een rit, een bestelling of
   een servicezaak heeft zijn eigen module met zijn eigen regels.

   IN EEN GROEP VERBERGT EEN BLOKKADE, EN WEIGERT ZE NIET (besluit van de
   eigenaar, 22 december 2026). Weigeren zou een lid de macht geven om een
   ander in een hele groep het zwijgen op te leggen. `zicht` levert daarom een
   leesfilter: wie jij blokkeert of wie jou blokkeert, lees je in een groep
   niet meer, en de rest van de groep merkt er niets van. */
'use strict';

const LEDEN = ['personal', 'group'];
const WEG = 'Dit contact is niet beschikbaar.';

function maakLedenpoort({ tegenover, isGeblokkeerd, zijnVrienden, keur }) {
  /* Gooit als `mij` in dit gesprek niet (meer) mag schrijven. Zegt niets over
     deelnemerschap: dat toetst de kern zelf (eis), en wie er niet in zit
     krijgt van `tegenover` niets terug. */
  function schrijf(mij, gesprekId, tekst) {
    const g = tegenover(gesprekId, mij);
    if (!g || !LEDEN.includes(g.soort)) return;
    if (g.soort === 'personal' && g.anderen.length === 1) {
      const ander = g.anderen[0];
      if (isGeblokkeerd(mij, ander)) throw new Error(WEG);
      if (!zijnVrienden(mij, ander)) throw new Error('Je bent niet meer verbonden met deze codenaam.');
    }
    if (tekst != null && String(tekst).trim()) {
      const k = keur(tekst);
      if (!k.ok) throw new Error(k.reden);
    }
  }
  /* Van wie ziet `mij` berichten? De kern past dit alleen in groepen toe. */
  const zicht = (mij) => (van) => van === mij || !isGeblokkeerd(mij, van);
  return { schrijf, zicht };
}

module.exports = { maakLedenpoort };
