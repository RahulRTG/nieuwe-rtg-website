/* RTG Thuis (deelmodule van ./boeken.js): INCHECKEN KAN OP DE DAGEN VAN HET VERBLIJF, niet eerder
   en niet erna. Er stond geen datumcontrole: wie in januari voor augustus boekte kon meteen
   inchecken. Dan staat de deurcode maanden te vroeg op zijn scherm (gastZicht: na check-in is hij
   er altijd), is annuleren niet meer mogelijk, en zet een check-uit de uitbetaling aan de host
   klaar voor een verblijf dat niet heeft plaatsgevonden. */
'use strict';
const { datumIn } = require('../tijdzone');

// null als het mag, anders de weigering
module.exports = (b) => {
  if (b.status !== 'bevestigd') return { status: 409, error: 'Deze boeking is niet klaar voor check-in.' };
  const vandaag = datumIn();
  if (vandaag < b.van) return { status: 409, error: 'Inchecken kan vanaf de dag van aankomst (' + b.van + ').', vanaf: b.van };
  if (vandaag > b.tot) return { status: 409, error: 'Dit verblijf is voorbij; inchecken kan niet meer.' };
  return null;
};
