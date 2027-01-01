/* De kantoorwachtrij en het verschil met de live versie. Alleen levende lezers en publieke
   projecties worden meegegeven, nooit save, opslag of een besluitfunctie.
   Publicatie en intrekking blijven uitsluitend in besluit.js. */
'use strict';

module.exports = ({ S, app, versie, publiekV }) => {
  /* Wat deze inzending MEER vraagt dan de versie die nu live staat. Zonder dit
     moet de mens die aftekent twee manifesten naast elkaar leggen om te zien of
     een update stiekem is gegroeid -- en dat doet niemand bij de twintigste. Het
     wordt uitgerekend en niet bewaard: een opgeslagen diff loopt achter zodra er
     een versie bijkomt (LAT-regel 4). */
  function tovLive(v) {
    const a = app(v.sleutel);
    const oud = a && a.live ? versie(a.live) : null;
    if (!oud) return { eersteVersie: true, erbij: [], anderDoel: [], eraf: [] };
    const oudM = oud.manifest.machtigingen || [], oudD = oud.manifest.doelen || {};
    const nieuwM = v.manifest.machtigingen || [], nieuwD = v.manifest.doelen || {};
    return {
      eersteVersie: false,
      erbij: nieuwM.filter(id => !oudM.includes(id)).map(id => ({ id, doel: nieuwD[id] || null })),
      anderDoel: nieuwM.filter(id => oudM.includes(id) && oudD[id] && nieuwD[id] && oudD[id] !== nieuwD[id])
        .map(id => ({ id, van: oudD[id], naar: nieuwD[id] })),
      eraf: oudM.filter(id => !nieuwM.includes(id)).map(id => ({ id, doel: oudD[id] || null })),
      prijsVan: Number(oud.manifest.prijsCenten || 0), prijsNaar: Number(v.manifest.prijsCenten || 0)
    };
  }

  const wachtrij = (opties) => Object.values(opties && opties.overzicht === true ? S.kijk().versies : S().versies).filter(v => v.status === 'wacht-op-mens')
    .sort((a, b) => (a.at < b.at ? -1 : 1))
    .map(v => opties && opties.overzicht === true
      ? { naam: v.manifest.naam, versie: v.manifest.versie, status: v.status, at: v.at }
      : Object.assign(publiekV(v), { tovLive: tovLive(v) }));

  return { wachtrij, tovLive };
};
