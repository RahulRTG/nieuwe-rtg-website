/* Domein "supplier" (deelmodule): De Salon (marketing van de zaak). Draait op de
   gedeelde kern. Publiceren kan pas met een compleet Salon-profiel en met de
   Salon-marketing aan in de eigen boardroom. */
module.exports = (kern) => {
  const { zaakFunctieAan } = kern;
  const { salonProfielCompleet } = kern.salonZaak;

/* Mag deze zaak publiceren? Salon-marketing aan in de boardroom, profiel
   compleet. Een vraag zonder HTTP, zodat de marketingbalie dezelfde gebruikt. */
function klaar(supplier) {
  if (!zaakFunctieAan(supplier, 'salon')) return { error: 'Salon-marketing staat uit in uw boardroom. Zet het aan om te publiceren.', status: 409 };
  if (!salonProfielCompleet(supplier)) return { error: 'Vul eerst uw Salon-profiel in (een bio en een profielfoto). De Salon is de plek voor uw marketing, producten en folders.', status: 409 };
  return null;
}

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
/* Voor de marketingbalie (./marketing-uitgangen.js), via supplier-deel2.js. */
return { klaar, toetsTekst: pub.toetsTekst, plaats: pub.plaats, posts: pub.posts, geplandVan: pub.geplandVan, planPost: pub.planPost, antwoordOnder: pub.antwoordOnder };
};
