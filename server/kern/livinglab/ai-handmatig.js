/* De Living Lab-werkkaarten zijn bewust geen nagespeelde coach-antwoorden.
   Zij lezen alleen de dossierstand en wijzen het team naar de eigen,
   controleerbare vervolghandeling. */
'use strict';

const kader = require('./kader');
const { werkkaart } = require('../../lib/ai-vrij');

function coachWerkkaart(s) {
  const d = s.dossier;
  const tips = [];
  if (!d.hypothese.at) tips.push('Begin bij de hypothese en noteer meteen wat haar zou tegenspreken.');
  else if (!d.plan.at) tips.push('Kies methoden, steekproef en meetmomenten voordat u mensen benadert.');
  else if (!d.deelnemers.length) tips.push('Rond klasse, toestemming en minstens één stopcriterium af voordat er deelnemers bijkomen.');
  else if (!d.observaties.length) tips.push('Leg eerst een nulmeting vast; zonder nulmeting kunt u later niet vergelijken.');
  else if (!d.reflectie.length) tips.push('Leg vast wat misging of onverwacht was; reflectie hoort bij het bewijs.');
  else if (!d.conclusies.length) tips.push('Schrijf zelf beweringen op en koppel er bewijs aan voordat u een graad bespreekt.');
  else {
    const zwak = d.conclusies.filter(c => !(c.bewijs || []).length).length;
    tips.push(zwak
      ? zwak + ' conclusies hebben nog geen bewijsdrager; houd die als aanname.'
      : 'Controleer elke conclusie opnieuw op tegenbewijs voordat u haar sterker formuleert.');
  }
  const so = kader.soort(s.soort) || {};
  if (so.menselijk) tips.push('Bij een onderwerp over mensen kijkt een professional mee voordat u verder gaat dan een waarneming.');
  const antwoord = 'Handmatige werkkaart: ' + tips.join(' ');
  return {
    ok: true, ai: false, modus: 'werkprocedure', bron: 'onderzoekscyclus-en-dossier', handmatig: true,
    antwoord,
    werkkaart: werkkaart({
      capability: 'livinglab.onderzoek.coach', titel: 'Volgende onderzoekshandeling',
      beperking: 'De AI-vrije route formuleert geen persoonlijke analyse of conclusie.',
      velden: [{ id: 'eigen-notitie', label: 'Eigen onderzoeksvraag of notitie', verplicht: true,
        uitleg: 'Leg de volgende controleerbare handeling zelf in het dossier vast.' }],
      volgende: [{ type: 'editor', label: 'Werk verder in het onderzoeksdossier', route: '/apps/livinglab.html' }],
      tekst: antwoord
    })
  };
}

function conclusieWerkkaart(s) {
  const antwoord = 'Handmatige werkkaart: er is geen conclusievoorstel opgeslagen. Formuleer zelf één voorzichtige bewering, koppel de bewijsdragers en laat een mens de bewijsgraad beoordelen.';
  return {
    ok: true, aangemaakt: false, ai: false, modus: 'werkprocedure', bron: 'onderzoekscyclus-en-dossier', handmatig: true,
    antwoord,
    werkkaart: werkkaart({
      capability: 'livinglab.conclusie.opstellen', titel: 'Conclusie zelf opstellen',
      beperking: 'Zonder model wordt geen tekst als persoonlijke coachconclusie opgeslagen.',
      velden: [
        { id: 'bewering', label: 'Voorzichtige bewering', verplicht: true, uitleg: 'Beschrijf alleen wat het dossier werkelijk draagt.' },
        { id: 'bewijs', label: 'Bewijsdragers', verplicht: true, uitleg: 'Koppel observaties, bronnen of datasets voordat u de graad beoordeelt.' }
      ],
      volgende: [{ type: 'editor', label: 'Open de bewijskaart', route: '/apps/livinglab.html' }],
      tekst: antwoord
    })
  };
}

module.exports = { coachWerkkaart, conclusieWerkkaart };
