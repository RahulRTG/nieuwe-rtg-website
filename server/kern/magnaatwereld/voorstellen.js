/* De Future Engine registreert synthetische frictie en menselijke fasebesluiten. Zij heeft geen productie-uitvoerrail. */
'use strict';
const { KANSEN } = require('./voorstelkansen');
const { eigenVeld } = require('../util');
module.exports = ({ state, opId, nu, id, log, DAG, graaf, publiekeCapabilityGraph, verversCapabilityGraph, alleFuncties, save, tekst }) => {
  /* De Future Engine kijkt niet alleen naar vooraf bekende catalogusgaten,
     maar ook naar terugkerende frictie in de veilige spelmissies. Na minimaal
     drie voltooide dossiers kan een lage gemiddelde kwaliteit automatisch een
     verbeter-voorstel opleveren. Het blijft een voorstel: nooit een codewijziging. */
  function registreerUitkomst(actor, taak) {
    const s = state();
    const c = opId[taak.functieId];
    if (!c) return;
    const stat = s.functieStatistiek[c.id] || { aantal: 0, punten: 0, laatste: 0 };
    stat.aantal += 1;
    stat.punten += taak.punten;
    stat.laatste = taak.voltooid || nu();
    s.functieStatistiek[c.id] = stat;
    const gemiddelde = Math.round((stat.punten / (stat.aantal * 375)) * 100);
    const sleutel = 'spel-frictie-' + c.id;
    if (stat.aantal < 3 || gemiddelde >= 72 || s.voorstellen.some(v => v.sleutel === sleutel)) return;
    const rtf = /foundation|rtf/i.test(c.id + ' ' + c.categorie);
    const v = {
      id: id('kans'), sleutel, spoor: rtf ? 'rtf' : 'rtg',
      naam: 'Verbeterpad · ' + c.naam,
      probleem: 'In ' + stat.aantal + ' synthetische Magnaat-dossiers is de gemiddelde proceskwaliteit ' + gemiddelde + '%. Dat wijst op terugkerende frictie in de huidige gebruikersroute.',
      doelgroep: c.doelgroepen.length ? c.doelgroepen.join(', ') : 'Gebruikers van ' + c.naam,
      oplossing: 'Test een duidelijker stap-voor-stap werkpad, betere overdrachtsinformatie en één zichtbaar herstelmoment binnen de bestaande RTG-software.',
      impact: 'Minder fouten en een beter begrijpelijke uitvoering van ' + c.naam,
      risico: 'laag; de aanwijzing komt uit synthetische speldata en moet met echte gebruikers worden gevalideerd',
      gebruiktFuncties: [c.id], ontbreekt: ['duidelijk-werkpad', 'herstelmoment'],
      bewijs: { bron: 'Magnaat-spelmissies', missies: stat.aantal, gemiddelde },
      testplan: [
        'Maak twee veilige interfacevarianten in Magnaat.',
        'Laat minimaal vijf spelers dezelfde synthetische taak uitvoeren.',
        'Vergelijk fouten, taakvoltooiing en begrijpelijkheid zonder persoonsgegevens.',
        'Leg het resultaat aan een mens voor; pas niets automatisch in productie aan.'
      ],
      status: 'voorstel', productie: false, gemaakt: nu(), bijgewerkt: nu(), besluit: null
    };
    s.voorstellen.unshift(v);
    log('spel-frictie-gevonden', actor, v.naam + ' · ' + gemiddelde + '%');
  }

  function voorstelPubliek(v) {
    return {
      id: v.id, sleutel: v.sleutel, spoor: v.spoor, naam: v.naam,
      probleem: v.probleem, doelgroep: v.doelgroep, oplossing: v.oplossing,
      impact: v.impact, risico: v.risico, gebruiktFuncties: v.gebruiktFuncties,
      ontbreekt: v.ontbreekt, testplan: v.testplan, status: v.status,
      bewijs: v.bewijs || null,
      productie: false, gemaakt: v.gemaakt, bijgewerkt: v.bijgewerkt,
      besluit: v.besluit || null
    };
  }

  function scan(actor = 'Future Engine', geforceerd = false) {
    const s = state();
    /* Een overzicht openen is een leesactie, geen broncode-audit. De oude
       volgorde voerde verversCapabilityGraph() al uit vóór deze daggrens en
       startte daardoor per speler een native scan over duizenden routes. Dat
       maakte het scherm onnodig CPU-zwaar en kon de failover-hartslag onder
       piekbelasting laten wisselen. De boardroom kan nog altijd onmiddellijk
       geforceerd scannen; automatisch gebeurt het eenmaal per dag. */
    if (!geforceerd && s.laatsteScan && nu() - s.laatsteScan < DAG) {
      const codeScan = {
        gewijzigd: false, toegevoegd: 0, voorstellen: 0,
        cijfers: graaf().cijfers, gatenplan: null
      };
      return { ok: true, nieuw: codeScan.voorstellen, overgeslagen: true, codeScan, capabilityGraph: publiekeCapabilityGraph(), voorstellen: s.voorstellen.map(voorstelPubliek) };
    }
    const codeScan = verversCapabilityGraph(actor);
    const ids = alleFuncties.map(f => f.id.toLowerCase());
    let nieuw = 0;
    for (const kans of KANSEN) {
      const alProduct = kans.ontbreekt.some(term => ids.some(fid => fid.includes(term)));
      const bestaat = s.voorstellen.some(v => v.sleutel === kans.sleutel);
      const bronnen = kans.nodig.filter(fid => opId[fid]);
      if (alProduct || bestaat || bronnen.length < 2) continue;
      const v = {
        id: id('kans'), sleutel: kans.sleutel, spoor: kans.spoor, naam: kans.naam,
        probleem: kans.probleem, doelgroep: kans.doelgroep, oplossing: kans.oplossing,
        impact: kans.impact, risico: kans.risico, gebruiktFuncties: bronnen,
        ontbreekt: kans.ontbreekt.slice(),
        testplan: [
          'Bouw alleen een synthetisch prototype in Magnaat Wereld.',
          'Laat minimaal drie verschillende spelersrollen dezelfde taak uitvoeren.',
          'Meet taakvoltooiing, fouten, begrijpelijkheid en ongewenste uitsluiting.',
          'Leg de uitkomst ter menselijke beslissing voor; geen automatische productie-uitrol.'
        ],
        status: 'voorstel', productie: false, gemaakt: nu(), bijgewerkt: nu(), besluit: null
      };
      s.voorstellen.unshift(v);
      log('kans-gevonden', actor, v.naam + ' · ' + v.spoor.toUpperCase());
      nieuw += 1;
    }
    s.laatsteScan = nu();
    save();
    return { ok: true, nieuw: nieuw + codeScan.voorstellen, overgeslagen: false, codeScan, capabilityGraph: publiekeCapabilityGraph(), voorstellen: s.voorstellen.map(voorstelPubliek) };
  }

  function beslis(voorstelId, actie, actor, notitie) {
    const s = state();
    const v = s.voorstellen.find(x => x.id === tekst(voorstelId, 100));
    if (!v) return { status: 404, error: 'Dit voorstel bestaat niet.' };
    actie = tekst(actie, 30).toLowerCase();
    const overgangen = {
      voorstel: { test: 'test', afwijzen: 'afgewezen', pauze: 'gepauzeerd' },
      test: { pilot: 'pilot', afwijzen: 'afgewezen', pauze: 'gepauzeerd' },
      pilot: { pauze: 'gepauzeerd', afwijzen: 'afgewezen' },
      gepauzeerd: { heropen: 'voorstel', test: 'test', afwijzen: 'afgewezen' },
      afgewezen: { heropen: 'voorstel' }
    };
    const volgende = eigenVeld(overgangen[v.status], actie);
    if (!volgende) return { status: 400, error: 'Deze stap kan niet vanuit de huidige fase.' };
    v.status = volgende;
    v.bijgewerkt = nu();
    v.besluit = { actie, status: volgende, door: tekst(actor, 100) || 'boardroom', notitie: tekst(notitie, 500), at: nu() };
    log('menselijk-besluit', actor, v.naam + ' → ' + volgende);
    save();
    return { ok: true, voorstel: voorstelPubliek(v), waarschuwing: 'Dit besluit verandert alleen de Magnaat-sandbox; productie blijft ongewijzigd.' };
  }

  return { registreerUitkomst, voorstelPubliek, scan, beslis };
};
