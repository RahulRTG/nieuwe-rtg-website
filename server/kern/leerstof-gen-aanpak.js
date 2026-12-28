/* RTG School, de generatoren voor de AANPAK bij rekenen: de woorden en tekens,
   het schriftelijk rekenen en de rekenmachine (kerndoel 23, 30 en 31).

   Bij de andere rekensoorten telt de uitkomst. Hier gaat het om wat eraan
   voorafgaat, en dat moet de vraag dus ook raken: wat bedoelt dit woord, welk
   cijfer schrijf je op, kan deze uitkomst kloppen. Een kale som erbij zou het
   leerdoel op papier halen zonder het te meten.

   WAT DIT NIET MEET. Hoe iemand het op papier heeft opgeschreven, ziet een
   computer niet. Een goed antwoord op "schriftelijk" kan ook uit het hoofd of
   uit een rekenmachine komen; dat oordeel is aan de leraar. */
const { r, kies, schud } = require('./leerstof-gen/toeval');
const tussen = (laag, hoog) => laag + r(hoog - laag + 1);
/* Het volgnummer in de sessie (nr) loopt de vormen langs, zodat een sessie of
   toets ze allemaal bevat. Zonder nummer is het een gewone trekking. */
const beurt = (lijst, nr) => (Number.isInteger(nr) ? lijst[nr % lijst.length] : kies(lijst));

const TAAL = {
  // de foute keuzes zijn de uitkomsten van de drie andere woorden
  woord() {
    const b = tussen(3, 9), q = tussen(3, 9), a = b * q;
    const uit = { som: a + b, verschil: a - b, product: a * b, quotiënt: q };
    const w = kies(Object.keys(uit));
    return { v: 'Wat is ' + (w === 'som' ? 'de ' : 'het ') + w + ' van ' + a + ' en ' + b + '?',
      a: String(uit[w]), opties: schud(Object.values(uit).map(String)) };
  },
  teken() {
    const a = tussen(12, 98), b = r(4) === 0 ? a : tussen(12, 98);
    return { v: 'Welk teken hoort er tussen ' + a + ' en ' + b + '?', a: a < b ? '<' : a > b ? '>' : '=', opties: ['<', '=', '>'] };
  },
  breuk() {
    const n = tussen(4, 9), t = tussen(1, n - 2), teller = r(2) === 1;
    return { v: 'Welk getal is de ' + (teller ? 'teller' : 'noemer') + ' van ' + t + '/' + n + '?', a: String(teller ? t : n),
      opties: schud([t, n, t + n].map(String)) };
  },
  verhaal() {
    const b = tussen(3, 9), a = b * tussen(3, 9);
    const [zin, op] = kies([
      [a + ' knikkers eerlijk verdelen over ' + b + ' kinderen', ':'], [b + ' dozen vullen met in elke doos ' + a + ' pennen', 'x'],
      [a + ' stickers hebben en er ' + b + ' weggeven', '-'], [a + ' mensen in de bus en er stappen er nog ' + b + ' in', '+']]);
    return { v: 'Welke som hoort hierbij: ' + zin + '?', a: a + ' ' + op + ' ' + b, opties: schud(['+', '-', 'x', ':'].map(t => a + ' ' + t + ' ' + b)) };
  }
};

/* Schriftelijk rekenen: eerst de hele som, daarna een cijfer uit de procedure
   zelf. De getallen zijn zo gekozen dat onthouden of lenen echt nodig is. */
const cijfer = (n, plek) => Math.floor(n / plek) % 10;
const SCHRIFT = {
  '+'(stap) {
    const a = tussen(1, 8) * 100 + tussen(1, 9) * 10 + tussen(3, 9), b = tussen(1, 8) * 100 + tussen(1, 9) * 10 + tussen(10 - a % 10, 9);
    if (stap) return { v: 'Je rekent ' + a + ' + ' + b + ' onder elkaar uit. Welk cijfer komt er bij de tientallen onder de streep?', a: String(cijfer(a + b, 10)) };
    return { v: 'Reken onder elkaar uit: ' + a + ' + ' + b + ' =', a: String(a + b), feit: { soort: 'som', op: '+', a, b } };
  },
  '-'(stap) {
    const a = tussen(4, 9) * 100 + tussen(0, 8) * 10 + tussen(0, 7), b = tussen(1, 3) * 100 + tussen(1, 9) * 10 + tussen(a % 10 + 1, 9);
    if (stap) return { v: 'Je rekent ' + a + ' - ' + b + ' onder elkaar uit. Welk cijfer komt er bij de tientallen onder de streep?', a: String(cijfer(a - b, 10)) };
    return { v: 'Reken onder elkaar uit: ' + a + ' - ' + b + ' =', a: String(a - b), feit: { soort: 'som', op: '-', a, b } };
  },
  x(stap) {
    const a = tussen(2, 9) * 10 + tussen(2, 9), t = tussen(2, 9), e = tussen(3, 9), b = t * 10 + e;
    if (stap) return { v: 'Je rekent ' + a + ' x ' + b + ' onder elkaar uit, met in de eerste rij ' + e + ' x ' + a + '. Welk getal hoort in de tweede rij, met de nul erbij?', a: String(t * 10 * a) };
    return { v: 'Reken onder elkaar uit: ' + a + ' x ' + b + ' =', a: String(a * b), feit: { soort: 'som', op: 'x', a, b } };
  },
  ':'(stap) {
    const deler = kies([3, 4, 6, 7, 8, 9, 12, 15]), uit = tussen(2, 8) * 10 + tussen(1, 9), deeltal = deler * uit;
    if (stap) return { v: 'Je rekent ' + deeltal + ' : ' + deler + ' uit met een staartdeling. Welk cijfer van het antwoord vind je het eerst?', a: String(cijfer(uit, 10)) };
    return { v: 'Reken uit met een staartdeling: ' + deeltal + ' : ' + deler + ' =', a: String(uit), feit: { soort: 'deel', deeltal, deler } };
  }
};
const BEWERKINGEN = Object.keys(SCHRIFT);

const MACHINE = {
  // een tikfout is bijna altijd een factor tien; schatten haalt hem eruit
  schatting() {
    const a = tussen(3, 9) * 10 + kies([-1, 1]), b = tussen(3, 9) * 10 + kies([-2, 2]), uit = a * b;
    return { v: 'Schat eerst: welke uitkomst op de rekenmachine kan kloppen bij ' + a + ' x ' + b + '?',
      a: String(uit), opties: schud([String(uit), String(uit * 10), String(uit / 10), String(a + b)]) };
  },
  // de rekenmachine geeft een getal, de situatie bepaalt wat je ermee doet
  afmaken() {
    const per = kies([4, 8]), heel = tussen(4, 12), rest = tussen(1, per - 1), alles = per * heel + rest, omhoog = r(2) === 1;
    return { v: (omhoog ? 'Hoeveel busjes voor ' + per + ' kinderen zijn er nodig bij ' + alles + ' kinderen'
      : 'Hoeveel volle dozen van ' + per + ' krijg je uit ' + alles + ' eieren') + ', als de rekenmachine ' + alles / per + ' toont?',
    a: String(omhoog ? heel + 1 : heel), opties: schud([String(heel), String(heel + 1), String(alles / per)]) };
  },
  geld() {
    const euro = tussen(2, 48), tien = tussen(1, 9);
    return { v: 'Hoeveel geld is het als de rekenmachine ' + euro + '.' + tien + ' toont?', a: euro + ' euro en ' + tien * 10 + ' cent',
      opties: schud([euro + ' euro en ' + tien * 10 + ' cent', euro + ' euro en ' + tien + ' cent', '' + euro + tien + ' euro']) };
  },
  // terugrekenen met de omgekeerde bewerking
  controle() {
    const a = tussen(12, 49), b = tussen(12, 49) + 50, uit = a * b;
    return { v: 'De rekenmachine geeft ' + a + ' x ' + b + ' = ' + uit + '. Met welke som controleer je dat?', a: uit + ' : ' + b,
      opties: schud([uit + ' : ' + b, uit + ' x ' + b, uit + ' - ' + b, a + ' + ' + b]) };
  }
};

const GENA = {
  wiskundetaal: (g, nr) => TAAL[beurt(Object.keys(TAAL), nr)](),
  schriftelijk(g, nr) {
    const heeftNr = Number.isInteger(nr);
    return SCHRIFT[beurt(BEWERKINGEN, nr)](heeftNr ? Math.floor(nr / BEWERKINGEN.length) % 2 === 1 : r(2) === 1);
  },
  rekenmachine: (g, nr) => MACHINE[beurt(Object.keys(MACHINE), nr)]()
};

module.exports = { GENA, MEERKEUZE_AANPAK: ['rekenmachine', 'wiskundetaal'] };
