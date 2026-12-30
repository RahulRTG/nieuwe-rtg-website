/* De domeingrens leest uitsluitend expliciete namen uit GRENZEN.json.
   Een virtuele, prototypevrije drager houdt reflectie binnen dezelfde grens.
   De echte kern blijft laat gebonden: een later gemonteerde dienst wordt bij
   de volgende aanroep zichtbaar. Geen kopie van diensten of resultaten hier.
   Dit begrenst bedrading; toegestane services en hun gegevens zijn nog steeds
   vertrouwde code en vereisen eigen actor-, tenant- en resultaatcontracten. */
'use strict';

/* RTG ONE: geen impliciete interface of doorgeefrechten. Ook infrastructuur
   staat per domein in GRENZEN.json. De runtime berekent nooit rechten uit broncode. */
/* Een fout die zegt WAT er miste en WAAR, want daar gaat de hele grens over.
   De tekst noemt ook waar je het oplost: in GRENZEN.json en niet door de grens
   te verwijderen. */
/* ELKE OVERSCHRIJDING WORDT OOK GELOGD, en niet alleen gegooid. Die regel komt
   uit de eerste volle suite met de grens aan: achttien toetsen zakten op
   "Cannot read properties of undefined" zonder dat er ergens een grensfout in de
   uitvoer stond. Reden: routes/supplier/genrepuls.js gooit op `kern[m[0]]` en
   verderop wordt die fout ingeslikt (`catch (e) {}`). Zonder deze log is de
   grens dan even stil als de zak die hij moest vervangen -- en dan weet je wel
   DAT het stuk is, maar niet dat de grens het deed of welke naam het was.

   Een keer per paar, want anders vult een lus in een verzoek het log. */
const gelogd = new Set();
function grensFout(domein, naam) {
  const sleutel = domein + ' ' + naam;
  if (!gelogd.has(sleutel)) {
    gelogd.add(sleutel);
    console.warn('[grens] ' + domein + ' reikt naar kern.' + naam +
      ' -- niet in GRENZEN.json. Hoort hij daar? Zet hem erbij. Zo niet: dit is de grens die werkt.');
  }
  const e = new Error('domeingrens: het domein "' + domein + '" vraagt kern.' + naam +
    ' maar heeft die naam niet opgeschreven.\n' +
    '  Hoort hij daar? Zet hem in GRENZEN.json bij "' + domein + '".\n' +
    '  Hoort hij er NIET? Dan reikt dit domein te ver en is dit de grens die zijn werk doet.');
  e.domeingrens = { domein, naam };
  return e;
}

/* De doorkijk. Lezen van een toegestane naam gaat rechtstreeks naar de ECHTE
   kern (dus late binding blijft), lezen van iets anders gooit.

   Schrijven mag alleen op expliciet toegekende namen. Routers hangen nog steeds
   hun eigen bijdragen op, maar kunnen niet meer via een schrijfactie hun eigen
   rechten uitbreiden of onbenoemde kernnamen overschrijven. */
/* Wat de meldstand heeft gezien, over alle domeinen samen. Buiten maakDoorkijk
   zodat een dumper er in een keer bij kan. */
const gemeld = new Set();
const spoor = require('./contextspoor');

function maakDoorkijk(kern, domein, toegestaan) {
  if (process.env.NODE_ENV === 'production' && process.env.RTG_GRENS_MELD === '1')
    throw new Error('domeingrens: meldstand is verboden in productie');
  if (!Array.isArray(toegestaan) || toegestaan.some(n => typeof n !== 'string' ||
    !n || ['__proto__', 'prototype', 'constructor'].includes(n)))
    throw new TypeError('domeingrens: ongeldige expliciete rechten voor ' + domein);
  const mag = new Set(toegestaan);
  // Een lege drager voorkomt dat reflectie het prototype of niet-configureerbare
  // eigenschappen van de echte kern buiten de grens zichtbaar maakt.
  return new Proxy(Object.create(null), {
    get(_drager, naam) {
      const doel = kern;
      if (typeof naam !== 'string') return undefined;
      /* HET CONTEXTSPOOR (./contextspoor.js) hangt hier en nergens anders: dit
         is het enige punt waar elke toegang tot het contextobject langskomt.
         Uit tenzij RTG_CONTEXTPROEF=1, dus in de gewone stand kost het een
         booleaanse vergelijking. Waarom die meting bestaat: statisch is een op
         de zes aanroepen in dit huis niet te herleiden, juist omdat modules via
         deze zak reizen in plaats van via require. */
      if (spoor.AAN) spoor.noteer(domein, naam);
      if (mag.has(naam)) return Object.hasOwn(doel, naam) ? doel[naam] : undefined;
      /* Wat er niet in de kern ZIT kan ook geen grensovertreding zijn: dan is
         het een gewone typefout of een optionele naam, en die hoort zijn eigen
         undefined te krijgen zoals altijd. De grens gaat over reiken naar iets
         van een ander, niet over iets wat niet bestaat. */
      if (!Object.hasOwn(doel, naam)) return undefined;
      /* DE MELDSTAND, en die bestaat om de LIJST te kunnen maken. Met
         RTG_GRENS_MELD=1 gooit de grens niet maar schrijft hij het overtreden
         paar weg en laat hij door. Zo vind je in EEN opstart alle gaten in
         GRENZEN.json in plaats van er een per keer, en dat is het verschil
         tussen een middag en een minuut.

         Dezelfde vorm als server/opzet/liegpoort.js: uit tenzij iemand hem
         aanzet, in de gewone keten en niet in een tweede opstartpad -- een pad
         dat je niet draait is een pad dat niet werkt. Hij hoort NOOIT in
         productie aan te staan; die combinatie wordt bij opbouw geweigerd en
         kan ook na opbouw geen extra toegang verlenen. */
      if (process.env.RTG_GRENS_MELD === '1' && process.env.NODE_ENV !== 'production') {
        gemeld.add(domein + ' ' + naam);
        return doel[naam];
      }
      throw grensFout(domein, naam);
    },
    set(_drager, naam, waarde) {
      if (typeof naam !== 'string' || !mag.has(naam)) throw grensFout(domein, String(naam));
      return Reflect.set(kern, naam, waarde, kern);
    },
    defineProperty() { return false; },
    deleteProperty() { return false; },
    setPrototypeOf() { return false; },
    preventExtensions() { return false; },
    /* DE DOORKIJK MOET ZICH OOK VOORDOEN als een object dat alleen het
       toegestane bevat, en die eis komt uit een echte breuk bij het opstarten.

       server/routes/member/betalen.js doet `Object.assign({}, kern, {...})` om
       een submodule een aangevulde kern te geven. Object.assign LOOPT ALLE
       SLEUTELS LANGS en leest ze allemaal -- dus gooide de grens op
       `ordersVanZaak` (een supplier-naam) terwijl member die nergens gebruikt.
       De server kwam niet meer op.

       Met ownKeys en getOwnPropertyDescriptor eronder ziet zo'n kopie alleen wat
       dit domein mag, en dan is de kopie ook meteen correct begrensd in plaats
       van een gat in de grens. Enumereren is dus geen overtreding; RIJKEN naar
       een naam is dat wel. */
    has(_drager, naam) { return mag.has(naam) && Object.hasOwn(kern, naam); },
    ownKeys() { return Reflect.ownKeys(kern).filter(n => typeof n === 'string' && mag.has(n)); },
    getOwnPropertyDescriptor(_drager, naam) {
      if (!mag.has(naam) || !Object.hasOwn(kern, naam)) return undefined;
      const descriptor = Reflect.getOwnPropertyDescriptor(kern, naam);
      // Geef geen getter/setter uit de bron weg; reflectie levert dezelfde waarde
      // als lezen, zonder de bronbeschrijving of het bronobject te exporteren.
      return { value: kern[naam], writable: true, enumerable: descriptor.enumerable, configurable: true };
    }
  });
}

module.exports = { maakDoorkijk, grensFout,
  /* Voor scripts/grensmeld.js: wat de meldstand heeft opgevangen. */
  gemeld: () => [...gemeld].sort() };

/* De praktische ingang voor opzet/routes.js: laadt GRENZEN.json een keer en
   geeft een functie die per domein een doorkijk maakt.

   ONTBREEKT GRENZEN.json, dan gaat de grens NIET stilletjes open. Dan is de
   invoer van deze bewaker weg, en een bewaker zonder invoer die alles doorlaat
   is erger dan geen bewaker: hij staat er nog en niemand kijkt meer (LAT.md
   regel 3). Hij gooit bij het opstarten, met het commando erbij. */
module.exports.maakVoor = function maakVoor(kern, lezer) {
  const path2 = require('path');
  const fs2 = require('fs');
  const bestand = path2.join(__dirname, '..', '..', 'GRENZEN.json');
  let lijst;
  try { lijst = JSON.parse((lezer || fs2.readFileSync)(bestand, 'utf8')).domeinen; }
  catch (e) {
    throw new Error('domeingrens: GRENZEN.json is er niet of onleesbaar (' + e.message +
      '). Draai: npm run grenslijst. Zonder die lijst zou elke grens openstaan.');
  }
  if (!lijst || !Object.keys(lijst).length) {
    throw new Error('domeingrens: GRENZEN.json bevat geen enkel domein; dan houdt de grens niets tegen.');
  }
  /* Een onbekend domein stopt bij opbouw; geen impliciete rechten of stille lege grens. */
  return (domein) => {
    if (!Object.hasOwn(lijst, domein)) throw new Error('domeingrens: onbekend domein ' + domein + ' in GRENZEN.json');
    return maakDoorkijk(kern, domein, lijst[domein]);
  };
};
