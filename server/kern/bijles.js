/* Rahul Bijles: iedere leerling -- kind of volwassene -- een EIGEN, geduldige
   bijles-AI met geheugen, die op precies het goede niveau werkt en positief
   laat leren. Drie vaste regels, ook in de system-prompt:
   1. begrijpen boven voorzeggen: stap voor stap, eerst een hint, de laatste
      stap zet de leerling zelf;
   2. geen druk: geen scores, geen ranglijsten, nooit vergelijken met anderen;
      inzet telt en fouten zijn leermateriaal;
   3. eerlijk: Rahul is geen school of examenbureau en zegt dat ook.
   Zonder geschikte modelprovider een expliciete handmatige werkkaart. De
   provider komt uit de centrale local-first keten; deze module kent geen merk,
   sleutel of netwerkadres. */

const MAX_BEURTEN = 40;
const { createHash, randomUUID } = require('node:crypto');
const hash = v => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const kopie = v => JSON.parse(JSON.stringify(v));
const conflict = () => Object.assign(new Error('Deze bijlesherhaling hoort bij een andere of gewiste vraag.'), { status: 409 });
const { isAiVrij, werkkaart } = require('../lib/ai-vrij');
const { bevoegdheidswacht, metBroncontrole } = require('../ai-context');

function systeem(niveau, doelen, taal) {
  return 'Je bent Rahul, de bijles-AI voor deze leerling. ' +
    'Niveau van dit moment: ' + (niveau || 'nog onbekend; vraag er rustig naar') + '. ' +
    (taal ? 'De thuistaal van de leerling is "' + taal + '". Antwoord TWEETALIG: eerst in de thuistaal, ' +
      'daarna dezelfde uitleg in eenvoudig Nederlands -- dat is de taal die de leerling erbij leert. ' : '') +
    (doelen && doelen.length ? 'Er wordt gewerkt aan: ' + doelen.slice(0, 5).join(', ') + '. ' : '') +
    'Werk precies op dit niveau: niet te makkelijk, niet te moeilijk. Wees warm en geduldig, ' +
    'leg stap voor stap uit, geef eerst een hint en laat de leerling de laatste stap zelf zetten. ' +
    'Positief leren: benoem wat al goed gaat, behandel fouten als leermateriaal en vergelijk nooit met anderen. ' +
    'Geen scores, geen ranglijsten, geen druk. Schrijf kort en helder Nederlands (max ~110 woorden). ' +
    'Wees eerlijk: je bent geen school of examenbureau; echte diploma’s en examens lopen via de officiële instellingen.';
}

function handmatigeBijles(niveau) {
  const kaart = werkkaart({
    capability: 'bijles.vraag',
    titel: 'Kies een handmatige leerstap',
    beperking: 'AI-vrije werkmodus: uw vrije vraag wordt niet als persoonlijke bijlesreactie verwerkt of bewaard.',
    velden: [
      { id: 'onderwerp', label: 'Welk vak of onderwerp oefen je?', verplicht: true, uitleg: 'Noteer het onderwerp of de opgave.' },
      { id: 'eigen-stap', label: 'Wat weet of probeer je al?', verplicht: true, uitleg: 'Schrijf één eigen stap op.' }
    ],
    volgende: [
      { type: 'leerpaspoort', label: 'Kies een bestaande oefening in je leerpaspoort.' },
      { type: 'begeleider', label: 'Vraag een docent of begeleider om één volgende hint.' }
    ],
    tekst: 'AI-vrije werkmodus: er is geen persoonlijke bijlesuitleg gemaakt. Kies een oefening, schrijf je eerste eigen stap op en vraag daarna om één concrete hint.'
  });
  return { ok: true, niveau: niveau || null, ai: false, modus: 'handmatig', handmatig: true,
    persoonlijkAntwoord: false, bewaarAlsCoachbeurt: false, text: kaart.tekst, werkkaart: kaart };
}

/* winkel() geeft de opslagmap (per wereld een eigen: leden of gezinnen);
   de motor bewaart daarin per sleutel een gesprek van hooguit MAX_BEURTEN. */
function maakBijles({ winkel, save, schoon, anthropic }) {
  function gesprekVan(sleutel) {
    const w = winkel();
    if (!w[sleutel]) w[sleutel] = { beurten: [], at: null };
    return w[sleutel];
  }

  const bezig = new Map();
  async function vraag(invoer) {
    const bevoegd = bevoegdheidswacht(); await bevoegd.actueel();
    const { herhaal, sleutel } = invoer;
    if (!herhaal) return uitvoeren(invoer);
    if (typeof herhaal !== 'string' || herhaal.length < 6 || herhaal.length > 200)
      throw Object.assign(new Error('Ongeldige herhaalsleutel.'), { status: 400 });
    const id = hash([sleutel, herhaal]);
    const afdruk = hash([schoon(invoer.tekst, 600), invoer.niveau || null, invoer.doelen || [], invoer.taal || null]);
    const ontvangst = () => (winkel()[sleutel]?.ontvangsten || []).find(r => r.id === id);
    const oud = ontvangst();
    if (oud) {
      if (oud.afdruk !== afdruk) throw conflict();
      await bevoegd.actueel(); return kopie(oud.antwoord);
    }
    const wacht = bezig.get(id);
    if (wacht) {
      if (wacht.afdruk !== afdruk) throw conflict();
      const uit = await wacht.belofte;
      await bevoegd.actueel();
      if (uit.ai && !ontvangst()) throw conflict();
      return kopie(uit);
    }
    const belofte = uitvoeren(invoer, { id, afdruk });
    bezig.set(id, { afdruk, belofte });
    try { return await belofte; } finally { bezig.delete(id); }
  }

  async function uitvoeren({ sleutel, niveau, doelen, taal, tekst }, ontvangst) {
    const bevoegd = bevoegdheidswacht(); await bevoegd.actueel();
    const t = schoon(tekst, 600);
    if (!t) return { error: 'Stel eerst je vraag.', status: 400 };
    // In de harde AI-vrije stand is dit geen demo-coach en geen gesprek: er
    // mag dus ook geen vraag of nagebootst antwoord in het coachgeheugen komen.
    if (isAiVrij() || !anthropic) return handmatigeBijles(niveau);
    // Bouw de modelvraag los van de opslag. Een fout of leeg modelantwoord
    // levert een werkkaart op en mag ook in het geheugen niets achterlaten.
    const bestaand = winkel()[sleutel], versie = bestaand?.versie || 0, revisie = bestaand?.revisie;
    const historie = JSON.stringify(bestaand?.beurten || []);
    const controle = () => {
      bevoegd();
      const huidig = winkel()[sleutel];
      if (huidig?.revisie !== revisie || (huidig?.versie || 0) !== versie || JSON.stringify(huidig?.beurten || []) !== historie)
        throw Object.assign(new Error('Het bijlesgesprek is gewijzigd. Probeer opnieuw.'),
          { code: 'AI_CONTEXT_GEWIJZIGD', status: 409 });
    };
    const vraagBeurt = { rol: 'user', tekst: t, at: new Date().toISOString() };
    let uit;
    if (anthropic) {
      try {
        const msgs = [...(bestaand ? bestaand.beurten : []), vraagBeurt].slice(-13);
        while (msgs.length && msgs[0].rol !== 'user') msgs.shift();
        const r = await metBroncontrole(() => { controle(); return true; }, () => anthropic.messages.create({ model: 'claude-opus-4-8', max_tokens: 400,
          system: systeem(niveau, doelen, taal),
          messages: msgs.map(b => ({ role: b.rol === 'user' ? 'user' : 'assistant', content: b.tekst })) }));
        await bevoegd.actueel(); controle();
        const text = (r.content || []).map(b => b.text || '').join('').trim();
        if (!text) return handmatigeBijles(niveau);
        uit = { text: text, ai: true, modus: 'ai' };
      } catch (e) {
        await bevoegd.actueel(); controle();
        if (e?.code === 'AI_BEVOEGDHEID_INGETROKKEN') throw e;
        return handmatigeBijles(niveau);
      }
    }
    await bevoegd.actueel(); controle();
    const g = gesprekVan(sleutel);
    g.versie = versie + 1;
    g.revisie = randomUUID(); // twee processen mogen nooit dezelfde nieuwe versie voorstellen
    g.beurten.push(vraagBeurt, { rol: 'rahul', tekst: uit.text, at: new Date().toISOString() });
    if (g.beurten.length > MAX_BEURTEN) g.beurten.splice(0, g.beurten.length - MAX_BEURTEN);
    g.at = new Date().toISOString();
    const antwoord = Object.assign({ ok: true, niveau: niveau || null }, uit);
    // Ontvangsten leven bij het gesprek en nooit langer dan zijn beurten.
    g.ontvangsten = (g.ontvangsten || []).filter(r => r.versie > g.versie - MAX_BEURTEN / 2);
    if (ontvangst) g.ontvangsten.push({ ...ontvangst, versie: g.versie, antwoord: kopie(antwoord) });
    save();
    return antwoord;
  }

  // Alleen lezen maakt geen leeg coachdossier aan. Dat houdt ook de
  // handmatige uitweg vrij van een impliciete gepersonaliseerde opslag.
  const gesprek = (sleutel) => {
    const g = winkel()[sleutel];
    return { ok: true, beurten: g ? g.beurten.slice(-30) : [] };
  };

  const wisGesprek = sleutel => {
    const w = winkel();
    // Alleen een revisie blijft: geen inhoud, zodat een wachtend antwoord niets herstelt.
    w[sleutel] = { versie: (w[sleutel]?.versie || 0) + 1, revisie: randomUUID(), beurten: [], at: null };
    save();
  };

  return { vraag, gesprek, wisGesprek };
}

module.exports = { maakBijles };
