/* DE HANDMATIGE UITWEG VAN HET STUUR.

   Een vrije zin laten uitvoeren vraagt normaal een interpretatielaag. In de
   strikte AI-vrije stand mag RTG niet raden welk scherm, object of effect de
   mens bedoelde. Deze module vervangt dat ontbreken niet door een nepmodel:
   hij levert een concrete, rolgebonden keuzehulp en zegt hard dat er niets is
   uitgevoerd. De bestaande schermen en hun gewone poorten blijven de plek
   waar een mens de taak afmaakt.

   Deze kaart kent bewust GEEN pad, id of actie uit de zin toe. Dat zou vrije
   taal alsnog heimelijk in een opdracht omzetten. De labels zijn slechts
   zichtbare handmatige routes; de daadwerkelijke bevoegdheidscontrole zit
   daarna nog altijd op het gekozen scherm en endpoint. */
'use strict';

const { werkkaart } = require('../../lib/ai-vrij');

const PER_WERELD = Object.freeze({
  member: {
    titel: 'Kies uw handmatige taak',
    velden: [
      { id: 'onderdeel', label: 'Onderdeel', verplicht: true,
        uitleg: 'Kies in het RTG-menu de app die bij uw doel past.' },
      { id: 'gegevens', label: 'Gegevens', verplicht: false,
        uitleg: 'Vul bestemming, datum, bedrag of andere gegevens rechtstreeks in het gekozen scherm in.' }
    ],
    volgende: [
      { type: 'menu', label: 'Open de passende app via het RTG-menu (bijvoorbeeld Reizen, Agenda, Geld of Reserveringen).' },
      { type: 'zoek', label: 'Gebruik Zoeken om een specifieke RTG-functie te vinden.' }
    ],
    tekst: 'Open de passende app via het RTG-menu of zoek op de functie. De gewone formulieren houden hun eigen controles en bevestigingen.'
  },
  supplier: {
    titel: 'Kies de handmatige werkroute',
    velden: [
      { id: 'onderdeel', label: 'Werkonderdeel', verplicht: true,
        uitleg: 'Kies Kamerstatus, Klussen, Deuren, Bestellingen, Berichten of Rooster in de zaakapp.' },
      { id: 'gegevens', label: 'Gegevens', verplicht: false,
        uitleg: 'Vul de feitelijke kamer, klus, deur of bestelling in het gekozen scherm in.' }
    ],
    volgende: [
      { type: 'workflow', label: 'Gebruik de zaakapp voor de gekozen handeling; de normale rechten en bevestigingen blijven gelden.' },
      { type: 'vraag', label: 'Gebruik een van de vaste vragen: dagomzet, welke kamers zijn vuil, open bestellingen of onbeantwoorde berichten.' }
    ],
    tekst: 'Kies het passende werkonderdeel in de zaakapp. Vaste, controleerbare vragen blijven direct beschikbaar; een vrije opdracht wordt niet geraden.'
  },
  staff: {
    titel: 'Kies uw handmatige werkroute',
    velden: [
      { id: 'onderdeel', label: 'Werkonderdeel', verplicht: true,
        uitleg: 'Kies uw dienst, kamerstatus, mobiliteit of een klus in de personeelsapp.' },
      { id: 'gegevens', label: 'Gegevens', verplicht: false,
        uitleg: 'Vul de feitelijke gegevens in het gekozen scherm in.' }
    ],
    volgende: [
      { type: 'workflow', label: 'Open het passende onderdeel in de personeelsapp.' },
      { type: 'vraag', label: 'Vraag naar een vaste status of volg de bestaande taakstappen in het scherm.' }
    ],
    tekst: 'Open het passende onderdeel in de personeelsapp. RTG voert uw vrije zin niet op basis van een aanname uit.'
  }
});

function vrijeTaakKaart({ vraag, wereld } = {}) {
  const soort = PER_WERELD[wereld] || PER_WERELD.member;
  const kaart = werkkaart({
    capability: 'stuur.vrije-opdracht',
    titel: soort.titel,
    beperking: 'AI-vrije werkmodus: RTG interpreteert een vrije opdracht niet automatisch. ' +
      'Er is niets uitgevoerd, opgeslagen, geboekt of verstuurd.',
    velden: soort.velden,
    volgende: soort.volgende,
    tekst: soort.tekst
  });
  const hadVraag = String(vraag || '').trim().length > 0;
  return {
    handmatig: true,
    ai: false,
    uitgevoerd: false,
    werkkaart: kaart,
    tekst: 'AI-vrije werkmodus: ik kan deze ' + (hadVraag ? 'vrije opdracht' : 'opdracht') +
      ' niet betrouwbaar automatisch ontleden. Er is niets uitgevoerd. ' + kaart.tekst
  };
}

module.exports = { vrijeTaakKaart, PER_WERELD };
