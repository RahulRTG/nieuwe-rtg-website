/* RTG School, de generatoren voor wiskundig DENKEN: patronen, ruimte,
   stappenplannen, meetinstrumenten, modellen, snelheid en getallen in het nieuws
   (kerndoelen rekenen en wiskunde van 2026).

   Elke soort loopt zijn vormen langs met het volgnummer, in de volgorde van
   `vormen` bij het leerdoel (./leerstof-data/rekenen-denken*.js). De vaste rijtjes
   staan in ./leerstof-data/wiskunde-rijtjes.js.

   DE FOUTE KEUZES ZIJN ECHTE FOUTEN: de verkeerde volgorde, het eindpunt aflezen
   in plaats van de lengte, het aantal voor het percentage aanzien. Zo'n keuze
   zegt een leraar iets; een willekeurig getal niet. */
const { r, kies, schud, beurt } = require('./leerstof-gen/toeval');
const { LICHAMEN, METEN, MATEN, KIJK } = require('./leerstof-data/wiskunde-rijtjes');
const van = (laag, hoog) => laag + r(hoog - laag + 1);
const keuze = (v, a, fout) => ({ v, a: String(a), opties: schud([a].concat(fout).map(String)) });

const PATROON = [
  () => { const s = van(2, 20), d = van(2, 9), rij = [0, 1, 2, 3].map(i => s + i * d), a = s + 4 * d; return keuze('Welk getal komt hierna: ' + rij.join(', ') + '?', a, [a + 1, a + d]); },
  () => {
    const s = van(2, 9), d = van(2, 9), keer = r(2);
    const rij = [0, 1, 2, 3].map(i => keer ? s * 2 ** i : s + i * d);
    return keuze('Wat is de regel in deze rij: ' + rij.join(', ') + '?', keer ? 'steeds x 2' : 'steeds + ' + d, [keer ? 'steeds + ' + s : 'steeds x 2', 'steeds + ' + (keer ? s + 1 : d + 1)]);
  },
  () => { const [a, b, c] = schud(['vierkant', 'cirkel', 'driehoek']), groep = kies([[a, b, c], [a, b, b, c]]), plek = van(9, 20);
    return keuze('Een rij gaat steeds zo verder: ' + groep.concat(groep).join(', ') + '. Welk figuur staat op plek ' + plek + '?', groep[(plek - 1) % groep.length], [a, b, c].filter(x => x !== groep[(plek - 1) % groep.length])); },
  () => { const start = van(2, 9), per = van(2, 6), f = (u) => start + per * u, n = van(5, 9);
    return keuze('Huren kost bij 1 uur ' + f(1) + ' euro, bij 2 uur ' + f(2) + ' euro en bij 3 uur ' + f(3) + ' euro. Hoeveel euro kost ' + n + ' uur?', f(n), [n * f(1), f(n - 1)]); }
];

const WIND = ['noorden', 'oosten', 'zuiden', 'westen'], PIJL = ['boven', 'rechts', 'beneden', 'links'];
const RUIMTE = [
  () => { const [naam, telling] = kies(LICHAMEN), deel = kies(Object.keys(telling)), a = telling[deel];
    return keuze('Hoeveel ' + deel + ' heeft een ' + naam + '?', a, schud([...new Set(Object.values(telling).concat(4, 10))].filter(x => x !== a)).slice(0, 2)); },
  () => { const h = Array.from({ length: 6 }, () => van(1, 3)); h[r(6)] = 3; const a = h.reduce((x, y) => x + y, 0);
    return keuze('Van boven gezien staan er torens van ' + h.slice(0, 3).join(', ') + ' en daarachter ' + h.slice(3).join(', ') + ' blokken hoog. Hoeveel blokken zijn het samen?', a, [h.length, a + 2]); },
  () => { const s = r(4), een = kies([1, 3]), twee = kies([1, 3]), kant = (x) => x === 1 ? 'rechtsaf' : 'linksaf', a = WIND[(s + een + twee) % 4];
    return keuze('Je loopt naar het ' + WIND[s] + ', gaat ' + kant(een) + ' en daarna weer ' + kant(twee) + '. Welke kant loop je nu op?', a, WIND.filter(x => x !== a)); },
  () => {
    const wat = r(3), p = r(4);
    if (wat === 0) { const d = kies([1, 2, 3]), a = PIJL[(p + d) % 4]; return keuze('Een pijl wijst naar ' + PIJL[p] + '. Waar wijst hij heen na ' + ['', 'een kwart slag rechtsom', 'een halve slag', 'een kwart slag linksom'][d] + '?', a, PIJL.filter(x => x !== a)); }
    if (wat === 1) { const a = p % 2 ? PIJL[(p + 2) % 4] : PIJL[p]; return keuze('Een pijl wijst naar ' + PIJL[p] + '. Waar wijst hij heen in een spiegel die er rechtop naast staat?', a, PIJL.filter(x => x !== a)); }
    const l = van(2, 6), b = l + van(1, 4), k = van(2, 5);
    return keuze('Een rechthoek van ' + l + ' bij ' + b + ' cm wordt ' + k + ' keer zo lang en zo breed. Hoe groot is hij dan?', l * k + ' bij ' + b * k + ' cm', [(l + k) + ' bij ' + (b + k) + ' cm', l * k + ' bij ' + b + ' cm'].filter(x => x !== l * k + ' bij ' + b * k + ' cm'));
  },
  () => { const [v, a] = kies(KIJK); return keuze(v, a, ['meer', 'minder', 'precies evenveel'].filter(x => x !== a)); }
];

const ALGORITME = [
  () => { const s = van(3, 9), p = van(2, 9); return keuze('Begin met ' + s + ' en doe: x 2, + ' + p + ', x 2. Wat krijg je?', (s * 2 + p) * 2, [s * 4 + p, s * 2 + p]); },
  () => { const s = van(1, 9), d = van(3, 9), n = van(3, 6), a = s + n * d, grens = a - van(1, d - 1); return keuze('Begin met ' + s + ' en tel er steeds ' + d + ' bij op tot je boven ' + grens + ' bent. Waar stop je?', a, [a - d, grens]); },
  () => {
    let rij, uit, klaar;
    do { rij = schud([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 4); uit = rij.slice(); klaar = rij.slice().sort((x, y) => x - y);
      for (let i = 0; i < 3; i++) if (uit[i] > uit[i + 1]) [uit[i], uit[i + 1]] = [uit[i + 1], uit[i]];
    } while (uit.join() === klaar.join() || uit.join() === rij.join());
    return keuze('Vergelijk van links naar rechts steeds twee buren en ruil ze als de linker groter is. Wat wordt ' + rij.join(', ') + ' na een ronde?', uit.join(', '), [klaar.join(', '), rij.join(', ')]);
  },
  () => { const s = van(4, 9), p = van(2, 3), a = s * 3 - p, fout = (s - p) * 3, goed = r(2);
    return keuze('Iemand begint met ' + s + ', doet x 3 en dan - ' + p + ', en krijgt ' + (goed ? a : fout) + '. Klopt dat?', goed ? 'ja' : 'nee, het is ' + a, [goed ? 'nee, het is ' + fout : 'ja', 'nee, het is ' + s * 3]); }
];

const INSTRUMENT = [
  () => { const [wat, a, fout] = kies(METEN); return keuze('Waarmee meet je het best ' + wat + '?', a, fout); },
  () => { const [wat, a, fout] = kies(MATEN); return keuze('Wat is een goede schatting voor ' + wat + '?', a, fout); },
  () => {
    if (r(2)) { const b = van(2, 6), l = van(7, 14); return keuze('Een potlood ligt langs een liniaal van ' + b + ' cm tot ' + (b + l) + ' cm. Hoe lang is het potlood?', l + ' cm', [b + l + ' cm', 2 * b + l + ' cm']); }
    const kom = van(10, 30) * 10, meel = van(31, 70) * 10;
    return keuze('Een lege kom weegt ' + kom + ' gram, en met meel erin ' + (kom + meel) + ' gram. Hoeveel weegt het meel?', meel + ' gram', [kom + meel + ' gram', 2 * kom + meel + ' gram']);
  },
  () => { const stap = kies([50, 100, 200]), a = stap * van(2, 5); return keuze('Een maatbeker heeft alleen streepjes per ' + stap + ' ml. Welke hoeveelheid kun je er precies mee afmeten?', a + ' ml', [a + 10 + ' ml', a - 25 + ' ml']); }
];

module.exports = { keuze, van, GENWD: { patroon: (g, nr) => beurt(PATROON, nr)(), ruimte: (g, nr) => beurt(RUIMTE, nr)(),
  algoritme: (g, nr) => beurt(ALGORITME, nr)(), instrument: (g, nr) => beurt(INSTRUMENT, nr)() } };
