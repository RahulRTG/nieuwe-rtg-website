/* De verkoopafspraak en de commissierekening ophangen (PRIJZEN.md par. 9.3).

   Uitgeknipt uit ./kernlaag3c.js op de omvangsgrens. De ronde daar roept de
   rekening aan. De twee hangen aan het abonnement van de zaak, want dat bepaalt
   het percentage. De fiscale jaargangen ontstaan later in de opstart en worden bij
   het aanroepen gelezen. */
'use strict';
const tarief = require('../kern/fiscaal/tarief');

module.exports = (kern, { db, save, zaakAbonnement, verkopen, findSupplier }) => {
  const regelbron = require('../kern/fiscaal/regelbron')(() => kern.regelwacht && kern.regelwacht.jaargangen);
  const { datumVan } = require('../kern/tijdzone');
  const verkoopafspraak = require('../kern/commercie/verkoopafspraak').maakVerkoopafspraak({ db, save,
    zaakAbonnement });
  /* Dezelfde categorieen als de maandboekhouding van de zaak (../kern/fiscaal/maandomzet.js):
     anders rekent de commissie met een andere omzet zonder btw dan de aangifte. */
  const btwTarief = (zaak, soort, regel, op) => {
    const cat = soort === 'boeking' ? 'dienst' : soort === 'rit' ? (zaak.type === 'jet' ? 'jet' : 'vervoer')
      : tarief.catVanItem(zaak, regel.name, tarief.basisCat(zaak, db.capsVan(zaak)), regel);
    return regelbron.tariefOp(tarief.landVan(zaak), cat, datumVan(op) || '');
  };
  const rekening = require('../kern/commercie/commissierekening').maakCommissierekening({ verkopen, save,
    afspraken: verkoopafspraak, btwTarief,
    zaakMet: findSupplier,
    boekAsync: b => kern.pay.boekAsync(b), boekBekend: b => kern.pay.boekBekend(b), rekPartner: kern.pay.rekPartner });
  Object.assign(zaakAbonnement, { verkoopafspraak, verkoopcommissie: rekening });
  return rekening;
};
