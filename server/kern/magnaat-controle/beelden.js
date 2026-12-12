/* De zichtbare controlepunten, taken en samenvattingen. Deze leeslaag krijgt geen opslag- of auditfunctie. */
'use strict';
module.exports = ({ state, puntMetOverride, puntRuw, actorContext, rechtenVoor, graph, indexVoor, kantoorOpId, rollenVoor, schoon, VERSIE, STATUSSEN }) => {
  function taakAantallen(stand = state()) {
    const uit = {};
    for (const t of stand.taken) {
      if (!uit[t.puntId]) uit[t.puntId] = { open: 0, totaal: 0 };
      uit[t.puntId].totaal += 1;
      if (t.status !== 'klaar') uit[t.puntId].open += 1;
    }
    return uit;
  }

  function publiekPunt(ctx, bron, aantallen, stand, ix) {
    const p = puntMetOverride(bron, stand, ix);
    return publiekPuntKlaar(ctx, p, aantallen);
  }

  function publiekPuntKlaar(ctx, p, aantallen) {
    const taken = aantallen[p.id] || { open: 0, totaal: 0 };
    return {
      id: p.id, soort: p.soort, sleutel: p.sleutel, naam: p.naam,
      route: p.route, methode: p.methode, bestand: p.bestand,
      toegang: p.toegang, familie: p.familie, kantoor: p.kantoor,
      rol: p.rol, risico: p.risico, aan: p.aan, status: p.status,
      bronstand: p.bronstand || 'codepad-aanwezig',
      functieIds: Array.isArray(p.functieIds) ? p.functieIds.slice() : [],
      signalen: p.signalen ? Object.assign({}, p.signalen) : {},
      dekking: p.dekking ? { percentage: p.dekking.percentage, volledig: p.dekking.volledig,
        ontbreekt: p.dekking.ontbreekt.slice(), waarden: Object.assign({}, p.dekking.waarden) } : null,
      teststatus: p.teststatus, laatsteCheck: p.laatsteCheck,
      bijgewerkt: p.bijgewerkt, productieGewijzigd: false,
      taken, rechten: rechtenVoor(ctx, p)
    };
  }

  // Publieke callbacks ontvangen ook Array.map-index en -lijst. Alleen de
  // interne projectie mag een expliciete stand en index meekrijgen.
  function publiekTaak(t) { return projecteerTaak(t, state(), indexVoor(graph())); }

  function projecteerTaak(t, stand, ix) {
    const punt = puntMetOverride(ix.puntOpId.get(schoon(t.puntId, 80)), stand, ix);
    return {
      id: t.id, puntId: t.puntId, titel: t.titel, omschrijving: t.omschrijving,
      kantoor: punt ? punt.kantoor : { id: t.kantoorId, naam: t.kantoorNaam },
      punt: punt ? { naam: punt.naam, soort: punt.soort, route: punt.route, risico: punt.risico } : null,
      toegewezenRol: t.toegewezenRol, prioriteit: t.prioriteit, status: t.status,
      autoDekking: !!t.autoDekking,
      bewijs: t.bewijs || '', gemaaktDoor: t.gemaaktDoor, gemaakt: t.gemaakt,
      bijgewerkt: t.bijgewerkt, afgerond: t.afgerond || null
    };
  }

  function zichtbareTaken(ctx, kantoorId, stand = state(), ix = indexVoor(graph())) {
    ctx = actorContext(ctx);
    const coordinator = ctx.niveau >= 2;
    return stand.taken.filter(t => {
      const punt = puntMetOverride(ix.puntOpId.get(schoon(t.puntId, 80)), stand, ix);
      if (!punt) return false;
      if (kantoorId && punt.kantoor.id !== kantoorId) return false;
      if (ctx.boardroom) return true;
      if (punt.kantoor.id !== ctx.kantoorId) return false;
      return coordinator || t.toegewezenRol === ctx.rol || t.toegewezenRol === 'Iedereen';
    }).map(t => projecteerTaak(t, stand, ix));
  }

  function samenvatting(punten) {
    const uit = { totaal: punten.length, aan: 0, uit: 0, operationeel: 0, aandacht: 0, onderhoud: 0, gestopt: 0, getest: 0, rood: 0,
      volledigGekoppeld: 0, dekkingsgaten: 0, dekkingspercentage: 0 };
    let dekkingSom = 0;
    for (const p of punten) {
      p.aan ? uit.aan += 1 : uit.uit += 1;
      if (uit[p.status] !== undefined) uit[p.status] += 1;
      if (p.teststatus === 'geslaagd') uit.getest += 1;
      if (p.risico === 'rood') uit.rood += 1;
      if (p.dekking) {
        dekkingSom += p.dekking.percentage;
        p.dekking.volledig ? uit.volledigGekoppeld += 1 : uit.dekkingsgaten += 1;
      }
    }
    uit.dekkingPct = punten.length ? 100 : 0;
    uit.testPct = punten.length ? Math.round(uit.getest / punten.length * 1000) / 10 : 0;
    uit.dekkingspercentage = punten.length ? Math.round(dekkingSom / punten.length * 10) / 10 : 100;
    return uit;
  }

  function kantoorSamenvattingen(alle) {
    const per = new Map();
    for (const p of alle) {
      if (!per.has(p.kantoor.id)) per.set(p.kantoor.id, { kantoor: p.kantoor, punten: [] });
      per.get(p.kantoor.id).punten.push(p);
    }
    return [...per.values()].map(x => Object.assign({ kantoor: x.kantoor }, samenvatting(x.punten)))
      .sort((a, b) => b.totaal - a.totaal || a.kantoor.naam.localeCompare(b.kantoor.naam));
  }

  function overzicht(context, filters = {}) {
    const ctx = actorContext(context);
    const g = graph();
    const ix = indexVoor(g);
    const stand = state();
    const aantallen = taakAantallen(stand);
    const gekozenKantoor = ctx.boardroom ? schoon(filters.kantoorId, 80) : ctx.kantoorId;
    const zoek = schoon(filters.zoek, 100).toLowerCase();
    const soort = ['api', 'scherm', 'functie', 'werkproces'].includes(filters.soort) ? filters.soort : '';
    const status = STATUSSEN.includes(filters.status) ? filters.status : '';
    const gat = ['alle', 'kantoor', 'schakelaar', 'taak', 'proef', 'audit', 'gameplay', 'economie', 'werkroute'].includes(filters.gat) ? filters.gat : '';
    const pagina = Math.max(1, Math.floor(Number(filters.pagina) || 1));
    const limiet = Math.min(100, Math.max(10, Math.floor(Number(filters.limiet) || 40)));
    /* Maak ieder publiek punt precies eenmaal. Dezelfde verzameling voedt de
       kantoor-totalen en (indien zichtbaar) de lijst. Overrides blijven hierbij
       leidend: een heringedeeld punt verhuist meteen mee. */
    const alleVoorKantoren = [];
    const allePubliek = [];
    for (const bron of g.controlepunten) {
      const punt = publiekPunt(ctx, bron, aantallen, stand, ix);
      alleVoorKantoren.push(punt);
      if (ctx.boardroom || punt.kantoor.id === ctx.kantoorId) allePubliek.push(punt);
    }
    const gefilterd = allePubliek.filter(p => {
      if (gekozenKantoor && p.kantoor.id !== gekozenKantoor) return false;
      if (soort && p.soort !== soort) return false;
      if (status && p.status !== status) return false;
      if (gat === 'alle' && (!p.dekking || p.dekking.volledig)) return false;
      if (gat && gat !== 'alle' && (!p.dekking || !p.dekking.ontbreekt.includes(gat))) return false;
      if (zoek && ![p.naam, p.sleutel, p.route, p.bestand, p.rol].join(' ').toLowerCase().includes(zoek)) return false;
      return true;
    });
    const start = (pagina - 1) * limiet;
    const kantoorVoorRollen = kantoorOpId(gekozenKantoor || ctx.kantoorId);
    return {
      ok: true, versie: VERSIE,
      omgeving: 'Magnaat-trainingscontrole; productie blijft ongewijzigd',
      codeVingerafdruk: g.vingerafdruk ? g.vingerafdruk.slice(0, 12) : null,
      actor: { boardroom: ctx.boardroom, kantoorId: ctx.kantoorId || null, rol: ctx.rol || null, niveau: ctx.niveau },
      rechten: {
        magWijzigen: ctx.boardroom || ctx.niveau >= 2,
        magTakenMaken: ctx.boardroom || ctx.niveau >= 2,
        magHerindelen: ctx.boardroom,
        roodAlleenBoardroom: true
      },
      dekking: {
        totaal: g.controlepunten.length,
        api: ix.dekking.api,
        schermen: ix.dekking.schermen,
        functies: ix.dekking.functies,
        werkprocessen: ix.dekking.werkprocessen,
        gekoppeld: g.dekkingsmatrix ? g.dekkingsmatrix.volledig : 0,
        metGaten: g.dekkingsmatrix ? g.dekkingsmatrix.metGaten : g.controlepunten.length,
        percentage: g.dekkingsmatrix ? g.dekkingsmatrix.percentage : 0,
        dimensies: g.dekkingsmatrix ? g.dekkingsmatrix.dimensies.map(d => Object.assign({}, d)) : []
      },
      samenvatting: samenvatting(allePubliek),
      kantoren: kantoorSamenvattingen(alleVoorKantoren),
      rollen: rollenVoor(kantoorVoorRollen, null),
      filters: { kantoorId: gekozenKantoor || '', zoek, soort, status, gat, pagina, limiet },
      paginering: { pagina, limiet, totaal: gefilterd.length, paginas: Math.max(1, Math.ceil(gefilterd.length / limiet)) },
      punten: gefilterd.slice(start, start + limiet),
      taken: zichtbareTaken(ctx, gekozenKantoor).slice(0, 120),
      audit: (ctx.boardroom ? state().audit : state().audit.filter(a => {
        const punt = puntMetOverride(puntRuw(a.puntId));
        return punt && punt.kantoor.id === ctx.kantoorId;
      })).slice(0, 80)
    };
  }

  return { taakAantallen, publiekPunt, publiekTaak, zichtbareTaken, samenvatting, overzicht };
};
