#!/usr/bin/env node
'use strict';
/* CRYPTOGRAFIE.json: waar gebruikt dit huis cryptografie die moet worden
   vervangen, waarvoor, en wat moet ermee gebeuren?

   WAAROM DIT ER IS. WEERBAARHEID.md par. 6: zonder inventaris is een overstap
   naar post-kwantum niet te besturen. Een telling van woorden is geen inventaris:
   "RSA 21 keer" zegt niet of dat een back-up is die nu al wordt meegenomen, of
   een DKIM-kop die RTG niet kan veranderen. En een lijst die iemand een keer
   opschrijft klopt na een maand niet meer.

   TWEE HELFTEN, EN ZE STAAN MET OPZET IN TWEE BESTANDEN
     scripts/lib/crypto-inventaris.js      ziet welk algoritme in welk bestand staat
     scripts/lib/cryptografie-indeling.js  zegt waarvoor het is; met de hand bijgehouden
   Dit script legt ze op elkaar. Het register wordt elke keer overschreven, de
   indeling nooit: een nieuwe telling kan dus geen oordeel wegvegen.

   DE POORT (regel 79 van scripts/check.js, en --controle hier) ZAKT ALS
     - een bestand kwantumkwetsbare of verouderde cryptografie gebruikt en geen
       regel in de indeling dat algoritme in dat bestand dekt;
     - een regel iets dekt dat er niet meer is. Dan zou het later ongezien terug
       kunnen komen;
     - iets hybride heet zonder dat de post-kwantumhelft in de bestanden staat, of
       uitgefaseerd terwijl het er nog is;
     - een regel een map vol bronnen dekt, of zijn doel, dreiging of fase mist;
     - de scan niet compleet is. Een bestand dat niet te lezen was, is geen nul;
     - CRYPTOGRAFIE.json achterloopt.

   WAT HET NIET ZEGT. Een treffer is een plek in de bron en geen bewijs dat die
   code draait. Dat van een hybride schema beide helften ook verplicht zijn,
   bewijst de proef die bij `bewijs` staat en niet deze lijst. En dat er niets
   ontbreekt is niet bewezen: `cryptografischeDekkingBewezen` blijft onwaar en
   `nietGemeten` noemt wat er buiten valt.

   Gebruik:
     npm run cryptografie             schrijf CRYPTOGRAFIE.json opnieuw
     npm run cryptografie:controle    de poort; schrijft niets, eindigt met 1 bij een fout
     npm run cryptografie:rapport     alle totalen per klasse, met wat niet op te lossen is
     node scripts/cryptografie.js --cyclonedx[=bestand]
                                      dezelfde vondsten als los CycloneDX 1.6-document;
                                      de ondertekende SBOM (1.5) blijft wat hij is */
const fs = require('node:fs');
const path = require('node:path');
const { inventariseer } = require('./lib/crypto-inventaris');
const { KLASSEN, TE_VERANTWOORDEN, klasseVan, primitiefVan } = require('./lib/cryptolabels');
const { INDELING, DREIGINGEN, FASEN, ONBEKEND } = require('./lib/cryptografie-indeling');

const ROOT = path.join(__dirname, '..');
const NAAM = 'CRYPTOGRAFIE.json', DOEL = path.join(ROOT, NAAM);
const INDELINGBESTAND = 'scripts/lib/cryptografie-indeling.js';
/* Meer bronbestanden dan dit onder een pad is een map en geen gebruik. */
const MAX_PER_PAD = 12;
const VERVANGERS = ['post-kwantum', 'hybride'];

/* Op codepunt: localeCompare hangt aan de taalgegevens van de machine, en dan
   geeft hetzelfde huis op twee machines twee registers. */
const opNaam = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const gesorteerd = paren => Object.fromEntries([...paren].sort(([a], [b]) => opNaam(a, b)));
/* Een pad dekt het bestand, wat ervan is afgesplitst en een map met die naam. */
const onderPad = (bestand, pad) => bestand === pad || (bestand.startsWith(pad) && '-./'.includes(bestand[pad.length]));

/* Drie soorten vondst: een algoritme met een klasse, een eindpunt (daar spreekt
   een protocol zelf de sleutel af) en ONBEKEND. Alleen een algoritme uit een
   andere klasse dan TE_VERANTWOORDEN heeft geen regel nodig. */
const teVerantwoorden = wat => !klasseVan(wat) || TE_VERANTWOORDEN.includes(klasseVan(wat));
const isVervanger = wat => VERVANGERS.includes(klasseVan(wat));

/* bestand -> wat -> de regelnummers. createHash('sha1') is voor de lezer twee
   treffers, de naam en de aanroep; hier telt het als een regel. */
function plekken(inventaris) {
  const uit = new Map();
  for (const b of inventaris.bronnen) {
    const hier = new Map();
    const zet = (wat, lijn) => { if (!hier.has(wat)) hier.set(wat, new Set()); hier.get(wat).add(lijn); };
    for (const t of b.treffers) {
      if (t.soort === 'dubbelzinnig') continue;
      if (t.soort === 'eindpunt') {
        // Proefgereedschap belt met fetch naar een adres dat het meekrijgt,
        // meestal de proefserver op dezelfde machine. Dat telt het rapport.
        if (!(t.doel === 'niet_opgelost' && b.categorie === 'gereedschap')) zet(t.protocol, t.lijn);
        continue;
      }
      for (const label of [t.algoritme, ...(t.opgelost || [])].filter(Boolean)) zet(label, t.lijn);
      if (t.sleutel === 'asymmetrisch' && !t.opgelost) zet(ONBEKEND, t.lijn);
    }
    if (hier.size) uit.set(b.bestand, hier);
  }
  return new Map([...uit].sort(([a], [b]) => opNaam(a, b)));
}
/* Het aantal regels per vondst, en in hoeveel bestanden, voor wat `wil` kiest. */
function optellen(gevonden, wil) {
  const regels = new Map();
  let bestanden = 0;
  for (const hier of gevonden.values()) {
    const mee = [...hier].filter(([wat]) => wil(wat));
    if (mee.length) bestanden++;
    for (const [wat, r] of mee) regels.set(wat, (regels.get(wat) || 0) + r.size);
  }
  return { bestanden, regels: gesorteerd(regels) };
}

/* Wat iemand kan doen die hier een nieuw gebruik neerzette. */
const raad = wat => wat === ONBEKEND ? 'Noem het algoritme in de aanroep, of in de aanroep die de sleutel maakt'
  : klasseVan(wat) ? 'Neem een algoritme dat niet vervangen hoeft te worden' : 'Gebruik een verbinding die er al is';

/* Is de indeling zelf in orde? Los van wat er gevonden is: een regel zonder
   dreiging of met een hele map als pad is geen oordeel. */
function keurIndeling(indeling, inventaris, bestaat) {
  const fouten = [], gezien = new Set();
  const tekst = v => typeof v === 'string' && v.trim().length > 0;
  const lijst = v => Array.isArray(v) && v.length > 0;
  for (const e of indeling) {
    const fout = wat => fouten.push(INDELINGBESTAND + ' `' + e.id + '`: ' + wat);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(e.id || '') || gezien.has(e.id)) fout('de id ontbreekt, is ongeldig of bestaat al');
    gezien.add(e.id);
    if (!tekst(e.doel) || !tekst(e.actie)) fout('doel en actie zijn verplicht');
    if (!lijst(e.dreiging) || !e.dreiging.every(d => Object.hasOwn(DREIGINGEN, d))) fout('dreiging is een lijst uit ' + Object.keys(DREIGINGEN).join(', '));
    else if (e.dreiging.includes('GEEN') && e.dreiging.length > 1) fout('GEEN gaat niet samen met een andere dreiging');
    if (!Object.hasOwn(FASEN, e.fase || '')) fout('fase is een van ' + Object.keys(FASEN).join(', '));
    const gebonden = lijst(e.dreiging) && e.dreiging.includes('GEBONDEN');
    if (gebonden !== tekst(e.gebondenAan)) fout('GEBONDEN en `gebondenAan` horen bij elkaar: noem het protocol dat het vastlegt');
    if (e.fase === 'gebonden' && !gebonden) fout('fase gebonden vraagt dreiging GEBONDEN');
    if (e.fase === 'hybride') {
      if (!lijst(e.naast) || !e.naast.every(l => VERVANGERS.includes(klasseVan(l)))) fout('hybride vraagt in `naast` welke post-kwantumhelft erbij staat');
      if (!tekst(e.bewijs) || !bestaat(e.bewijs)) fout('hybride vraagt in `bewijs` een bestaande proef dat beide helften verplicht zijn');
    } else if (e.naast) fout('`naast` hoort alleen bij fase hybride');
    if (!lijst(e.dekt)) fout('`dekt` noemt precies wat er gedekt is');
    else if (e.fase === 'uitgefaseerd' && !e.dekt.every(l => TE_VERANTWOORDEN.includes(klasseVan(l))))
      fout('een uitgefaseerd gebruik noemt namen uit cryptolabels.js; een onbekende naam wordt nooit gevonden');
    if (!lijst(e.paden)) fout('`paden` ontbreekt');
    else for (const p of e.paden) {
      const raakt = inventaris.bronnen.filter(b => onderPad(b.bestand, p)).length;
      if (raakt > MAX_PER_PAD) fout('het pad `' + p + '` raakt ' + raakt + ' bronbestanden; dat is een map en geen gebruik');
      // Bij de andere fasen vraagt beoordeel() al om een vondst onder elk pad.
      if (!raakt && e.fase === 'uitgefaseerd') fout('het pad `' + p + '` raakt geen bronbestand (meer); dan bewaakt deze regel niets');
    }
  }
  return fouten;
}

/* Legt vondsten en indeling op elkaar. Zuiver: leest geen bestand en schrijft
   niets, zodat de toets er ook een kleine wereld in kan leggen. `bestaat` zegt of
   een pad in de repository er is. */
function beoordeel(inventaris, indeling, bestaat) {
  const fouten = inventaris.problemen.map(p => 'de scan is niet compleet: ' + (p.bestand || 'geen bron') + ' (' + p.reden + ')');
  const kapot = keurIndeling(indeling, inventaris, bestaat);
  fouten.push(...kapot);
  // `bruikbaar`: is er een register van te maken? Een half gelezen bron of een
  // indeling met een fout erin zou het goede register overschrijven.
  if (kapot.length) return { fouten, bruikbaar: false, gebruik: [], zonderIndeling: [], opvallend: [] };

  const gevonden = plekken(inventaris), gedekt = new Set(), gebruik = [];
  for (const e of indeling) {
    const fout = wat => fouten.push(INDELINGBESTAND + ' `' + e.id + '`: ' + wat);
    const bestanden = new Map(), items = new Set(), paden = new Set(), vervangers = new Map();
    for (const [bestand, alles] of gevonden) {
      const pad = e.paden.filter(p => onderPad(bestand, p));
      const hier = pad.length ? [...alles].filter(([wat]) => teVerantwoorden(wat) && e.dekt.includes(wat)) : [];
      if (!hier.length) continue;
      for (const p of pad) paden.add(p);
      for (const [wat, regels] of hier) {
        items.add(wat);
        gedekt.add(bestand + '\n' + wat);
        if (e.fase === 'uitgefaseerd') fout(wat + ' is uitgefaseerd en staat weer in ' + bestand + ':' + [...regels].join(','));
      }
      bestanden.set(bestand, gesorteerd(hier.map(([wat, regels]) => [wat, regels.size])));
      const naast = [...alles].filter(([wat]) => isVervanger(wat));
      if (naast.length) vervangers.set(bestand, gesorteerd(naast.map(([l, regels]) => [l, regels.size])));
    }
    if (e.fase !== 'uitgefaseerd') {
      for (const wat of e.dekt) if (!items.has(wat)) fout('`' + wat + '` komt in deze bestanden niet (meer) voor. Haal het uit `dekt`; anders is een nieuw gebruik daar onzichtbaar');
      for (const p of e.paden) if (!paden.has(p)) fout('het pad `' + p + '` raakt geen bestand (meer) met dit gebruik');
    }
    if (e.fase === 'hybride') for (const l of e.naast)
      if (![...vervangers.values()].some(v => Object.hasOwn(v, l))) fout('heet hybride, maar ' + l + ' staat in geen van de bestanden');
    gebruik.push({ e, bestanden, vervangers });
  }

  const zonderIndeling = [];
  for (const [bestand, alles] of gevonden) for (const [wat, regels] of alles) {
    if (!teVerantwoorden(wat) || gedekt.has(bestand + '\n' + wat)) continue;
    const plek = [...regels].sort((a, b) => a - b);
    zonderIndeling.push({ bestand, wat, regels: plek });
    const buren = indeling.filter(e => e.paden.some(p => onderPad(bestand, p))).map(e => e.id);
    fouten.push(bestand + ':' + plek[0] + ' gebruikt ' + wat + ' en geen regel in ' + INDELINGBESTAND + ' dekt dat.' +
      '\n    ' + raad(wat) + ', of schrijf daar op waarvoor dit is, welke dreiging er geldt en wat ermee moet.' +
      (buren.length ? '\n    Op dit bestand staat al: ' + buren.join(', ') : ''));
  }

  /* Geen fout maar een vraag: staat de vervanger er al, klopt `gepland` dan nog?
     Bestanden die ook onder een hybride regel vallen tellen niet mee. */
  const hybride = new Set(gebruik.filter(g => g.e.fase === 'hybride').flatMap(g => [...g.bestanden.keys()]));
  const opvallend = gebruik.filter(g => g.e.fase === 'gepland').flatMap(g => [...g.vervangers]
    .filter(([bestand]) => !hybride.has(bestand)).map(([bestand, v]) => ({ id: g.e.id, bestand, gevonden: Object.keys(v) })));
  return { fouten, bruikbaar: inventaris.bronScanCompleet, gebruik, zonderIndeling, opvallend };
}

/* De tekst van het register. Alleen wat verantwoord moet worden en wat het
   vervangt telt mee, met het aantal regels per bestand en zonder regelnummers:
   anders zou elke createHash ergens in het huis dit bestand laten verouderen. */
function registertekst(inventaris, uitslag) {
  const gevonden = plekken(inventaris), perKlasse = {};
  for (const [klasse, betekenis] of Object.entries(KLASSEN)) {
    const n = optellen(gevonden, wat => klasseVan(wat) === klasse);
    perKlasse[klasse] = { betekenis, ...(TE_VERANTWOORDEN.includes(klasse) || VERVANGERS.includes(klasse) ? n : { namen: Object.keys(n.regels) }) };
  }
  const gebruik = [...uitslag.gebruik].sort((a, b) => opNaam(a.e.id, b.e.id)).map(({ e, bestanden, vervangers }) => ({
    id: e.id, doel: e.doel, dreiging: e.dreiging, fase: e.fase, ...(e.gebondenAan ? { gebondenAan: e.gebondenAan } : {}), actie: e.actie,
    ...(e.fase === 'uitgefaseerd' ? { magNietTerugkomen: [...e.dekt].sort(opNaam), in: [...e.paden].sort(opNaam) } : { bestanden: gesorteerd(bestanden) }),
    ...(e.fase === 'hybride' ? { naast: gesorteerd(vervangers), bewijs: e.bewijs } : {})
  }));
  return JSON.stringify({
    schemaVersion: 1, scope: 'rtg-cryptografie-gebruik',
    uitleg: 'Gemaakt met npm run cryptografie; niet met de hand wijzigen. Het oordeel (doel, dreiging, fase, actie) staat in ' +
      INDELINGBESTAND + '. Een getal is het aantal regels in de bron waarop de naam of de aanroep staat.',
    cryptografischeDekkingBewezen: false, bronScanCompleet: inventaris.bronScanCompleet,
    grens: 'Een vondst is een plek in de bron en geen bewijs dat die code draait. Een tweede gebruik van hetzelfde algoritme in een bestand dat ' +
      'het al had, geeft geen nieuwe regel maar een ander aantal. Een fetch in scripts/ met een adres dat niet in de bron staat, telt alleen in ' +
      'npm run cryptografie:rapport. Geen CycloneDX-CBOM en geen beveiligingsbewijs.',
    gelezen: [...inventaris.wortels, 'in de hoofdmap: index.html, Dockerfile, compose- en shellbestanden'],
    nietGemeten: inventaris.nietGemeten,
    klassen: perKlasse,
    eindpunten: { betekenis: 'hier spreekt een protocol zelf de sleutel af; welk algoritme dat wordt, staat meestal niet in de bron',
      ...optellen(gevonden, wat => !klasseVan(wat) && wat !== ONBEKEND) },
    nietOpgelost: { betekenis: 'een aanroep met een asymmetrische sleutel waarvan het type niet in de bron staat',
      ...optellen(gevonden, wat => wat === ONBEKEND) },
    dreigingen: DREIGINGEN,
    fasen: Object.fromEntries(Object.entries(FASEN).map(([fase, betekenis]) =>
      [fase, { betekenis, gebruik: gebruik.filter(g => g.fase === fase).map(g => g.id) }])),
    gebruik, zonderIndeling: uitslag.zonderIndeling, opvallend: uitslag.opvallend
  }, null, 2) + '\n';
}

/* Alles in een keer, voor de poort en voor het schrijven. */
function keur(root = ROOT) {
  const inventaris = inventariseer(root);
  const uitslag = beoordeel(inventaris, INDELING, p => fs.existsSync(path.join(root, p)));
  const fouten = [...uitslag.fouten], pad = path.join(root, NAAM);
  if (!uitslag.bruikbaar) return { fouten, inventaris, uitslag, tekst: null };
  const tekst = registertekst(inventaris, uitslag), opSchijf = fs.existsSync(pad) ? fs.readFileSync(pad, 'utf8') : null;
  if (opSchijf === null) fouten.push(NAAM + ' bestaat niet -- draai: npm run cryptografie');
  else if (opSchijf !== tekst) fouten.push(NAAM + ' loopt achter op de code -- draai: npm run cryptografie' + verschil(opSchijf, tekst));
  return { fouten, inventaris, uitslag, tekst };
}
function verschil(oud, nieuw) {
  const a = oud.split('\n'), b = nieuw.split('\n'), i = b.findIndex((r, n) => r !== a[n]);
  const toon = r => r === undefined ? '(niets)' : r.trim().slice(0, 110);
  return i < 0 ? '' : '\n    regel ' + (i + 1) + ': er staat `' + toon(a[i]) + '`, de bron geeft `' + toon(b[i]) + '`';
}

/* Dezelfde vondsten als CycloneDX 1.6-onderdelen van het type
   cryptographic-asset. Een los document: de SBOM die met een release wordt
   ondertekend, ligt vast op 1.5. Geen tijdstip en geen serienummer, zodat twee
   keer draaien hetzelfde geeft. `compositions` zegt met het woord uit de
   standaard zelf dat de lijst niet volledig is. */
function cyclonedx(inventaris) {
  const vind = new Map();
  const zet = (soort, naam, bestand, line) => {
    const k = soort + '/' + naam.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!vind.has(k)) vind.set(k, { soort, naam, plekken: new Map() });
    vind.get(k).plekken.set(bestand + ':' + line, { location: bestand, line });
  };
  for (const b of inventaris.bronnen) for (const t of b.treffers) {
    if (t.soort === 'dubbelzinnig') continue;
    if (t.soort === 'eindpunt') { zet('protocol', t.protocol, b.bestand, t.lijn); continue; }
    for (const l of new Set([t.algoritme, ...(t.opgelost || [])].filter(Boolean))) zet('algorithm', l, b.bestand, t.lijn);
  }
  const components = [...vind].sort(([a], [b]) => opNaam(a, b)).map(([ref, v]) => ({
    type: 'cryptographic-asset', 'bom-ref': 'crypto/' + ref, name: v.naam,
    properties: [{ name: 'rtg:klasse', value: v.soort === 'protocol' ? 'eindpunt' : klasseVan(v.naam) }],
    cryptoProperties: v.soort === 'protocol'
      ? { assetType: 'protocol', protocolProperties: { type: protocolSoort(v.naam) } }
      : { assetType: 'algorithm', algorithmProperties: { primitive: primitiefVan(v.naam), ...parameters(v.naam) } },
    evidence: { occurrences: [...v.plekken.values()].sort((a, b) => opNaam(a.location, b.location) || a.line - b.line) }
  }));
  return {
    bomFormat: 'CycloneDX', specVersion: '1.6', version: 1,
    metadata: { component: { type: 'application', 'bom-ref': 'rtg', name: 'rtg' }, properties: [
      { name: 'rtg:cryptografischeDekkingBewezen', value: 'false' }, { name: 'rtg:bronScanCompleet', value: String(inventaris.bronScanCompleet) },
      { name: 'rtg:grens', value: inventaris.grens }] },
    components, compositions: [{ aggregate: 'incomplete', assemblies: ['rtg'] }]
  };
}
/* De woorden van de standaard. `git` neemt TLS of SSH, en de bron zegt niet welke. */
const protocolSoort = naam => naam === 'SSH' ? 'ssh' : naam.startsWith('TLS of SSH') ? 'unknown' : naam.startsWith('TLS') ? 'tls' : 'other';
/* De parameterset en de sterkteklasse volgen bij FIPS 203, 204 en 205 uit de
   naam; ML-DSA-44 is de enige die op klasse 2 begint. Klassiek asymmetrisch
   haalt geen enkele klasse, en de standaard schrijft dat als 0. Van de rest
   zeggen we niets. */
function parameters(label) {
  if (klasseVan(label) === 'kwantumkwetsbaar') return { nistQuantumSecurityLevel: 0 };
  const m = klasseVan(label) === 'post-kwantum' && /^(?:ML-KEM|ML-DSA|SLH-DSA)-(.+)$/.exec(label);
  if (!m) return {};
  const getal = Number(/\d{2,4}(?=[sf]?$)/.exec(m[1])[0]);
  return { parameterSetIdentifier: m[1], nistQuantumSecurityLevel: { 44: 2, 65: 3, 87: 5, 512: 1, 768: 3, 1024: 5, 128: 1, 192: 3, 256: 5 }[getal] };
}

function rapport(inventaris, uitslag) {
  const gevonden = plekken(inventaris), paren = o => Object.entries(o).map(([k, v]) => k + ' ' + v).join(', ') || 'geen';
  const uit = ['Cryptografie in de bron, in regels. Een vondst is een kandidaat en geen bewijs van gebruik.', ''];
  for (const [klasse, betekenis] of Object.entries(KLASSEN)) {
    const { bestanden, regels } = optellen(gevonden, wat => klasseVan(wat) === klasse);
    uit.push('  ' + klasse.padEnd(17) + String(Object.values(regels).reduce((a, b) => a + b, 0)).padStart(5) + ' in ' + bestanden + ' bestanden   ' + betekenis);
    if (bestanden) uit.push('      ' + paren(Object.fromEntries(Object.entries(regels).sort(([a, x], [b, y]) => y - x || opNaam(a, b)))));
  }
  const n = inventaris.nietOpgelost;
  uit.push('', '  eindpunten: ' + paren(inventaris.eindpunten),
    '  asymmetrische aanroepen met een bekend sleuteltype: ' + paren(inventaris.opgelosteAanroepen),
    '  niet opgelost: ' + n.asymmetrisch + ' asymmetrisch, ' + n.symmetrisch + ' symmetrisch, ' + n.doelVanFetch + ' keer fetch zonder vast adres',
    '  woorden als EC en RSA die niet over cryptografie gaan: ' + paren(inventaris.dubbelzinnig), '', 'Gebruik per fase');
  for (const fase of Object.keys(FASEN)) {
    const ids = uitslag.gebruik.filter(g => g.e.fase === fase).map(g => g.e.id).sort(opNaam);
    uit.push('  ' + fase.padEnd(13) + String(ids.length).padStart(3) + '   ' + ids.join(', '));
  }
  for (const o of uitslag.opvallend) uit.push('  let op: `' + o.id + '` heet gepland, maar ' + o.bestand + ' noemt al ' + o.gevonden.join(', ') + '. Klopt de fase nog?');
  return uit.join('\n');
}

function hoofd(argv) {
  const vlag = argv[0] || '';
  if (argv.length > 1 || !/^(?:|--controle|--rapport|--cyclonedx(?:=.+)?)$/.test(vlag))
    throw new Error('onbekende aanroep: ' + argv.join(' ') + '. Gebruik geen vlag, --controle, --rapport of --cyclonedx[=bestand].');
  const r = keur();
  if (!r.uitslag.bruikbaar) {
    for (const f of r.fouten) console.error('  - ' + f);
    throw new Error('eerst de scan of de indeling herstellen; ' + NAAM + ' blijft zoals het was.');
  }
  if (vlag.startsWith('--cyclonedx')) {
    const tekst = JSON.stringify(cyclonedx(r.inventaris), null, 2) + '\n', naar = vlag.slice('--cyclonedx='.length);
    if (naar) fs.writeFileSync(path.resolve(naar), tekst); else process.stdout.write(tekst);
    return 0;
  }
  if (vlag === '--rapport') { console.log(rapport(r.inventaris, r.uitslag)); return 0; }
  if (vlag === '--controle') {
    for (const f of r.fouten) console.error('  - ' + f);
    console.log(r.fouten.length ? NAAM + ': ' + r.fouten.length + ' fout(en).' : NAAM + ' klopt: elk gebruik heeft een regel.');
    return r.fouten.length ? 1 : 0;
  }
  fs.writeFileSync(DOEL, r.tekst);
  console.log(NAAM + ' bijgewerkt: ' + r.uitslag.gebruik.length + ' soorten gebruik.');
  for (const f of r.uitslag.fouten) console.error('  - ' + f);
  for (const o of r.uitslag.opvallend) console.log('  let op: `' + o.id + '` heet gepland, maar ' + o.bestand + ' noemt al ' + o.gevonden.join(', ') + '. Klopt de fase nog?');
  return r.uitslag.fouten.length ? 1 : 0;
}

if (require.main === module) {
  try { process.exitCode = hoofd(process.argv.slice(2)); }
  catch (e) { console.error('[cryptografie] ' + e.message); process.exitCode = 1; }
}

module.exports = { keur, beoordeel, registertekst, cyclonedx, NAAM, MAX_PER_PAD };
