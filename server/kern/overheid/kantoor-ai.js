/* De adviesuitvoer van het Belastingkantoor. Leest uitsluitend de bestaande
   cockpit; krijgt geen opslag of besluitfuncties. Menselijke invordering blijft
   in kantoor-invordering.js. */
'use strict';
const { isAiVrij, werkkaart } = require('../../lib/ai-vrij');
module.exports = ({ bdCockpit, schoon, anthropic }) => {
  /* ---- de AI-chef-inspecteur: Rahul denkt mee op het hele beeld ----
     Adviserend, nooit beslissend: elke herinnering, regeling of kwijtschelding
     blijft een menselijke handeling. Werkomgeving, dus neutraal karakter. */
  async function bdAI(vraag, opdracht) {
    if (opdracht !== undefined && (opdracht !== 'cockpitoverzicht' || (vraag !== undefined && vraag !== '')))
      return { status: 422, error: 'Kies cockpitoverzicht zonder vrije vraag. Persoonlijke beoordeling en besluiten blijven apart.' };
    const c = bdCockpit();
    if (opdracht === 'cockpitoverzicht') {
      const tellingen = Object.fromEntries(['aanslagen', 'ingediendDitJaar', 'openstaand', 'regelingen', 'toeslagenLopend', 'ondernemingen'].map(k => [k, c[k]]));
      const bedragenEuro = Object.fromEntries(['ontvangen', 'teOntvangen', 'teruggaven', 'toeslagenPerMaand', 'btwDitJaar', 'grondslagDitJaar'].map(k => [k, c[k]]));
      if (!Number.isSafeInteger(c.jaar) || Object.values(tellingen).some(n => !Number.isSafeInteger(n) || n < 0) ||
          Object.values(bedragenEuro).some(n => !Number.isSafeInteger(n)))
        return { status: 422, error: 'De cockpit bevat ongeldige aantallen of bedragen. Controleer de bronregistratie.' };
      return { ok: true, ai: false, handmatig: false, modus: 'regels', bron: 'belastingkantoor-cockpitregistraties-v1',
        opdracht, werkkaart: null, jaar: c.jaar, tellingen, bedragenEuro,
        antwoord: 'Automatisch registratieoverzicht: ' + tellingen.aanslagen + ' aanslagen, waarvan ' + tellingen.ingediendDitJaar +
          ' met aanslagjaar ' + c.jaar + '; ' + tellingen.openstaand + ' open en ' + tellingen.regelingen + ' met een regeling. ' +
          tellingen.toeslagenLopend + ' toegekende toeslagen en ' + tellingen.ondernemingen + ' ondernemingen in het RTG-register. ' +
          'Geregistreerde saldi in hele euro: betaald gemarkeerd ' + bedragenEuro.ontvangen + ', open ' + bedragenEuro.teOntvangen +
          ', negatief als teruggave ' + bedragenEuro.teruggaven + '; toegekende toeslagen per maand ' + bedragenEuro.toeslagenPerMaand + '. ' +
          'Btw-beeld ' + c.jaar + ': btw ' + bedragenEuro.btwDitJaar + ', grondslag ' + bedragenEuro.grondslagDitJaar +
          ' euro, uit maximaal 100 ondernemingen in de bestaande cockpitselectie. Overige tellingen betreffen alle bewaarde registraties. ' +
          'Dit zijn RTG-registraties, geen bevestiging van betalingen of officiële belastinggegevens. Geen fiscale duiding, burgerprioriteit of besluit. ' +
          'Er is geen herinnering verzonden, regeling gemaakt of schuld kwijtgescholden. Een bevoegde mens beoordeelt en beslist.' };
    }
    const beeld = 'Ontvangen € ' + c.ontvangen + ', te ontvangen € ' + c.teOntvangen + ' (' + c.openstaand + ' open, ' + c.regelingen + ' regelingen), teruggaven € ' + c.teruggaven +
      '. Toeslagen: ' + c.toeslagenLopend + ' lopend (€ ' + c.toeslagenPerMaand + '/mnd). Btw dit jaar € ' + c.btwDitJaar + ' over € ' + c.grondslagDitJaar + ' omzet (grondslag), ' + c.ondernemingen + ' ondernemingen in het register. ' +
      'Signalen: ' + (c.signalen.length ? c.signalen.slice(0, 5).map(s => s.soort + ': ' + s.tekst).join(' | ') : 'geen') + '.';
    const q = schoon(vraag, 400);
    /* Ook een al gevulde provider is in de strikte stand geen toestemming voor
       inference. De vaste route is een controlekaart, geen nagebootste chef. */
    if (anthropic && q && !isAiVrij()) {
      try {
        const r = await anthropic.messages.create({
          model: 'claude-sonnet-5', max_tokens: 350,
          system: require('../rahul').RAHUL_LEAD + 'je bent de chef-inspecteur van het Belastingkantoor op het RTG-platform. ' +
            'Je adviseert de inspecteurs over invordering, controle-signalen en het btw-beeld, kort en beslist. ' +
            'Je adviseert ALLEEN: elk besluit (herinnering, regeling, kwijtschelding) neemt een mens. Geen fiscaal advies aan burgers; dit is het interne kantoor. Huidige beeld: ' + beeld,
          messages: [{ role: 'user', content: q }]
        });
        const tekst = r.content && r.content[0] && r.content[0].text;
        if (tekst) return { ok: true, antwoord: tekst, ai: true, modus: 'model', bron: 'model', handmatig: false, werkkaart: null };
      } catch (e) { if (e?.code === 'AI_BEVOEGDHEID_INGETROKKEN') throw e; }
    }
    return {
      ok: true,
      ai: false,
      modus: 'handmatig',
      bron: 'inspecteurscockpit',
      handmatig: true,
      antwoord: 'Handmatige werkkaart op basis van de inspecteurscockpit: ' + beeld +
        ' Open de invorderings- en controlesignalen, controleer ieder dossier en laat een inspecteur ieder vervolg besluitmatig vastleggen.',
      werkkaart: werkkaart({
        capability: 'overheid.belastingkantoor.controleren',
        titel: 'Signalen handmatig beoordelen',
        beperking: 'De AI-vrije werkmodus doet geen fiscale duiding of besluitvoorstel.',
        velden: [
          { id: 'signaal', label: 'Signaal en dossier gecontroleerd', verplicht: true, uitleg: 'Vergelijk het cockpit-signaal met het dossier.' },
          { id: 'vervolg', label: 'Menselijk vervolg vastgelegd', verplicht: true, uitleg: 'Leg vast wie het vervolg beoordeelt.' }
        ],
        volgende: [{ type: 'route', label: 'Open het Belastingkantoor', route: '/apps/belastingkantoor.html' }]
      })
    };
  }

  return bdAI;
};
