/* Supplier-events-keuken (deelmodule): de receptkaart per gerecht en de
   gerechtenkennis (recept, bereiding, allergenen, pairing) op het
   keukenscherm. Draait op de gedeelde kern; gemount vanuit
   routes/supplier/events/keuken.js. */
module.exports = (kern) => {
  const { anthropic, app, logActivity, save, supplierAuth } = kern;
  const { ALT_IDEE } = kern.eventsZaak;
  const { dagContext } = require('../../../../kern/context');
  const { isAiVrij } = require('../../../../lib/ai-vrij');
  const hash = tekst => require('node:crypto').createHash('sha256').update(tekst).digest('hex');
  const herkomst = (tekst, ai) => ({ ai, bron: ai ? 'modelconcept' : 'keukenregels', hash: hash(tekst) });

app.post('/api/supplier/menu/recipe', supplierAuth, async (req, res) => {
  const m = (req.supplier.menu || []).find(x => x.id === req.body.itemId);
  if (!m) return res.status(404).json({ error: 'Gerecht niet gevonden.' });
  let recept = null;
  if (anthropic && !isAiVrij()) {
    try {
      const msg = await anthropic.messages.create({
        model: 'claude-sonnet-5', max_tokens: 700,
        system: 'Je bent een chef-kok die werkinstructies schrijft voor nieuwe keukenkrachten. Antwoord in het Nederlands, platte tekst, maximaal 10 korte genummerde stappen: mise en place, bereiding, afwerking en bord. Concreet, geen inleiding.',
        messages: [{ role: 'user', content: 'Gerecht: ' + m.name + (m.desc ? ' (' + m.desc + ')' : '') + '. Keuken: ' + req.supplier.name + '. Allergenen: ' + ((m.allergens || []).join(', ') || 'geen') + '.' }]
      });
      recept = String(msg.content[0].text || '').trim().slice(0, 1500);
    } catch (err) {
      if (err.code === 'AI_BEVOEGDHEID_INGETROKKEN') return res.status(403).json({ error: 'De bevoegdheid voor dit recept is vervallen.' });
      recept = null;
    }
  }
  const ai = !!recept;
  if (!recept) {
    recept = '1. Mise en place: alle ingredienten voor ' + m.name + ' afwegen en klaarzetten.\n' +
      (m.desc ? '2. Basis: ' + m.desc + '\n' : '2. Basis volgens de huisreceptuur van ' + req.supplier.name + '.\n') +
      '3. Bereiden op de eigen sectie (' + (m.sectie || 'warm') + '); tussentijds proeven.\n' +
      ((m.allergens || []).length ? '4. LET OP allergenen: ' + m.allergens.join(', ') + '. Bij een allergie-bon strikt gescheiden werken.\n' : '') +
      '5. Afwerking en garnituur; bord vegen.\n' +
      '6. Doorgeven aan de pas; chef proeft steekproefsgewijs.\n' +
      '(Laat de manager dit recept aanscherpen in het Kantoor, of configureer een modelprovider voor een uitgewerkt recept.)';
  }
  m.recept = recept;
  m.kennisHerkomst = { ...m.kennisHerkomst, recept: herkomst(recept, ai) };
  save();
  logActivity(req.supplier.code, req.actor, 'zette het recept van ' + m.name + ' op de bon');
  // bewust geen sync-broadcast: het scherm dat het recept opvroeg werkt zijn
  // eigen menukopie bij, andere schermen zien het bij hun eerstvolgende refresh
  res.json({ ok: true, recept, ai, bron: m.kennisHerkomst.recept.bron });
});

/* De gerechtenkennis op het keukenscherm: tik op een gerecht en vraag het
   recept, de bereidingswijze, de allergenen met vervangers of een drank-
   suggestie op. Elke soort wordt een keer gemaakt (Claude waar mogelijk,
   anders een vakkundige fallback) en daarna op het gerecht bewaard. */
const KENNIS_SOORTEN = { __proto__: null,
  recept: {
    sys: 'Je bent een chef-kok die werkinstructies schrijft voor nieuwe keukenkrachten. Antwoord in het Nederlands, platte tekst, maximaal 10 korte genummerde stappen: mise en place, bereiding, afwerking en bord. Concreet, geen inleiding.',
    val: (s, m) => '1. Mise en place: alle ingredienten voor ' + m.name + ' afwegen en klaarzetten.\n' +
      (m.desc ? '2. Basis: ' + m.desc + '\n' : '2. Basis volgens de huisreceptuur van ' + s.name + '.\n') +
      '3. Bereiden op de eigen sectie (' + (m.sectie || 'warm') + '); tussentijds proeven.\n' +
      ((m.allergens || []).length ? '4. LET OP allergenen: ' + m.allergens.join(', ') + '. Bij een allergie-bon strikt gescheiden werken.\n' : '') +
      '5. Afwerking en garnituur; bord vegen.\n6. Doorgeven aan de pas; chef proeft steekproefsgewijs.'
  },
  bereiding: {
    sys: 'Je bent een sous-chef die de bereidingswijze uitlegt aan de kok op de sectie. Antwoord in het Nederlands, platte tekst, maximaal 8 genummerde stappen met concrete temperaturen, tijden en garingspunten (pan, oven, kerntemperatuur). Sluit af met een regel over de valkuil van dit gerecht. Geen inleiding.',
    val: (s, m) => {
      const tijd = { warm: 12, snack: 8, koud: 6, dessert: 5 }[m.sectie || 'warm'] || 8;
      return '1. Sectie ' + (m.sectie || 'warm') + ', richttijd ~' + tijd + ' min per uitgifte.\n' +
        '2. Werkplek en pannen voorverwarmen; gereedschap klaar.\n' +
        (m.desc ? '3. Kern: ' + m.desc + '\n' : '3. Volg de huisbereiding van ' + s.name + '.\n') +
        '4. Garing checken (kleur, kern, textuur) voor het doorgeven.\n' +
        '5. Warm doorgeven aan de pas; niet laten staan.\n' +
        'Valkuil: te vroeg starten; kijk naar het vuurplan op de bon zodat de tafel samen uitgaat.';
    }
  },
  allergenen: {
    sys: 'Je bent een chef-kok en allergenenexpert. Antwoord in het Nederlands, platte tekst, maximaal 8 regels: welke allergenen dit gerecht bevat, hoe kruisbesmetting op de lijn voorkomen wordt, en per allergeen een volwaardig vervangend ingredient of variant. Geen inleiding.',
    val: (s, m) => {
      const al = m.allergens || [];
      if (!al.length) return 'Geen geregistreerde allergenen voor ' + m.name + '.\nBij een allergie-bon toch altijd doorvragen en strikt gescheiden werken: schone snijplank, schoon gereedschap, aparte pan.';
      return al.map(a => {
        const idee = ALT_IDEE[a];
        return '⚠ ' + a + (idee ? ': vervang met ' + idee[0] + ' (' + idee[1] + ').' : ': overleg met de chef over een vervanger.');
      }).join('\n') + '\nAltijd: schone snijplank, schoon gereedschap, aparte pan; de allergie-bon gaat als laatste check langs de pas.';
    }
  },
  pairing: {
    sys: 'Je bent een sommelier. Antwoord in het Nederlands, platte tekst, maximaal 6 regels: twee wijnsuggesties (per glas), een cocktail of mocktail en een alcoholvrij alternatief bij dit gerecht, elk met een korte reden. Geen inleiding.',
    val: (s, m) => {
      const bar = (s.menu || []).filter(x => x.station === 'bar').slice(0, 3);
      return (bar.length ? 'Van de eigen kaart: ' + bar.map(b => b.name).join(', ') + '.\n' : '') +
        'Wit en fris bij lichte en koude gerechten; rond en rood bij ' + ((m.sectie || 'warm') === 'warm' ? 'dit warme gerecht' : 'de warme kant') + '.\n' +
        'Alcoholvrij: huisgemaakte citrus-tonic of verse munt-gember.';
    }
  }
};
app.post('/api/supplier/menu/kennis', supplierAuth, async (req, res) => {
  const m = (req.supplier.menu || []).find(x => x.id === req.body.itemId);
  if (!m) return res.status(404).json({ error: 'Gerecht niet gevonden.' });
  const soort = String(req.body.soort || '');
  const def = KENNIS_SOORTEN[soort];
  if (!def) return res.status(400).json({ error: 'Onbekende kennissoort.' });
  m.kennis = m.kennis || {};
  const bestaand = soort === 'recept' ? (m.recept || m.kennis.recept) : m.kennis[soort];
  if (bestaand && !req.body.opnieuw) {
    const h = m.kennisHerkomst && m.kennisHerkomst[soort];
    const bekend = h && h.hash === hash(bestaand);
    // Een oude of handmatig gewijzigde tekst krijgt nooit de herkomst van de huidige provider.
    return res.json({ ok: true, tekst: bestaand, cached: true,
      ai: bekend ? h.ai : null, bron: bekend ? h.bron : 'opgeslagen-herkomst-onbekend' });
  }
  let tekst = null;
  if (anthropic && !isAiVrij()) {
    try {
      const msg = await anthropic.messages.create({
        model: 'claude-sonnet-5', max_tokens: 700, system: def.sys,
        messages: [{ role: 'user', content: 'Gerecht: ' + m.name + (m.desc ? ' (' + m.desc + ')' : '') + '. Keuken: ' + req.supplier.name + '. Sectie: ' + (m.sectie || 'warm') + '. Allergenen: ' + ((m.allergens || []).join(', ') || 'geen') + '. ' + dagContext().zin }]
      });
      tekst = String(msg.content[0].text || '').trim().slice(0, 1500);
    } catch (err) {
      if (err.code === 'AI_BEVOEGDHEID_INGETROKKEN') return res.status(403).json({ error: 'De bevoegdheid voor deze gerechtenkennis is vervallen.' });
      tekst = null;
    }
  }
  const ai = !!tekst;
  if (!tekst) tekst = def.val(req.supplier, m);
  m.kennis[soort] = tekst;
  m.kennisHerkomst = { ...m.kennisHerkomst, [soort]: herkomst(tekst, ai) };
  if (soort === 'recept') m.recept = tekst;
  save();
  logActivity(req.supplier.code, req.actor, 'vroeg ' + soort + ' van ' + m.name + ' op');
  res.json({ ok: true, tekst, ai, bron: m.kennisHerkomst[soort].bron });
});

};
