/* De verkoopafspraak en de commissierekening ophangen (PRIJZEN.md par. 9.3).

   Uitgeknipt uit ./kernlaag3c.js op de omvangsgrens. De ronde daar roept de
   rekening aan. Het abonnement van de zaak en de fiscale jaargangen ontstaan pas
   later in de opstart, dus die worden bij het aanroepen gelezen en niet hier. */
'use strict';
const tarief = require('../kern/fiscaal/tarief');

module.exports = (kern, { db, save }) => {
  const regelbron = require('../kern/fiscaal/regelbron')(() => kern.regelwacht && kern.regelwacht.jaargangen);
  const { datumVan } = require('../kern/tijdzone');
  const verkoopafspraak = require('../kern/commercie/verkoopafspraak').maakVerkoopafspraak({ db, save,
    zaakAbonnement: { van: code => kern.zaakAbonnement.van(code) } });
  /* Dezelfde categorieen als de maandboekhouding van de zaak (../kern/fiscaal/maandomzet.js):
     anders rekent de commissie met een andere omzet zonder btw dan de aangifte. */
  const btwTarief = (zaak, soort, regel, op) => {
    const cat = soort === 'boeking' ? 'dienst' : soort === 'rit' ? (zaak.type === 'jet' ? 'jet' : 'vervoer')
      : tarief.catVanItem(zaak, regel.name, tarief.basisCat(zaak, db.capsVan(zaak)), regel);
    return regelbron.tariefOp(tarief.landVan(zaak), cat, datumVan(op) || '');
  };
  const rekening = require('../kern/commercie/commissierekening').maakCommissierekening({ db, save,
    afspraken: verkoopafspraak, btwTarief,
    zaakMet: code => (db.data.suppliers || []).find(s => s.code === code) || null,
    boekAsync: b => kern.pay.boekAsync(b), boekBekend: b => kern.pay.boekBekend(b), rekPartner: kern.pay.rekPartner });
  Object.assign(kern, { verkoopafspraak, verkoopcommissie: rekening });
  return rekening;
};
