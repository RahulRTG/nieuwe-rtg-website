/* RTG CONCERN (deelmodule): WAT ER VAN BUITEN AAN EEN ENTITEIT HANGT -- haar
   RTG-rekening (../bank/entiteit.js) en de werkruimtes die aan haar gekoppeld zijn
   (../../bedrijf/entiteitkoppeling.js).

   Allebei leest het concern ze bij hun eigenaar en bewaart het er niets van. Tot
   22 december 2026 vroeg niemand ernaar: een entiteit met geld op haar rekening kon
   gewoon weg, en dan kwam haar eigenaar er zelf niet meer bij terwijl de werkruimte
   ervan bleef betalen.

   KAN HET NIET WORDEN GEVRAAGD, DAN IS HET ONBEKEND en niet "niets". Dan gaat er
   ook niets weg. */
'use strict';

module.exports = ({ rekeningVan, werkruimteLaag }) => {
  const laag = () => (typeof werkruimteLaag === 'function' ? werkruimteLaag() : null) || {};
  const rekening = () => (typeof rekeningVan === 'function' ? rekeningVan() : null);

  /* De gekoppelde werkruimtes, met code en naam; null is: niet te zeggen. */
  const werkruimtes = (id) => (typeof laag().entiteitRuimtes === 'function' ? laag().entiteitRuimtes(id) : null);
  /* Een ervan losmaken. Of de entiteit van de vrager is, heeft de route al bewezen. */
  const los = (e, code) => (typeof laag().entiteitLosVanBuiten === 'function' ? laag().entiteitLosVanBuiten(e, code)
    : { status: 503, error: 'De werkruimtes zijn nu niet bereikbaar. Er is niets losgemaakt; probeer het later opnieuw.' });

  /* Wat er eerst moet gebeuren voordat deze entiteit weg kan, in hele zinnen. */
  function eerst(id) {
    const ruimtes = werkruimtes(id), vraag = rekening();
    if (!Array.isArray(ruimtes) || typeof vraag !== 'function')
      return ['Of er een werkruimte of een RTG-rekening aan hangt, is nu niet na te gaan; probeer het later opnieuw.'];
    const uit = [];
    if (ruimtes.length) uit.push('Maak eerst ' + (ruimtes.length === 1 ? 'de werkruimte ' : 'deze werkruimtes ervan los: ') +
      ruimtes.map((r) => r.naam || r.code).join(', ') + (ruimtes.length === 1 ? ' ervan los.' : '.'));
    if (vraag(id)) uit.push('Laat eerst haar RTG-rekening sluiten; dat doet RTG, en het kan pas als er geen geld meer op staat.');
    return uit;
  }

  return { werkruimtes, los, eerst };
};
