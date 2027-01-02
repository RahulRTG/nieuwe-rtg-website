'use strict';
// Vluchtige leesbasis voor stand en seintjes, geen tweede gegevensopslag.
// De bestaande bronhouders selecteren de rijen van dit lid. Vergelijk ook
// rij-identiteit: gelijke samenvatting betekent niet dezelfde bevoegdheidsbron.
const collecties = ['orders', 'reserveringen', 'verblijven',
  'assetGebruik', 'assetTickets', 'assetTerugkoop', 'onboarding', 'sharedAssets'];
module.exports = ({ db, bronnenVoor }) => key => ({
  leesContext: () => {
    const bron = bronnenVoor(key);
    const assets = new Set(bron.tickets.map(t => t.assetId));
    return { ...bron, orders: require('../../db').ordersVanKlant(key),
      paspoortdatum: db.data.onboarding?.profielen?.[key]?.paspoort?.vervaldatum || null,
      assets: (db.data.sharedAssets || []).filter(a => assets.has(a.id)) };
  },
  ververs: typeof db.verversVerzoekCollectie === 'function'
    ? () => db.verversVerzoekCollectie(collecties, { bewaarLezing: true }) : undefined
});
