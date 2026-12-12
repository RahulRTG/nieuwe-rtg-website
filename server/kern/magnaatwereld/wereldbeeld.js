/* Samengestelde wereld- en kantoorbeelden. De aanroeper levert de spelstaat;
   deze projecties krijgen geen opslag-, uitvoer- of schrijfbevoegdheid. */
'use strict';
module.exports = ({ publiekeSpeler, nu, DAG, gebeurtenisVandaag, STEDEN, alleFuncties, catalogus, graaf, economie, controle, boardroomControleContext, publiekeCapabilityGraph, voorstelPubliek }) => {
  function wereld(s) {
    const spelers = Object.values(s.spelers).map(publiekeSpeler);
    const dagNr = Math.floor(nu() / DAG);
    const gebeurtenis = gebeurtenisVandaag();
    return {
      naam: 'Magnaat Wereld',
      soort: 'gedeelde doorlopende simulatie',
      databron: 'echte plaatsnamen; economische cijfers zijn expliciete spelindices',
      online: spelers.length,
      gebeurtenis,
      steden: STEDEN.map((s, i) => Object.assign({}, s, {
        trend: ((dagNr + i * 7) % 11) - 5,
        actief: s.id === gebeurtenis.stadId
      })),
      wereldXp: spelers.reduce((som, p) => som + p.xp, 0),
      missiesVoltooid: spelers.reduce((som, p) => som + p.voltooid, 0)
    };
  }

  function kantoorStatus(s) {
    const spelers = Object.values(s.spelers);
    const afgerond = spelers.reduce((som, p) => som + p.taken.filter(t => t.status === 'klaar').length, 0);
    return {
      ok: true,
      cijfers: {
        rtgFuncties: alleFuncties.length,
        speelbaar: catalogus.length,
        appsGevonden: graaf().cijfers.apps,
        apiActies: graaf().cijfers.apiActies,
        werkprocessen: graaf().cijfers.werkprocessen,
        kantoren: graaf().cijfers.kantoren,
        ongedekt: graaf().cijfers.ongedekteApiActies,
        spelers: spelers.length,
        opdrachtenVoltooid: afgerond,
        voorstellenOpen: s.voorstellen.filter(v => v.status === 'voorstel').length,
        tests: s.voorstellen.filter(v => v.status === 'test').length,
        pilots: s.voorstellen.filter(v => v.status === 'pilot').length
      },
      functieStatistiek: Object.entries(s.functieStatistiek).map(([functieId, x]) => ({
        functieId, aantal: x.aantal, gemiddelde: Math.round((x.punten / (x.aantal * 375)) * 100)
      })),
      veiligheidsgrens: 'De spelbrug schrijft alleen spelstaat. Productieroutes, geld, identiteit en echte communicatie zijn niet bereikbaar.',
      economie: economie.overzicht(),
      controle: controle.korteSamenvatting(boardroomControleContext('boardroom')),
      capabilityGraph: publiekeCapabilityGraph(),
      laatsteScan: s.laatsteScan || null,
      voorstellen: s.voorstellen.map(voorstelPubliek),
      logboek: s.logboek.slice(0, 80)
    };
  }

  return { wereld, kantoorStatus };
};
