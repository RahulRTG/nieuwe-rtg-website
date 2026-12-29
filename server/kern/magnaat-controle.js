/* Magnaat Codecontrole.

   Iedere door de Capability Graph gevonden API-actie, app-pagina,
   functievlag en werkproces wordt automatisch een controlepunt. De toestand
   hieronder is uitsluitend een override voor de Magnaat-trainingswereld. Een
   schakelaar kan dus gameplay en oefentaken stilzetten, maar nooit ongemerkt
   een productie-endpoint van RTG uitschakelen.

   Rechten:
   - medewerker: zien en toegewezen testtaken uitvoeren;
   - coördinator/regisseur: eigen groen/gele punten en taken beheren;
   - boardroom: alle kamers, rode punten en herindeling beheren. */

const VERSIE = 1;
const STATUSSEN = ['operationeel', 'aandacht', 'onderhoud', 'gestopt'];
const TESTSTATUSSEN = ['niet-getest', 'bezig', 'geslaagd', 'mislukt'];
const TAAKSTATUSSEN = ['open', 'bezig', 'geblokkeerd', 'klaar'];
const { nu: klokNu } = require('../lib/klok');

module.exports = ({ wereldState, getGraph, save = () => {}, crypto, nu = klokNu }) => {
  if (typeof wereldState !== 'function' || typeof getGraph !== 'function') throw new Error('Magnaat Codecontrole mist de wereld of Capability Graph.');

  /* De Capability Graph bevat inmiddels duizenden punten. Een lineaire find()
     per punt maakte een overzicht daardoor ongemerkt O(punten x kantoren), en
     taakhandelingen zochten opnieuw door de hele graaf. De graaf wordt bij een
     codescan als compleet nieuw object vervangen; daardoor kan deze index veilig
     op objectidentiteit worden ververst zonder ooit een oude scan te mengen. */
  let geindexeerdeGraph = null;
  let graphIndex = null;

  function indexVoor(g) {
    if (g === geindexeerdeGraph && graphIndex) return graphIndex;
    const punten = Array.isArray(g.controlepunten) ? g.controlepunten : [];
    const kantoren = Array.isArray(g.kantoren) ? g.kantoren : [];
    const dekking = { api: 0, schermen: 0, functies: 0, werkprocessen: 0 };
    for (const p of punten) {
      if (p.soort === 'api') dekking.api += 1;
      else if (p.soort === 'scherm') dekking.schermen += 1;
      else if (p.soort === 'functie') dekking.functies += 1;
      else if (p.soort === 'werkproces') dekking.werkprocessen += 1;
    }
    geindexeerdeGraph = g;
    graphIndex = {
      puntOpId: new Map(punten.map(p => [p.id, p])),
      kantoorOpId: new Map(kantoren.map(k => [k.id, k])),
      dekking
    };
    return graphIndex;
  }

  const schoon = (v, max = 240) => String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, max);
  const nieuwId = voor => voor + '-' + crypto.randomBytes(6).toString('hex');

  function state() { return vorm(wereldState()); }
  // De beelden lezen alleen: dezelfde vorm op een los exemplaar van de wereld.
  const kijk = () => {
    const w = { ...(wereldState.kijk || wereldState)() };
    if (w.controle) w.controle = { ...w.controle };
    return vorm(w);
  };
  function vorm(wereld) {
    if (!wereld.controle || wereld.controle.versie !== VERSIE) {
      wereld.controle = { versie: VERSIE, overrides: {}, taken: [], audit: [] };
    }
    const s = wereld.controle;
    if (!s.overrides || typeof s.overrides !== 'object') s.overrides = {};
    if (!Array.isArray(s.taken)) s.taken = [];
    if (!Array.isArray(s.audit)) s.audit = [];
    return s;
  }

  function graph() {
    const g = getGraph();
    return g && Array.isArray(g.controlepunten) ? g : { controlepunten: [], kantoren: [], cijfers: {} };
  }

  function rolNiveau(rol, boardroom) {
    if (boardroom) return 3;
    if (/coördinator|coordinator|regisseur|manager/i.test(String(rol || ''))) return 2;
    if (/trainee/i.test(String(rol || ''))) return 0;
    return rol ? 1 : 0;
  }

  function actorContext(ctx) {
    if (ctx && ctx._controleContext === true) return ctx;
    return {
      _controleContext: true,
      key: schoon(ctx && ctx.key, 100) || 'onbekend',
      boardroom: !!(ctx && ctx.boardroom),
      kantoorId: schoon(ctx && ctx.kantoorId, 80),
      rol: schoon(ctx && ctx.rol, 100),
      niveau: rolNiveau(ctx && ctx.rol, ctx && ctx.boardroom)
    };
  }

  function kantoorOpId(id) {
    const g = graph();
    return indexVoor(g).kantoorOpId.get(id) || null;
  }

  function rollenVoor(kantoor, puntRol) {
    if (!kantoor) return [];
    return [...new Set([
      kantoor.naam + '-medewerker', kantoor.naam + '-coördinator', 'Trainee',
      puntRol
    ].filter(Boolean))];
  }

  function puntRuw(id) {
    const g = graph();
    return indexVoor(g).puntOpId.get(schoon(id, 80)) || null;
  }

  function puntMetOverride(bron, stand = kijk(), ix = indexVoor(graph())) {
    if (!bron) return null;
    const o = stand.overrides[bron.id] || {};
    const kantoor = ix.kantoorOpId.get(o.kantoorId) || bron.kantoor;
    return Object.assign({}, bron, {
      kantoor: Object.assign({}, kantoor),
      rol: schoon(o.rol, 100) || bron.rol,
      aan: o.aan !== false,
      status: STATUSSEN.includes(o.status) ? o.status : 'operationeel',
      teststatus: TESTSTATUSSEN.includes(o.teststatus) ? o.teststatus : 'niet-getest',
      laatsteCheck: o.laatsteCheck || null,
      bijgewerkt: o.bijgewerkt || null,
      productieGewijzigd: false
    });
  }

  function zelfdeKantoor(ctx, punt) {
    return !!(ctx.kantoorId && punt.kantoor && ctx.kantoorId === punt.kantoor.id);
  }

  function codepuntRechtenVoor(ctx, punt) {
    ctx = actorContext(ctx);
    const eigen = zelfdeKantoor(ctx, punt);
    const rood = punt.risico === 'rood';
    return {
      magZien: ctx.boardroom || eigen,
      magUitvoeren: ctx.boardroom || (eigen && ctx.niveau >= 1 && punt.aan),
      magWijzigen: ctx.boardroom || (eigen && ctx.niveau >= 2 && !rood),
      magTakenMaken: ctx.boardroom || (eigen && ctx.niveau >= 2),
      magHerindelen: ctx.boardroom,
      reden: rood && !ctx.boardroom ? 'Rode controlepunten vragen een boardroom-besluit.'
        : !eigen && !ctx.boardroom ? 'Dit controlepunt hoort bij een ander kantoor.'
          : ctx.niveau < 1 ? 'Een trainee kan kijken maar niet zelfstandig uitvoeren.' : ''
    };
  }

  function audit(actor, actie, detail, puntId, taakId) {
    const s = state();
    s.audit.unshift({ id: nieuwId('ctl-log'), actor: schoon(actor, 100), actie: schoon(actie, 60), detail: schoon(detail, 400), puntId: puntId || null, taakId: taakId || null, at: nu() });
    if (s.audit.length > 500) s.audit.length = 500;
  }

  const { taakAantallen, publiekPunt, publiekTaak, zichtbareTaken, samenvatting, overzicht } = require('./magnaat-controle/beelden')({
    state: kijk, puntMetOverride, puntRuw, actorContext, rechtenVoor: codepuntRechtenVoor, graph, indexVoor, kantoorOpId, rollenVoor, schoon, VERSIE, STATUSSEN
  });

  const { zet, taakMaak, taakZet } = require('./magnaat-controle/beheer')({
    actorContext, puntRuw, puntMetOverride, rechtenVoor: codepuntRechtenVoor, state, kantoorOpId, schoon, STATUSSEN, TESTSTATUSSEN, TAAKSTATUSSEN, nu, audit, save, publiekPunt, taakAantallen, rollenVoor, nieuwId, publiekTaak, zelfdeKantoor
  });

  const { zelftest, planGaten } = require('./magnaat-controle/proeven')({
    actorContext, puntRuw, puntMetOverride, rechtenVoor: codepuntRechtenVoor, state, graph, schoon, nu, audit, save, publiekPunt, taakAantallen, nieuwId, publiekTaak
  });

  function codepuntBeschikbaar(soort, sleutel) {
    const bron = graph().controlepunten.find(p => p.soort === soort && p.sleutel === sleutel);
    return bron ? puntMetOverride(bron).aan : true;
  }

  function korteSamenvatting(context) {
    const ctx = actorContext(context);
    const g = graph();
    // Eén actuele stand per synchrone projectie. Defaultargumenten herlazen
    // anders de wereld voor elk van de duizenden punten en iedere taak.
    const stand = kijk(), ix = indexVoor(g);
    /* ALLEEN HET KANTOOR VAN EEN PUNT, NIET HET HELE PUNT. Hier stond
       puntMetOverride(p).kantoor.id: voor ELK controlepunt van het huis een
       volledige kopie, met een kopie van zijn kantoor erin, om er een veld van
       te lezen. Dat zijn ruim achtduizend punten per geopend spelersoverzicht,
       en het was daar de grootste post (De Beproeving, 17 december 2026: 20 ms
       in een adem). De regel is dezelfde als in puntMetOverride: een herindeling
       naar een bestaand kantoor gaat voor, anders het kantoor uit de scan. */
    const ov = stand.overrides;
    const kantoorId = (p) => { const o = ov[p.id], k = (o && ix.kantoorOpId.get(o.kantoorId)) || p.kantoor; return k ? k.id : undefined; };
    const bronnen = ctx.boardroom ? g.controlepunten : g.controlepunten.filter(p => kantoorId(p) === ctx.kantoorId);
    const aantallen = taakAantallen(stand);
    const punten = bronnen.map(p => publiekPunt(ctx, p, aantallen, stand, ix));
    return Object.assign({ takenOpen: zichtbareTaken(ctx, null, stand, ix).filter(t => t.status !== 'klaar').length }, samenvatting(punten));
  }

  return { overzicht, zet, taakMaak, taakZet, zelftest, planGaten, beschikbaar: codepuntBeschikbaar, korteSamenvatting, _state: state };
};
