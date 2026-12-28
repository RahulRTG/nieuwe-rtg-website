/* RTG School, de generatoren voor wiskunde TOEPASSEN: een verhaal naar een model,
   snelheid en geheugen, en getallen in het nieuws. Zelfde afspraken als
   ./leerstof-gen-wiskunde.js, waar ook staat waarom de foute keuzes echte fouten
   zijn. */
const { r, kies, beurt } = require('./leerstof-gen/toeval');
const { keuze, van } = require('./leerstof-gen-wiskunde');
const { VRAGERS } = require('./leerstof-data/wiskunde-rijtjes');

const MODEL = [
  () => { const n = van(2, 5), p = van(6, 9), u = van(10, 18); return keuze('Sam koopt om ' + u + ' uur ' + n + ' boeken van ' + p + ' euro. Welk getal heb je niet nodig voor de prijs?', u, [n, p]); },
  () => { const n = van(3, 6), deel = van(5, 20), k = van(2, n - 1); return keuze('Een strook van ' + n * deel + ' is verdeeld in ' + n + ' gelijke stukken. Hoeveel is ' + k + ' stukken samen?', k * deel, [n * deel, (k - 1) * deel]); },
  () => { const s = van(3, 6), p = van(7, 9), k = van(3, 9);
    return keuze('Een klus kost ' + s + ' euro, en ' + p + ' euro per uur erbij. Welke som hoort bij ' + k + ' uur?', s + ' + ' + k + ' x ' + p, ['(' + s + ' + ' + p + ') x ' + k, s + ' x ' + k + ' + ' + p]); },
  () => { const n = van(3, 6), d = van(4, 12), s = van(10, 60); return keuze('Je springt op een getallenlijn in ' + n + ' gelijke sprongen van ' + s + ' naar ' + (s + n * d) + '. Hoe groot is een sprong?', d, [n * d, d + 1]); }
];

const DUUR = [['een kwartier', 0.25], ['een half uur', 0.5], ['anderhalf uur', 1.5], ['2 uur', 2]];
const EENHEID = ['kB', 'MB', 'GB', 'TB'];
const SNELHEID = [
  () => { const t = van(2, 5), s = van(12, 25); return keuze('Een fietser rijdt ' + s * t + ' km in ' + t + ' uur. Hoeveel km per uur is dat gemiddeld?', s, [s * t, s * t - t]); },
  () => { const v = van(1, 3) * 40, [naam, f] = kies(DUUR); return keuze('Een trein rijdt ' + v + ' km per uur. Hoe ver komt hij in ' + naam + '?', v * f + ' km', DUUR.filter(x => x[1] !== f).slice(0, 2).map(x => v * x[1] + ' km')); },
  () => { const gb = van(1, 8), mb = kies([2, 4, 5, 10]), a = gb * 1000 / mb; return keuze('Hoeveel foto\'s van ' + mb + ' MB passen er op ' + gb + ' GB, als 1 GB gelijk is aan 1000 MB?', a, [a / 10, a * 10]); },
  () => { const e = r(2), n = [van(2, 9), van(20, 900), van(2000, 9000)], a = n[0] + ' ' + EENHEID[e + 2];
    // de grootste eenheid wint, ook al staat er een klein getal voor: 9000 kB is 9 MB
    return keuze('Wat is het meeste geheugen?', a, [n[1] + ' ' + EENHEID[e + 1], n[2] + ' ' + EENHEID[e]]); }
];

const NIEUWS = [
  () => { const basis = van(4, 9) * 10, a = basis + van(1, 3), b = a + van(2, 5), nul = r(2);
    return keuze('Staven van ' + a + ' en ' + b + ' staan in een grafiek die begint bij ' + (nul ? 0 : basis) + '. Hoe ziet het verschil eruit?', nul ? 'zo groot als het is' : 'groter dan het is', [nul ? 'groter dan het is' : 'zo groot als het is', 'kleiner dan het is']); },
  () => { const a = van(3, 9) * 10, soort = r(3), b = soort === 0 ? a * 2 : soort === 1 ? a + 10 : a * 2 + 20, uit = ['ja', 'nee, het is minder', 'nee, het is meer'];
    return keuze('Eerst kwamen er ' + a + ' bezoekers en later ' + b + '. De krant noemt dat precies het dubbele, klopt dat?', uit[soort], uit.filter((x, i) => i !== soort)); },
  () => { const [v, a, fout] = kies(VRAGERS); return keuze('Je wilt weten ' + v + '. Aan wie vraag je het?', a, fout); },
  () => { const n = kies([20, 50]), k = van(1, n / 10 * 2) + (n === 20 ? 10 : 25), p = k * 100 / n; return keuze(k + ' van de ' + n + ' kinderen komen fietsend naar school. Welke kop klopt?', p + ' procent fietst', [k + ' procent fietst', 100 - p + ' procent fietst']); }
];

module.exports = { GENTP: { rekenmodel: (g, nr) => beurt(MODEL, nr)(), snelheid: (g, nr) => beurt(SNELHEID, nr)(), grafieknieuws: (g, nr) => beurt(NIEUWS, nr)() } };
