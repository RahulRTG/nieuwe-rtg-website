/* RTG School, de generatoren voor LEZEN MET EEN OORDEEL: verhalen, genres, feit
   en mening, taalvariatie en bronnen (kerndoelen Nederlands 2B, 2C, 7B, 9A, 9B).

   Elke soort loopt zijn vormen langs met het volgnummer, net als bij
   ./leerstof-gen-aanpak.js. De volgorde is die van `vormen` bij het leerdoel in
   ./leerstof-data/taal-gebruik.js.

   De zinnen zelf staan in ./leerstof-data/taal-zinnen.js.

   WAT DIT NIET MEET: of iemand uit zichzelf aan een bron twijfelt of een eigen
   oordeel onderbouwt. Kiezen uit drie antwoorden is herkennen; de rest ziet een
   leraar in het werk zelf. */
const { r, kies, schud, beurt } = require('./leerstof-gen/toeval');

const { NAMEN, WENS, PLEK, TIJD, SPANNING, SOORT, FRAGMENT, RIJM, BEELD, VORM,
  FEIT, MENING, HELPT, HERKOMST, OUD, PLAATS, SOORTEN_TAAL, MAKER, ACTUEEL, MISLEID, NEUTRAAL } = require('./leerstof-data/taal-zinnen');

const keuze = (v, a, fout) => ({ v, a, opties: schud([a].concat(fout)) });
const twee = (lijst, niet) => schud(lijst.filter(x => x !== niet)).slice(0, 2);

/* ---------- een verhaal, elke keer anders in elkaar gezet ---------- */

const VERHAAL = [
  (x) => keuze(x.tekst + ' Wat wil ' + x.held + '?', x.wens, twee(WENS, x.wens)),
  (x) => r(2) ? keuze(x.tekst + ' Wie helpt ' + x.held + '?', x.helper, [x.tegen, 'niemand'])
    : keuze(x.tekst + ' Wie maakt het ' + x.held + ' moeilijk?', x.tegen, [x.helper, 'niemand']),
  (x) => keuze(x.tekst + ' Waar en wanneer speelt dit?', x.wanneer + ' ' + x.plek,
    [kies(TIJD.filter(t => t[1] !== x.wanneer))[1] + ' ' + x.plek, x.wanneer + ' ' + kies(PLEK.filter(p => p !== x.plek))]),
  (x) => keuze(x.tekst + ' Welke zin maakt het spannend?', x.spanning, [x.tijd, x.held + ' staat ' + x.plek + '.'])
];
function verhaal(nr) {
  const [held, helper, tegen] = schud(NAMEN), wens = kies(WENS), plek = kies(PLEK), [tijd, wanneer] = kies(TIJD), spanning = kies(SPANNING);
  const tekst = tijd + ' ' + held + ' staat ' + plek + '. ' + held + ' wil ' + wens + '. ' + tegen + ' houdt de weg dicht, maar ' + helper + ' weet een andere route. ' + spanning;
  return beurt(VERHAAL, nr)({ tekst, held, helper, tegen, wens, plek, tijd, wanneer, spanning });
}

/* ---------- genres ---------- */
const GENRE = [
  () => { const [t, s] = kies(FRAGMENT); return keuze('Wat voor tekst is dit? "' + t + '"', SOORT[s], twee(SOORT, SOORT[s])); },
  () => { const [t, a, fout] = kies(RIJM); return keuze('Welk woord maakt het rijm af? "' + t + '"', a, fout); },
  () => { const [t, a, fout] = kies(BEELD); return keuze('Dit is beeldspraak: "' + t + '" Wat wordt er bedoeld?', a, fout); },
  () => { const [t, a] = kies(VORM); return keuze('Je bladert en ziet ' + t + '. Wat is het waarschijnlijk?', a, twee(VORM.map(x => x[1]), a)); }
];

/* ---------- feit en mening, teksten naast elkaar ---------- */
const FEITMENING = [
  () => { const f = r(2); return keuze('Is dit een feit of een mening? "' + kies(f ? FEIT : MENING) + '"', f ? 'feit' : 'mening', [f ? 'mening' : 'feit']); },
  () => {
    const u = 8 + r(3), wat = kies(['De markt', 'Het feest', 'De open dag', 'De wedstrijd']), botst = r(2);
    return keuze('Tekst 1: "' + wat + ' begint om ' + u + ' uur." Tekst 2: "' + wat + (botst ? ' begint om ' + (u + 1 + r(2)) + ' uur."' : ' is afgelopen om ' + (u + 4 + r(3)) + ' uur."')
      + ' Wat doen deze teksten?', botst ? 'ze spreken elkaar tegen' : 'ze vullen elkaar aan', [botst ? 'ze vullen elkaar aan' : 'ze spreken elkaar tegen']);
  },
  () => { const [w, a, fout] = kies(HELPT); return keuze('Je wilt weten ' + w + '. Welke tekst helpt je het best?', a, fout); }
];

/* ---------- taalvariatie en taalverandering ---------- */
const VARIATIE = [
  () => { const [w, a] = kies(HERKOMST); return keuze('Het woord "' + w + '" komt uit een andere taal. Welke?', a, twee(['Frans', 'Engels', 'Italiaans'], a)); },
  () => { const [w, a] = kies(OUD); return keuze('Vroeger zeiden mensen vaak "' + w + '". Wat zeggen we nu meestal?', a, twee(OUD.map(x => x[1]), a)); },
  () => { const [w, a] = kies(PLAATS); return keuze(w + '. Wat voor taal is dat?', a, twee(SOORTEN_TAAL, a)); }
];

/* ---------- bronnen ---------- */
const BRON = [
  () => { const [w, a, fout] = kies(MAKER); return keuze('Je zoekt uit ' + w + '. Wie kan je dat het best vertellen?', a, fout); },
  () => keuze('Je wilt weten ' + kies(ACTUEEL) + '. Welke bron kies je?', 'een bericht van deze maand', ['een krant van tien jaar geleden', 'een boek zonder datum']),
  () => keuze('Bij welke zin moet je extra opletten of het klopt?', kies(MISLEID), schud(NEUTRAAL).slice(0, 2)),
  () => {
    const anders = 1 + r(3), jaar = 1700 + r(200), fout = jaar + 10 + r(40), wat = kies(['De molen', 'De kerk', 'De brug', 'Het raadhuis']);
    const bron = (n) => 'Bron ' + n + (n === anders ? ', zonder naam erbij: "' + wat + ' is uit ' + fout + '."' : ', van ' + (n % 2 ? 'het museum' : 'het archief') + ': "' + wat + ' is uit ' + jaar + '."');
    return keuze([1, 2, 3].map(bron).join(' ') + ' Welke bron vertrouw je het minst?', 'bron ' + anders, [1, 2, 3].filter(n => n !== anders).map(n => 'bron ' + n));
  }
];

const GENL = { verhaal: (g, nr) => verhaal(nr), genre: (g, nr) => beurt(GENRE, nr)(), feitmening: (g, nr) => beurt(FEITMENING, nr)(),
  taalvariatie: (g, nr) => beurt(VARIATIE, nr)(), bron: (g, nr) => beurt(BRON, nr)() };

module.exports = { GENL, MEERKEUZE_LEZEN: Object.keys(GENL) };
