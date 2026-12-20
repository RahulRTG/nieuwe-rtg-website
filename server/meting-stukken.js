/* De meting, deel "stukken": de regels van de scrape, een keer gebouwd.

   Apart van ./meting-tekst.js omdat het een andere zaak is: daar wordt het
   PLAN van een scrape gemaakt (de momentopname, in een adem), hier staat het
   geheugen van de tekst die bij een reeks hoort en wordt een stuk afgemaakt.
   De staat van deze module is alleen dat geheugen; de tellers zelf wonen in
   ./meting.js. */
'use strict';

const ontsnap = (s) => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ');

/* DE REGELS WORDEN EEN KEER GEBOUWD, NIET PER SCRAPE.

   Een label hangt alleen af van zijn sleutel ("METHODE patroon [klasse]") en
   die sleutel verandert nooit van inhoud; alleen de getallen erachter lopen op.
   Toch werd hier per scrape voor elke reeks het patroon opnieuw geknipt, drie
   keer door een regex gehaald en negentien regels opnieuw samengesteld: met
   ruim vierduizend routes maal zestien emmers is dat tegen de honderdduizend
   tussenstrings per aanroep, en gemeten 40 ms per scrape op de lus. In De
   Beproeving van 18 oktober 2026 was deze functie de grootste enkele bron van
   allocaties in de server (333 MB per 40 s storm, 14% van alles) en 2,2 s CPU --
   en elke megabyte is een scavenge-pauze die de storm als event-loop-vertraging
   terugziet.

   Per reeks blijft daarom haar laatst gebouwde TEKSTBLOK staan, samen met het
   tellerobject en de stand waarbij hij is gebouwd. Een route die sinds de vorige
   scrape niet is geraakt (onder een storm is dat ruim negen van de tien) krijgt
   haar blok ongewijzigd terug; een geraakte route wordt herbouwd zodra `aantal`
   (of bij de tellers `n`) verschilt. Het tellerobject gaat mee in de vergelijking
   omdat wis() nieuwe objecten maakt: een nieuwe reeks met toevallig hetzelfde
   aantal mag nooit het blok van haar voorganger tonen. De kaarten groeien mee met
   het aantal reeksen, en dat aantal is al begrensd door de regel dat er op het
   routePATROON wordt geteld (zie meting.js). De uitvoer is byte voor byte
   dezelfde als voorheen; test/meting.test.js leest hem na een mutatie opnieuw.

   EEN STUK DRAAGT ZIJN EIGEN GETALLEN (17 december 2026). De scrape wordt
   boven een zekere omvang in plakken uitgeschreven (./meting-lijf.js), en
   tussen twee plakken telt de server gewoon door. Een stuk dat nog gebouwd
   moet worden draagt daarom een KOPIE van zijn getallen van het moment waarop
   het plan is gemaakt, en wordt daar later uit opgebouwd -- nooit uit de
   levende teller. Zo is het antwoord hetzelfde als wanneer alles in een adem
   was gebouwd, ook als er tussendoor is geteld of gewist. Het stuk van een
   duurreeks is geldig zolang sleutel, tellerobject en aantal gelijk zijn:
   telVerzoek is de enige die een reeks wijzigt en hoogt daarbij altijd het
   aantal op.

   HET LAATSTE STUK STAAT PER PLAATS, NIET PER SLEUTEL. De reeksen komen in
   vaste volgorde uit de kaart (nieuwe achteraan), dus de plaats is al het
   adres. Met een opzoeking per sleutel raakte het plan per reeks vijf koude
   plekken in het geheugen aan; naast elkaar in vier rijen is alleen het aantal
   in de teller zelf nog koud. Het plan is het enige deel van een scrape dat in
   een adem moet (het is de momentopname): op 5644 reeksen gemeten mediaan
   1,4 ms, tegen 1,9 ms met de opzoeking. */
const blokVerzoek = new Map();   // "METHODE patroon klasse" -> { kop, n, regel }
const kopDuur = new Map();       // "METHODE patroon" -> { emmer, inf, som, aantal }
const rijK = [], rijD = [], rijN = [], rijStuk = [];   // per plaats in staat.duur
let emmerSuffix = null, emmerBron = null;
function verzoekRegel(k, n) {
  let b = blokVerzoek.get(k);
  if (b === undefined) {
    const methode = k.slice(0, k.indexOf(' ')), patroon = k.slice(k.indexOf(' ') + 1, k.lastIndexOf(' ')), klasse = k.slice(k.lastIndexOf(' ') + 1);
    b = { kop: 'rtg_verzoeken_totaal{methode="' + ontsnap(methode) + '",route="' + ontsnap(patroon) + '",status="' + klasse + '"} ', n: -1, regel: '' };
    blokVerzoek.set(k, b);
  }
  if (b.n !== n) { b.n = n; b.regel = b.kop + n; }
  return b.regel;
}
function duurKop(k) {
  let b = kopDuur.get(k);
  if (b === undefined) {
    const methode = k.slice(0, k.indexOf(' ')), patroon = k.slice(k.indexOf(' ') + 1);
    const label = '{methode="' + ontsnap(methode) + '",route="' + ontsnap(patroon) + '"';
    b = { emmer: 'rtg_duur_seconden_bucket' + label, inf: 'rtg_duur_seconden_bucket' + label + ',le="+Inf"} ',
      som: 'rtg_duur_seconden_sum' + label + '} ', aantal: 'rtg_duur_seconden_count' + label + '} ' };
    kopDuur.set(k, b);
  }
  return b;
}
function duurStukken(staat, EMMERS, stukken) {
  if (emmerBron !== EMMERS) { emmerBron = EMMERS; emmerSuffix = EMMERS.map(e => ',le="' + e + '"} '); rijD.length = 0; }
  let i = 0;
  for (const [k, d] of staat.duur) {
    const n = d.aantal;
    if (rijN[i] !== n || rijD[i] !== d || rijK[i] !== k) {
      rijK[i] = k; rijD[i] = d; rijN[i] = n;
      rijStuk[i] = { blok: null, bytes: 0, k, achter: emmerSuffix, aantal: n, som: d.som, getallen: d.emmers.slice() };
    }
    stukken.push(rijStuk[i++]);
  }
}
/* Een stuk afmaken: zijn regels, uit de eigen kopie, en hun lengte in bytes
   (die heeft ./meting-lijf.js nodig en hoeft dan niet per scrape opnieuw
   geteld). Een keer; het blok blijft aan het stuk hangen en de kopie mag weg.
   Een stuk is een duurreeks (`k`) of een groep tellerregels (`sleutels`). */
function maakAf(s) {
  if (s.blok !== null) return s;
  const r = [], g = s.getallen;
  if (s.sleutels) for (let i = 0; i < g.length; i++) r.push(verzoekRegel(s.sleutels[i], g[i]));
  else {
    const b = duurKop(s.k), a = s.achter;
    for (let i = 0; i < g.length; i++) r.push(b.emmer + a[i] + g[i]);
    r.push(b.inf + s.aantal);
    r.push(b.som + s.som.toFixed(6));
    r.push(b.aantal + s.aantal);
  }
  s.blok = r.join('\n'); s.bytes = Buffer.byteLength(s.blok); s.getallen = null;
  return s;
}
const vast = (tekst) => ({ blok: tekst, bytes: Buffer.byteLength(tekst) });

module.exports = { ontsnap, duurStukken, maakAf, vast };
