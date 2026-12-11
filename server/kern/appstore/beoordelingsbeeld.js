/* Leesbeelden voor kantoor en uitgever. Alleen levende lezers en publieke
   projecties worden meegegeven, nooit save, opslag of een besluitfunctie.
   Publicatie en intrekking blijven uitsluitend in besluit.js. */
'use strict';
const { MACHTIGINGEN, DOELEN, NIET_GEBOUWD } = require('./machtigingen');
const { BUDGET } = require('./keuring');

module.exports = ({ S, norm, uitgever, publiekU, app, versie, publiekV }) => {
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

  const wachtrij = () => Object.values(S().versies).filter(v => v.status === 'wacht-op-mens')
    .sort((a, b) => (a.at < b.at ? -1 : 1))
    .map(v => Object.assign(publiekV(v), { tovLive: tovLive(v) }));

  /* Wat de uitgever van zijn eigen kant ziet. Alleen zijn eigen apps: een
     uitgever is geen kantoor. */
  function mijnUitgeverij(org) {
    const o = norm(org);
    const u = uitgever(o);
    const apps = Object.values(S().apps).filter(a => a.org === o).map(a => ({
      sleutel: a.sleutel, naam: a.naam, categorie: a.categorie, at: a.at,
      live: a.live ? publiekV(versie(a.live)) : null, ingetrokken: a.ingetrokken || null,
      versies: Object.values(S().versies).filter(v => v.sleutel === a.sleutel).sort((x, y) => (x.at < y.at ? 1 : -1)).map(publiekV)
    }));
    return { uitgever: u ? publiekU(u) : null, apps, budget: BUDGET,
      /* De doelen gaan mee, want een uitgever moet ze kunnen KIEZEN en niet
         opzoeken. Een gesloten lijst die je pas leert kennen door een afkeuring,
         is een gesloten lijst die vier inzendingen kost. */
      machtigingen: MACHTIGINGEN.map(m => ({ id: m.id, label: m.label, geeft: m.geeft, nooit: m.nooit, risico: m.risico,
        doelen: m.doelen.map(d => ({ id: d, uitleg: DOELEN[d] })) })),
      nietGebouwd: NIET_GEBOUWD };
  }

  return { wachtrij, mijnUitgeverij, tovLive };
};
