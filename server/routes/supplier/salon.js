/* Domein "supplier" (deelmodule): De Salon (marketing van de zaak). Draait op de
   gedeelde kern. Publiceren kan pas met een compleet Salon-profiel en met de
   Salon-marketing aan in de eigen boardroom. */
module.exports = (kern) => {
/* Mag deze zaak publiceren? Een vraag zonder HTTP (./salon/mag.js), zodat de
   marketingbalie en de PR-klok dezelfde gebruiken. */
const klaar = require('./salon/mag')(kern);

// De Salon is verplicht: publiceren (post/folder/deal/poll) kan pas met een
// compleet profiel (bio + foto). De bio/foto-endpoints zelf blijven altijd open.
// Bovendien kan de zaak zijn Salon-marketing in zijn eigen boardroom uitzetten.
function eisSalonProfiel(req, res) {
  const nee = klaar(req.supplier);
  if (!nee) return true;
  res.status(nee.status).json({ error: nee.error });
  return false;
}
/* De publicatie- en profiellaag draaien als submodules op de gedeelde
   kern; eisSalonProfiel gaat als tweede argument mee. */
const pub = require('./salon/publiceren')(kern, eisSalonProfiel);
require('./salon/profiel')(kern, eisSalonProfiel);
require('./salon/claims')(kern);
/* Voor de marketingbalie (./marketing-salon.js), via supplier-deel2.js. */
return { klaar, ...pub };
};
