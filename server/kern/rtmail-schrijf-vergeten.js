/* VERGETEN IN DE CONCEPTENLADE VAN RTMAIL (AVG art. 17).

   Een zaak zet een antwoord klaar, of de marketingbalie doet dat voor haar, en verstuurt het
   niet. Het staat dan op het ADRES van het lid, en dat is zijn codenaam in een andere
   schrijfwijze: stille-havik-47c9@..., op oudere post stillehavik47c9@... Wie op de codenaam
   zocht vond het niet. Hier wordt daarom op het postvak vergeleken (./rtmail-adres.js), dat
   voor beide schrijfwijzen en voor elke pas hetzelfde is.

   - Een concept van een ZAAK, RTG of een overheid aan hem gaat weg, ook als het gepland
     stond: er is geen ontvanger meer, en een antwoord herhaalt de vraag.
   - Een concept van een ander LID aan hem is diens werk. De woorden blijven, zijn adres en
     zijn naam gaan eruit.
   - Zijn EIGEN concepten en instellingen gaan weg. Zijn afwezigheidsbericht zou anders in
     zijn naam blijven antwoorden.
   - Een concept aan iemand anders dat hem noemt, verliest alleen die naam, en zijn adres: dat
     leest als dezelfde naam.
   - Een ander postvak onthoudt wie er al een afwezigheidsbericht kreeg (de lus-rem in
     ./rtmail-inst.js); daar gaat zijn postvak uit.

   DE POST ZELF BLIJFT LIGGEN. Een verstuurd bericht (`rtmail`) ligt in twee postvakken; wat
   daarmee gebeurt is een apart besluit van de eigenaar.

   Geen save(): kern/vergeten.js legt een wissing in een keer vast. */
'use strict';
const { ontleed } = require('./rtmail-adres');
const heelnaam = require('../lib/heelnaam');

const VAN_EEN_ORGANISATIE = ['zaak', 'personeel', 'kantoor', 'overheid'];
const ADRES = /[\p{L}\p{N}._-]+@[\p{L}\p{N}.-]*[\p{L}\p{N}]/gu;

module.exports = ({ eigenC, busVan }) => function vergeet(codenaam) {
  const bus = busVan(codenaam), naam = heelnaam(codenaam);
  if (!bus || !eigenC.bestaat('rtmailSchrijf')) return 0;
  const s = eigenC.bak('rtmailSchrijf');
  const concepten = Array.isArray(s.concepten) ? s.concepten : [];
  const aanHem = (c) => !!c.naar && busVan(c.naar) === bus;
  const zonderHem = (t) => naam.zonder(t, heelnaam.WEG).replace(ADRES, (a) => (busVan(a) === bus ? heelnaam.WEG : a));
  const over = concepten.filter((c) => !c || (c.bus !== bus && !(aanHem(c) && VAN_EEN_ORGANISATIE.includes(ontleed(c.van).soort))));
  for (const c of over.filter(Boolean)) {
    if (aanHem(c)) c.naar = '';
    for (const veld of ['onderwerp', 'tekst']) if (typeof c[veld] === 'string') c[veld] = zonderHem(c[veld]);
  }
  if (over.length < concepten.length) s.concepten = over;
  if (s.vakken) delete s.vakken[bus];
  for (const vak of Object.values(s.vakken || {})) if (vak && vak.beantwoord) delete vak.beantwoord[bus];
  return concepten.length - over.length;
};
