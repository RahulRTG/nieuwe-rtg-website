#!/usr/bin/env node
/* ============================================================================
   DE HANDELINGINDEX -- wat je in een app kunt DOEN, vindbaar vanaf elk scherm.

   WAAROM DIT ER IS. scripts/vindbaar.js meet of je een functie terugvindt met
   een woord dat er zelf op staat, en de eerste meting was 21%. De reden bleek
   niet te zijn dat de namen slecht zijn: de gemiste woorden waren bijna
   allemaal HANDELINGEN -- "fooi verdelen", "gang vrijgeven", "tegoed klaarzetten"
   -- en die stonden nergens in een index. De sprong kende alleen de handelingen
   van het scherm waar je toevallig al stond (shared/appmenu.js).

   Wat hier gegenereerd wordt is dus geen tweede lijst apps maar een laag
   eronder: per bestemming de etiketten van zijn eigen knoppen en tabs, gelezen
   uit het scherm zelf. Verandert een knop, dan verandert deze lijst mee zodra
   iemand hem opnieuw draait; en scripts/check.js zakt als hij achterloopt.

   WAT EEN RIJ BELOOFT, en wat niet. Een rij zegt: "deze handeling woont daar",
   en een tik brengt je naar dat scherm. Hij VOERT NIETS UIT. Dat is geen
   halfheid maar de grens uit GRAMMATICA.md en LIFE.md: klaarzetten mag, doen
   doet de mens -- en een handeling op afstand uitvoeren zonder het scherm te
   zien is precies wat je nooit wilt.

   ALLEEN ONDERSCHEIDENDE ETIKETTEN. "Open", "Sluiten" en "Zoeken" staan overal;
   die als handeling aanbieden maakt elke zoekopdracht een lijst van alles.

   Draai: node scripts/handelingindex.js            (schrijft public/shared/handelingindex.json)
          node scripts/handelingindex.js --controle (zakt als hij achterloopt)
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const { handelingenVan } = require('./lib/schermwoorden');
const contract = require('./lib/handelingcontract');

const WORTEL = path.join(__dirname, '..');
const INDEX = path.join(WORTEL, 'public', 'shared', 'sprongindex.json');
const DOEL = path.join(WORTEL, 'public', 'shared', 'handelingindex.json');
const controle = process.argv.includes('--controle');

const DREMPEL = 3;      // op hoeveel schermen een etiket hoogstens mag staan
/* ACHTTIEN WERD ZESENTWINTIG op 31 augustus 2026, en niet om een cijfer te
   redden. De lezer werd vervangen (scripts/lib/ontleed.js) en haalt sindsdien
   schonere en meer etiketten uit een scherm -- een knop met een icoon erin
   leverde eerst rommel en nu zijn tekst. Daarmee groeide ook de woordenschat
   waar scripts/vindbaar.js tegen meet, en dan hoort er meer geindexeerd te
   worden, niet minder. Gemeten: 18 gaf 59,9%, 26 geeft 62,8%, 34 geeft 63,9% --
   de winst vlakt af, dus 26. */
const PER_SCHERM = 26;  // hoeveel handelingen we per app tonen

/* DE VASTE NAAM. "pay.gZet" is het eigen id van de knop: die naam blijft als de tekst
   verandert of wordt vertaald. Heeft de knop geen id, dan staat er een dubbele punt en
   het etiket ("pay:vraag-het"). Verdwijnt een naam, dan weigert dit script te schrijven
   tot iemand zegt waar hij heen is (scripts/lib/handelingcontract.js). */
const vlag = (naam) => process.argv.filter((a) => a.startsWith('--' + naam + '=')).map((a) => a.slice(naam.length + 3));
const KEUZE = { vervallen: vlag('vervallen'), hernoemd: Object.fromEntries(vlag('hernoemd').map((a) => a.split('='))) };
const vorige = () => (fs.existsSync(DOEL) ? JSON.parse(fs.readFileSync(DOEL, 'utf8')) : { items: [] });

function bouw() {
  const index = JSON.parse(fs.readFileSync(INDEX, 'utf8'));
  /* ALLE schermen van het huis, niet alleen de bestemmingen van de sprong: de catalogus
     van de widgets (scripts/world-widgets.js) komt uit het wereldregister. Tot 29 december
     2026 las deze index 78 van de 298 schermen, en ontbraken Agenda en Notities. */
  const lees = (f) => JSON.parse(fs.readFileSync(path.join(WORTEL, f), 'utf8'));
  const { perScherm } = lees('SCHERMROUTES.json');
  const doelen = index.items.filter((i) => i.url && !i.huis), al = new Set(index.items.filter((i) => i.url).map((i) => i.url.split(/[?#]/)[0]));
  const WERELD = { living: 'LivingOS', travel: 'TravelOS', work: 'WorkOS', foundation: 'FoundationOS' };
  for (const a of lees('public/shared/interface/world-widget-catalog.json').apps) {
    const kaal = a.url.split(/[?#]/)[0];
    if (!al.has(kaal)) { al.add(kaal); doelen.push({ naam: a.name, wereld: WERELD[a.world], url: kaal }); }
  }
  const ruw = new Map();
  const telling = new Map();
  for (const item of doelen) {
    const et = handelingenVan(WORTEL, item.url);
    ruw.set(item, et);
    for (const e of et) telling.set(e.label.toLowerCase(), (telling.get(e.label.toLowerCase()) || 0) + 1);
  }
  const items = [], oud = vorige(), bekend = new Set(oud.items.map((x) => x.id));
  for (const item of doelen) {
    /* Wat er al een naam had, houdt die: een knop raakt niet zoek omdat een ander scherm
       hetzelfde woord gaat gebruiken of het scherm er knoppen bij krijgt. */
    const oudje = (e) => bekend.has(contract.identiteit(item.url, e));
    /* Een knop uit een los script (`los`) blijft staan als hij al een naam had: zijn code verhuisde,
       de knop niet. Nieuwe namen komen alleen uit de pagina zelf.
       `vast`: het scherm noemt deze handeling zelf in zijn lijst; die telt niet mee voor de grens. */
    const kan = ruw.get(item).filter((e) => !e.los || oudje(e));
    const eigen = kan.filter((e) => oudje(e) || e.vast).concat(kan.filter((e) => !oudje(e) && !e.vast && telling.get(e.label.toLowerCase()) <= DREMPEL)
      .slice(0, Math.max(0, PER_SCHERM - kan.filter(oudje).length)));
    const voor = contract.voorWie(item.url, perScherm);
    for (const e of eigen) items.push({ id: contract.identiteit(item.url, e), label: e.label, app: item.naam, wereld: item.wereld, url: item.url, ...(voor ? { voor } : {}), ...(e.later ? { later: 1 } : {}) });
  }
  items.sort((a, b) => a.app.localeCompare(b.app) || a.label.localeCompare(b.label));
  const { aliassen, vervallen, fouten } = contract.verzoen(items, oud, KEUZE);
  const uit = { versie: contract.VERSIE, uitleg: 'Gegenereerd door scripts/handelingindex.js uit de knoppen en tabs van de schermen zelf. Een rij zegt waar een handeling woont en brengt je erheen; hij voert niets uit. Bewerk dit bestand niet met de hand.', items, aliassen, vervallen };
  const eigenaren = new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(WORTEL, 'SCHERMEIGENAAR.json'), 'utf8')).schermen).map((x) => 'public/' + x));
  fouten.push(...contract.keur(uit, WORTEL, eigenaren));
  if (fouten.length) { console.error('De handelingindex breekt zijn contract:\n- ' + fouten.join('\n- ')); process.exit(1); }
  return uit;
}

/* Een rij per regel: leesbaar in een diff, en een derde kleiner over de lijn. */
const uit = bouw(), { items: rijen, ...rest } = uit;
const nieuw = JSON.stringify(rest).slice(0, -1) + ',"items":[\n' + rijen.map((x) => JSON.stringify(x)).join(',\n') + '\n]}\n';
if (controle) {
  const oud = fs.existsSync(DOEL) ? fs.readFileSync(DOEL, 'utf8') : '';
  if (oud !== nieuw) { console.error('public/shared/handelingindex.json loopt achter op de schermen. Draai: npm run handelingindex'); process.exit(1); }
  console.log('handelingindex: gelijk aan de schermen.');
} else {
  fs.writeFileSync(DOEL, nieuw);
  console.log('public/shared/handelingindex.json geschreven (' + JSON.parse(nieuw).items.length + ' handelingen).');
}
if (process.argv.includes('--rapport')) {
  const s = contract.schuld(JSON.parse(nieuw));
  console.log(s.zonderVasteNaam + ' van ' + s.totaal + ' handelingen hangen nog aan hun tekst; ' + s.overlap.length + ' mogelijke overlappingen:');
  s.overlap.forEach((o) => console.log('- ' + o.handeling + ': ' + o.schermen.join(', ')));
  const k = require('./lib/schermkopie'), paren = k.kopieparen(k.schermen());
  console.log(paren.length + ' schermparen met gekopieerde eigen code:');
  paren.forEach((p) => console.log('- ' + p.paar + ': ' + p.tekens + ' tekens'));
}
