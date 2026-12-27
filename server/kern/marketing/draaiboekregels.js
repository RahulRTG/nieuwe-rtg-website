/* DE REGELS VAN DE DRAAIBOEKEN, en wat een zaak over zo'n regel mag lezen. Starten, tellen
   en versturen staan in ./draaiboeken.js en routes/supplier/marketing-draaiboekpost.js; die
   twee lezen hier dezelfde regel, zodat de telling vooraf en de uitkomst hetzelfde zeggen. */
'use strict';
const klein = require('../kleinaantal');
const tijdzone = require('../tijdzone');
const klok = require('../../lib/klok');

const DAGEN = Object.freeze([60, 90, 180]);

/* `max`: hoeveel leden er in een keer passen (zie `maat`). Voor de nieuwsbrief is dat
   dezelfde maat als in de PR-kamer (./nieuwsbrief.js). */
const DRAAIBOEKEN = Object.freeze({
  winback: Object.freeze({
    naam: 'Win-back',
    uitleg: 'Aangemelde klanten die al een tijd niets kochten.',
    max: 1000,
    /* k: de klantregel uit het klantenboek, of null als het lid nooit kocht */
    valt: (k, grens) => !!(k && k.laatste && k.laatste <= grens)
  }),
  nurture: Object.freeze({
    naam: 'Nurture',
    uitleg: 'Aangemelde leden die nog nooit of pas een keer kochten.',
    max: 1000,
    valt: (k) => !k || (Number(k.aantal) || 0) <= 1
  }),
  /* De Newsletter-agent: dezelfde regel zonder filter -- iedereen die zich
     aanmeldde, en niemand anders. Volgen op De Salon telt ook hier niet. */
  nieuwsbrief: Object.freeze({
    naam: 'Nieuwsbrief',
    uitleg: 'Alle leden die zich aanmeldden voor post van deze zaak.',
    iedereen: true,
    max: require('./nieuwsbrief').MAX,
    valt: () => true
  })
});

const vandaagHuis = () => tijdzone.datumIn(klok.datum());
const gisterenHuis = () => tijdzone.plusDagen(vandaagHuis(), -1);
/* k: een klant uit het klantenboek, of null voor een lid dat hier nooit kocht. */
const valtIn = (regel, k, dag) => DRAAIBOEKEN[regel.draaiboek].valt(k, regel.dagen ? tijdzone.plusDagen(dag, -regel.dagen) : null);

/* MAG DE ZAAK WETEN HOEVEEL AANGEMELDEN ER IN DEZE REGEL VALLEN? Zij kent haar
   klanten uit haar eigen klantenboek en weet dus zelf wie er binnen de regel valt en
   wie erbuiten. Zit er in een van die groepen maar een handvol, dan zegt het aantal --
   ook nul, ook "minder dan 5", en ook naast het totaal -- of die ene zich aanmeldde.
   Daarom telt hier het HELE klantenboek en niet wie zich aanmeldde: of het aantal
   dicht is, verklapt dan zelf ook niets. De nieuwsbrief laat niemand weg; haar aantal
   is het totaal en maakt geen onderscheid. Niet na te gaan is dicht.

   VIJF DIE ZICH KUNNEN AANMELDEN. Dat vraagt een pas, en wie met een gratis account
   kocht (`gast`, opzet/kanalentoegang-klanten.js) heeft die niet. Vijf gasten en Anna
   zijn zes klanten, maar het getal gaat dan alleen over Anna. De groep zelf moet ook
   vijf zijn: een gast kan na zijn laatste bon een pas hebben genomen. */
function aantalDicht(regel, klanten, dag) {
  const id = String((regel && regel.draaiboek) || '');
  if (!Object.hasOwn(DRAAIBOEKEN, id) || !Array.isArray(klanten)) return true;
  if (DRAAIBOEKEN[id].iedereen) return false;
  const d = dag || vandaagHuis();
  const teKlein = (groep) => klein.klein(groep.length) || klein.klein(groep.filter((k) => !k.gast).length);
  return [true, false].some((binnen) => teKlein(klanten.filter((k) => valtIn(regel, k, d) === binnen)));
}

/* PAST NIET IEDEREEN ERIN, DAN STAAT DAT ERBIJ, vooraf in de telling en achteraf in de
   uitkomst. Wie na de eerste duizend kwam viel er stil af, en las het nergens. `n` is
   hoeveel leden er in de regel vallen.

   IS HET AANTAL DICHT, dan zegt ook deze zin er niets over: staat Anna alleen buiten de
   regel, dan zou hij bij 1001 aangemelden zeggen of zij erbij zit. Dan telt alleen wat de
   zaak al leest of zelf weet: het totaal van gisteren (`totaal`), en bij een regel die
   alleen over klanten gaat hoeveel klanten uit haar klantenboek erin vallen. */
function maat(regel, { n, dicht, totaal, klanten, dag }) {
  const { max } = DRAAIBOEKEN[regel.draaiboek], d = dag || vandaagHuis(), zin = 'er passen er hooguit ' + max + ' in een keer';
  if (!dicht) return n > max ? zin + ', dus ' + klein.woorden(n - max, 'aangemelde klanten') + ' krijgen deze mail niet' : '';
  const kan = valtIn(regel, null, d) ? totaal : Math.min(totaal, (klanten || []).filter((k) => valtIn(regel, k, d)).length);
  return kan > max ? zin : '';
}

module.exports = { DAGEN, DRAAIBOEKEN, vandaagHuis, gisterenHuis, valtIn, aantalDicht, maat };
