/* SYSTEEMWET: CENTRAAL GEZAG EN FRICTIE.

   Geen enkel domein maakt een tweede frictieschaal. Deze module beeldt
   domeinwoorden af op de ene canonieke schaal van server/kern/frictie
   (`NIVEAUS`: hand, assist, auto) en toetst altijd tegen de centrale bodem
   (server/kern/frictie/bodem.js). Een domein mag strenger zijn dan de bodem,
   nooit soepeler. */
'use strict';

const { NIVEAUS } = require('../frictie');
const { bodemVoorPad, strengste } = require('../frictie/bodem');

const DOMEIN_NAAR_FRICTIE = Object.freeze({
  verboden: NIVEAUS.hand,
  hand: NIVEAUS.hand,
  mensbevestigt: NIVEAUS.assist,
  voorstel: NIVEAUS.assist,
  voorstellen: NIVEAUS.assist,
  klaarzetten: NIVEAUS.assist,
  assist: NIVEAUS.assist,
  mag: NIVEAUS.auto,
  lezen: NIVEAUS.auto,
  klein: NIVEAUS.auto,
  kijken: NIVEAUS.auto,
  automatisch: NIVEAUS.auto,
  auto: NIVEAUS.auto
});

const FRICTIE_UITLEG = Object.freeze({
  [NIVEAUS.hand]: 'Uitsluitend een mens; niet door de machine uitvoerbaar.',
  [NIVEAUS.assist]: 'De machine mag voorbereiden; een mens bevestigt buiten het model.',
  [NIVEAUS.auto]: 'Uitvoerbaar binnen beleid met zichtbaar spoor.'
});

/* Bepaal het canonieke frictieniveau voor een domeinoordeel en (optioneel) pad.
   Onbekend valt altijd veilig terug op `assist`, nooit op `auto`. */
function frictieVan({ laag, pad } = {}) {
  const sleutel = String(laag || '').trim().toLowerCase();
  const uitDomein = DOMEIN_NAAR_FRICTIE[sleutel] || NIVEAUS.assist;
  const bodem = pad ? bodemVoorPad(pad) : null;
  const eind = strengste(uitDomein, bodem && bodem.minimum);
  return {
    frictieNiveau: eind,
    bron: bodem && eind === bodem.minimum && bodem.minimum !== uitDomein ? 'bodem:' + bodem.id : 'domein',
    bodemId: bodem ? bodem.id : null,
    uitleg: FRICTIE_UITLEG[eind]
  };
}

module.exports = { frictieVan, NIVEAUS, DOMEIN_NAAR_FRICTIE, FRICTIE_UITLEG };
