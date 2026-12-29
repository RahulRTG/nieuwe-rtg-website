/* VERGETEN IN DE MALL (AVG art. 17): DE EIGEN VRAAG VAN EEN LID.

   Een aanvraag is van het lid: zijn woorden, zijn plaats, zijn dag, zijn budget. Vraagt hij
   om vergeten te worden, dan gaat zij in haar geheel weg, ook als zaken erop reageerden en
   ook als hij al een zaak koos. Kiezen is nog geen afspraak (./aanvragen.js: "Er is nog
   niets geboekt of betaald").

   EEN UITZONDERING: een zaak nam de klus aan, of rondde haar af. Dan staat zij in HAAR
   boeken, en die wist een ander niet. De regel blijft, met de persoon en alle woorden
   eruit: zijn vraag, de afdruk daarvan in `inhoud`, het antwoord van de zaak (dat herhaalt
   de vraag) en de teksten in het verloop. Wat blijft is de klus: welke zaak, haar bedrag,
   de dag en de stappen. Zij is gesloten, dus er kan niemand nog iets mee.

   DE SLEUTEL GAAT OP null EN NIET WEG. Het aanvraagbeeld vergelijkt `actor.key` met
   `a.key`, en een zaak heeft geen `key`: ontbrak het veld, dan was elke zaak ineens de
   eigenaar van deze regel.

   Bij andermans vraag zet een lid in de Mall nergens iets: reageren doet alleen een zaak.
   Geen save(): kern/vergeten.js legt een wissing in een keer vast. */
'use strict';
const { WEG, OP_VERZOEK } = require('../../lib/heelnaam');

/* Nam een zaak deze klus aan of rondde zij hem af, ook als het lid hem daarna heropende? */
const inHaarBoeken = (a) => ['in_behandeling', 'afgerond'].includes(a.status) ||
  (a.verloop || []).some((v) => v.actie === 'afronden');

module.exports = ({ eigenC, plek, versie }) => {
  function persoonEruit(a) {
    Object.assign(a, { key: null, tier: null, codename: WEG, wat: OP_VERZOEK, plek: plek.plekVan({}), budget: null,
      sleutel: '', inhoud: '', laatste: null, resultaat: null, status: 'gesloten', versie: versie(a) + 1 });
    for (const v of a.verloop || []) v.tekst = null;
    for (const r of a.reacties || []) r.tekst = OP_VERZOEK;
  }

  /* Hoeveel vragen van dit lid er waren; bestaat de collectie niet, dan ontstaat zij hier niet. */
  function vergeet(key) {
    const van = key ? eigenC.kijk('mallAanvragen').filter((a) => a && a.key === key) : [];
    if (!van.length) return 0;
    const weg = new Set(van.filter((a) => !inHaarBoeken(a)).map((a) => a.id));
    for (const a of van) if (!weg.has(a.id)) persoonEruit(a);
    if (weg.size) eigenC.zetBak('mallAanvragen', eigenC.bak('mallAanvragen').filter((a) => !a || !weg.has(a.id)));
    return van.length;
  }
  return { vergeet };
};
