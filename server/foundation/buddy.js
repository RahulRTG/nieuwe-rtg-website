/* RTFoundation-buddy: de gezinshulp-AI (warme coaches met een gekozen buddy en
   de leeftijdslaag), de dagelijkse bespaartip, de impact-teller en de
   gesprekskaarten. kiesBuddy/leeftijdInstr gaan op de context, zodat de
   les-AI (onderwijs.js) dezelfde buddy en leeftijdslaag gebruikt.
   Gemount vanuit foundation.js op de gedeelde context. */
module.exports = (ctx) => {
  const { router, F, db, anthropic, familieVan } = ctx;
  const { isAiVrij, werkkaart } = require('../lib/ai-vrij');

/* De coachdata (prompts, persona's, leeftijdslaag, tips en kaarten) staat
   als pure data in een deelmodule. */
const { HULP_SYS, HULP_DEMO, AI_KINDS, BUDDY, LEEFTIJD, BESPAARTIPS, GESPREKSKAARTEN } = require('./buddy/coachdata');

function kiesBuddy(g) { return BUDDY[g] || BUDDY.vrouw; }
function buddySys(kind, g) {
  const b = kiesBuddy(g);
  return HULP_SYS[kind].replace(/^Je bent "[^"]+"/, 'Je bent ' + b.naam + ' (' + b.wie + ')');
}
function leeftijdInstr(g) {
  const l = LEEFTIJD[g];
  if (!l) return '';
  // het kind-hart van Rahul (kern/rahul.js): voor kinderen en tieners is hij
  // vooral een enorm luisterend oor dat helpt ontwikkelen, laat doorzetten,
  // troost, en zorgt voor gezond leven met heel veel plezier
  const hart = (g === 'mini' || g === 'kind' || g === 'tiener') ? ' ' + require('../kern/rahul').RAHUL_KIND : '';
  return ' Je praat met ' + l.wie + '. ' + l.hoe + ' Pas taal, voorbeelden en niveau daarop aan.' + hart;
}
function handmatigeHulp(kind) {
  const acuut = kind === 'steun' || kind === 'gevoel' || kind === 'pesten' || kind === 'gezondheid';
  const titel = ({ geld: 'Geld stap voor stap', opvoeden: 'Samen een opvoedstap kiezen', studie: 'Een leerstap kiezen',
    steun: 'Veilige steun inschakelen', gevoel: 'Even veilig verder', pesten: 'Hulp bij pesten organiseren',
    gezondheid: 'Een zorgstap kiezen', baby: 'Een babystap kiezen', tiener: 'Samen een tienerstap kiezen',
    mediawijs: 'Een mediawijze afspraak maken', dromen: 'Een wens klein maken' })[kind] || 'Handmatig verder';
  // Vaste Nederlandse contactroutes, geen beoordeling van de vrije vraag.
  // Bronnen: kindertelefoon.nl/bellen, 113.nl/heb-je-nu-hulp-nodig/hulplijn
  // en thuisarts.nl/spoed-wie-bel-je (gecontroleerd 8 december 2026).
  const nood = (acuut ? ' Is er direct gevaar? Bel 112. Bij gedachten aan zelfdoding in Nederland: bel 113 of gratis 0800-0113; chatten kan via 113.nl.' : '') +
    (['gevoel', 'pesten', 'tiener'].includes(kind) ? ' Voor kinderen van 8 tot 18 jaar in Nederland: de Kindertelefoon is gratis bereikbaar op 0800-0432.' : '') +
    (kind === 'gezondheid' ? ' Bespreek gezondheidsvragen met je huisarts. Snel een arts nodig buiten kantooruren? Bel de huisartsen-spoedpost. Bij levensgevaar bel je 112.' : '');
  const kaart = werkkaart({
    capability: 'foundation.hulp.' + kind,
    titel: titel,
    beperking: 'AI-vrije werkmodus: uw vrije tekst wordt niet als persoonlijke coachanalyse verwerkt.' + nood,
    velden: [
      { id: 'situatie', label: 'Wat speelt er?', verplicht: true, uitleg: 'Beschrijf alleen wat u veilig wilt delen.' },
      { id: 'volgende-stap', label: 'Welke kleine stap is vandaag haalbaar?', verplicht: true, uitleg: 'Kies een stap die u zelf kunt controleren.' }
    ],
    volgende: [
      { type: 'eigen-notitie', label: 'Schrijf de twee antwoorden voor uzelf op.' },
      { type: 'vertrouwd-persoon', label: acuut ? 'Neem contact op met een vertrouwd persoon of professionele hulp.' : 'Bespreek de stap met een vertrouwd persoon.' }
    ],
    tekst: 'AI-vrije werkmodus: er is geen persoonlijk coachantwoord gemaakt. ' + titel + ': schrijf op wat er speelt en kies één kleine, veilige vervolgstap.' + nood
  });
  return { ok: true, ai: false, modus: 'handmatig', handmatig: true, persoonlijkAntwoord: false,
    bewaarAlsCoachbeurt: false, text: kaart.tekst, werkkaart: kaart };
}
router.post('/hulp/ai', async (req, res) => {
  const s = familieVan(req, res); if (!s) return;
  if (Object.hasOwn(req.body, 'opdracht')) {
    const resultaat = require('./buddy/dossier').dossier(req.body);
    res.set('Cache-Control', 'no-store');
    return res.status(resultaat.error ? 400 : 200).json(resultaat);
  }
  const kind = AI_KINDS.includes(req.body.kind) ? req.body.kind : 'geld';
  if (isAiVrij() || !anthropic) return res.json(handmatigeHulp(kind));
  const clean = (Array.isArray(req.body.messages) ? req.body.messages : [])
    .filter(m => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map(m => ({ role: m.role, content: m.content.slice(0, 1500) })).slice(-10);
  while (clean.length && clean[0].role !== 'user') clean.shift();
  if (!clean.length) return res.json({ text: HULP_DEMO[kind] });
  try {
    const r = await anthropic.messages.create({ model: 'claude-opus-4-8', max_tokens: 420, system: buddySys(kind, req.body.buddy) + leeftijdInstr(req.body.groep), messages: clean });
    const text = (r.content || []).map(b => b.text || '').join('').trim();
    res.json(text ? { text: text, ai: true, modus: 'ai' } : handmatigeHulp(kind));
  } catch (e) { res.json(handmatigeHulp(kind)); }
});

router.get('/bespaartip', (req, res) => {
  const dag = Math.floor(Date.now() / 86400000);
  res.json({ tip: BESPAARTIPS[dag % BESPAARTIPS.length], nog: BESPAARTIPS[Math.floor(Math.random() * BESPAARTIPS.length)] });
});

/* Wat de bijdragen dóén: een warme, geaggregeerde momentopname voor de gezinnen.
   Opgehaald = alles wat leden via hun abonnement aan de RTFoundation afdroegen
   (het grootboek uit kern/fonds.js), plus het aantal aangesloten scholen en
   gezinnen. Publiek en zonder namen; alleen totalen. */
router.get('/impact', (req, res) => {
  const f = F();
  const afdrachten = Array.isArray(db.data.fondsAfdrachten) ? db.data.fondsAfdrachten : [];
  const opgehaaldCenten = afdrachten.reduce((s, a) => s + (a.centen || 0), 0);
  const scholen = f.scholen ? Object.values(f.scholen).filter(s => (s.status || 'actief') !== 'wacht').length : 0;
  const gezinnen = f.gezinnen ? Object.keys(f.gezinnen).length : 0;
  res.json({
    opgehaald: Math.round(opgehaaldCenten) / 100,
    scholen, gezinnen,
    boodschap: 'Elke maand dat iemand RTG-lid is, groeit de RTFoundation mee. Zo blijft alles hier gratis, voor iedereen.'
  });
});

router.get('/gesprekskaart', (req, res) => res.json({ kaart: GESPREKSKAARTEN[Math.floor(Math.random() * GESPREKSKAARTEN.length)] }));

  // de les-AI van de onderwijslaag gebruikt dezelfde buddy en leeftijdslaag
  ctx.kiesBuddy = kiesBuddy;
  ctx.leeftijdInstr = leeftijdInstr;
  return { kiesBuddy, leeftijdInstr };
};
