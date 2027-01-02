'use strict';
/* HET WERKMANIFEST (CURE, meekijken): de feiten van een tak, om in een PR te
   zetten. De repository is openbaar, dus er is geen vrij tekstveld: alleen
   commits, paden, functienamen en toetsuitslagen, elk met een vaste vorm. Wat
   die vorm niet heeft, komt er niet in en wordt bij het lezen geweigerd.

   Een manifest in een PR is een OPGAVE van de maker. meekijk toont hem als
   opgave en zet erbij of hij bij de huidige kop hoort; hij telt nergens als
   bewijs en vervangt geen CI. */
const FORMAAT = 'rtg-werkmanifest-v1';
const BEGIN = '<!-- ' + FORMAAT, EIND = '-->';
const MAX = Object.freeze({ bestanden: 400, functies: 300, raakt: 300, toetsen: 50, tekens: 50000 });
const PAD = /^(?!\/)(?!.*(?:^|\/)\.\.?(?:\/|$))[\w./@+-]{1,200}$/, NAAM = /^[A-Za-z_$][\w$]{0,79}$/, SHA = /^[0-9a-f]{40}$/;
const UITSLAG = ['geslaagd', 'gezakt'];
const VELDEN = ['formaat', 'basis', 'kop', 'bestanden', 'functies', 'raakt', 'toetsen', 'weggelaten'];

/** Bestanden die een gewijzigd bestand direct gebruiken, volgens SYMBOLEN.json. */
function raaktAan(symbolen, paden) {
  const eigen = new Set(paden), uit = new Set();
  for (const b of symbolen.perBestand || []) if (eigen.has(b.bestand))
    for (const g of b.gebruiktDoor || []) if (!eigen.has(g)) uit.add(g);
  return [...uit].sort();
}

function maak({ basis, kop, bestanden, functies, raakt, toetsen = [] }) {
  const weggelaten = {};
  const lijst = (naam, rijen, goed) => {
    const schoon = rijen.filter(goed), uit = schoon.slice(0, MAX[naam]);
    weggelaten[naam] = rijen.length - uit.length;
    return uit;
  };
  const m = { formaat: FORMAAT, basis, kop,
    bestanden: lijst('bestanden', [...bestanden].sort(), (p) => PAD.test(p)),
    functies: lijst('functies', [...functies].sort(), (n) => NAAM.test(n)),
    raakt: lijst('raakt', [...raakt].sort(), (p) => PAD.test(p)),
    toetsen: toetsen.map((t) => ({ bestand: t.bestand, uitslag: t.uitslag })), weggelaten };
  const fout = keur(m);
  if (fout) throw new Error('Werkmanifest geweigerd: ' + fout);
  return m;
}

/** null als het klopt, anders de reden. Een onbekend veld is een reden. */
function keur(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return 'geen object';
  const vreemd = Object.keys(m).find((k) => !VELDEN.includes(k)), mist = VELDEN.find((k) => !(k in m));
  if (vreemd || mist) return vreemd ? 'onbekend veld' : 'ontbrekend veld ' + mist;
  if (m.formaat !== FORMAAT) return 'ander formaat';
  if (!SHA.test(m.basis) || !SHA.test(m.kop)) return 'basis of kop is geen volledige commit';
  for (const [veld, vorm] of [['bestanden', PAD], ['functies', NAAM], ['raakt', PAD]])
    if (!Array.isArray(m[veld]) || m[veld].length > MAX[veld] || !m[veld].every((x) => typeof x === 'string' && vorm.test(x))) return 'ongeldige lijst ' + veld;
  if (!Array.isArray(m.toetsen) || m.toetsen.length > MAX.toetsen || !m.toetsen.every((t) => t && Object.keys(t).sort().join() === 'bestand,uitslag' &&
    PAD.test(t.bestand) && t.bestand.startsWith('test/') && UITSLAG.includes(t.uitslag))) return 'ongeldige lijst toetsen';
  const w = m.weggelaten;
  if (!w || typeof w !== 'object' || Object.keys(w).sort().join() !== 'bestanden,functies,raakt' ||
    !Object.values(w).every((n) => Number.isSafeInteger(n) && n >= 0)) return 'ongeldige telling weggelaten';
  return null;
}

/** Het blok voor in de PR-tekst: onzichtbaar voor mensen, met een leesbare regel erboven. */
function alsBlok(m) {
  const n = (x, een, meer) => x + ' ' + (x === 1 ? een : meer), goed = m.toetsen.filter((t) => t.uitslag === 'geslaagd').length;
  return 'Werkmanifest op `' + m.kop.slice(0, 9) + '`: ' + n(m.bestanden.length, 'bestand', 'bestanden') + ', ' +
    n(m.functies.length, 'nieuwe functie', 'nieuwe functies') + ', ' + goed + ' van ' + n(m.toetsen.length, 'opgegeven toets', 'opgegeven toetsen') + ' geslaagd.\n\n' +
    BEGIN + '\n' + JSON.stringify(m) + '\n' + EIND;
}

/** Uit een PR-tekst van een ander: null als er geen is, anders manifest of reden. */
function lees(tekst) {
  const t = String(tekst || ''), a = t.indexOf(BEGIN + '\n');
  if (a < 0) return null;
  const van = a + BEGIN.length + 1, b = t.indexOf('\n' + EIND, van);
  if (b < 0 || b - van > MAX.tekens) return { geldig: false, reden: 'blok is niet afgesloten of te groot' };
  if (t.indexOf(BEGIN + '\n', b) >= 0) return { geldig: false, reden: 'meer dan een manifest' };
  let m; try { m = JSON.parse(t.slice(van, b)); } catch (_) { return { geldig: false, reden: 'geen leesbare JSON' }; }
  const reden = keur(m);
  return reden ? { geldig: false, reden } : { geldig: true, manifest: m };
}

/** Hoe zwaar telt de opgave? Alleen een geldige op de huidige kop levert raakvlakken. */
function stand(gelezen, kop) {
  if (!gelezen) return null;
  if (!gelezen.geldig) return { stand: 'ongeldig', reden: gelezen.reden, raakt: [], toetsen: [] };
  const vers = gelezen.manifest.kop === kop;
  return { stand: vers ? 'vers' : 'verouderd', raakt: vers ? gelezen.manifest.raakt : [], toetsen: vers ? gelezen.manifest.toetsen : [] };
}

module.exports = { FORMAAT, maak, keur, alsBlok, lees, stand, raaktAan };
