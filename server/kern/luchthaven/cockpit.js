/* Luchthaven, deelbestand "cockpit": de signalen en de AI-operations.

   ./grond.js doet het WERK op de grond -- de draai per kist, de baanklaring,
   de kofferketen, de filters. Dit bestand kijkt eroverheen en verandert niets.

   WAT EEN SIGNAAL HIER IS, en waarom een cockpit meer is dan een teller: elk
   signaal hieronder komt uit TWEE dingen tegelijk, en is daarom nergens te zien
   zolang je de lijsten los bekijkt. Een kist die boardt terwijl de toren nog
   geen klaring gaf. Een draai die niet rond is terwijl het inchecken al loopt.
   Een vip-protocol dat nog openstaat op een vlucht die zo vertrekt. Wie alleen
   naar de vluchtlijst kijkt ziet vier keer "normaal".

   EN DE AI ADVISEERT ALLEEN. Deze module heeft geen enkele weg naar opslaan;
   dat is de grens, niet de zin in de systeemprompt. Boarden, klaren en
   vrijgeven doet de mens in de toren -- zoals ./grond.js ook vastlegt.

   Krijgt dezelfde ctx als ./grond.js. */
'use strict';
const { isAiVrij, werkkaart } = require('../../lib/ai-vrij');

module.exports = (ctx) => {
  const { anthropic, schoon, vandaag, L, seed, vluchten, vind, actief,
    draaiRond, vipRond,
    GATES, STANDS, HELIPADS, BANEN, CATEGORIEEN, DRAAI_TAKEN, VIP_SOORTEN, VIP_PROTOCOL } = ctx;

  /* ---------- de cockpit + AI-operations ---------- */
  function cockpit() {
    seed();
    const d = vandaag();
    /* Wat door een vertraging pas vandaag gaat, hoort er ook bij. */
    const vandaagV = vluchten().filter(v => (v.datum === d || ctx.boardingPass.toegang.reisdag(v) === d) && v.soort !== 'elders');
    const signalen = [];
    for (const v of vandaagV) {
      if (v.soort === 'vertrek' && ['inchecken', 'boarding'].includes(v.status) && !draaiRond(v)) {
        const open = DRAAI_TAKEN.filter(t => !v.draai[t]);
        signalen.push({ soort: 'draai', vlucht: v.nummer, tekst: v.nummer + ' (' + v.tijd + '): de draai is niet rond; open: ' + open.join(', ') + '.' });
      }
      if (v.status === 'boarding' && !v.klaring)
        signalen.push({ soort: 'toren', vlucht: v.nummer, tekst: v.nummer + ' boardt maar heeft nog geen baanklaring van de toren.' });
      if (v.vertraging && v.vertraging.minuten >= 60)
        signalen.push({ soort: 'vertraging', vlucht: v.nummer, tekst: v.nummer + ' heeft ' + v.vertraging.minuten + ' minuten vertraging (' + v.vertraging.reden + ').' });
    }
    const dichteFilters = L().security.filter(f => !f.open).length;
    const drukte = L().security.filter(f => f.open && f.wachtMinuten > 20);
    for (const f of drukte) signalen.push({ soort: 'security', vlucht: '', tekst: f.naam + ': ' + f.wachtMinuten + ' minuten wachten; overweeg een extra filter te openen.' });
    for (const c of L().charters.filter(x => x.status === 'aangevraagd').slice(0, 5))
      signalen.push({ soort: 'charter', vlucht: c.code, tekst: 'Charteraanvraag ' + c.code + ' (' + c.soort + ' naar ' + c.bestemming + ') wacht op een besluit van operations.' });
    for (const vip of L().vips) {
      const v = vind(vip.vluchtId);
      if (v && actief(v) && ['inchecken', 'boarding'].includes(v.status) && !vipRond(vip))
        signalen.push({ soort: 'vip', vlucht: v.nummer, tekst: v.nummer + ': het vip-protocol (' + vip.soort + ', ' + vip.suite + ') is nog niet rond.' });
    }
    return { ok: true, datum: d,
      vluchtenVandaag: vandaagV.length,
      vertrokken: vandaagV.filter(v => v.status === 'vertrokken').length,
      geland: vandaagV.filter(v => ['geland', 'bagage-op-band', 'afgerond'].includes(v.status)).length,
      vertraagd: vandaagV.filter(v => (v.vertraging || {}).minuten).length,
      ingecheckt: L().boekingen.filter(b => b.status === 'ingecheckt').length,
      koffersInSysteem: L().koffers.filter(k => !['opgehaald'].includes(k.status)).length,
      koffersVermist: L().koffers.filter(k => k.status === 'vermist').length,
      chartersWachtend: L().charters.filter(x => x.status === 'aangevraagd').length,
      vipsActief: L().vips.filter(vip => { const v = vind(vip.vluchtId); return v && actief(v); }).length,
      loungeGasten: L().lounge.filter(g => !g.uit).length,
      dichteFilters, signalen: signalen.slice(0, 40),
      gates: GATES, stands: STANDS, helipads: HELIPADS, banen: BANEN,
      categorieen: CATEGORIEEN, draaiTaken: DRAAI_TAKEN, vipProtocol: VIP_PROTOCOL, vipSoorten: VIP_SOORTEN };
  }
  async function luchtAI(vraag, opdracht) {
    if (opdracht !== undefined && (opdracht !== 'cockpitoverzicht' || (vraag !== undefined && vraag !== '')))
      return { status: 422, error: 'Kies cockpitoverzicht zonder vrije vraag. Het overzicht geeft geen operationeel advies.' };
    const c = cockpit();
    if (opdracht === 'cockpitoverzicht') {
      const tellingen = Object.fromEntries(['vluchtenVandaag', 'vertrokken', 'geland', 'vertraagd', 'ingecheckt',
        'koffersInSysteem', 'koffersVermist', 'chartersWachtend', 'vipsActief', 'loungeGasten', 'dichteFilters'].map(k => [k, c[k]]));
      return { ok: true, ai: false, handmatig: false, modus: 'regels', bron: 'luchthaven-cockpitregistraties-v1',
        opdracht, werkkaart: null, datum: c.datum, tellingen,
        antwoord: 'Automatisch registratieoverzicht: ' + tellingen.vluchtenVandaag + ' vluchten op registratiedatum ' + c.datum + ', waarvan ' +
          tellingen.vertrokken + ' met status vertrokken, ' + tellingen.geland + ' geland en ' + tellingen.vertraagd + ' met een vertragingsregistratie. ' +
          tellingen.koffersInSysteem + ' koffers niet als opgehaald geregistreerd, waarvan ' + tellingen.koffersVermist + ' als vermist. ' +
          tellingen.chartersWachtend + ' charteraanvragen wachten op een besluit. Alleen de vluchttellingen zijn per brondag; overige tellingen volgen de actuele registraties. ' +
          'Oefengegevens van de eigen RTG-luchthaven, geen externe luchtvaartbron. Een status bewijst geen veiligheid of inzetbaarheid. Geen vluchtprioriteit, klaring of reizigersbeoordeling; een bevoegde medewerker beslist. Er is niets gewijzigd.' };
    }
    const beeld = c.vluchtenVandaag + ' vluchten vandaag (' + c.vertrokken + ' vertrokken, ' + c.geland + ' geland, ' + c.vertraagd + ' vertraagd), ' +
      c.ingecheckt + ' passagiers ingecheckt, ' + c.koffersInSysteem + ' koffers in het systeem (' + c.koffersVermist + ' vermist), ' +
      c.dichteFilters + ' security-filter(s) dicht. Signalen: ' +
      (c.signalen.length ? c.signalen.slice(0, 5).map(s => s.tekst).join(' | ') : 'geen') + '.';
    const q = schoon(vraag, 400);
    /* Niet alleen op de centrale null-provider vertrouwen: een geïnjecteerde
       client mag de harde AI-vrije stand nooit omzeilen. */
    if (anthropic && q && !isAiVrij()) {
      try {
        const r = await anthropic.messages.create({
          model: 'claude-sonnet-5', max_tokens: 350,
          system: require('../rahul').RAHUL_LEAD + 'je bent de AI-operations van RTG Airport. Je adviseert de vluchtleiding, het platform, de toren, ' +
            'de bagagekelder en security over de operatie van vandaag, kort en beslist. Je adviseert ALLEEN: elke schakeling (status, klaring, ' +
            'vertraging, filter) doet een mens. Veiligheid gaat altijd voor snelheid. Huidige beeld: ' + beeld,
          messages: [{ role: 'user', content: q }]
        });
        const tekst = r.content && r.content[0] && r.content[0].text;
        if (tekst) return { ok: true, antwoord: tekst,
          ai: true, modus: 'model', bron: 'model', handmatig: false, werkkaart: null };
      } catch (e) { /* val terug */ }
    }
    return {
      ok: true,
      ai: false,
      modus: 'werkprocedure',
      bron: 'luchthaven-cockpit-en-veiligheidsregels',
      handmatig: true,
      antwoord: 'Handmatige werkkaart op basis van de luchthaven-cockpit: ' + beeld +
        ' Controleer de zichtbare signalen in vluchtleiding, platform, toren of security en leg iedere schakeling zelf vast.',
      werkkaart: werkkaart({
        capability: 'luchthaven.operatie.controleren',
        titel: 'Operatiesignalen handmatig verwerken',
        beperking: 'De AI-vrije werkmodus prioriteert geen vlucht en schakelt geen status, klaring of filter.',
        velden: [
          { id: 'signaal', label: 'Signaal op de cockpit', verplicht: true, uitleg: 'Open het zichtbare operationele signaal.' },
          { id: 'controle', label: 'Controle en besluit', verplicht: true, uitleg: 'Toets veiligheid en leg de menselijke handeling vast.' }
        ],
        volgende: [{ type: 'editor', label: 'Open luchthavenoperatie', route: '/apps/luchthaven.html' }],
        tekst: 'De cockpit toont feitelijke status; een medewerker beslist en schakelt zelf.'
      })
    };
  }

  return { cockpit, luchtAI };
};
