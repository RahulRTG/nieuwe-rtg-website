/* De Rechterhand bezit zijn dossierfuncties. Ze worden niet over de gedeelde
   kern uitgespreid: vooral logboek is daar ook een infrastructuurnaam.
   Andere werelden krijgen bij hun opbouw alleen de benodigde bronfunctie. */
'use strict';
module.exports = (kern, hulp) => {
  const { db, save, crypto, liveCodename, anthropic, DATA_DIR } = hulp;
  const dossier = require('../kern/rechterhand')({ db, save, crypto, liveCodename, anthropic, DATA_DIR, bewerkCollectie: hulp.bewerkCollectie });
  kern.rechterhandDossier = Object.freeze(dossier);
};
