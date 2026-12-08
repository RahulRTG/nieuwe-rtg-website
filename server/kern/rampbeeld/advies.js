/* Het gezamenlijke rampbeeld, deelbestand "advies": de AI-coordinator. Leest het
   gedeelde beeld en doet CONCRETE inzetvoorstellen (welke vrije eenheid naar welke
   melding, welk ziekenhuis met ruimte, wanneer op te schalen). Nadrukkelijk
   adviserend: de coordinator voert nooit zelf iets uit; een mens wijst de eenheid
   daadwerkelijk toe. Krijgt de gedeelde ctx van kern/rampbeeld/index.js. */
const { isAiVrij, werkkaart } = require('../../lib/ai-vrij');

module.exports = (ctx) => {
  const { anthropic, lijst, hulp, beeld } = ctx;

  function regelAdvies(b) {
    const adviezen = [];
    const h = hulp();
    const codesInBeeld = new Set([...(b.korpsen || []).map(k => k.code), ...(b.defensie || []).map(d => d.code)]);
    const vrijeZiekenhuizen = (b.ziekenhuizen || []).filter(z => z.beddenVrij > 0).sort((a, c) => c.beddenVrij - a.beddenVrij);
    // open meldingen zonder toegewezen eenheid -> stel een vrije eenheid voor
    const open = lijst(h.meldingen).filter(m => m.status !== 'afgerond' && !m.eenheidId && codesInBeeld.has(m.korps));
    for (const m of open.slice(0, 6)) {
      const eigen = (h.eenheden || {})[m.korps] || [];
      let e = eigen.find(x => x.status === 'vrij');
      let van = m.korps;
      if (!e) { // geen eigen eenheid vrij: kijk of een partner er een heeft
        for (const k of b.korpsen || []) {
          const kv = ((h.eenheden || {})[k.code] || []).find(x => x.status === 'vrij');
          if (kv) { e = kv; van = k.code; break; }
        }
      }
      const zk = vrijeZiekenhuizen[0];
      adviezen.push('Prio ' + m.prio + ' "' + String(m.tekst).slice(0, 50) + '"' + (m.plek ? ' (' + m.plek + ')' : '') +
        (e ? ': stuur ' + e.naam + ' (' + e.soort + ', ' + van + ')' : ': GEEN vrije eenheid; overweeg op te schalen of bijstand te vragen') +
        (zk ? '; hoogste geregistreerde beddenverschil in dit beeld: ' + zk.naam + ' (' + zk.beddenVrij + ' bedden); afstand en geschiktheid zijn niet bepaald' : '') + '.');
    }
    // ziekenhuizen die vollopen
    for (const z of (b.ziekenhuizen || [])) if (z.beddenTotaal > 0 && z.beddenVrij === 0) adviezen.push(z.naam + ' zit vol; leid nieuwe gewonden om naar een ziekenhuis met ruimte.');
    // korpsen zonder vrije eenheden
    for (const k of (b.korpsen || [])) if (k.totaal > 0 && k.vrij === 0) adviezen.push(k.naam + ' heeft geen vrije eenheid meer; vraag bijstand of schaal op.');
    // de stad hoort in de stand van de calamiteit: bij opgeschaald/ramp hoort
    // het stadsscenario "nood" -- de coordinator adviseert, een mens drukt
    if (b.stad && ['opgeschaald', 'ramp'].includes((b.ramp || {}).niveau) && b.stad.scenario !== 'nood')
      adviezen.push('RTG Stad staat nog in scenario "' + b.stad.scenario + '"; zet de stad op "nood" (boardroom-knop), dan volgen verkeer, verlichting en de netten de hulpdiensten.');
    if (!adviezen.length) adviezen.push('Op dit moment geen knelpunten: open meldingen zijn bemand en er zijn vrije bedden. Houd het beeld in de gaten.');
    return adviezen;
  }
  async function coordinatorAi(viewerCode, vraag, opdracht) {
    const b = beeld(viewerCode);
    if (b.error) return b;
    if (opdracht !== undefined && (opdracht !== 'ketenoverzicht' || (vraag !== undefined && vraag !== '')))
      return { status: 422, error: 'Kies ketenoverzicht zonder vrije vraag. Dit overzicht geeft geen inzetadvies.' };
    if (opdracht === 'ketenoverzicht') return require('./feiten')(b, hulp().bedden);
    const regels = regelAdvies(b);
    const v = String(vraag || '').replace(/[<>]/g, '').trim().slice(0, 300);
    /* De centrale provider kan nog gevuld zijn in een oude processtart; in de
       strikte stand wordt ook dan geen modelantwoord gevraagd. */
    if (anthropic && !isAiVrij()) {
      try {
        const beeldTekst = 'Niveau: ' + b.ramp.niveau + '. Totalen: ' + JSON.stringify(b.totalen) +
          '. Korpsen: ' + (b.korpsen || []).map(k => k.naam + ' (' + k.vrij + ' vrij: ' + k.perSoort.map(p => p.vrij + ' ' + p.soort).join(',') + ')').join('; ') +
          '. Ziekenhuizen: ' + (b.ziekenhuizen || []).map(z => z.naam + ' ' + z.beddenVrij + ' bedden').join('; ') +
          '. Defensie: ' + (b.defensie || []).map(d => d.naam + ' ' + d.gevechtsgereed + ' gereed').join('; ') +
          '. Voorlopige voorstellen: ' + regels.join(' | ');
        const r = await anthropic.messages.create({
          model: 'claude-sonnet-5', max_tokens: 450,
          system: require('../rahul').RAHUL_LEAD + 'je bent de coordinator-assistent van het gezamenlijke rampbeeld (hulpdiensten, zorg en defensie). Je doet KORTE, concrete inzetvoorstellen: welke vrije eenheid naar welke melding, welk ziekenhuis met ruimte, wanneer op te schalen. ' +
            'Je BESLIST NOOIT en voert niets uit: je adviseert, de meldkamer beslist. Wees eerlijk als iets krap is en verzin geen eenheden of bedden die er niet zijn. Dit is een demonstratie- en oefenomgeving; bij echt levensgevaar geldt altijd 112 en het eigen protocol. Situatie: ' + beeldTekst,
          messages: [{ role: 'user', content: v || 'Geef je belangrijkste inzetvoorstellen op dit moment.' }]
        });
        const t = (r && r.content && r.content[0] && r.content[0].text || '').trim();
        if (t) return { ok: true, antwoord: t, voorstellen: regels, niveau: b.ramp.niveau,
          ai: true, modus: 'model', bron: 'model', handmatig: false, werkkaart: null };
      } catch (e) { /* de regelgebaseerde terugval hieronder */ }
    }
    return {
      ok: true,
      ai: false,
      modus: 'regels',
      bron: 'rampbeeld-en-inzetregels',
      handmatig: true,
      antwoord: 'Handmatige coördinatiekaart op basis van het actuele rampbeeld. Toets elk zichtbaar voorstel aan de meldkamer, de beschikbare eenheden en het eigen protocol; een mens wijst altijd toe.',
      voorstellen: regels,
      niveau: b.ramp.niveau,
      werkkaart: werkkaart({
        capability: 'rampbeeld.inzet.controleren',
        titel: 'Inzetvoorstellen handmatig toetsen',
        beperking: 'De AI-vrije werkmodus neemt geen inzet-, opschalings- of ziekenhuisbesluit.',
        velden: [
          { id: 'melding', label: 'Te toetsen melding', verplicht: true, uitleg: 'Open de melding op het bord.' },
          { id: 'besluit', label: 'Besluit van de meldkamer', verplicht: true, uitleg: 'Leg de menselijke toewijzing of escalatie vast.' }
        ],
        volgende: [{ type: 'editor', label: 'Open de meldkamer', route: '/apps/meldkamer.html' }],
        tekst: 'De regels rangschikken geen mensen en voeren niets uit; de meldkamer beslist en registreert zelf.'
      })
    };
  }

  return { coordinatorAi };
};
