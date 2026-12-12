'use strict';

// Nummerbeleid van Service, zonder toegang tot opslag. De zaakeigenaar geeft
// zijn actuele collectie mee en bewaart pas nadat een vrij nummer is gevonden.
module.exports = function nieuwZaaknummer(crypto, bestaande) {
  const bezet = new Set(bestaande.map(z => z.id));
  // Ruime willekeur beperkt de kans op botsingen tussen afzonderlijke processen.
  // Controleer ook de actuele collectie; blijf bij een defecte bron niet draaien.
  for (let poging = 0; poging < 32; poging++) {
    const id = 'SUP-' + crypto.randomBytes(12).toString('hex').toUpperCase();
    if (!bezet.has(id)) return id;
  }
  return null;
};
