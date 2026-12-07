/* De antwoordvorm van de brigade-assistent staat los van de operatiekern:
   zo blijft de grenscontrole-kern klein, en kan de AI-vrije werkkaart nooit
   worden aangezien voor een persoonlijk wachtcommandant-advies. */
'use strict';

const { isAiVrij, werkkaart } = require('../lib/ai-vrij');

module.exports = ({ anthropic, schoon, cockpit }) => async function kmarAI(vraag) {
  const c = cockpit();
  const beeld = c.vluchtenVandaag + ' vertrekkers vandaag, ' + c.controlesVandaag + ' grenscontroles gedaan (' + c.inOnderzoek + ' in nader onderzoek), ' +
    c.incidentenOpen + ' incidenten open, ' + c.patrouillesVandaag + ' patrouilles gelopen. Signalen: ' +
    (c.signalen.length ? c.signalen.slice(0, 5).map(s => s.tekst).join(' | ') : 'geen') + '.';
  const q = schoon(vraag, 400);
  /* De AI-vrije vlag is een harde grens, ook wanneer een test of oude opstart
     een provider al in de context heeft gezet. */
  if (anthropic && q && !isAiVrij()) {
    try {
      const r = await anthropic.messages.create({
        model: 'claude-sonnet-5', max_tokens: 350,
        system: require('./rahul').RAHUL_LEAD + 'je bent de AI-wachtcommandant van de Brigade RTG Airport (Koninklijke Marechaussee). ' +
          'Je adviseert over de grenscontrole, patrouilles en incidenten, kort en zakelijk. Je adviseert ALLEEN: elk besluit over een ' +
          'reiziger of een incident neemt de marechaussee zelf. Bij direct gevaar: eerst 112 en de meldkamer. Huidige beeld: ' + beeld,
        messages: [{ role: 'user', content: q }]
      });
      const tekst = r.content && r.content[0] && r.content[0].text;
      if (tekst) return { ok: true, antwoord: tekst,
        ai: true, modus: 'model', bron: 'model', handmatig: false, werkkaart: null };
    } catch (e) { /* val terug op de handmatige kaart */ }
  }
  return {
    ok: true,
    ai: false,
    modus: 'werkprocedure',
    bron: 'brigadecockpit-en-rolregels',
    handmatig: true,
    antwoord: 'Handmatige werkkaart op basis van de brigadecockpit: ' + beeld +
      ' Controleer de grenslijst, patrouille- en incidentenregister zelf; een marechaussee neemt ieder reizigers- of incidentbesluit. Bij direct gevaar: eerst 112 en de meldkamer.',
    werkkaart: werkkaart({
      capability: 'marechaussee.brigade.controleren',
      titel: 'Brigadesignalen handmatig verwerken',
      beperking: 'De AI-vrije werkmodus beoordeelt geen reiziger, incident of risicoprofiel.',
      velden: [
        { id: 'bron', label: 'Register of signaal', verplicht: true, uitleg: 'Open de grenslijst, patrouille of het incident.' },
        { id: 'besluit', label: 'Menselijk besluit', verplicht: true, uitleg: 'Leg het besluit alleen volgens de brigadeprocedure vast.' }
      ],
      volgende: [{ type: 'editor', label: 'Open de brigade', route: '/apps/marechaussee.html' }],
      tekst: 'De cockpit bevat alleen zichtbare tellingen en signalen; besluiten blijven bij de bevoegde medewerker.'
    })
  };
};
