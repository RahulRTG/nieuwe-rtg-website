/* De broninventaris bezit de graafcache en vernieuwt haar als geheel. Alleen de trainingscontrole krijgt de gevonden gaten. */
'use strict';
module.exports = ({ functies, KANTOORWERKPROCESSEN, state, id, nu, log, controleVan, boardroomControleContext }) => {
  const werkrouteFabriek = require('../magnaat-werkroutefabriek');
  const capabilityScanner = require('../magnaat-capabilities')({
    functies, volledigeWerkprocessen: KANTOORWERKPROCESSEN,
    werkrouteFabriek: werkrouteFabriek.bouw
  });
  /* DE SCAN IS LUI, EN DAT IS EEN MEETRESULTAAT EN GEEN VOORKEUR.

     Hier stond `capabilityScanner.scan()` kaal in de fabriek, dus hij draaide
     bij ELKE serverstart -- ook op een productieserver waar niemand Magnaat
     opent. Die scan leest de hele bronboom EN alle toetsbestanden van schijf
     (magnaat-dekkingsmatrix.js: testSleutels loopt test/ helemaal langs) om er
     een spelwereld van te maken.

     GEMETEN op een koude start met een verse datamap, drie rondes elk:
       met de scan in de fabriek   5,85 s
       met de scan overgeslagen    4,97 s
     Dat is 0,88 s per start, bij bijna negenhonderd toetsstarts per ronde.

     Wat hieronder staat verandert de UITKOMST niet: dezelfde scan, dezelfde
     waarde, alleen bij de eerste vraag in plaats van bij het opstarten. Wie
     Magnaat wel opent, betaalt hem eenmalig -- daar hoort hij ook thuis.
     verversCapabilityGraph() blijft gewoon opnieuw scannen. */
  let capabilityGraph = null;
  let alleWerkprocessen = null;
  function graaf() {
    if (!capabilityGraph) {
      capabilityGraph = capabilityScanner.scan();
      alleWerkprocessen = KANTOORWERKPROCESSEN.concat(capabilityGraph.automatischeWerkprocessen || []);
    }
    return capabilityGraph;
  }
  function werkprocessen() { graaf(); return alleWerkprocessen; }

  function publiekeCapabilityGraph() {
    return {
      versie: graaf().versie,
      gescand: graaf().gescand,
      vingerafdruk: graaf().vingerafdruk.slice(0, 12),
      motor: Object.assign({}, graaf().motor),
      cijfers: Object.assign({}, graaf().cijfers),
      dekkingsmatrix: {
        percentage: graaf().dekkingsmatrix.percentage,
        volledig: graaf().dekkingsmatrix.volledig,
        metGaten: graaf().dekkingsmatrix.metGaten,
        dimensies: graaf().dekkingsmatrix.dimensies.map(d => Object.assign({}, d))
      },
      kantoren: graaf().kantoren.map(k => Object.assign({}, k, {
        rollen: [k.naam + '-medewerker', k.naam + '-coördinator', 'Trainee']
      })),
      domeinen: graaf().domeinen.slice(),
      werkprocessen: graaf().workflows.map(w => ({
        id: w.id, naam: w.naam, familie: w.familie, domein: w.domein,
        kantoor: w.kantoor, rol: w.rol, risico: w.risico,
        geregistreerd: w.geregistreerd, actieAantal: w.actieAantal,
        app: w.app, spelstappen: w.spelstappen.slice(), bronstand: w.bronstand,
        signalen: Object.assign({}, w.signalen),
        startbaar: w.dekking.waarden.werkroute === true,
        dekking: { percentage: w.dekking.percentage, volledig: w.dekking.volledig,
          ontbreekt: w.dekking.ontbreekt.slice(), waarden: Object.assign({}, w.dekking.waarden) }
      })),
      volledigeWerkprocessen: KANTOORWERKPROCESSEN.map(w => ({
        id: w.id, naam: w.naam, afdeling: w.afdeling, afdelingNaam: w.afdelingNaam,
        rol: w.rol, stappen: w.stappen.length, veiligheidsniveau: w.veiligheidsniveau,
        codeFamilies: (w.codeFamilies || []).slice(), automatisch: !!w.automatisch
      })),
      automatischeWerkprocessen: graaf().cijfers.automatischeWerkprocessen || 0
    };
  }

  function integratieVoorstel(workflow, actor, nieuwInCode) {
    const s = state();
    const sleutel = 'code-integratie-' + workflow.id.replace(/[^a-z0-9:-]/gi, '-');
    if (s.voorstellen.some(v => v.sleutel === sleutel)) return false;
    const v = {
      id: id('kans'), sleutel, spoor: /foundation|rtf|labfonds/i.test(workflow.familie) ? 'rtf' : 'rtg',
      naam: 'Magnaat-aansluiting · ' + workflow.naam,
      probleem: (nieuwInCode ? 'De codescan heeft een nieuw RTG-werkproces gevonden. ' : '') +
        workflow.actieAantal + ' API-actie(s) in ' + workflow.familie + ' zijn nog niet als één realistische Magnaat-werkroute gemodelleerd.',
      doelgroep: workflow.kantoor.naam + ' en spelers met de rol ' + workflow.rol,
      oplossing: 'Bundel de acties tot een veilig dossier met intake, controle, uitvoering, dubbelcheck en overdracht in de bestaande RTG-software.',
      impact: 'Meer van de werkelijke RTG-code wordt bruikbaar als realistische, rolgebonden gameplay.',
      risico: workflow.risico + '; alle schrijfacties blijven synthetisch en productie blijft buiten bereik',
      gebruiktFuncties: workflow.functieIds.slice(), ontbreekt: ['magnaat-werkroute'],
      bewijs: { bron: 'Automatische RTG-codescan', familie: workflow.familie, apiActies: workflow.actieAantal, app: workflow.app.pad },
      testplan: [
        'Combineer de API-acties tot een begrijpelijk werkproces, niet tot losse endpoint-minigames.',
        'Voer het proces uit met synthetische dossiers op computer en PDA.',
        'Meet fouten, overdrachten en taakvoltooiing per kantoorrol.',
        'Laat een mens beslissen over iedere koppeling buiten de Magnaat-sandbox.'
      ],
      status: 'voorstel', productie: false, gemaakt: nu(), bijgewerkt: nu(), besluit: null
    };
    s.voorstellen.unshift(v);
    log('codekans-gevonden', actor, v.naam + ' · ' + workflow.actieAantal + ' API-acties');
    return true;
  }

  function verversCapabilityGraph(actor) {
    const s = state();
    const vorig = s.capabilitySnapshot;
    capabilityGraph = capabilityScanner.scan();
    alleWerkprocessen = KANTOORWERKPROCESSEN.concat(capabilityGraph.automatischeWerkprocessen || []);
    const vorigeIds = new Set(vorig && Array.isArray(vorig.workflowIds) ? vorig.workflowIds : []);
    const toegevoegd = vorig ? graaf().workflows.filter(w => !vorigeIds.has(w.id)) : [];
    const kandidaten = (vorig ? toegevoegd : graaf().workflows.filter(w => !w.geregistreerd && w.actieAantal >= 2))
      .filter(w => !w.geregistreerd).slice(0, 12);
    let voorstellen = 0;
    for (const workflow of kandidaten) if (integratieVoorstel(workflow, actor, !!vorig)) voorstellen += 1;
    const gewijzigd = !vorig || vorig.vingerafdruk !== graaf().vingerafdruk;
    s.capabilitySnapshot = {
      vingerafdruk: graaf().vingerafdruk,
      workflowIds: graaf().workflows.map(w => w.id),
      appPaden: graaf().apps.map(a => a.pad),
      apiActies: graaf().cijfers.apiActies,
      gescand: graaf().gescand
    };
    const gatenplan = controleVan().planGaten(boardroomControleContext(actor), { limiet: 25 });
    if (gewijzigd) log('code-scan', actor, graaf().cijfers.apps + ' apps · ' + graaf().cijfers.apiActies + ' API-acties · ' + graaf().cijfers.werkprocessen + ' werkprocessen');
    return { gewijzigd, toegevoegd: toegevoegd.length, voorstellen, cijfers: graaf().cijfers, gatenplan };
  }

  return { graaf, werkprocessen, publiekeCapabilityGraph, verversCapabilityGraph };
};
