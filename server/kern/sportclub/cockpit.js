/* Sportclub, deelbestand "cockpit": de signalen en de AI-clubmanager.

   ./zakelijk.js gaat over HANDELINGEN -- een kamp aanvragen, een sponsorpakket
   plaatsen, een moment maken, de financien optellen. Dit bestand doet iets
   anders: het KIJKT en het ADVISEERT, en verandert nooit iets.

   HET VERSCHIL DAT DEZE LAAG DRAAGT (het wereldpatroon uit PLATFORM.md): een
   signaal is geen mening en geen telling. "Er staat een thuiswedstrijd op een
   AFGEKEURD veld" is een feit dat uit twee lijsten tegelijk komt en dat niemand
   ziet zolang je die lijsten los bekijkt. Daarvoor bestaat een cockpit.

   EN DE AI ADVISEERT ALLEEN. Dat staat niet alleen in de systeemprompt maar
   ook in de vorm: deze module heeft geen enkele weg naar opslaan. Een verbod in
   een prompt is geen grens -- een module zonder schrijffunctie wel. Elk besluit
   (opstelling, sponsor, kamp, veld) neemt de club zelf.

   De expliciete opdracht cockpitoverzicht projecteert alleen geregistreerde
   aantallen en bedragen, zonder model of besluit. Een vrije vraag zonder model
   blijft een handmatige uitweg en telt niet als deze automatische opdracht. */
'use strict';
const { isAiVrij, werkkaart } = require('../../lib/ai-vrij');

module.exports = ({ club, seed, vandaag, schoon, anthropic, financien }) => {

  function cockpit(code, dag = vandaag()) {
    seed();
    const c = club(code);
    const signalen = [];
    for (const w of c.wedstrijden.filter(x => !x.uitslag && x.thuis && x.datum >= dag)) {
      const veld = c.velden.find(v => v.naam === w.veld);
      if (veld && veld.status === 'afgekeurd')
        signalen.push({ soort: 'veld', tekst: 'RTG - ' + w.tegenstander + ' (' + w.datum + ') staat op ' + veld.naam + ', maar dat veld is AFGEKEURD.' });
    }
    for (const k of c.kampen.filter(x => x.status === 'aangevraagd'))
      signalen.push({ soort: 'kamp', tekst: 'Trainingskamp ' + k.code + ' (' + k.team + ' naar ' + k.bestemming + ') wacht op een besluit van de RTG-reisdesk.' });
    for (const sp of c.sponsors.filter(x => x.status === 'open' && x.interesse.length))
      signalen.push({ soort: 'sponsor', tekst: '"' + sp.pakket + '" heeft ' + sp.interesse.length + ' kandidaat-sponsor(s); de club is aan zet.' });
    const f = financien(code);
    return { ok: true, teams: c.teams.length,
      programma: c.wedstrijden.filter(w => !w.uitslag && w.datum >= dag).length,
      gespeeld: c.wedstrijden.filter(w => w.uitslag).length,
      ticketsVerkocht: f.ticketsVerkocht, veldenGoed: c.velden.filter(v => v.status === 'goed').length,
      veldenTotaal: c.velden.length, sponsorsOpen: c.sponsors.filter(s2 => s2.status === 'open').length,
      momenten: c.momenten.length, signalen: signalen.slice(0, 40) };
  }

  async function sportAI(code, vraag) {
    const afgebakend = vraag && typeof vraag === 'object';
    if (afgebakend && (Array.isArray(vraag) || vraag.opdracht !== 'cockpitoverzicht' ||
        Object.keys(vraag).some(k => k !== 'opdracht'))) return { status: 400, error: 'Kies uitsluitend cockpitoverzicht; vrije vragen en extra velden horen niet bij deze opdracht.' };
    const dag = vandaag(), co = cockpit(code, dag);
    const f = financien(code);
    if (afgebakend) {
      const tellingen = Object.fromEntries(['teams', 'programma', 'gespeeld', 'ticketsVerkocht', 'veldenGoed', 'veldenTotaal', 'sponsorsOpen', 'momenten'].map(k => [k, co[k]]));
      const bedragenCenten = Object.fromEntries(['ticketOmzetCenten', 'sponsorsCenten', 'kantineCenten', 'kampKostenCenten'].map(k => [k, f[k]]));
      if (Object.values(tellingen).some(n => !Number.isSafeInteger(n) || n < 0) ||
          Object.values(bedragenCenten).some(n => !Number.isSafeInteger(n)) || co.veldenGoed > co.veldenTotaal)
        return { status: 422, error: 'De bron bevat geen betrouwbaar telbaar cluboverzicht. Controleer de geregistreerde gegevens.' };
      const meldingen = { getoond: co.signalen.length, maximum: 40 };
      const euro = n => (n < 0 ? '-' : '') + Math.trunc(Math.abs(n) / 100) + ',' + String(Math.abs(n) % 100).padStart(2, '0');
      return { ok: true, ai: false, handmatig: false, automatisch: true, modus: 'afgebakend',
        bron: 'sportclub-cockpitoverzicht-v1', bronDagUTC: dag, tellingen, bedragenCenten, meldingen,
        antwoord: 'Automatisch cluboverzicht uit de eigen registratie. ' + co.teams + ' teams; ' + co.programma +
          ' wedstrijden zonder uitslag vanaf de UTC-brondag; ' + co.gespeeld + ' met geregistreerde uitslag; ' +
          co.ticketsVerkocht + ' geregistreerde tickets (niet geannuleerd); ' + co.veldenGoed + ' van ' + co.veldenTotaal +
          ' velden met status goed; ' + co.sponsorsOpen + ' open sponsorpakketten; ' + co.momenten + ' momenten. ' +
          'Geregistreerde bedragen: tickets EUR ' + euro(f.ticketOmzetCenten) + ', gesloten sponsorpakketten EUR ' +
          euro(f.sponsorsCenten) + ', kassaregistratie EUR ' + euro(f.kantineCenten) + ', bevestigde kampkosten EUR ' +
          euro(f.kampKostenCenten) + '. Dit bewijst geen ontvangst of betaling. ' + meldingen.getoond +
          ' bronmeldingen getoond (maximaal 40), geen volledige risico- of veiligheidscontrole. ' +
          'Een veldstatus is geen nieuwe keuring. Geen prioritering, begrotingsadvies, opstelling, sponsorselectie of boekingsbesluit; die blijven bij bevoegde mensen. ' +
          'In de demostand bevat FC RTG oefengegevens. Deze opdracht neemt geen bestuursbesluit of boeking voor u.' };
    }
    const beeld = co.teams + ' teams, ' + co.programma + ' wedstrijden op het programma (' + co.gespeeld + ' gespeeld), ' +
      co.ticketsVerkocht + ' tickets verkocht, velden ' + co.veldenGoed + '/' + co.veldenTotaal + ' goed, ' +
      co.sponsorsOpen + ' sponsorpakket(ten) open. Financien: tickets EUR ' + Math.round(f.ticketOmzetCenten / 100) +
      ', sponsors EUR ' + Math.round(f.sponsorsCenten / 100) + ', kantine EUR ' + Math.round(f.kantineCenten / 100) +
      ', kampen EUR ' + Math.round(f.kampKostenCenten / 100) + '. Signalen: ' +
      (co.signalen.length ? co.signalen.slice(0, 5).map(s => s.tekst).join(' | ') : 'geen') + '.';
    const q = schoon(vraag, 400);
    /* De server kan een provider meegekregen hebben vóór de vlag werd gezet.
       De strikte AI-vrije stand blijft dan alsnog een harde grens. */
    if (anthropic && q && !isAiVrij()) {
      try {
        const r = await anthropic.messages.create({
          model: 'claude-sonnet-5', max_tokens: 350,
          system: require('../rahul').RAHUL_LEAD + 'je bent de AI-clubmanager van deze sportclub op het RTG-platform. Je adviseert het bestuur ' +
            'over tickets, jeugd, velden, sponsors, marketing en de financien, kort en praktisch. Je adviseert ALLEEN: elk besluit ' +
            '(opstelling, sponsor, kamp, veld) neemt de club zelf. Huidige beeld: ' + beeld,
          messages: [{ role: 'user', content: q }]
        });
        const tekst = r.content && r.content[0] && r.content[0].text;
        if (tekst) return { ok: true, antwoord: tekst, ai: true, modus: 'model', bron: 'model', handmatig: false, werkkaart: null };
      } catch (e) { /* val terug */ }
    }
    return {
      ok: true,
      ai: false,
      modus: 'handmatig',
      bron: 'clubcockpit',
      handmatig: true,
      antwoord: 'Handmatige werkkaart op basis van de clubcockpit: ' + beeld +
        ' Controleer de zichtbare signalen één voor één in het betreffende scherm en leg een besluit pas vast nadat het bestuur dat zelf heeft genomen.',
      werkkaart: werkkaart({
        capability: 'sportclub.cockpit.controleren',
        titel: 'Clubsignalen handmatig verwerken',
        beperking: 'De AI-vrije werkmodus maakt geen prioritering, aanbeveling of bestuursbesluit.',
        velden: [
          { id: 'signaal', label: 'Signaal gecontroleerd', verplicht: true, uitleg: 'Open het brononderdeel van elk zichtbaar signaal.' },
          { id: 'besluit', label: 'Bestuursbesluit', verplicht: true, uitleg: 'Leg alleen een besluit vast dat het bestuur zelf heeft genomen.' }
        ],
        volgende: [{ type: 'route', label: 'Open de sportclubcockpit', route: '/apps/sportclub.html' }]
      })
    };
  }

  return { cockpit, sportAI };
};
