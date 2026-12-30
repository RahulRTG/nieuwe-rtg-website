/* Kantoren: EEN NIEUWE POGING NA EEN GESTAAKTE UITVOERING.

   Liep een uitvoering vast, dan staat haar voornemen op GESTAAKT, en gaf dezelfde
   sleutel steeds dat gestaakte voornemen terug: de handeling zat voorgoed vast.
   Een nieuwe poging krijgt daarom een sleutel die het gestaakte voornemen noemt.
   Nog steeds idempotent: twee keer drukken na dezelfde mislukking is een poging.
   Een AFGEWEZEN voornemen krijgt er geen: een nee wordt geen ja door het nog eens
   te vragen. */
'use strict';
module.exports = (basis, zetKlaar) => {
  let sleutel = basis, klaar = null;
  for (let poging = 0; poging < 20; poging++) {
    klaar = zetKlaar(sleutel);
    if (!(klaar.eindstand && klaar.voornemen && klaar.voornemen.stand === 'GESTAAKT')) break;
    sleutel = basis + ':na:' + klaar.voornemen.id;
  }
  return klaar;
};
