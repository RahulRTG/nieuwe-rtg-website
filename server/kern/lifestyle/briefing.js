const { isAiVrij, werkkaart } = require('../../lib/ai-vrij');

/* Lifestyle, deelbestand "briefing": het overkoepelende Rechterhand-overzicht
   (verzoeken, volgende afspraak, het register en de attentiepunten op een
   regel) en de briefing van Rahul in de u-vorm -- die noteert en verwijst,
   maar NOOIT een boeking of toegang belooft die hij niet zeker kan waarmaken.
   Krijgt de gedeelde ctx van ./index.js. */
module.exports = (ctx) => {
  const { anthropic, liveCodename, schoon, vandaag, L, bezittingen, gezondheid, verzoekenAlle } = ctx;

  function overzicht(key) {
    const l = L(key);
    // oude verzoeken en de cases uit de concierge-lus samen (./verzoek.js)
    const verzoeken = verzoekenAlle(key);
    const open = verzoeken.filter(v => v.status !== 'afgerond' && v.status !== 'ingetrokken');
    const gz = gezondheid(key);
    const bez = bezittingen(key);
    return {
      status: 200,
      naam: liveCodename ? liveCodename(key) : '',
      verzoekenOpen: open.length,
      laatsteVerzoek: verzoeken[0] || null,
      volgendeAfspraak: gz.volgende,
      bezittingen: bez.bezittingen.length, bezittingenWaarde: bez.totaalWaarde,
      attenties: bez.attenties,
      voorkeurenGezet: Object.keys(l.voorkeuren).filter(k => l.voorkeuren[k]).length
    };
  }

  async function lifestyleAI(key, vraag) {
    const q = schoon(vraag, 400);
    const o = overzicht(key);
    const samenvatting = 'Open verzoeken: ' + o.verzoekenOpen +
      (o.volgendeAfspraak ? '. Volgende afspraak: ' + o.volgendeAfspraak.wat + ' op ' + o.volgendeAfspraak.datum : '') +
      (o.attenties.length ? '. Attentiepunten in het register: ' + o.attenties.length : '') + '.';
    /* In de strikte stand is ook een reeds geïnitialiseerde provider verboden. */
    if (anthropic && q && !isAiVrij()) {
      try {
        const res = await anthropic.messages.create({
          model: 'claude-sonnet-5', max_tokens: 320,
          system: require('../rahul').rahulLeadVoor(key) + 'u bent De Rechterhand van dit Lifestyle Pass-lid: hun persoonlijke chef de bureau. ' +
            'Spreek het lid consequent aan met "u". Voorkomend, discreet en to the point. U regelt en noteert, maar u belooft NOOIT een boeking, ' +
            'tafel, toegang of levertijd die u niet zeker kunt waarmaken: u noteert het verzoek en zegt dat een van onze mensen het persoonlijk oppakt. ' +
            'U verzint geen namen van partners of prijzen. Context (prive): ' + samenvatting,
          messages: [{ role: 'user', content: q }]
        });
        const tekst = res.content && res.content[0] && res.content[0].text;
        if (tekst) return { status: 200, ok: true, antwoord: tekst, ai: true, modus: 'model', bron: 'model', handmatig: false, werkkaart: null };
      } catch (e) { /* val terug */ }
    }
    return {
      status: 200,
      ok: true,
      ai: false,
      modus: 'handmatig',
      bron: 'lifestyle-overzicht',
      handmatig: true,
      antwoord: 'Handmatige werkkaart op basis van het Lifestyle-overzicht: ' + samenvatting +
        ' Noteer het verzoek met onderwerp en gewenste datum; een medewerker beoordeelt daarna afzonderlijk wat mogelijk is.',
      werkkaart: werkkaart({
        capability: 'lifestyle.verzoek.noteren',
        titel: 'Lifestyle-verzoek handmatig noteren',
        beperking: 'De AI-vrije werkmodus doet geen persoonlijke bemiddeling en bevestigt geen boeking of toegang.',
        velden: [
          { id: 'onderwerp', label: 'Onderwerp van het verzoek', verplicht: true, uitleg: 'Beschrijf wat u wilt laten beoordelen.' },
          { id: 'datum', label: 'Gewenste datum', verplicht: false, uitleg: 'Voeg een datum toe als die relevant is.' }
        ],
        volgende: [{ type: 'route', label: 'Open het Privékantoor', route: '/apps/lifestyle.html' }]
      })
    };
  }

  return { lifestyleOverzicht: overzicht, lifestyleAI };
};
