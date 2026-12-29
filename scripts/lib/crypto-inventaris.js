'use strict';
/* Broninventaris naast de bestaande imageherkomst. Geen cryptografische keuring:
   een AST-treffer is een kandidaat, geen bewijs dat een algoritme live draait.
   Alleen paden, hashes, regelnummers en gesloten labels verlaten deze lezer.

   De namen en hun klasse staan in ./cryptolabels.js, het lezen van JavaScript in
   ./crypto-scanjs.js en het lezen van shell, YAML en Dockerfiles in
   ./crypto-scantekst.js. Dit bestand loopt de bronnen af en telt op. Wat een
   treffer BETEKENT (welk doel, welke dreiging, welke fase) staat hier met opzet
   niet: dat is een oordeel en woont in ./cryptografie-indeling.js. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { bundels } = require('../bundel');
const { stukken } = require('./bron');
const { KLASSEN, klasseVan, schrijfwijzen, labelVan } = require('./cryptolabels');
const { scanJs, veldlabel, AANROEPEN, NAAR_BUITEN } = require('./crypto-scanjs');
const { scanTekst, constantenVan, ingelezen, SHELLTEKST, PROGRAMMAS } = require('./crypto-scantekst');

/* Deze vier moeten er zijn. Ontbreekt er een, dan is de scan niet compleet. */
const WORTELS = ['server', 'scripts', 'motor/src', 'public'];
/* Wat bij het uitrollen hoort. Bestaat zo'n map niet, dan valt er niets te lezen. */
const UITROL = ['bin', 'infra', 'deploy', 'storeapps', '.github/workflows', '.claude/hooks'];
const WORTELBESTAND = /^(?:index\.html|Dockerfile|docker-compose[\w.-]*\.ya?ml|[\w-]+\.(?:sh|command))$/;
const UITGESLOTEN = new Set(['data', 'node_modules', '.git', 'target', 'dist']);
/* De inventaris zelf bestaat uit namen van algoritmen. Die labels tellen niet
   mee, want anders meet de meter zijn eigen woordenlijst: acht van de acht
   treffers op ML-KEM en ML-DSA kwamen daar vandaan. AANROEPEN in deze bestanden
   tellen gewoon wel, zodat hier niets te verstoppen valt. */
const LABELTABELLEN = new Set(['cryptolabels', 'crypto-scanjs', 'crypto-scantekst', 'crypto-inventaris',
  'cryptografie-indeling'].map(n => 'scripts/lib/' + n + '.js'));
const MAX = 2 * 1024 * 1024;
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

/* Welke lezer hoort bij dit bestand? null: hier staat geen code in. Een programma
   in een taal die we niet lezen is een gat en geen nul; dat meldt bezoek(). Zonder
   extensie zegt de eerste regel wat het is. */
const ANDERE_TAAL = /\.(?:[cm]?tsx?|jsx|rb|pl|php|go|c|cc|cpp|java|kt|swift|lua|ps1|bat|conf|cnf)$/i;
function leesvorm(bestand, eersteRegel) {
  const naam = path.posix.basename(bestand);
  if (/\.[cm]?js$/.test(naam)) return 'js';
  if (/\.rs$/.test(naam)) return 'rust';
  if (/\.html$/.test(naam)) return 'html';
  if (/\.(?:sh|command)$/.test(naam)) return 'shell';
  if (/\.ya?ml$|(?:^|\.)Dockerfile$/.test(naam)) return 'regels';
  if (/\.pub$/.test(naam)) return 'sleutel';
  if (/\.py$/.test(naam)) return 'python';
  if (ANDERE_TAAL.test(naam)) return 'onbekend';
  const start = naam.includes('.') ? null : /^#!(.*)/.exec(eersteRegel());
  return !start ? null : /\b(?:ba|da|z|k)?sh\b/.test(start[1]) ? 'shell' : /\bnode\b/.test(start[1]) ? 'js' : 'onbekend';
}

/* Het voorfilter. Een treffer in JavaScript vraagt altijd een van deze woorden
   in de tekst: de naam van een algoritme, van een aanroep of van een protocol.
   Staat er geen in, dan kan ontleden niets opleveren. Een algoritme telt alleen
   als een string ermee begint, achter het hekje van een XML-naam of als veld
   ({ RS256: ... }), dus het woord HMAC in een zin kost geen ontleding.
   Dat scheelt het grootste deel van de leestijd; test/crypto-inventaris.test.js
   houdt vast dat elke schrijfwijze en elke aanroep er doorheen komt. */
const vlucht = w => w.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const WOORDEN = new RegExp('(?:#|[\'"`][*?:+,/\\s]*)(?:' + [...schrijfwijzen()].sort((a, b) => b.length - a.length).map(vlucht).join('|') +
  '|aes(?:128|256)-(?:gcm-)?sha\\d*|(?:tls_)?(?:ecdhe|dhe)[-_]\\w+[-_].*|tls_(?:aes|chacha20|rsa)_\\w+)(?![A-Za-z0-9])', 'i');
const VELDEN = new RegExp('\\b(?:' + schrijfwijzen().filter(w => /^[a-z]\w*$/.test(w) && veldlabel(w)).join('|') + ')\\s*:', 'i');
const NAMEN = new RegExp('\\b(?:' + [...AANROEPEN].join('|') + '|TLSSocket|pushManager|\\w*RTCPeerConnection|' +
  'minVersion|maxVersion|ecdhCurve|sigalgs|ciphers|DEFAULT_(?:M\\w+_VERSION|ECDH_CURVE|CIPHERS)|RTG_TLS\\w*)\\b|\\bcredentials\\s*(?:\\?\\.|\\.|\\[)|' +
  '[\'"](?:node:)?(?:https|tls|http2)[\'"]|\\balg[\'"]?\\s*:\\s*-|openssl|[\'"/](?:' + PROGRAMMAS.join('|') + ')[\'"]');
const BUITEN = new RegExp('\\b(?:' + [...NAAR_BUITEN].join('|') + ')\\b');
/* In de browser telt een verbinding alleen met een uitgeschreven https-adres;
   elders ook als het adres uit een variabele komt (zie keurTreffers). */
const kanTreffen = (tekst, categorie) => NAMEN.test(tekst) || WOORDEN.test(tekst) || VELDEN.test(tekst) || SHELLTEKST.test(tekst) ||
  (BUITEN.test(tekst) && (categorie !== 'browser' || /['"`](?:https|wss):/i.test(tekst)));

function scanRust(bron) {
  // Geen Rust-parser: ook commentaar kan treffen. Altijd als tekstkandidaat
  // benoemd; hierdoor verdwijnt eigen native crypto niet uit de inventaris.
  const uit = [];
  bron.split('\n').forEach((regel, i) => {
    for (const naam of ['XChaCha20-Poly1305', 'ChaCha20-Poly1305', 'SHA-256', 'Ed25519']) {
      if (new RegExp('(^|[^a-z0-9])' + naam + '(?=$|[^a-z0-9])', 'i').test(regel))
        uit.push({ lijn: i + 1, soort: 'native_tekstkandidaat', algoritme: naam });
    }
  });
  return uit;
}

/* De inline scripts van een pagina, elk op zijn eigen regelnummer. Een blok met
   een ander type dan JavaScript (JSON, een sjabloon) is gegevens en geen code. */
function scanHtml(bron) {
  const uit = [];
  let voor = '';
  for (const deel of stukken(bron)) {
    const open = voor.slice(voor.lastIndexOf('<script'));
    const type = /\stype\s*=\s*["']?([^"'\s>]*)/i.exec(open);
    if (deel.soort === 'script' && deel.tekst.trim() && kanTreffen(deel.tekst, 'browser') && (!type || /^(?:module|text\/javascript|application\/javascript|)$/i.test(type[1]))) {
      const verschuif = voor.split('\n').length - 1;
      for (const t of scanJs(deel.tekst)) uit.push({ ...t, lijn: t.lijn + verschuif });
    }
    voor += deel.tekst;
  }
  return uit;
}

/* YAML, met een programma erin als het een CloudFormation-sjabloon is: de brug
   van SES naar RTG Mail staat als JavaScript onder `ZipFile: |`. */
function scanYaml(bron) {
  const uit = scanTekst(bron, { vorm: 'regels' }), regels = bron.split('\n');
  for (let i = 0; i < regels.length; i++) {
    const m = /^(\s*)ZipFile:\s*\|/.exec(regels[i]);
    if (!m) continue;
    const van = i + 1;
    while (i + 1 < regels.length && (!regels[i + 1].trim() || /^\s*/.exec(regels[i + 1])[0].length > m[1].length)) i++;
    for (const t of scanJs(regels.slice(van, i + 1).join('\n')))
      if (t.soort !== 'algoritmeverwijzing') uit.push({ ...t, lijn: t.lijn + van });
  }
  return uit.sort((a, b) => a.lijn - b.lijn);
}

/* Python hoort hier alleen thuis als gereedschap zonder cryptografie. Dat is wat
   dit leest: raakt een script sleutels, hashes of TLS aan, of laadt het code die
   hier niet te volgen is, dan is het niet ontleed en is de scan niet compleet. */
const PYTHON_CRYPTO = /\b(?:hashlib|hmac|secrets|ssl|crypt|uuid|random|cryptography|Crypto|Cryptodome|nacl|jwt|jose|OpenSSL|paramiko|passlib|bcrypt|argon2|requests|urllib|urllib3|httpx|aiohttp|http\.client|smtplib|socket|ctypes|subprocess|__import__|importlib|eval|exec)\b|os\.(?:system|popen|exec|spawn|urandom)/;
function scanPython(bron) {
  if (PYTHON_CRYPTO.test(bron)) throw new Error('python met cryptografie of een netwerk');
  return [];
}

/* Een vastgepinde publieke sleutel zegt zelf welk algoritme hij is: de OID in
   zijn SubjectPublicKeyInfo. Alleen dat label gaat mee, geen byte van de sleutel.
   Rechtstreeks uit de DER en niet via createPublicKey: Node 22 geeft bij een
   ML-DSA-sleutel een leeg sleuteltype terug. */
function scanSleutel(bron) {
  const uit = [];
  for (const m of bron.matchAll(/-----BEGIN PUBLIC KEY-----([A-Za-z0-9+/=\s]+)-----END PUBLIC KEY-----/g)) {
    const der = Buffer.from(m[1], 'base64');
    // SEQUENCE { SEQUENCE { OID ... } ... }: de eerste OID is het algoritme.
    const lengte = i => der[i] < 0x80 ? 1 : 1 + (der[i] & 0x7f);
    const oidPlek = 1 + lengte(1) + 1 + lengte(1 + lengte(1) + 1);
    const oid = der[oidPlek] === 0x06 ? der.subarray(oidPlek + 2, oidPlek + 2 + der[oidPlek + 1]) : Buffer.alloc(0);
    uit.push({ lijn: bron.slice(0, m.index).split('\n').length, soort: 'vertrouwensanker', algoritme: labelVan(oidTekst(oid)) });
  }
  return uit;
}
function oidTekst(b) {
  if (!b.length) return '';
  const bogen = [Math.min(2, Math.floor(b[0] / 40)), 0];
  bogen[1] = b[0] - bogen[0] * 40;
  let n = 0;
  for (const x of b.subarray(1)) { n = n * 128 + (x & 0x7f); if (!(x & 0x80)) { bogen.push(n); n = 0; } }
  return bogen.join('.');
}

const optellen = (doel, sleutel) => { doel[sleutel] = (doel[sleutel] || 0) + 1; };
const gesorteerd = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));

function inventariseer(root) {
  const bestanden = [], problemen = [], overgeslagen = [];
  const browserBronnen = new Map(), shell = new Map();
  const deelEigenaren = new Map(Object.entries(bundels).map(([uit, map]) => ['public/' + map, 'public/' + uit]));
  const echteRoot = fs.realpathSync(root);
  const relatief = p => path.relative(root, p).split(path.sep).join('/');
  let zonderTrefwoord = 0;

  function lees(p, stat) {
    if (stat.size > MAX) throw new Error('te groot');
    const fd = fs.openSync(p, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    try {
      const bytes = fs.readFileSync(fd);
      if (bytes.length > MAX) throw new Error('te groot');
      return bytes;
    } finally { fs.closeSync(fd); }
  }
  function bezoek(p) {
    let stat;
    try { stat = fs.lstatSync(p); }
    catch { problemen.push({ bestand: relatief(p), reden: 'niet_leesbaar' }); return; }
    if (stat.isSymbolicLink()) {
      problemen.push({ bestand: relatief(p), reden: 'symlink_niet_gevolgd' }); return;
    }
    let echt;
    try { echt = fs.realpathSync(p); }
    catch { problemen.push({ bestand: relatief(p), reden: 'niet_leesbaar' }); return; }
    if (echt !== echteRoot && !echt.startsWith(echteRoot + path.sep)) {
      problemen.push({ bestand: relatief(p), reden: 'buiten_bronwortel' }); return;
    }
    if (stat.isDirectory()) {
      if (UITGESLOTEN.has(path.basename(p))) { overgeslagen.push(relatief(p)); return; }
      let namen;
      try { namen = fs.readdirSync(p).sort(); }
      catch { problemen.push({ bestand: relatief(p), reden: 'map_niet_leesbaar' }); return; }
      for (const n of namen) bezoek(path.join(p, n));
      return;
    }
    if (!stat.isFile()) return;
    const bestand = relatief(p);
    let bytes, vorm;
    try {
      vorm = leesvorm(bestand, () => lees(p, stat).toString('latin1'));
      if (vorm && vorm !== 'onbekend') bytes = lees(p, stat);
    } catch { problemen.push({ bestand, reden: 'bron_niet_gelezen' }); return; }
    if (vorm === 'onbekend') problemen.push({ bestand, reden: 'taal_niet_gelezen' });
    if (!bytes) return;
    const categorie = bestand.startsWith('scripts/') ? 'gereedschap'
      : bestand.startsWith('motor/') ? 'native' : /^(?:public|storeapps)\//.test(bestand) ? 'browser'
        : bestand.startsWith('server/') ? 'server' : 'uitrol';
    const rij = { bestand, categorie, sha256: sha(bytes), bytes: bytes.length, treffers: [] };
    bestanden.push(rij);
    if (categorie === 'browser' && vorm === 'js') browserBronnen.set(bestand, bytes);
    const eigenaar = vorm === 'js' && deelEigenaren.get(path.posix.dirname(bestand));
    if (eigenaar) { rij.ontleedVia = eigenaar; return; }
    const tekst = bytes.toString('utf8');
    if (vorm === 'shell') { shell.set(bestand, { rij, tekst }); return; }
    if ((vorm === 'js' || vorm === 'html') && !kanTreffen(tekst, categorie)) { zonderTrefwoord++; return; }
    ontleed(rij, () => vorm === 'js' ? scanJs(tekst) : vorm === 'html' ? scanHtml(tekst)
      : vorm === 'rust' ? scanRust(tekst) : vorm === 'python' ? scanPython(tekst) : vorm === 'sleutel' ? scanSleutel(tekst) : scanYaml(tekst));
  }
  function ontleed(rij, scan) {
    try { rij.treffers = keurTreffers(rij, scan()); }
    catch { problemen.push({ bestand: rij.bestand, reden: 'niet_ontleed' }); }
  }

  for (const r of WORTELS) bezoek(path.join(root, r));
  for (const r of UITROL) if (fs.existsSync(path.join(root, r))) bezoek(path.join(root, r));
  for (const n of fs.readdirSync(root).sort()) if (WORTELBESTAND.test(n)) bezoek(path.join(root, n));

  /* Shellscripts pas nu: een script dat een ander inleest (`. backup-envelop.sh`)
     gebruikt diens vaste namen, en die moeten dan allemaal gelezen zijn. Het pad
     in de bron is dat op de machine, dus zoeken gaat op naam: eerst ernaast. */
  const vast = new Map();
  for (const [pad, s] of shell) { try { vast.set(pad, { namen: constantenVan(s.tekst), leest: ingelezen(s.tekst) }); } catch { /* ontleed() meldt hem hieronder */ } }
  const zoek = (van, naam) => {
    const naast = path.posix.join(path.posix.dirname(van), naam);
    return vast.has(naast) ? [naast] : [...vast.keys()].filter(p => path.posix.basename(p) === naam);
  };
  for (const [pad, s] of shell) ontleed(s.rij, () => {
    const constanten = new Map(), gezien = new Set(), rij = [pad];
    while (rij.length) {
      const p = rij.pop(), v = vast.get(p);
      if (!v || gezien.has(p)) continue;
      gezien.add(p); rij.push(...v.leest.flatMap(naam => zoek(p, naam)));
      for (const [k, w] of v.namen) constanten.set(k, new Set([...(constanten.get(k) || []), ...w]));
    }
    return scanTekst(s.tekst, { constanten });
  });

  // Losse delen zijn vaak opzettelijk geen zelfstandige programma's. Alleen
  // de canonieke bundel mag hun AST vertegenwoordigen, na bytecontrole.
  // Alle delen houden hun eigen hash; nooit afwijkende bron stilzwijgend bouwen.
  for (const [map, eigenaar] of deelEigenaren) {
    const delen = [...browserBronnen.keys()].filter(p => path.posix.dirname(p) === map).sort();
    if (!delen.length && !browserBronnen.has(eigenaar)) continue;
    if (!delen.length || !browserBronnen.has(eigenaar)) {
      problemen.push({ bestand: eigenaar, reden: 'bundelbron_ontbreekt' }); continue;
    }
    const samengesteld = Buffer.concat(delen.map(p => browserBronnen.get(p)));
    if (!samengesteld.equals(browserBronnen.get(eigenaar)))
      problemen.push({ bestand: eigenaar, reden: 'bundel_wijkt_af' });
  }
  bestanden.sort((a, b) => a.bestand.localeCompare(b.bestand));
  if (!bestanden.length) problemen.push({ reden: 'geen_bronbestanden' });
  return {
    schemaVersion: 2, scope: 'rtg-crypto-bronkandidaten',
    bronScanCompleet: problemen.length === 0, cryptografischeDekkingBewezen: false,
    bronSha256: sha(JSON.stringify(bestanden.map(b => [b.bestand, b.sha256]))),
    wortels: [...WORTELS, ...UITROL], extensies: ['.js', '.mjs', '.cjs', '.rs', '.html', '.sh', '.command', '.yml', 'Dockerfile', '.pub', '.py'], overgeslagen,
    nietGemeten: ['configuratie buiten deze repository (.env, coturn, DNS)', 'inhoud van sleutels en secrets',
      'dependencies en OS', 'wat de TLS-runtime werkelijk afspreekt', 'TLS van curl, docker, npm, gh en de browser zelf', 'programma\'s die crypto-scantekst.js niet kent', 'git dat vanuit JavaScript start',
      'aliassen over bestandsgrenzen en gegevensstroom', 'toetsen onder test/ en motor/tests', 'mappen buiten de gelezen wortels, zoals ontwerp/', 'algoritmen zonder regel in cryptolabels.js',
      'Rust-semantiek', 'sleutelrotatie', 'bewaartermijnen', 'productiegebruik'],
    grens: 'Kandidaten voor menselijke beoordeling; geen CycloneDX-CBOM of veiligheidsbewijs. Canonieke bundeldelen worden via hun bytegelijke bundel ontleed; alle bronbestanden behouden hun hash. Trefferaantallen zijn geen unieke implementaties.',
    klassen: KLASSEN,
    bestanden: bestanden.length, zonderTrefwoord, ...tel(bestanden), problemen,
    bronnen: bestanden
  };
}

/* Wat per soort bestand wegvalt voordat er geteld wordt. In de browser gaat een
   fetch naar de eigen voordeur, en die staat al bij de server; alleen een
   uitgeschreven https-adres is daar een eigen verbinding. */
function keurTreffers(rij, treffers) {
  return treffers.filter(t => {
    if (LABELTABELLEN.has(rij.bestand)) return t.soort === 'aanroepkandidaat';
    return !(rij.categorie === 'browser' && t.soort === 'eindpunt' && t.doel === 'niet_opgelost');
  });
}

/* Alle tellingen uit een plek. `algoritmeTreffers` telt genoemde namen,
   `opgelosteAanroepen` telt aanroepen waarvan het sleuteltype vaststaat, en wat
   niet op te lossen is staat apart. `dubbelzinnig` telt nergens mee: dat is een
   woord als EC op een plek die niet over cryptografie gaat. */
function tel(bestanden) {
  const perLabel = {}, perCategorie = { server: {}, native: {}, browser: {}, gereedschap: {}, uitrol: {} };
  const perKlasse = Object.fromEntries(Object.keys(KLASSEN).map(k => [k, 0]));
  const eindpunten = {}, dubbelzinnig = {}, opgelost = {};
  const nietOpgelost = { asymmetrisch: 0, symmetrisch: 0, doelVanFetch: 0 };
  for (const b of bestanden) for (const t of b.treffers) {
    if (t.soort === 'dubbelzinnig') { optellen(dubbelzinnig, t.algoritme); continue; }
    if (t.soort === 'eindpunt') { optellen(eindpunten, t.protocol); if (t.doel === 'niet_opgelost') nietOpgelost.doelVanFetch++; }
    if (t.sleutel && !t.opgelost) nietOpgelost[t.sleutel]++;
    if (t.sleutel === 'asymmetrisch') for (const l of t.opgelost || []) optellen(opgelost, l);
    if (!t.algoritme) continue;
    optellen(perLabel, t.algoritme);
    optellen(perCategorie[b.categorie], t.algoritme);
    optellen(perKlasse, klasseVan(t.algoritme));
  }
  return { algoritmeTreffers: gesorteerd(perLabel), algoritmeTreffersPerBroncategorie: perCategorie,
    klasseTreffers: perKlasse, opgelosteAanroepen: gesorteerd(opgelost), nietOpgelost,
    eindpunten: gesorteerd(eindpunten), dubbelzinnig: gesorteerd(dubbelzinnig) };
}

module.exports = { inventariseer, scanJs, scanRust, scanHtml, scanYaml, scanSleutel, kanTreffen, LABELTABELLEN };
