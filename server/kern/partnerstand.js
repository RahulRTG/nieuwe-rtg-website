/* IS DEZE ZAAK DOOR RTG STILGEZET? Het kantoor schorst of beëindigt een partner
   (routes/office/partners.js) en trekt dan haar sessies in. Voor alles wat daarna
   nog zonder sessie doorloopt -- een klok, een lid dat iets met de zaak wil -- is
   dit de vraag. Geen stand is gewoon actief: dat zijn bestaande zaken. */
'use strict';

const STIL = Object.freeze(['geschorst', 'beeindigd']);
const stilgezet = (zaak) => !!zaak && STIL.includes(zaak.partnerStatus);

module.exports = { STIL, stilgezet };
