/* De gedeelde foutcodes en hun herkomst. Platformfout bepaalt de vorm
   van het antwoord en of een concrete uitvoering herhaald mag worden. */
'use strict';
/* De codes. Per code: welke status erbij hoort, of een taakloper het opnieuw mag
   proberen, en waar hij vandaan komt. Dat laatste is er zodat niemand een code
   toevoegt zonder de plek te noemen die hem uitzendt. */
const CODES = {
  RTG_METHODE_ONBEKEND: {
    status: 400, herhaalbaar: false,
    uitleg: 'De aangeroepen methode bestaat niet op de brug.',
    uitgezondenDoor: 'server/kern/appstore/brug.js'
  },
  RTG_MACHTIGING_NIET_VERLEEND: {
    status: 403, herhaalbaar: false,
    uitleg: 'De app vraagt deze machtiging in zijn manifest, maar dit lid heeft hem niet verleend of weer ingetrokken.',
    uitgezondenDoor: 'server/kern/appstore/brugweigering.js'
  },
  /* Het derde geval; waarom het er een eigen code is en niet een variant van de
     twee eromheen, staat op één plek en dat is de kop van brugweigering.js. */
  RTG_MACHTIGING_VERSMALD: {
    status: 403, herhaalbaar: false,
    uitleg: 'Het lid heeft deze machtiging aangevinkt, maar mag hem zelf niet weggeven; hij is daarom niet verleend. Noch het lid noch de uitgever lost dit met een knop op.',
    uitgezondenDoor: 'server/kern/appstore/brugweigering.js'
  },
  RTG_MACHTIGING_NIET_GEVRAAGD: {
    status: 403, herhaalbaar: false,
    uitleg: 'De app vraagt deze machtiging niet in zijn manifest, dus het lid heeft hem ook nooit kunnen geven.',
    uitgezondenDoor: 'server/kern/appstore/brugweigering.js'
  },
  RTG_ARGUMENT_ONGELDIG: {
    status: 400, herhaalbaar: false,
    uitleg: 'De methode bestaat en mag, maar de meegegeven waarden passen niet binnen de grenzen.',
    uitgezondenDoor: 'server/kern/appstore/brug.js'
  },
  RTG_TE_VEEL_AANROEPEN: {
    status: 429, herhaalbaar: true,
    uitleg: 'De rem op de brug is geraakt. Dit is de enige weigering die vanzelf overgaat.',
    uitgezondenDoor: 'server/kern/appstore/brug.js'
  },
  RTG_GEEN_ANTWOORD: {
    status: 504, herhaalbaar: null,
    uitleg: 'De brug antwoordde niet binnen vijftien seconden. Deze wordt in de CEL gemaakt en niet op de server: als de celpagina zwijgt, is er niemand die een status kan sturen.',
    uitvoeringBekend: false,
    uitgezondenDoor: 'server/kern/appstore/brugklant.js'
  },
  RTG_BRUG_FOUT: {
    status: 500, herhaalbaar: null,
    uitleg: 'De brug kon deze aanroep niet uitvoeren. Dit ligt niet aan de app.',
    uitvoeringBekend: false,
    uitgezondenDoor: 'server/kern/appstore/brug.js'
  }
};

/* Codes die er nog NIET zijn, met de reden. Zelfde afspraak als
   machtigingen.NIET_GEBOUWD: een ontwikkelaar hoort te lezen waarom iets
   ontbreekt in plaats van te denken dat hij het over het hoofd ziet. */
const NOG_GEEN_CODE = {
  RTG_DOEL_KOMT_NIET_OVEREEN: 'De brug kent het doel van een MACHTIGING (uit het manifest, gerekend bij het verlenen en in de vergunningsdiff), niet het doel van een losse AANROEP. Zolang een aanroep zijn eigen doel niet meestuurt, valt er niets te vergelijken en zou deze code nooit worden uitgezonden.',
  RTG_TEGOED_OP: 'Een app van derden beweegt geen geld (GELD.md par. 3), dus er is geen tegoed dat op kan raken.',
  RTG_NETWERK_GEWEIGERD: 'Een cel heeft geen netwerk (connect-src none). Een geweigerd verzoek bestaat niet, want er wordt er geen gedaan.'
};


module.exports = { CODES, NOG_GEEN_CODE };
