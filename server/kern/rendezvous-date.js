/* Rendez-vous, deelbestand "date": RAHUL DE KOPPELAAR.

   Bij een wederzijdse match schetst Rahul een ontmoeting. De regel die hier het
   zwaarst weegt staat al in de system prompt en blijft daar: hij BELOOFT nooit
   een reservering en noemt geen echte zaak als bevestigde optie -- hij schetst,
   en De Rechterhand legt het vast zodra beiden akkoord zijn (CLAUDE.md, en
   ONTMOETEN.md par. 2.2: Rahul denkt, de leden kiezen, De Rechterhand regelt).

   Afgesplitst van ./rendezvous.js toen de Presence Graph erbij kwam. Krijgt de
   gedeelde context van daar. */
const { isAiVrij, reden, werkkaart } = require('../lib/ai-vrij');

module.exports = (ctx) => {
  const { R, AW, B, mag, codenaam, schoon, matchesVan, anthropic, Projection } = ctx;

  // Rahul stelt een jetset-date voor bij een match, op een gedeelde/openstaande locatie
  async function rvDate(key, targetKey, vraag) {
    const poort = mag(key);
    if (!poort.ok) return { status: 403, error: poort.reden };
    const r = R();
    const m = matchesVan(key).find(x => x.id === targetKey);
    if (!m) return { status: 400, error: 'Dit is (nog) geen wederzijdse match.' };
    const mij = r.profielen[key] || { locaties: [], wensen: [] };
    const zij = r.profielen[targetKey] || { locaties: [], wensen: [] };
    /* WAAR U TEGELIJK BENT GAAT VOOR. Een gedeelde stad zegt dat u er allebei
       weleens komt; een overlap zegt wanneer. Rahul krijgt die dagen mee, zodat
       zijn schets over een echt weekend gaat in plaats van over "een keer". */
    const samen = AW.overlapTussen(mij, zij);
    const ruweOpties = (m.gedeeldeLocaties.length ? m.gedeeldeLocaties : [...new Set([...(mij.locaties || []), ...(zij.locaties || [])])]).slice(0, 5);
    /* En het dagdeel dat u allebei aankruiste, als dat er is. Rahul krijgt het
       WOORD ("donderdagavond") en nooit de hokjes van een van beiden. */
    const dagdeel = B.samenValt(mij.beschikbaar, zij.beschikbaar);
    const projectie = Projection.project(Projection.NAMES.RAHUL_CONNECTION, {
      matchCodenaam: m.codenaam,
      gedeeldeLocaties: m.gedeeldeLocaties,
      openLocaties: ruweOpties,
      watIkZoek: mij.zoekt || 'niet opgegeven',
      presence: samen,
      gedeeldDagdeel: dagdeel ? dagdeel.label : null,
      voorkeursStad: (samen[0] && samen[0].stad) || m.gedeeldeLocaties[0] || ruweOpties[0] || ''
    });
    const locatie = projectie.voorkeursStad || '';
    const opties = projectie.openLocaties || [];
    const q = schoon(vraag, 300);
    const ctxTekst = JSON.stringify(projectie);
    const handmatigeDatekaart = () => {
      const plaats = locatie
        ? 'Beschikbare locatie: ' + locatie + '.'
        : 'Er is nog geen gedeelde locatie gekozen.';
      const kaart = werkkaart({
        capability: 'rendezvous.date',
        titel: 'Handmatig ontmoetingsvoorstel',
        beperking: isAiVrij()
          ? reden('Rendez-vous')
          : 'Er is geen modelprovider beschikbaar. RTG schetst geen nagebootst persoonlijk datevoorstel.',
        velden: [
          { id: 'locatie', label: 'Locatie', verplicht: true, uitleg: 'Kies alleen uit locaties waar u beiden voor openstaat.' },
          { id: 'moment', label: 'Moment', verplicht: true, uitleg: 'Stem dag en tijd zelf met de match af.' },
          { id: 'vorm', label: 'Vorm van de ontmoeting', verplicht: true, uitleg: 'Beschrijf een setting zonder een reservering te beloven.' }
        ],
        volgende: [
          { type: 'afstemmen', label: 'Stem locatie, moment en vorm met de match af' },
          { type: 'rechterhand', label: 'Vraag De Rechterhand pas na beider akkoord om uitvoering' }
        ],
        tekst: 'Handmatige werkkaart: kies samen met ' + projectie.matchCodenaam +
          ' een locatie, moment en vorm voor een eerste ontmoeting. ' + plaats
      });
      return { status: 200, ok: true, ai: false, modus: 'handmatig', handmatig: true,
        bron: 'handmatige-werkkaart', locatie, opties, antwoord: kaart.tekst,
        werkkaart: kaart, gefilterd: false };
    };
    if (isAiVrij() || !anthropic) return handmatigeDatekaart();
    if (anthropic) {
      try {
        const res = await anthropic.messages.create({
          model: 'claude-sonnet-5', max_tokens: 320,
          system: require('./rahul').RAHUL_LEAD + 'u bent de koppelaar van Rendez-vous, de besloten datingdienst van de Lifestyle Pass. ' +
            'Het lid heeft een match. Stel een smaakvolle jetset-date voor op een locatie die beiden hebben aangegeven of voor openstaan' +
            (locatie ? ' (bij voorkeur ' + locatie + ')' : '') + '. Spreek het lid aan met "u", warm maar ingetogen. ' +
            'Noem GEEN echte hotel- of restaurantnamen als bevestigde optie en beloof NOOIT een reservering: u schetst het idee en zegt dat De Rechterhand het regelt zodra beiden akkoord zijn. Context: ' + ctxTekst,
          messages: [{ role: 'user', content: q || 'Stel een date voor.' }]
        });
        const tekst = res.content && res.content[0] && res.content[0].text;
        if (tekst) {
          const veilig = Projection.rahulOutputGuard(tekst, projectie, [mij, zij]);
          return { status: 200, ok: true, ai: true, modus: 'model', handmatig: false,
            bron: 'model', locatie, opties, antwoord: veilig.tekst, gefilterd: !veilig.ok };
        }
      } catch (e) { /* val terug */ }
    }
    return handmatigeDatekaart();
  }

  return { rvDate };
};
