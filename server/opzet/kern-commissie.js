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
  /* Een reis van een ander reisbureau is ook een verkoop via RTG. */
  const { reisverkopenVia } = require('../kern/commercie/reisverkopen')({ afspraken: verkoopafspraak,
    aanvragen: require('../kern/reisbureau-opslag')({ db }).ketenrijen });
  /* Een hotelkamer en een bestelling bij RTG Eten (../kern/commercie/huisverkopen.js). */
  const horeca = require('../kern/horeca')({ db, crypto: require('crypto') });
  const { huisverkopenVia } = require('../kern/commercie/huisverkopen')({ verblijven: () => kern.verblijfLijst(),
    rekeningen: code => Object.values(horeca.Hlees(code).rekeningen), factuurVan: id => kern.facturatie.vind(id) });
  /* En een bestelling bij een boer in de Mall (../kern/mall/winkelbetaling.js) of een online bestelling bij een winkel (../kern/modebezorg/verkoopvorm.js). De Mall ontstaat later in de opstart. */
  const alleVerkopen = code => [...verkopen(code), ...reisverkopenVia(code), ...huisverkopenVia(code), ...kern.mall.winkelOrders.verkopenVan(code),
    ...kern.modebezorgLid.mbGeld.verkopenVan(code)];
  /* Dezelfde categorieen als de maandboekhouding van de zaak (../kern/fiscaal/maandomzet.js):
     anders rekent de commissie met een andere omzet zonder btw dan de aangifte. */
  const btwTarief = (zaak, soort, regel, op) => {
    const cat = soort === 'verblijf' ? 'logies' : ['boeking', 'reis'].includes(soort) ? 'dienst' : soort === 'rit' ? (zaak.type === 'jet' ? 'jet' : 'vervoer')
      : tarief.catVanItem(zaak, regel.name, tarief.basisCat(zaak, db.capsVan(zaak)), regel);
    return regelbron.tariefOp(tarief.landVan(zaak), cat, datumVan(op) || '');
  };
  const rekening = require('../kern/commercie/commissierekening').maakCommissierekening({ verkopen: alleVerkopen, save,
    afspraken: verkoopafspraak, btwTarief,
    zaakMet: findSupplier,
    boekAsync: b => kern.pay.boekAsync(b), boekBekend: b => kern.pay.boekBekend(b), rekPartner: kern.pay.rekPartner });
  /* De facturatie en de meldingen ontstaan later in de opstart; ze worden bij het draaien gelezen. */
  const facturen = require('../kern/commercie/commissiefactuur').maakCommissiefactuur({ verkopen: alleVerkopen,
    facturatie: () => kern.facturatie, afspraken: verkoopafspraak,
    seinZaak: (code, maand) => { try { kern.notifySupplier(code, { icon: 'rekening', title: 'Factuur van RTG',
      body: 'De factuur voor de commissie van ' + maand + ' staat bij uw facturen. Het bedrag is al verrekend.', scope: 'facturen' }); } catch (e) { /* de factuur staat er al */ } } });
  Object.assign(rekening, facturen);
  Object.assign(zaakAbonnement, { verkoopafspraak, verkoopcommissie: rekening });
  if (kern.poortStappen) kern.poortStappen.abonnement = s => ({ kassa: zaakAbonnement.mag(s.code, 'can_use_pos'),
    afspraak: !!verkoopafspraak.afspraakVan(s.code) });
  return rekening;
};
