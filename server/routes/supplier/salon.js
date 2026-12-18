/* Domein "supplier" (deelmodule): De Salon (marketing van de zaak). Draait op de
   gedeelde kern. Publiceren kan pas met een compleet Salon-profiel en met de
   Salon-marketing aan in de eigen boardroom. */
module.exports = (kern) => {
  const salonPost = require('./salon/plaats')(kern);

// De Salon is verplicht: publiceren (post/folder/deal/poll) kan pas met een
// compleet profiel (bio + foto). De bio/foto-endpoints zelf blijven altijd open.
// Bovendien kan de zaak zijn Salon-marketing in zijn eigen boardroom uitzetten.
// De voorwaarden zelf staan in ./salon/plaats.js (klaar), samen met het plaatsen.
function eisSalonProfiel(req, res) {
  const nee = salonPost.klaar(req.supplier);
  if (!nee) return true;
  res.status(nee.status).json({ error: nee.error });
  return false;
}
/* De publicatie- en profiellaag draaien als submodules op de gedeelde
   kern; eisSalonProfiel gaat als tweede argument mee. */
require('./salon/publiceren')(kern, eisSalonProfiel);
require('./salon/profiel')(kern, eisSalonProfiel);
require('./salon/claims')(kern);
};
