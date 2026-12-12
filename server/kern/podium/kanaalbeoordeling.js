/* De wachtrij per Podium-zone en het vastleggen van een menselijk besluit.
   Live gaan en kijken toetsen daarna opnieuw de bestaande toegangspoorten. */
'use strict';
module.exports = ({ lijsten, P, zones, codenaamVan, kanaalMet, nu, save, notify }) => {
  /* De wachtrij van het kantoor staat PER ZONE. Een 18+-aanmelding en een
     schoolstream horen niet in dezelfde rij: ze vragen een ander oordeel, van
     mogelijk een ander mens, met andere regels. Zonder zone komt alles, zoals
     het kantoor het altijd kreeg. */
  function officeLijst(zone) {
    lijsten();
    const rij = P.bak('podiumKanalen').filter(k => k.status === 'wacht' && (!zone || zones.zoneVan(k) === zone));
    const meldingen = P.bak('podiumMeldingen').filter(m => !zone || m.zone === zone);
    return { zone: zone || null,
      wachtrijen: Object.keys(zones.ZONES).map(z => ({ zone: z, naam: zones.ZONES[z].naam,
        wacht: P.bak('podiumKanalen').filter(k => k.status === 'wacht' && zones.zoneVan(k) === z).length })),
      wacht: rij.map(k => ({ id: k.id, naam: k.naam, zone: zones.zoneVan(k), genre: k.genre, bio: k.bio,
        codenaam: codenaamVan(k.key), at: k.at })),
      meldingen: meldingen.slice(-50).reverse() };
  }
  function officeBeslis(kid, besluit) {
    const k = kanaalMet(kid); if (!k) return { status: 404, error: 'Kanaal niet gevonden.' };
    if (!['goedgekeurd', 'geweigerd'].includes(besluit)) return { status: 400, error: 'Besluit is goedgekeurd of geweigerd.' };
    k.status = besluit; k.beslistAt = nu(); save();
    notify(k.key, { title: 'RTG Podium', body: besluit === 'goedgekeurd' ? 'Uw kanaal "' + k.naam + '" is goedgekeurd. U kunt live.' : 'Uw kanaal "' + k.naam + '" is niet goedgekeurd.', scope: 'podium' });
    return { status: 200, ok: true };
  }

  return { officeLijst, officeBeslis };
};
