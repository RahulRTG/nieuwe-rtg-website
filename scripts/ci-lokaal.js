#!/usr/bin/env node
'use strict';
/* ============================================================================
   DE KETEN OP DEZE MACHINE -- draai hier wat de CI straks draait.

   HET GAT. `npm test` en `npm run check` zijn wat een mens hier draait; de
   keten draait daarnaast nog vierentwintig poorten die niemand lokaal kent --
   de deltapoort, het verval, het wettenregister, de overleving, het gezag, de
   envelop, de norm, de ladder, de rolronde, de gluurronde, de container. Wie
   die niet draait, hoort er twintig minuten later van, op een machine waar hij
   niet bij kan, en begint dan met raden.

   ERGER IS DE DRIFT. Komt er in ci.yml een poort bij, dan komt hij lokaal
   nooit vanzelf mee. Een handgeschreven lijst hier zou dat oplossen tot de
   eerste keer dat iemand hem vergeet bij te werken -- en daarna bewaakt hij
   niets meer en denkt iedereen van wel. Daarom staat er hier GEEN lijst: de
   poorten worden GELEZEN uit .github/workflows (scripts/lib/werkstroom.js).
   Een stap die morgen aan de keten wordt toegevoegd, staat morgen in deze
   ronde. Dat is het hele punt van dit bestand.

   WAT HIJ NIET DOET. Hij speelt de keten niet na: niet vier scherven, geen
   postgres uit een service, geen artefact uit een andere job. Wat hier niet
   kan draaien, meldt hij als NIET GEDRAAID met de reden erbij -- nooit als
   `staat`. Een poort die je overslaat en groen noemt, is erger dan een poort
   die je niet hebt.

   DRAAIEN:
     node scripts/ci-lokaal.js              de poorten van de merge-keten
     node scripts/ci-lokaal.js --lijst      alleen tonen wat er zou draaien
     node scripts/ci-lokaal.js --snel       zonder de poorten die vorige ronde
                                            langer dan twee minuten deden
     node scripts/ci-lokaal.js --alle       ook de wekelijkse ronde en de wachten
     node scripts/ci-lokaal.js --alles      ook wat de gewone ronde al dekt
     node scripts/ci-lokaal.js --alleen=gezag,envelop
     node scripts/ci-lokaal.js --zonder=containerproef
     node scripts/ci-lokaal.js --controle   niets draaien: alleen of de gewone
                                            ronde elke poort nog bereikt
     node scripts/ci-lokaal.js --eis-schoon zakken als deze ronde zelf de boom
                                            vuil maakte voor een poort die een
                                            schone boom vraagt (de Slotsuite)
   Exitcode 0 = niets gezakt. 1 = er is een poort gezakt (of de controle zakt).
   ========================================================================== */

const fs = require('fs');
const path = require('path');
const net = require('net');
const { spawnSync } = require('child_process');
const W = require('./lib/werkstroom');
const JR = require('./lib/jobreplay');

const WORTEL = path.join(__dirname, '..');
const REGISTER = path.join(WORTEL, '.cilokaal');
const K = { dim: '\x1b[2m', groen: '\x1b[32m', rood: '\x1b[31m', geel: '\x1b[33m', vet: '\x1b[1m', uit: '\x1b[0m' };

/* ALLEEN ALS DIT SCRIPT ZELF DRAAIT. Wordt de module geimporteerd (door de
   toetsen, of straks door een ander script), dan is process.argv van de
   AANROEPER -- en dan zou `node --test --alleen=iets` hier stilletjes een
   filter zetten dat niemand bedoeld heeft. */
const argv = require.main === module ? process.argv.slice(2) : [];
const heeft = v => argv.includes(v);
const waarde = v => (argv.find(a => a.startsWith(v + '=')) || '').slice(v.length + 1);
const lijstArg = v => { const s = waarde(v); return s ? s.split(',').map(x => x.trim()).filter(Boolean) : null; };

const LIJST = heeft('--lijst');
const CONTROLE = heeft('--controle');
const ALLE = heeft('--alle');          /* ook de geplande werkstromen */
const ALLES = heeft('--alles');        /* ook wat de gewone ronde al draait */
const SNEL = heeft('--snel');
const JSONUIT = heeft('--json');
const ALLEEN = lijstArg('--alleen');
const ZONDER = lijstArg('--zonder') || [];
const SNELGRENS = 120 * 1000;

/* ==========================================================================
   WAT DRAAIT DE GEWONE RONDE AL?

   De Slotsuite is de lokale ronde: bouw, poorten, toetsen, a11y, beproeving,
   keuring. Wat daar al in staat hoeft hier niet nog een keer. De lijst komt
   uit `LAGEN` van scripts/slotsuite.js zelf -- dus als daar morgen een stap
   uit gaat, verschijnt hij hier vanzelf als poort die WEL gedraaid moet
   worden. Twee lijsten die elkaar aanvullen zonder elkaar over te typen.

   EN IN WELKE VORM. Een rij is pas `gedekt` als de Slotsuite hem in dezelfde
   vorm draait: hetzelfde doel met dezelfde argumenten, omgeving en werkmap
   (`vormen`), of een stap die uit precies die rij is afgeleid en dat merk
   draagt (`merken`, scripts/slotsuite.js gelijkAan). Eerst volstond het doel:
   `npm run e2e` in wacht.yml, zonder --deel en zonder RTG_E2E_STRICT, heette
   gedekt omdat de Slotsuite de benen van ci.yml draait, en de bewijsladder
   telde hem als lokaal terwijl die vorm in geen enkele ronde draaide. Wat de
   route van de kwalificatie in haar werkboom speelt, telt hier niet als
   gedekt: die rijen vragen de diensten van hun job, en de bewijsladder telt ze
   zelf via die route (scripts/bewijsladder.js, kwalificatieRoute). Een kale
   verzameling doelen, zonder `vormen`, dekt niets.
   ========================================================================== */
function gewoneRonde(lagen) {
  const doelen = new Set();
  const vormen = new Set();
  const merken = new Set();
  try {
    const LAGEN = lagen || require('./slotsuite.js').LAGEN;
    for (const laag of LAGEN || []) {
      if (laag.intern) doelen.add('scripts/keuring.js');
      /* Alleen een harde laag dekt: een zakkende stap van een zachte laag laat de ronde groen (naherstel 2). */
      if (!laag.hard) continue;
      if (laag.bouw) { doelen.add('scripts/build.js'); vormen.add(vormVan('scripts/build.js', [], {}, '')); }
      for (const stap of laag.stappen || []) {
        const [cmd, args, env, werkmap, , haken] = stap[1] || [];
        const js = (args || []).find(a => typeof a === 'string' && a.endsWith('.js'));
        if (js) doelen.add(js.replace(/^\.\//, ''));
        const map = werkmap === undefined ? '' : path.relative(WORTEL, werkmap);
        if ((cmd === process.execPath || cmd === 'node') && js && args[0] === js && !map.startsWith('..') && !path.isAbsolute(map))
          vormen.add(vormVan(js.replace(/^\.\//, ''), args.slice(1), env || {}, map, haken));
        const k = stap[2] && stap[2].keten;
        if (k && (args || []).includes(k.doel)) merken.add(k.werkstroom + ':' + k.regel + ' ' + k.doel);
      }
    }
  } catch (e) { /* geen slotsuite: dan dekt de gewone ronde niets, en dat is streng genoeg */ }
  Object.defineProperty(doelen, 'vormen', { value: vormen });
  Object.defineProperty(doelen, 'merken', { value: merken });
  return doelen;
}
/* Draait de gewone ronde deze rij in zijn eigen vorm? */
function dektVorm(gedekt, gat, vorm) {
  return !!((gedekt.vormen && gedekt.vormen.has(vorm)) || (gedekt.merken && gedekt.merken.has(gat.werkstroom + ':' + gat.regel + ' ' + gat.doel)));
}

/* Draait de gewone ronde deze meter uberhaupt aan? Zonder dit blijft de
   afleiding een script dat je met de hand moet aanroepen, en dan is hij precies
   zo vergeetbaar als de lijst die hij vervangt. */
function slotsuiteRoeptOns(lagen) {
  try {
    const LAGEN = lagen || require('./slotsuite.js').LAGEN;
    return (LAGEN || []).some(l => (l.stappen || []).some(s =>
      ((s[1] && s[1][1]) || []).some(a => typeof a === 'string' && a.includes('ci-lokaal.js'))));
  } catch (e) { return false; }
}

/* ==========================================================================
   DE VOORZIENINGEN -- wat er op deze machine moet staan.

   Elke poort die er een nodig heeft en hem hier niet vindt, wordt NIET
   GEDRAAID. Hem toch starten zou erger zijn dan overslaan: scripts/pgtoetsen.js
   slaat zichzelf zonder database netjes over en meldt exitcode 0, en dan staat
   er groen op het scherm voor acht toetsen die niet hebben gedraaid.
   ========================================================================== */
/* Een TCP-klop in een KIND-proces, en dat is geen omweg om de omweg: het plan
   wordt synchroon gebouwd (elke poort krijgt zijn stand voordat er iets draait)
   en `net.connect` is dat niet. Een halve seconde per adres, en het antwoord
   wordt onthouden. */
function bereikbaar(url, standaardpoort) {
  let host = null, poort = standaardpoort;
  try { const u = new URL(url); host = u.hostname; poort = Number(u.port) || standaardpoort; } catch (e) { return false; }
  if (!host) return false;
  const r = spawnSync(process.execPath, ['-e', `
    const net = require('net');
    const s = net.connect(${poort}, ${JSON.stringify(host)});
    s.setTimeout(600);
    s.on('connect', () => { s.destroy(); process.exit(0); });
    s.on('timeout', () => { s.destroy(); process.exit(1); });
    s.on('error', () => process.exit(1));
  `], { timeout: 5000 });
  return r.status === 0;
}

const voorzieningCache = new Map();
/* `vers` slaat het geheugen over. De stand van de BOOM (schone-werkboom,
   schone-checkout, een gitref) onthouden we nooit: die verandert tijdens een
   ronde (een eerdere poort schrijft een register) en hoort bij een wortel. Een
   toets die hier een wegwerprepo als `wortel` meegeeft, meet dus die repo en
   niet de stand van deze werkboom. */
const BOOM = naam => naam === 'schone-werkboom' || naam === 'schone-checkout' || naam.startsWith('gitref:');
function voorzieningStaat(naam, gat, vers, wortel) {
  const w = wortel || WORTEL;
  const sleutel = naam + (naam === 'postgres' || naam === 'redis' ? '|' + (W.stapOmgeving(gat)[naam === 'postgres' ? 'DATABASE_URL' : 'REDIS_URL'] || '') : '') +
    (naam === 'browser' || naam === 'webkit' || naam === 'cargo' || naam.startsWith('rust:') ? '|' + w : '');
  if (!vers && !BOOM(naam) && voorzieningCache.has(sleutel)) return voorzieningCache.get(sleutel);
  let uit;
  /* Alleen de URL die de STAP zet. De shell van de ontwikkelaar gaat niet
     mee naar de poort (kindOmgeving), dus peilen we hem ook niet: dan zou een
     database groen staan die de poort nooit te zien krijgt. */
  if (naam === 'postgres') {
    const url = W.stapOmgeving(gat).DATABASE_URL;
    uit = url && bereikbaar(url, 5432)
      ? { er: true } : { er: false, hoe: 'geen bereikbare PostgreSQL (' + (url || 'DATABASE_URL is niet gezet') + ')' };
  } else if (naam === 'redis') {
    const url = W.stapOmgeving(gat).REDIS_URL;
    uit = url && bereikbaar(url, 6379)
      ? { er: true } : { er: false, hoe: 'geen bereikbare Redis (' + (url || 'REDIS_URL is niet gezet') + ')' };
  } else if (naam === 'docker') {
    /* Met de omgeving van het kind (herstelronde 8), zoals node, cargo en de
       programma's: DOCKER_CONTEXT of DOCKER_CONFIG uit de shell gaat niet mee
       naar de stap, dus ook niet naar de peiling. Wat het kind wel leest
       (HOME, DOCKER_HOST, de proxy) is de docker van deze machine, net als
       NETWERK in scripts/lib/kindomgeving.js. */
    const r = spawnSync('docker', ['info'], { encoding: 'utf8', timeout: 20000, env: require('./lib/kindomgeving').kindOmgeving({ omgeving: {} }) });
    uit = r.status === 0 ? { er: true } : { er: false, hoe: 'geen draaiende docker-daemon' };
  } else if (naam === 'schone-werkboom') {
    /* Alleen over de paden die de keten zelf noemt: `git diff --exit-code --
       public server scripts` gaat over het bouwsel, niet over de hele boom. */
    const na = woorden(gat.opdracht).indexOf('--');
    const paden = na >= 0 ? woorden(gat.opdracht).slice(na + 1) : [];
    const r = spawnSync('git', ['diff', '--quiet', '--ignore-submodules=none', '--'].concat(paden),
      { cwd: w, timeout: 30000, env: require('./lib/stempel').gitOmgeving() });
    uit = r.status === 0 ? { er: true }
      : { er: false, hoe: 'de werkboom heeft nog niet-vastgelegde wijzigingen in ' + (paden.join(', ') || 'de boom') +
          ' -- de keten meet dit op een schone checkout' };
  } else if (naam === 'schone-checkout') {
    /* De herleide vorm (scripts/lib/werkstroom.js, HERLEIDING) keurt het verschil
       tot de boom, met ongetrackte bestanden erbij. Alleen op een boom zonder
       niet-vastgelegd en ongetrackt werk is dat de commit die de keten keurt. */
    const s = module.exports.schoneCheckout(w);
    uit = s.schoon ? { er: true } : { er: false, hoe: s.schoon === null ? 'de stand van de werkboom is hier niet te lezen (git status)'
      : 'de werkboom heeft niet-vastgelegd of ongetrackt werk (' + s.bestanden.slice(0, 3).join(', ') +
        (s.bestanden.length > 3 ? ', ...' : '') + ') -- deze vorm keurt de commit, en hier zou hij de werkboom keuren' };
  } else if (naam.startsWith('gitref:')) {
    const ref = naam.slice(7);
    uit = module.exports.gitRef(ref, w) ? { er: true } : { er: false, hoe: ref + ' bestaat hier niet (git fetch origin)' };
  } else if (naam === 'cargo') {
    /* De standaard-Rust van de machine, zoals `npm run motor:build` hem vanuit
       de wortel krijgt (de haak pretest:deel, herstelronde 5): daar leest rustup
       motor/rust-toolchain.toml niet. De keten pint die versie niet; de runner
       bouwt met zijn stabiele. Gepeild op het PATH van een stap, in de wortel,
       en een nightly of beta is een ander kanaal dan de keten draait. */
    const r = spawnSync('cargo', ['--version'], { cwd: w, encoding: 'utf8', timeout: 20000, env: require('./lib/kindomgeving').kindOmgeving({ omgeving: {} }) });
    const versie = String(r.stdout || '').trim();
    const eigen = cargoConfig(w);
    uit = r.status !== 0 ? { er: false, hoe: 'geen cargo (de Rust-toolchain die `npm run motor:build` vanuit de wortel gebruikt)' }
      : !/^cargo \d+\.\d+\.\d+ \(/.test(versie) ? { er: false, hoe: 'de standaard-cargo hier is ' + versie + ', en de runner bouwt met een stabiele' }
        : eigen.length ? { er: false, hoe: CARGO_EIGEN(eigen) } : { er: true };
  } else if (naam.startsWith('rust:')) {
    /* Het kanaal dat een rust-toolchain(.toml) in de map van een cargo-stap pint
       (scripts/lib/werkstroom.js, rustVan): rustup zet het in de keten neer.
       Hier is het er als rustup het heeft, zonder het op te halen. */
    const kanaal = naam.slice(5);
    const r = /^[\w.-]+$/.test(kanaal)
      ? spawnSync('rustup', ['run', kanaal, 'cargo', '--version'], { encoding: 'utf8', timeout: 20000,
        env: require('./lib/kindomgeving').kindOmgeving({ omgeving: { RUSTUP_AUTO_INSTALL: '0' } }) })
      : { status: null };
    const eigen = r.status === 0 ? cargoConfig(w) : [];
    uit = r.status !== 0 ? { er: false, hoe: 'geen Rust ' + kanaal + ' (rustup toolchain install ' + kanaal + '; een rust-toolchain.toml pint hem)' }
      : eigen.length ? { er: false, hoe: CARGO_EIGEN(eigen) } : { er: true };
  } else if (naam.startsWith('programma:')) {
    /* Een programma dat de keten in de job van een been met apt installeert
       (scripts/slotsuite.js, inrichtingVan). Gepeild zoals de toetsen het
       zoeken: op het PATH dat een stap hier meekrijgt, met --version. */
    const bin = naam.slice(10);
    const r = /^[A-Za-z0-9][\w.+-]*$/.test(bin)
      ? spawnSync(bin, ['--version'], { stdio: 'ignore', timeout: 20000, env: require('./lib/kindomgeving').kindOmgeving({ omgeving: {} }) })
      : { status: null };
    uit = r.status === 0 ? { er: true } : { er: false, hoe: 'geen ' + bin + ' (de keten installeert het met apt in de job van dit been)' };
  } else if (naam.startsWith('node:')) {
    /* De node die de job van een been met setup-node zet (scripts/slotsuite.js,
       inrichtingVan): die van dit proces, waarmee de Slotsuite elke stap
       start, en die een stap op zijn PATH vindt. Met alleen een major kiest
       setup-node de nieuwste van die major; dan is elke van die major goed. */
    const { nodeAnders } = require('./kwalificatie');
    const wil = naam.slice(5);
    const r = spawnSync('node', ['--version'], { encoding: 'utf8', timeout: 20000, env: require('./lib/kindomgeving').kindOmgeving({ omgeving: {} }) });
    const pad = String(r.stdout || '').trim().replace(/^v/, '');
    const anders = nodeAnders(process.versions.node, wil) || (pad ? nodeAnders(pad, wil) && 'op het PATH van een stap staat node ' + pad +
      ', en de keten zet ' + wil : 'er staat geen node op het PATH van een stap');
    const npm = anders ? null : npmAnders();
    uit = anders || npm ? { er: false, hoe: anders || npm } : { er: true };
  } else if (naam === 'browser') {
    uit = module.exports.vastgelegdeBrowser(w);
  } else if (naam === 'webkit') {
    uit = vastgelegdeWebkit(w);
  } else {
    /* Een naam zonder eigen peiling is er niet. Hier stond {er: true}: een
       nieuwe voorziening zonder tak telde meteen als aanwezig, ook in laagMist
       van de Slotsuite (herstelronde 5). */
    uit = { er: false, hoe: 'onbekende voorziening ' + naam + ': de lokale keten heeft er geen peiling voor' };
  }
  if (!BOOM(naam)) voorzieningCache.set(sleutel, uit);
  return uit;
}

/* DE NPM VAN DE NODE (herstelronde 7). setup-node zet een node met de npm die
   in zijn uitgave zit (26.15.0 levert npm 11.21.3), en `npm audit`, `npm ci`
   in een replay en elke `npm run` draaien op die npm. Hier keek node:<versie>
   alleen naar node: met node 26.15.0 en een npm van een andere installatie op
   het PATH van een stap (10.9.9) stond de voorziening op aanwezig. Nu moet de
   npm op dat PATH de npm zijn die naast die node staat
   (<prefix>/lib/node_modules/npm). Wat dit niet ziet: een `npm i -g npm@x`
   die de npm naast de node zelf vervangt; welke npm bij welke node hoort,
   staat niet op deze machine. `env` is de omgeving van de stap: een
   herspeelde job (scripts/lib/jobreplay.js, setup-node) peilt met de zijne
   (tegenkeuring ronde 9). */
function npmAnders(env = require('./lib/kindomgeving').kindOmgeving({ omgeving: {} })) {
  const node = spawnSync('node', ['-p', 'process.execPath'], { encoding: 'utf8', timeout: 20000, env });
  let bij = null;
  try {
    const prefix = path.dirname(path.dirname(fs.realpathSync(String(node.stdout || '').trim())));
    bij = JSON.parse(fs.readFileSync(path.join(prefix, 'lib', 'node_modules', 'npm', 'package.json'), 'utf8')).version;
  } catch (e) { /* niet te lezen */ }
  const r = spawnSync('npm', ['--version'], { encoding: 'utf8', timeout: 20000, env });
  const npm = r.status === 0 ? String(r.stdout || '').trim() : '';
  if (!bij) return 'de npm die bij de node op het PATH van een stap hoort, is hier niet te lezen';
  if (!npm) return 'er staat geen werkende npm op het PATH van een stap (de node levert npm ' + bij + ')';
  return npm === bij ? null : 'op het PATH van een stap staat npm ' + npm + ', en de node daar levert npm ' + bij + ' (de npm van setup-node)';
}

/* DE CONFIGURATIE VAN CARGO (herstelronde 7). CARGO_HOME gaat mee naar elk
   kind (scripts/lib/kindomgeving.js, GEREEDSCHAP), en cargo leest dan
   $CARGO_HOME/config.toml, zonder CARGO_HOME ~/.cargo/config.toml, en
   .cargo/config.toml in elke map boven de plek waar hij draait. `npm run
   motor:build` bouwde de motor hier dan met de [build]- en
   [profile.release]-instellingen van de ontwikkelaar: een target-dir elders,
   overflow-checks uit. De runner heeft geen van die bestanden; een .cargo die
   de commit draagt wel, en die telt niet. Gezocht vanaf motor/ (een cargo-stap
   daar) tot de wortel van het bestandssysteem, en in de thuismap van cargo,
   ook de oude naam zonder .toml. Een gevonden bestand maakt cargo afwezig, met
   het pad erbij: wat cargo uit zo'n bestand haalt, is een ander experiment, en
   welke sleutels onschuldig zijn, gaat niemand per machine na. */
function cargoConfig(w) {
  const env = require('./lib/kindomgeving').kindOmgeving({ omgeving: {} });
  const mappen = [];
  for (let d = path.join(w, 'motor'); ; d = path.dirname(d)) {
    mappen.push(path.join(d, '.cargo'));
    if (path.dirname(d) === d) break;
  }
  mappen.push(env.CARGO_HOME || path.join(env.HOME || require('os').homedir(), '.cargo'));
  const uit = [];
  for (const map of [...new Set(mappen)]) for (const naam of ['config.toml', 'config']) {
    const p = path.join(map, naam);
    let bestand = false;
    try { bestand = fs.statSync(p).isFile(); } catch (e) { /* niet hier */ }
    if (!bestand) continue;
    const rel = path.relative(w, p);
    const inBoom = !rel.startsWith('..') && !path.isAbsolute(rel);
    if (inBoom && spawnSync('git', ['ls-files', '--error-unmatch', '--', rel.split(path.sep).join('/')],
      { cwd: w, stdio: 'ignore', timeout: 30000, env: require('./lib/stempel').gitOmgeving() }).status === 0) continue;
    uit.push(p);
  }
  return uit;
}
const CARGO_EIGEN = paden => 'cargo leest hier een eigen configuratie (' + paden.join(', ') +
  '), en de runner heeft die niet: de motor bouwt dan met andere instellingen dan in de keten';

/* DE BROWSER VAN DE KETEN. De keten zet met npm ci de playwright uit de
   lockfile neer en haalt daarna de Chromium van die playwright op
   (scripts/browserinstall.js). Hier telde elke Chromium: een globale
   playwright met een andere build (op deze machine chromium-1243 naast een
   gepinde 1259), of de eigen CDP-driver. Een schermtoets of a11y-scan in een
   andere build is een ander experiment. Nu is de voorziening er alleen als de
   playwright in node_modules die van de lockfile is en zijn eigen Chromium er
   staat; dan kiest scripts/lib/scherm.js die ook als eerste. */
function vastgelegdeBrowser(wortel) {
  const w = wortel || WORTEL;
  const lees = (...p) => { try { return JSON.parse(fs.readFileSync(path.join(w, ...p), 'utf8')); } catch (e) { return null; } };
  const lock = (((lees('package-lock.json') || {}).packages || {})['node_modules/playwright'] || {}).version;
  const heeft = (lees('node_modules', 'playwright', 'package.json') || {}).version;
  if (!lock) return { er: false, hoe: 'de lockfile pint geen playwright' };
  if (heeft !== lock) return { er: false, hoe: 'de playwright in node_modules is ' + (heeft || '(geen)') + ', en de lockfile pint ' + lock + ' (npm ci)' };
  let pad = null;
  try { pad = require(require.resolve('playwright', { paths: [w] })).chromium.executablePath(); } catch (e) { /* geen pad */ }
  if (pad && fs.existsSync(pad)) return { er: true };
  let elders = 'geen';
  try { elders = require('./lib/scherm').herkomst(); } catch (e) { /* geen browser */ }
  return { er: false, hoe: 'de Chromium van playwright ' + lock + ' staat hier niet (' + (pad || 'geen pad') + '; node scripts/browserinstall.js)' +
    (elders !== 'geen' ? '; wat er wel staat (' + elders + ') is een andere build dan de keten installeert' : '') };
}

/* DE WEBKIT VAN DE KETEN (herstelronde 5). desktop-standard.yml zet met `npx
   playwright install --with-deps webkit` de WebKit van de playwright uit de
   lockfile neer, met de systeembibliotheken die hij vraagt. Hier is hij er
   alleen als die playwright in node_modules staat, zijn WebKit er staat, en die
   ook start: zonder de bibliotheken van --with-deps staat het bestand er wel en
   start hij niet. Het starten gebeurt in een kind, met een grens. */
function vastgelegdeWebkit(w) {
  const lees = (...p) => { try { return JSON.parse(fs.readFileSync(path.join(w, ...p), 'utf8')); } catch (e) { return null; } };
  const lock = (((lees('package-lock.json') || {}).packages || {})['node_modules/playwright'] || {}).version;
  const heeft = (lees('node_modules', 'playwright', 'package.json') || {}).version;
  if (!lock) return { er: false, hoe: 'de lockfile pint geen playwright' };
  if (heeft !== lock) return { er: false, hoe: 'de playwright in node_modules is ' + (heeft || '(geen)') + ', en de lockfile pint ' + lock + ' (npm ci)' };
  let pad = null;
  try { pad = require(require.resolve('playwright', { paths: [w] })).webkit.executablePath(); } catch (e) { /* geen pad */ }
  if (!pad || !fs.existsSync(pad)) return { er: false, hoe: 'de WebKit van playwright ' + lock + ' staat hier niet (' + (pad || 'geen pad') + '; npx playwright install --with-deps webkit)' };
  const r = spawnSync(process.execPath, ['-e', 'require(require.resolve("playwright", { paths: [process.argv[1]] })).webkit.launch()' +
    '.then(b => b.close()).then(() => process.exit(0), e => { console.error(String(e && e.message || e).split("\\n")[0]); process.exit(1); })', w],
  { encoding: 'utf8', timeout: 60000 });
  return r.status === 0 ? { er: true } : { er: false, hoe: 'de WebKit van playwright ' + lock + ' staat er, maar start hier niet (' +
    (String(r.stderr || '').trim().split('\n')[0] || 'geen antwoord binnen de grens') + '; de keten installeert met --with-deps ook zijn systeembibliotheken)' };
}

/* De commit waar een ref hier naar wijst, of null. Zonder GIT_-namen uit de
   shell: een GIT_DIR daarin liet de ref van een andere repo tellen. */
function gitRef(ref, wortel) {
  const r = spawnSync('git', ['rev-parse', '--verify', '--quiet', ref],
    { cwd: wortel || WORTEL, encoding: 'utf8', timeout: 30000, env: require('./lib/stempel').gitOmgeving() });
  return r.status === 0 ? String(r.stdout).trim() : null;
}

/* HOE OUD IS DE BASIS (herstelronde 7, tegenkeuring). gitref:<ref> vraagt
   alleen of de ref bestaat. De keten haalt main vers op; hier is origin/main
   wat de laatste fetch van deze kloon zei, en een rij die ertegen vergelijkt
   (de deltapoort, het verval, normbasis, nieuweroutes), vergelijkt dan met een
   andere basis. Hoe oud die mag zijn, is een besluit voor de eigenaar; tot dan
   zet de ronde per ref de sha en de tijd van de laatste bijwerking (de reflog
   van de ref) in zijn register en op het scherm. Zonder reflog: null, en dat
   staat er dan zo. */
function refStand(ref, wortel) {
  const sha = module.exports.gitRef(ref, wortel);
  if (!sha) return null;
  const r = spawnSync('git', ['log', '-g', '-1', '--date=unix', '--format=%gd', 'refs/remotes/' + ref],
    { cwd: wortel || WORTEL, encoding: 'utf8', timeout: 30000, env: require('./lib/stempel').gitOmgeving() });
  const m = r.status === 0 ? /@\{(\d+)\}\s*$/.exec(String(r.stdout).trim()) : null;
  return { ref, sha, bijgewerkt: m ? new Date(Number(m[1]) * 1000).toISOString() : null };
}

/* Dezelfde lezing als scripts/lib/stempel.js (boomStatus): vlaggen die de
   git-configuratie niet kan overrulen, en geen GIT_-naam uit de shell. Een
   `status.showUntrackedFiles=no` liet hier een nieuw bestand onzichtbaar, en
   dan keurde de herleide deltapoort de werkboom. */
function schoneCheckout(wortel) {
  const regels = require('./lib/stempel').boomStatus(wortel);
  if (regels === null) return { schoon: null, bestanden: [] };
  const bestanden = regels.map(r => r.pad);
  return { schoon: bestanden.length === 0, bestanden };
}

/* ==========================================================================
   HET PLAN
   ========================================================================== */
function woorden(opdracht) {
  const uit = [];
  let woord = '', aanhaling = null;
  for (const c of String(opdracht)) {
    if (aanhaling) { if (c === aanhaling) aanhaling = null; else woord += c; continue; }
    if (c === '"' || c === "'") { aanhaling = c; continue; }
    if (/\s/.test(c)) { if (woord) uit.push(woord); woord = ''; continue; }
    woord += c;
  }
  if (woord) uit.push(woord);
  /* Omleidingen zijn shell en geen argument: `2>&1` doorgeven aan een proces
     dat geen shell is, maakt er een bestandsnaam van. */
  return uit.filter(w => !/^\d?[<>]/.test(w) && !/^&\d?$/.test(w));
}

/* De argumenten NA het doel: waarmee `npm audit --audit-level=high` een andere
   poort is dan `npm audit`, terwijl `npm run e2e` en `node scripts/e2e.js`
   dezelfde zijn. */
function argsVan(opdracht) {
  const w = woorden(opdracht);
  let i = w.findIndex(x => /\.js$/.test(x));
  if (i < 0) i = (w[0] === 'npm' && w[1] === 'run') ? 2 : 0;
  return w.slice(i + 1).filter(x => x !== '--');
}
/* DE ARGUMENTEN VAN DE VORM. Een npm-script lost op tot zijn eigen tekst, en wat
   de opdracht er zelf achter zet (`npm run desktop:controle -- --width 390`)
   staat daar niet in. Zonder die woorden waren 1440 en 390 hier een vorm, en
   heette de tweede "staat er al" terwijl hij nooit draaide. */
function vormArgs(opdracht, opgelost) {
  if (!opgelost || opgelost === opdracht) return argsVan(opdracht);
  const w = woorden(opdracht);
  const eigen = w[0] !== 'npm' ? [] : w.slice(w[1] === 'run' ? 3 : 2);
  return argsVan(opgelost).concat(eigen.filter(x => x !== '--'));
}

/* Waar `--alleen=` en `--zonder=` op mogen wijzen: de naam, het doel of de
   STAP. Dat laatste is nodig omdat twee poorten hetzelfde doel kunnen hebben en
   alleen in hun omgeving verschillen -- de gluurronde draait een keer als
   zelfproef en een keer echt, en zonder de stapnaam zijn die twee niet uit
   elkaar te houden. */
function raakt(rij, woord) {
  const w = String(woord).toLowerCase();
  return rij.naam.toLowerCase().includes(w) || String(rij.doel || '').toLowerCase().includes(w) ||
    String(rij.gat.stap || '').toLowerCase().includes(w) || String(rij.gat.job || '').toLowerCase().includes(w);
}

/* De werkmap hoort bij de handeling (scripts/lib/werkstroom.js, WAAR DRAAIT DE
   STAP): dezelfde opdracht in motor/ is een andere poort. En net zo het
   platform, de container en een andere checkout: dezelfde opdracht in een job
   op macOS of in node:20-alpine viel hier eerst als dubbele sleutel weg, en
   stond dan nergens, ook niet in lokaalNiet. Zonder een van die vier blijft de
   sleutel wat hij was, zodat de metingen van vorige rondes blijven gelden. */
function sleutelVan(gat) {
  const p = gat.werkplaats || {};
  const elders = [p.platform, p.container, p.soort && p.soort !== 'werkmap' ? p.reden : null].filter(Boolean);
  return gat.werkstroom + ' ' + gat.opdracht + ' ' + JSON.stringify(W.stapOmgeving(gat)) + (gat.werkmap ? ' @' + gat.werkmap : '') +
    (elders.length ? ' #' + elders.join(' | ') : '');
}

function naamVan(gat) {
  return (gat.doel || gat.opdracht).replace(/^(?:scripts|test)\//, '').replace(/\.js$/, '');
}

/* DE BESLISREGEL VAN HET OORDEEL, apart en zonder bijwerkingen.

   Hij staat los omdat hij anders alleen te beproeven is door een volle ronde te
   draaien -- en een regel die je niet goedkoop kunt zien zakken, wordt niet
   beproefd. De drie standen staan uitgeschreven bij de aanroeper. */
/* WAT EEN RIJ DIE HIER ZELF DRAAIT, VRAAGT: zijn voorzieningen, en de node die
   zijn job met setup-node voor hem zet (herstelronde 6, scripts/lib/werkstroom.js
   nodeVoor). Een gedekte rij, een herspeelde job en de kwalificatieroute kijken
   die node zelf na; een losse rij draaide eerst op elke node. */
function eisenVan(gat) {
  const v = gat.voorzieningen || [];
  return gat.node && !v.includes('node:' + gat.node) ? v.concat('node:' + gat.node) : v;
}

function oordeelVan(gezakt, nietGedraaid, alleenInDeKeten) {
  if (gezakt > 0) return 'GEZAKT';
  if ((nietGedraaid || 0) + (alleenInDeKeten || 0) > 0) return 'ONBEWEZEN';
  return 'BEWEZEN';
}

/* DE EXITCODE BIJ HET OORDEEL (herstelronde 6). ONBEWEZEN geeft standaard 0
   (zie ronde()), en dat gold ook als deze ronde ZELF de boom vuil maakte voor
   een poort die een schone boom vraagt: die poort bleef NIET GEDRAAID terwijl
   de machine alles had. De Slotsuite eist schone-checkout voor haar keten-laag
   en de bewijsladder telt zo'n poort als lokaal; met --eis-schoon zakt de laag
   dan, en draait hij niet stil om een premisse die de ronde zelf brak. */
/* EEN RIJ UIT HET PLAN DIE NIET LIEP (naherstel 1). `nietGelopen` telt de rijen
   die bij de start `draait` waren en NIET GEDRAAID eindigden (een stap van een
   replay die niet liep). De bewijsladder telt ze als lokaal, dus met
   --eis-schoon laten ze de laag zakken, net als een boom die de ronde zelf
   vuil maakte. */
function eindcode(stand, vuil, vlag, nietGelopen) {
  if (stand === 'GEZAKT') return 1;
  if (stand === 'ONBEWEZEN' && vlag.eisBewezen) return 1;
  if ((vuil > 0 || nietGelopen > 0) && vlag.eisSchoon) return 1;
  return 0;
}

function register(pad) {
  try { return JSON.parse(fs.readFileSync(pad || REGISTER, 'utf8')); } catch (e) { return { poorten: {} }; }
}

/* WAT SCHRIJFT EEN STAP, EN WAT LEEST DE VOLGENDE? Een job is een reeks: in
   ronde.yml schrijft `npm run beproeving` LAATSTE_METING.json, en `npm run norm`
   leest dat bestand een paar stappen later. Draait de producent hier niet in
   dezelfde reeks (gedekt door de gewone ronde, niet lokaal, een ontbrekende
   voorziening), dan leest de lezer hier de ingecheckte of een oude meting. Dat
   is een geldige uitslag van een ander experiment (BEWIJSMACHINE.md par. 6a),
   en die rij heette hier "draait".

   Wie welk register schrijft, staat al op een plek: de tabel van
   scripts/versheid.js (register, de opdracht die hem ververst). Het veld `hoe`
   in een register zelf lezen we hier niet: dat is daar vaak een zin en geen
   opdracht. Een stap schrijft een register als hij hetzelfde doel draait en alle
   argumenten van die opdracht meekrijgt: `dekking.js --lees` schrijft DEKKING.json niet, alleen
   `dekking.js --vastleggen` doet dat. Een lezer leest een register als zijn
   eigen bron de naam als letterlijke tekst noemt. Kan de tabel niet geladen
   worden, dan zakt het plan: onleesbaar is niet afwezig. */
let schrijversGemeten = null;
function schrijvers() {
  if (schrijversGemeten) return schrijversGemeten;
  const uit = [];
  for (const [register, hoe] of require('./versheid.js').REGISTERS)
    uit.push({ register, doel: W.doelVan(hoe).doel, args: alleArgs(hoe, W.doelVan(hoe).opgelost) });
  return (schrijversGemeten = uit);
}
function alleArgs(opdracht, opgelost) {
  return [...new Set(argsVan(opgelost || opdracht).concat(argsVan(opdracht)))];
}
/* EEN SAMENGESTELD npm-SCRIPT SCHRIJFT WAT ZIJN DELEN SCHRIJVEN. Het doel van
   `npm run afbouw:software` is die opdracht zelf (een `&&`-reeks wordt in
   scripts/lib/werkstroom.js niet tot een script herleid), en dan vond de tabel
   hierboven geen schrijver: dat `npm test` erin SUITE.json schrijft, zag deze
   regel niet. De delen worden daarom uit package.json opengevouwen, en een deel
   dat zelf samengesteld is ook, tot vijf lagen diep. Een omhulsel als
   scripts/lokale-toetsomgeving.js, dat zelf een npm-opdracht start, is een
   eigen doel en wordt niet verder geopend. */
function delenVan(gat, diepte) {
  if (!gat.samengesteld) return [gat];
  const naam = /^npm\s+(?:run\s+)?(\S+)/.exec(gat.doel || '');
  const tekst = naam && W.pakketScripts()[naam[1]];
  if (!tekst || (diepte || 0) >= 5) return [];
  return W.opdrachtenUit(tekst).flatMap(({ opdracht }) => {
    const d = W.doelVan(opdracht);
    return delenVan({ doel: d.doel, opdracht, opgelost: d.opgelost, samengesteld: d.samengesteld }, (diepte || 0) + 1);
  });
}
function schrijftRegisters(gat) {
  const uit = new Set();
  for (const deel of delenVan(gat)) {
    if (!deel.doel) continue;
    const args = alleArgs(deel.opdracht, deel.opgelost);
    for (const s of schrijvers()) if (s.doel === deel.doel && s.args.every(a => args.includes(a))) uit.add(s.register);
  }
  return [...uit];
}
const bronnen = new Map();
function leestRegister(doel, register) {
  if (!doel || !/\.js$/.test(doel)) return false;
  if (!bronnen.has(doel)) {
    let bron = '';
    try { bron = fs.readFileSync(path.join(WORTEL, doel), 'utf8'); } catch (e) { /* geen bron: dan leest hij niets */ }
    bronnen.set(doel, bron);
  }
  return new RegExp("['\"`]" + register.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "['\"`]").test(bronnen.get(doel));
}

/* WAT HIER ZOU DRAAIEN, EN IN WELKE VORM. Een matrixstap komt hier al als
   zijn benen binnen (scripts/lib/werkstroom.js, benen()): elk been met zijn
   eigen waarde, of een samenvoeging met --deel=1/1 waar de verdeling
   aantoonbaar een verdeling is. Hier werd eerst ELKE matrixstap het kale doel,
   zonder een enkel argument (`node scripts/desktop-audit.js` voor 1440 en 390).
   Wat niet lokaal is, blijft dat (null). De vorm is doel, argumenten en
   stapomgeving: twee rijen met dezelfde vorm zijn hier een handeling. */
function lokaleVorm(gat, oordeel) {
  if (!oordeel.lokaal) return null;
  const opdracht = gat.opdracht;
  const vorm = vormVan(gat.doel || opdracht, vormArgs(opdracht, gat.opgelost), W.stapOmgeving(gat), gat.werkmap || '',
    W.hakenVan(opdracht, W.pakketScriptsVan(gat.basis || '')));
  return { opdracht, herleid: !!gat.samengevoegd, vorm };
}
/* De omgeving op naam gesorteerd: de volgorde in de YAML of in een stap van de
   Slotsuite maakt geen andere handeling. De haken van npm wel (herstelronde 5):
   `npm run test:deel -- x` bouwt eerst de Rust-motor (pretest:deel), en
   `node scripts/test-runner.js x` niet. Een vorm zonder haken blijft wat hij
   was, zodat de metingen van vorige rondes blijven gelden. */
function vormVan(doel, args, env, werkmap, haken) {
  const omgeving = Object.fromEntries(Object.entries(env || {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  const h = haken || {};
  const namen = (h.voor || []).concat((h.na || []).map(n => '+' + n));
  return doel + '|' + args.join(' ') + '|' + JSON.stringify(omgeving) + '|' + (werkmap || '') + (namen.length ? '|haken:' + namen.join(',') : '');
}

/* `wortel` is de boom waarvan de voorzieningen de stand lezen; standaard deze.

   `voorziening` is wie zegt of een voorziening er is, standaard de echte peiling
   (voorzieningStaat). scripts/bewijsladder.js geeft hier het referentieprofiel
   (eigenaarsbesluit D1): een voorziening is er als een harde laag van de
   Slotsuite haar eist, ook op een machine waar ze nu ontbreekt. Dan vraagt het
   plan de machine niets, ook niet de stand van de codeboom: die is schoon als
   het profiel een schone checkout heeft. De ronde zelf peilt altijd echt.
   `register: false` leest de duur van een vorige ronde niet; dan hangt ook de
   volgorde niet af van wat er op deze machine eerder draaide. */
function plan(opties) {
  const o = opties || {};
  const wortel = o.wortel || WORTEL;
  const gedekt = o.gedekt || gewoneRonde();
  const peil = o.voorziening || module.exports.voorzieningStaat;
  const eerder = o.register === false ? {} : register(o.register).poorten || {};
  const alles = W.poorten({ map: o.map });
  const gekozen = alles.filter(g => {
    if (g.soort !== 'toets') return false;
    if (ALLE || o.alle) return true;
    return (g.aanleiding || []).includes('pull_request');
  }).flatMap(g => W.benen(g));

  const snel = o.snel === undefined ? SNEL : !!o.snel;
  const replays = (ALLE || o.alle) && o.replay !== false ? herspeelJobs(gekozen, o.map) : new Map();
  const replayStand = new Map([...replays].map(([reeks, model]) => [reeks, replayStandVan(model, gekozen, snel, peil, wortel)]));

  /* --snel KIJKT NAAR DE VORM, NIET NAAR DE RIJ. De duur van de vorige ronde
     staat onder de sleutel van een rij (werkstroom, opdracht, omgeving). Een
     tweeling in een andere werkstroom heeft een andere sleutel, en omdat hij
     altijd `dubbel` was, kreeg hij nooit een meting. Sinds `dubbel` alleen naast
     een draaiende tweeling valt, haalde hij de --snel-toets zonder meting en
     draaide de trage poort alsnog. Nu telt de traagste meting van ALLE rijen met
     dezelfde vorm, ook van een rij die later in het plan staat. */
  const vormDuur = new Map();
  if (snel) for (const gat of gekozen) {
    const m = eerder[sleutelVan(gat)];
    if (gat.informatief || !m || !Number.isFinite(m.ms)) continue;
    const lv = lokaleVorm(gat, W.oordeel(gat));
    const was = lv && vormDuur.get(lv.vorm);
    if (lv && (!was || m.ms > was.ms)) vormDuur.set(lv.vorm, { ms: m.ms, waar: gat.werkstroom + ':' + gat.regel });
  }

  const uit = [];
  const gezien = new Set();
  const inrichtingVan = new Map(), vormInrichting = new Map();
  let werkstromenCache = null;
  const stromen = () => werkstromenCache || (werkstromenCache = W.werkstromen(o.map));
  const vormen = new Map();
  /* De codeboom (stempel: server, scripts, public, test, motor, de pakketlijst)
     een keer per plan, en alleen als een rij ernaar vraagt. Faalt git, dan is
     de stand onbekend, en dat telt als niet schoon. */
  let codeboom;
  const codeboomVan = gat => {
    if (codeboom === undefined && o.voorziening) {
      const s = o.voorziening('schone-checkout', gat, false, wortel);
      codeboom = s.er ? { schoon: true, code: [] } : { schoon: null, code: [], hoe: s.hoe };
    } else if (codeboom === undefined) {
      const v = require('./lib/stempel').vuileBoom(wortel);
      codeboom = v ? { schoon: v.code.length === 0, code: v.code.map(r => r.replace(/^\S+\s+/, '')) } : { schoon: null, code: [] };
    }
    return codeboom;
  };
  /* Een stap die als dubbele sleutel uit het plan valt, draait in de reeks van
     zijn eigen job evenmin; hij telt daar als eerdere stap die niet draait. */
  const weggevallen = [];
  const jobVan = gat => gat.werkstroom + ' / ' + gat.job;
  for (const gat of gekozen) {
    /* Een rij die ook los kan, blijft los als de replay hier niet draait: een
       voorziening van de hele job (cargo) mag hem niet uit de ronde halen. */
    const model = replays.get(gat.werkstroom + '#' + gat.job);
    const st = model && replayStand.get(model.reeks);
    if (model && (st.stand === 'draait' || !W.oordeel(gat).lokaal)) { uit.push(replayRij(gat, model, st, eerder)); continue; }
    /* DE INRICHTING VAN DE JOB (herstelronde 5): bouwt hij eerder, en hoe diep
       checkt hij uit. Botst de sleutel met een rij in een job met een andere
       inrichting, dan is het geen dubbele: de tweede krijgt de inrichting in
       zijn sleutel en blijft in het plan. Zonder botsing blijft de sleutel
       wat hij was, zodat de metingen van vorige rondes blijven gelden.
       En wat de job verder vraagt (herstelronde 7): de node van zijn
       setup-node, de browser en de programma's van zijn job (eisenVan). Een
       rij op node 22 viel weg naast dezelfde opdracht op de node van .nvmrc,
       en welke van de twee bleef, besliste de volgorde van de YAML. */
    const kaal = sleutelVan(gat);
    const inrichting = JSON.stringify({ bouw: require('./lib/bouwsel').bouwtVooraf(gat, alles), diepte: W.checkoutDiepte(gat, stromen()),
      eisen: [...new Set(eisenVan(gat))].sort() });
    const sleutel = gezien.has(kaal) && inrichtingVan.get(kaal) !== inrichting ? kaal + ' #inrichting ' + inrichting : kaal;
    if (gezien.has(sleutel)) { weggevallen.push({ gat, sleutel, stand: 'weggevallen', naam: naamVan(gat), doel: gat.doel }); continue; }
    gezien.add(sleutel);
    if (!inrichtingVan.has(kaal)) inrichtingVan.set(kaal, inrichting);
    const oordeel = W.oordeel(gat);
    const meting = eerder[sleutel] || null;
    const rij = { gat, sleutel, naam: naamVan(gat), doel: gat.doel, oordeel, meting,
      omgeving: W.stapOmgeving(gat), stand: null, waarom: null, opdracht: gat.opdracht, herleid: false };

    if (gat.informatief) { rij.stand = 'informatief'; rij.waarom = 'de keten zakt hier zelf niet op (`|| true`)'; uit.push(rij); continue; }

    const lv = lokaleVorm(gat, oordeel);
    if (!lv) { rij.stand = 'niet-lokaal'; rij.waarom = oordeel.reden; uit.push(rij); continue; }
    rij.opdracht = lv.opdracht;
    rij.herleid = lv.herleid;

    if (!ALLES && dektVorm(gedekt, gat, lv.vorm)) {
      rij.stand = 'gedekt'; rij.waarom = 'de gewone ronde draait dit doel al, in deze vorm'; uit.push(rij); continue;
    }
    /* Het doel draait in de gewone ronde, maar niet zo. Hier draait deze vorm
       dan ook niet (--alles draait hem wel): hem naast de vorm van de Slotsuite
       zetten, zou de keten een tweede keer spelen. Hij telt dus niet als lokaal. */
    if (!ALLES && gedekt.has(gat.doel)) {
      rij.stand = 'niet-lokaal'; rij.soortReden = 'andere-vorm';
      rij.waarom = 'andere vorm: de gewone ronde draait ' + gat.doel + ' alleen met andere argumenten, omgeving of werkmap, en deze vorm draait hier niet';
      uit.push(rij); continue;
    }
    if (ALLEEN && !ALLEEN.some(a => raakt(rij, a))) {
      rij.stand = 'overgeslagen'; rij.waarom = 'niet gevraagd (--alleen)'; uit.push(rij); continue;
    }
    if (ZONDER.some(z => raakt(rij, z))) {
      rij.stand = 'overgeslagen'; rij.waarom = 'niet gevraagd (--zonder)'; uit.push(rij); continue;
    }
    const traagst = vormDuur.get(lv.vorm);
    if (snel && traagst && traagst.ms > SNELGRENS) {
      rij.stand = 'overgeslagen';
      rij.waarom = 'vorige ronde ' + duur(traagst.ms) + (meting && meting.ms === traagst.ms ? '' : ' (gemeten op ' + traagst.waar + ', dezelfde vorm)') + ' (--snel)';
      uit.push(rij); continue;
    }
    const mist = eisenVan(gat).map(v => ({ v, s: peil(v, gat, false, wortel) })).filter(x => !x.s.er);
    if (mist.length) {
      rij.stand = 'voorziening'; rij.waarom = mist.map(x => x.s.hoe).join('; '); uit.push(rij); continue;
    }
    /* De invoer van een eerdere stap in deze job die hier niet in de reeks
       draait (zie schrijvers() hierboven). */
    const producent = producentenVan(rij, uit.concat(weggevallen).filter(p => jobVan(p.gat) === jobVan(gat)));
    if (producent.length) { zonderProducent(rij, producent); uit.push(rij); continue; }
    /* EEN PRODUCENT DIE HIER WEL DRAAIT, MAAR OP EEN VUILE CODEBOOM. Dan stempelt
       hij zijn register met boomVuil: true (scripts/lib/stempel.js), en in de
       keten, op een schone checkout, met false. De lezer leest hier dus een ander
       register dan in de keten: `wekkers:vast` weigerde zo met exit 1 na een
       `activering:vast` op een vuile boom, terwijl de keten slaagt. */
    const meelezer = uit.filter(p => jobVan(p.gat) === jobVan(gat) && p.stand === 'draait')
      .map(p => ({ p, registers: schrijftRegisters(p.gat).filter(r => leestRegister(rij.doel, r)) }))
      .filter(x => x.registers.length);
    const codeboom = meelezer.length ? codeboomVan(gat) : null;
    if (codeboom && !codeboom.schoon) {
      rij.stand = 'voorziening';
      rij.producent = meelezer.map(x => ({ rij: x.p.gat.werkstroom + ':' + x.p.gat.regel, doel: x.p.gat.doel,
        stand: x.p.stand, registers: x.registers }));
      rij.waarom = 'producent ' + meelezer.map(x => x.p.gat.werkstroom + ':' + x.p.gat.regel + ' (' + x.p.naam + ')').join(', ') +
        ' schrijft ' + [...new Set(meelezer.flatMap(x => x.registers))].join(', ') + ' hier op ' +
        (codeboom.hoe ? 'een codeboom die niet als schoon telt (' + codeboom.hoe + ')'
          : codeboom.schoon === null ? 'een codeboom waarvan de stand niet te lezen is'
          : 'een vuile codeboom (' + codeboom.code.slice(0, 3).join(', ') + (codeboom.code.length > 3 ? ', ...' : '') + ')') +
        ', dus met boomVuil: true; de keten schrijft hem op een schone checkout';
      uit.push(rij); continue;
    }

    /* Drie scherven, een doel: na de herleiding staat er drie keer dezelfde
       opdracht. Hem drie keer draaien meet niets extra en leest als drie
       poorten. De eerste blijft staan, de rest wijst ernaar.

       PAS HIER, NA ALLE EIGEN TOETSEN, en alleen naar een tweeling die DRAAIT.
       Deze toets stond eerst boven de voorzieningstoets: een tweede stap met
       de vorm van een dockerproef zonder docker heette dan "staat er al", en
       scripts/bewijsladder.js telde dat doel als lokaal. Nu is een rij alleen
       dubbel als haar tweeling hier draait; draait die niet, dan krijgt de rij
       haar eigen stand uit haar eigen voorzieningen. */
    /* Een tweeling heeft ook dezelfde inrichting (herstelronde 5): na een bouw
       of met de hele geschiedenis is dezelfde vorm een andere handeling. */
    const vorm = vormen.has(lv.vorm) && vormInrichting.get(lv.vorm) !== inrichting ? lv.vorm + '|inrichting:' + inrichting : lv.vorm;
    if (!vormInrichting.has(vorm)) vormInrichting.set(vorm, inrichting);
    if (vormen.has(vorm)) {
      const tweeling = vormen.get(vorm);
      rij.stand = 'dubbel'; rij.waarom = 'zelfde vorm als ' + tweeling.gat.werkstroom + ':' + tweeling.gat.regel;
      // Niet opsombaar: een uitvoer van het plan neemt de tweeling niet in zijn geheel mee.
      Object.defineProperty(rij, 'tweeling', { value: tweeling });
      uit.push(rij); continue;
    }
    vormen.set(vorm, rij);
    rij.stand = 'draait';
    uit.push(rij);
  }

  /* DE VOLGORDE: per job, en binnen een job zoals de YAML hem schrijft.

     Een job is een reeks en geen zak: een latere stap leest wat een eerdere
     schreef. In ronde.yml leest `wekkers:vast` ACTIVERING.json, dat
     `activering:vast` een stap eerder ververste. Hier werd eerst alleen op de
     duur van de vorige ronde gesorteerd, en dan draait de snelle lezer voor
     zijn producent en meet hij de stand van vorige week.

     Tussen de jobs eerst de goedkoopste, en een job met een poort die hier nog
     nooit draaide achteraan -- onbekende kosten laten we niet voor het goedkope
     werk staan. MET EEN UITZONDERING: in de keten heeft elke job zijn eigen
     checkout, hier delen ze een werkboom. Schrijft een job een gevolgd register
     dat een poort in een andere job leest (ronde.yml/beproeving schrijft
     ACTIVERING.json, WEKKERS.json en ZAAKWIG.json; `npm run norm` in ci.yml
     leest ze), dan las die poort hier de net geschreven versie zodra de
     schrijvende job goedkoper was. In de keten leest hij de ingecheckte. Dus:
     zo'n lezer, en elke poort die een schone checkout vraagt, gaat voor de job
     die schrijft. Kan dat niet (twee jobs die elkaars register lezen), dan
     draait de lezer die als tweede zou komen niet. */
  const groep = r => r.gat.werkstroom + ' / ' + r.gat.job;
  const kosten = new Map();
  for (const r of uit) if (r.stand === 'draait')
    kosten.set(groep(r), (kosten.get(groep(r)) || 0) + (r.meting ? r.meting.ms : Infinity));
  /* Een herspeelde job schrijft en leest in zijn eigen werkboom: hij raakt de
     registers van deze werkboom niet, en komt achteraan. */
  const draaiend = uit.filter(r => r.stand === 'draait' && !r.reeks);
  const schrijft = new Map();
  for (const r of draaiend) for (const reg of schrijftRegisters(r.gat))
    schrijft.set(groep(r), (schrijft.get(groep(r)) || new Set()).add(reg));
  const geschreven = new Set([...schrijft.values()].flatMap(x => [...x]));
  const leestVan = r => [...geschreven].filter(reg => leestRegister(r.doel, reg));
  const leest = new Map();
  const schoon = new Set();
  for (const r of draaiend) {
    for (const reg of leestVan(r)) leest.set(groep(r), (leest.get(groep(r)) || new Set()).add(reg));
    if ((r.gat.voorzieningen || []).includes('schone-checkout')) schoon.add(groep(r));
  }
  const moetVoor = (b, a) => b !== a && schrijft.has(a) &&
    (schoon.has(b) || [...(leest.get(b) || [])].some(reg => schrijft.get(a).has(reg)));
  const goedkoper = (ga, gb) => {
    const ka = kosten.get(ga) || 0, kb = kosten.get(gb) || 0;
    return ka !== kb ? (ka < kb ? -1 : 1) : (ga < gb ? -1 : ga > gb ? 1 : 0);
  };
  const rest = new Set(draaiend.map(groep));
  const volgorde = [];
  while (rest.size) {
    const vrij = [...rest].filter(g => ![...rest].some(h => moetVoor(h, g)));
    const kies = (vrij.length ? vrij : [...rest]).sort(goedkoper)[0];
    volgorde.push(kies);
    rest.delete(kies);
  }
  for (const g of [...new Set(uit.filter(r => r.stand === 'draait' && r.reeks).map(groep))].sort()) volgorde.push(g);
  const groepPlek = new Map(volgorde.map((g, i) => [g, i]));
  const plek = new Map(uit.map((r, i) => [r, i]));
  const ordenen = () => uit.sort((a, b) => {
    if (a.stand === 'draait' && b.stand !== 'draait') return -1;
    if (b.stand === 'draait' && a.stand !== 'draait') return 1;
    const ga = groep(a), gb = groep(b);
    if (ga !== gb) return a.stand === 'draait' ? groepPlek.get(ga) - groepPlek.get(gb) : goedkoper(ga, gb);
    return (a.gat.regel - b.gat.regel) || (plek.get(a) - plek.get(b));
  });
  ordenen();
  if (herzie(uit)) ordenen();
  /* Ziet de rij public/dist? Alleen als een eerdere stap van zijn job bouwt
     (scripts/lib/bouwsel.js); voerUit zet het bouwsel daarnaar. */
  for (const r of uit) r.bouwVooraf = require('./lib/bouwsel').bouwtVooraf(r.gat, alles);
  /* De weggevallen rijen draaien hier niet apart, maar zijn in de keten een
     eigen rij: scripts/bewijsladder.js zet ze in lokaalNiet waar hun eigen job
     iets anders doet dan hier (herstelronde 6). Niet opsombaar: wie het plan
     afdrukt of draait, ziet ze niet. */
  Object.defineProperty(uit, 'weggevallen', { value: weggevallen });
  return uit;
}

/* DE HERSPEELDE JOBS (scripts/lib/jobreplay.js, eigenaarsbesluit D4), en alleen
   met --alle: een replay bouwt een werkboom, draait npm ci en de hele job, en
   kost zo uren. Een job komt hier alleen als een van zijn poorten los niet kan
   draaien en de job in zijn geheel wel. Elke rij van zo'n job draait dan in de
   replay, als reeks, en nergens los: geen `gedekt`, geen `dubbel` en geen
   producent of lezer van deze werkboom, want de replay schrijft en leest in
   zijn eigen werkboom. Een job die niet herspeelbaar is, blijft precies wat
   hij was. Het plan zegt wat er zou draaien; de replay zelf start pas in
   voerUit, en dan op HEAD. */
function herspeelJobs(gaten, map) {
  const perJob = new Map();
  for (const g of gaten) perJob.set(g.werkstroom + '#' + g.job, (perJob.get(g.werkstroom + '#' + g.job) || []).concat([g]));
  const stromen = new Map(W.werkstromen(map).map(ws => [ws.bestand, ws]));
  const uit = new Map();
  for (const [reeks, lijst] of perJob) {
    if (lijst.every(g => g.informatief || W.oordeel(g).lokaal)) continue;
    const model = JR.herspeelbaar(stromen.get(lijst[0].werkstroom), lijst[0].job, lijst);
    if (model.ja) uit.set(reeks, model);
  }
  return uit;
}
/* Een job draait in zijn geheel of niet: een filter of een ontbrekende
   voorziening geldt voor elke rij ervan. */
function replayStandVan(model, gaten, snel, peil, wortel) {
  const rijen = gaten.filter(g => g.werkstroom + '#' + g.job === model.reeks);
  const als = g => ({ naam: naamVan(g), doel: g.doel, gat: g });
  if (ALLEEN && !rijen.some(g => ALLEEN.some(a => raakt(als(g), a)))) return { stand: 'overgeslagen', waarom: 'niet gevraagd (--alleen)' };
  if (rijen.some(g => ZONDER.some(z => raakt(als(g), z))))
    return { stand: 'overgeslagen', waarom: 'niet gevraagd (--zonder); een herspeelde job draait in zijn geheel of niet' };
  if (snel) return { stand: 'overgeslagen', waarom: 'een herspeelde job draait in zijn geheel, met npm ci en alles erna (--snel)' };
  const mist = model.voorzieningen.map(v => peil(v, rijen.find(g => (g.voorzieningen || []).includes(v)) || rijen[0], false, wortel))
    .filter(s => !s.er);
  return mist.length ? { stand: 'voorziening', waarom: 'de herspeelde job ' + model.reeks + ': ' + mist.map(s => s.hoe).join('; ') }
    : { stand: 'draait', waarom: null };
}
function replayRij(gat, model, st, eerder) {
  const sleutel = sleutelVan(gat);
  const stap = model.stappen.find(s => s.regel === gat.regel) || {};
  const rij = { gat, sleutel, naam: naamVan(gat), doel: gat.doel, oordeel: W.oordeel(gat), meting: eerder[sleutel] || null,
    omgeving: W.stapOmgeving(gat), stand: gat.informatief ? 'informatief' : st.stand,
    waarom: gat.informatief ? 'de keten zakt hier zelf niet op (`|| true`)' : st.waarom, opdracht: gat.opdracht, herleid: false,
    reeks: model.reeks, replay: { reeks: model.reeks, kandidaat: stap.kandidaat || [], standaard: stap.standaard || [] } };
  // Niet opsombaar, net als de tweeling: de uitvoer van het plan neemt het model niet mee.
  Object.defineProperty(rij, 'replayModel', { value: model });
  return rij;
}

/* Wat een rij in deze job eerder schrijft en hij leest, terwijl die eerdere rij
   hier niet in de reeks draait. */
function producentenVan(rij, eerder) {
  return eerder.filter(p => p.stand !== 'draait')
    .map(p => ({ p, registers: schrijftRegisters(p.gat).filter(r => leestRegister(rij.doel, r)) }))
    .filter(x => x.registers.length);
}
function zonderProducent(rij, producent) {
  rij.stand = 'voorziening';
  rij.producent = producent.map(x => ({ rij: x.p.gat.werkstroom + ':' + x.p.gat.regel, doel: x.p.gat.doel,
    stand: x.p.stand, registers: x.registers }));
  rij.waarom = 'producent niet in deze reeks: ' + producent.map(x => x.p.gat.werkstroom + ':' + x.p.gat.regel + ' (' +
    x.p.naam + ', ' + x.p.stand + ') schrijft in de keten ' + x.registers.join(', ') + ' vlak voor deze stap').join('; ') +
    '; hier zou hij de vorige stand lezen';
}

/* DE REGELS DIE OP EEN ANDERE RIJ LEUNEN, TOT ER NIETS MEER VERANDERT.

   De kringregel zette achteraf een draaiende lezer op `voorziening`, en wat in
   het plan op die rij leunde, bleef staan: een `dubbel` naast deze tweeling
   bleef dubbel (en de bewijsladder telde die vorm als lokaal, terwijl hij
   nergens draaide), en een latere stap in dezelfde job die zijn register las,
   bleef draaien en las hier de ingecheckte versie. Hetzelfde na de hercontrole
   in voerUit(). Daarom drie regels in een lus tot een vast punt:
     dubbel     een dubbel waarvan de tweeling niet draait, draait ook niet;
     producent  een rij na een stap in zijn job die hier niet draait en
                schrijft wat hij leest (dezelfde regel als in het plan);
     kring      een lezer na een andere job die zijn register al schreef.
   Een rij gaat alleen van draaien of dubbel naar `voorziening`, nooit terug,
   dus de lus stopt. `vast` zijn de rijen die al gedraaid hebben. */
function herzie(uit, vast) {
  const groep = r => r.gat.werkstroom + ' / ' + r.gat.job;
  let ooit = false;
  for (let veranderd = true; veranderd;) {
    veranderd = false;
    for (const [i, r] of uit.entries()) {
      if ((vast && vast.has(r)) || r.reeks || (r.stand !== 'draait' && r.stand !== 'dubbel')) continue;
      if (r.stand === 'dubbel' && r.tweeling && r.tweeling.stand !== 'draait') {
        r.stand = 'voorziening';
        r.waarom = 'de tweeling ' + r.tweeling.gat.werkstroom + ':' + r.tweeling.gat.regel + ' draait hier niet: ' + r.tweeling.waarom;
        veranderd = true; continue;
      }
      const producent = producentenVan(r, uit.filter(p => groep(p) === groep(r) && p.gat.regel < r.gat.regel));
      if (producent.length) { zonderProducent(r, producent); veranderd = true; continue; }
      if (r.stand !== 'draait') continue;
      const vers = uit.slice(0, i).filter(w => w.stand === 'draait' && !w.reeks && groep(w) !== groep(r))
        .map(w => ({ w, regs: schrijftRegisters(w.gat).filter(reg => leestRegister(r.doel, reg)) })).filter(x => x.regs.length);
      if (!vers.length) continue;
      r.stand = 'voorziening';
      r.producent = vers.map(x => ({ rij: x.w.gat.werkstroom + ':' + x.w.gat.regel, doel: x.w.gat.doel, stand: 'draait', registers: x.regs }));
      r.waarom = 'een andere job schrijft ' + [...new Set(vers.flatMap(x => x.regs))].join(', ') + ' eerder in deze ronde (' +
        vers.map(x => x.w.gat.werkstroom + ':' + x.w.gat.regel).join(', ') + '); de keten leest hier de ingecheckte versie';
      veranderd = true;
    }
    ooit = ooit || veranderd;
  }
  return ooit;
}

function duur(ms) {
  return ms < 1000 ? ms + ' ms' : ms < 60000 ? (ms / 1000).toFixed(1) + ' s'
    : Math.floor(ms / 60000) + 'm ' + Math.round(ms % 60000 / 1000) + 's';
}

/* ==========================================================================
   DE RONDE
   ========================================================================== */
/* WAT DE POORT VAN DEZE MACHINE MEEKRIJGT: de toelaatlijst in
   scripts/lib/kindomgeving.js. Hij woont daar en niet hier, omdat de lokale
   route van de kwalificatie (scripts/kwalificatie.js) dezelfde omgeving aan
   haar stappen geeft, en die zonder deze hele lezer moet kunnen laden. */
const { kindOmgeving } = require('./lib/kindomgeving');

/* In de werkmap van de stap (`working-directory`), zoals de runner hem start. */
/* EEN RAPPORT VAN EEN EERDERE RONDE (herstelronde 8). `npm run
   pr:ready:voorbereiding` (ci.yml:166) hergebruikt
   .release/pr-voorbereiding/rapport.json als de kandidaat gelijk is (commit,
   boom, node, installatie, dag en de namen NODE_*, RTG_* en CI), en dan
   draaien de zes stappen niet. Dat bestand staat in .gitignore, dus
   schone-checkout ziet het niet, en het kan uit de shell van de ontwikkelaar
   komen, met een andere omgeving dan die van het kind. De keten heeft het op
   een schone runner nooit en draait de stappen altijd. Hier draait de rij
   daarom met --opnieuw (scripts/lib/pr-voorbereiding.js slaat dan het
   hergebruik over), en vormTekst zegt het. */
const VERS = Object.freeze({ 'scripts/pr-ready.js': '--opnieuw' });
function argvVan(rij) {
  const w = woorden(rij.opdracht);
  const vlag = VERS[rij.doel];
  if (!vlag || w.includes(vlag)) return w;
  return w[0] === 'npm' && !w.includes('--') ? w.concat(['--', vlag]) : w.concat([vlag]);
}
/* IN EEN EIGEN PROCESGROEP, EN DIE GAAT NA AFLOOP WEG (proefdraai van de
   Slotsuite). spawnSync doodt bij zijn grens alleen het directe kind, en na
   afloop niets: een server die de poort op de achtergrond startte, bleef als
   wees op zijn poort staan (PORT 35173 en 4091), en een volgende poort op die
   poort beproefde dan die wees in plaats van HEAD. De runner van de keten
   ruimt aan het eind van een job alles op. Hier draait de rij daarom via
   scripts/lib/procesgroep.js, net als een herspeelde stap: een eigen groep,
   de grens op de hele groep, een signaal op de ronde gaat door naar de groep,
   en verdwijnt de ronde (ook met SIGKILL), dan gaat de groep mee. Na afloop
   doodt draai() de groep. De uitvoer gaat naar een bestand en niet door een
   pijp: een kleinkind dat de pijp openhoudt, hield spawnSync anders tot de
   grens vast. */
const PROCESGROEP = path.join(__dirname, 'lib', 'procesgroep.js');
const RIJGRENS = 90 * 60 * 1000;
function draai(rij, wortel) {
  const w = argvVan(rij);
  const t0 = Date.now();
  const map = fs.mkdtempSync(path.join(require('os').tmpdir(), 'rtg-rij-'));
  const [log, groepen, uitslag] = ['uit.log', 'groepen', 'uitslag.json'].map(n => path.join(map, n));
  let u = null, uit = '';
  try {
    const fd = fs.openSync(log, 'a');
    try {
      spawnSync(process.execPath, [PROCESGROEP, String(RIJGRENS), groepen, uitslag,
        path.join(wortel || WORTEL, (rij.gat && rij.gat.werkmap) || ''), w[0], ...w.slice(1)],
      { input: JSON.stringify(kindOmgeving(rij)), env: {}, stdio: ['pipe', fd, fd], timeout: RIJGRENS + 30000, killSignal: 'SIGKILL' });
    } finally { fs.closeSync(fd); }
  } finally {
    let lijst = '';
    try { lijst = fs.readFileSync(groepen, 'utf8'); } catch (e) { /* geen groep */ }
    for (const g of lijst.split('\n').map(Number).filter(n => Number.isInteger(n) && n > 1)) try { process.kill(-g, 'SIGKILL'); } catch (e) { /* al weg */ }
    try { u = JSON.parse(fs.readFileSync(uitslag, 'utf8')); } catch (e) { /* geen uitslag */ }
    try { uit = fs.readFileSync(log, 'utf8'); } catch (e) { /* geen uitvoer */ }
    fs.rmSync(map, { recursive: true, force: true });
  }
  const goed = !!u && u.status === 0 && !u.verlopen && !u.onderbroken && !u.fout;
  const waarom = !u ? 'de rij gaf geen uitslag' : u.fout ? u.fout : u.verlopen ? 'de grens van de rij (' + duur(RIJGRENS) + ') is voorbij'
    : u.onderbroken ? 'onderbroken met ' + u.onderbroken : null;
  return { ok: goed, code: u && !waarom && u.status !== null ? u.status : 'afgebroken',
    uit: uit + (waarom ? (uit && !uit.endsWith('\n') ? '\n' : '') + '[ci-lokaal] ' + waarom + '\n' : ''), ms: Date.now() - t0 };
}

/* DE OPDRACHTREGEL VAN EEN RONDE ALS OPTIES VAN plan() (proefdraai van de
   Slotsuite). De bewijsladder telt een rij als lokaal als de Slotsuite hem
   draait, en de Slotsuite draait deze ronde met de vlaggen van haar keten-laag.
   Dan moet de ladder het plan tekenen met diezelfde vlaggen: hij telde met
   alle: true terwijl de laag zonder --alle draaide, en wat alleen onder --alle
   bestaat (de geplande werkstromen, de wachten, de herspeelde jobs van besluit
   D4) heette lokaal zonder dat een lokale ronde het draaide. Alleen --alle
   verandert het plan; --eis-schoon verandert de uitslag en niet het plan. Elke
   andere vlag weigert: --alleen, --zonder en --snel draaien een deel, --alles
   een andere vorm, en --lijst, --json en --controle niets, en dat tekent de
   ladder niet na. */
function planOpties(args) {
  const o = {};
  for (const a of args || []) {
    if (a === '--alle') o.alle = true;
    else if (a !== '--eis-schoon') throw new Error('scripts/ci-lokaal.js ' + a + ': dat plan tekent de bewijsladder niet na');
  }
  return o;
}

/* HOE LANG EEN RONDE MAG DUREN: wat haar rijen samen mogen. Een rij houdt
   RIJGRENS aan (draai hierboven), een herspeelde job de grens van zijn job
   (scripts/lib/jobreplay.js, timeout-minutes of zes uur), en de peiling vlak
   voor een rij de 30 s van voorzieningStaat. Een bovengrens van deze
   implementatie en geen verwachting (tientallen uren, naar wat er hier staat
   en wat de Slotsuite al dekt; 86 uur toen hij erin kwam). Hoe lang een
   volle ronde met --alle duurt, is niet gemeten: de proefdraai telde samen
   ongeveer 143 minuten, waarvan 84 de meetronde, die ook onder --alle niet
   meer draait, en de rest was geen volle ronde (rijen zakten vroeg). De
   keten-laag van de Slotsuite draait zonder --alle en met de grens van elke
   andere stap (naherstel 1 en 2, de grens van scripts/bewijsladder.js); dit
   is wat lezing A hem zou geven, als de eigenaar die kiest. */
function rondeGrens(rijen) {
  const jobs = new Map();
  let ms = 0;
  for (const r of rijen) {
    if (r.stand !== 'draait') continue;
    ms += 30 * 1000;
    if (r.reeks) jobs.set(r.reeks, (r.replayModel && r.replayModel.timeoutMs) || RIJGRENS);
    else ms += RIJGRENS;
  }
  for (const t of jobs.values()) ms += t;
  return ms;
}

/* WELKE BESTANDEN STAAN ER NA AFLOOP ANDERS IN DE BOOM?

   Een poort hoort te KIJKEN, maar een deel van deze poorten SCHRIJFT: de
   ladder, de rolronde en de gluurronde leggen hun uitslag vast in een register
   in de wortel. In de keten is dat prima -- die draait op een wegwerpcheckout.
   Hier blijft het staan, en dan heeft een ronde die niets mocht veranderen
   drie registers herschreven MET DE STEMPEL VAN EEN VUILE WERKBOOM. Dat is
   geen theorie: de eerste ronde hier zette `registersUitVuileBoom` van 2 op 5
   en liet `npm run norm` zakken op zijn eigen bijwerking.

   Hij ruimt niets op -- soms wil je die uitslag juist bewaren. Hij zegt het,
   en dan beslist een mens. */
function boomstand(wortel) {
  const regels = require('./lib/stempel').boomStatus(wortel || WORTEL);
  return regels === null ? null : new Set(regels.map(r => r.pad));
}

function staart(tekst, n) {
  return String(tekst).split('\n').map(s => s.replace(/\x1b\[[0-9;]*m/g, '').trimEnd())
    .filter(s => s.trim()).slice(-(n || 12)).join('\n');
}

/* Een herleide rij zegt in welke vorm hij hier draait: de waarde die de keten
   zelf bij push of workflow_dispatch geeft, en niet die van een pull request. */
function vormTekst(rij) {
  const h = (rij.gat && rij.gat.herleiding) || [];
  return (h.length ? '  (herleid, de ' + h[0].vorm + '-vorm: ' +
    h.map(x => x.naam + '=' + JSON.stringify(x.waarde)).join(', ') + ')' : '') +
    (VERS[rij.doel] ? '  (met ' + VERS[rij.doel] + ': de keten heeft geen rapport van een eerdere ronde)' : '');
}

/* Een been zegt welk been; een samenvoeging zegt over hoeveel benen. */
function matrixTekst(rij) {
  const g = rij.gat || {};
  if (g.samengevoegd) return '  (de keten verdeelt dit over ' + g.samengevoegd.totaal + ' benen; hier in een keer)';
  return g.been ? '  (been ' + Object.entries(g.been).map(([k, v]) => k + '=' + v).join(', ') + ')' : '';
}

function toon(rijen) {
  let werkstroom = null;
  for (const rij of rijen) {
    if (rij.gat.werkstroom !== werkstroom) {
      werkstroom = rij.gat.werkstroom;
      console.log('\n' + K.vet + werkstroom + K.uit + K.dim + '  (' + (rij.gat.aanleiding || []).join(', ') + ')' + K.uit);
    }
    /* Uitlijnen op de ZICHTBARE tekst: een kleurcode telt mee in .length en
       niet in de kolom, dus padEnd over een gekleurde string zet de kolommen
       scheef zodra een stand een andere kleur heeft. */
    const label = { draait: 'draait', gedekt: 'gedekt', dubbel: 'staat er al',
      'niet-lokaal': 'hier niet', voorziening: 'ontbreekt' }[rij.stand] || rij.stand;
    const kleur = rij.stand === 'draait' ? K.groen
      : rij.stand === 'niet-lokaal' || rij.stand === 'voorziening' ? K.geel : K.dim;
    console.log('  ' + rij.naam.padEnd(26) + kleur + label.padEnd(14) + K.uit + K.dim +
      (rij.waarom || rij.opdracht + matrixTekst(rij) + vormTekst(rij) + (rij.reeks ? '  (in de replay van ' + rij.reeks + ')' : '')) + K.uit);
  }
}

function jobsZonderLokaleVorm() {
  /* Een job die uitsluitend een externe action draait (CodeQL) heeft hier geen
     vorm. Dat hoort er hardop bij te staan: anders leest een groene lokale
     ronde als "alles wat de keten doet is hier gedaan". */
  const uit = [];
  for (const ws of W.werkstromen()) {
    if (!ALLE && !(ws.aanleiding || []).includes('pull_request')) continue;
    for (const [jobId, job] of Object.entries(ws.doc.jobs || {})) {
      const stappen = Array.isArray(job.steps) ? job.steps : [];
      if (stappen.some(s => s && typeof s.run === 'string')) continue;
      const extern = stappen.filter(s => s && typeof s.uses === 'string' &&
        !/checkout|setup-node|upload-artifact|download-artifact/.test(s.uses));
      if (extern.length) uit.push({ werkstroom: ws.bestand, job: jobId, acties: extern.map(s => s.uses.split('@')[0]) });
    }
  }
  return uit;
}

/* DE RIJEN IN VOLGORDE UITVOEREN. Apart van ronde(), zodat een toets hem op een
   wegwerprepo kan draaien met een eigen `draai`: de hercontrole hieronder is
   anders alleen te zien in een echte ronde op deze werkboom. */
function voerUit(rijen, opties) {
  const o = opties || {};
  const doe = o.draai || draai;
  const log = o.log || (t => console.log(t));
  const schrijf = o.log || (t => process.stdout.write(t));
  const boek = o.boek || { poorten: {} };
  const vast = new Set();
  const replays = new Map();
  let gezakt = 0, gedraaid = 0, vuil = 0;
  let werkstroom = null;
  /* public/dist zoals de job van de rij het ziet (scripts/lib/bouwsel.js). */
  const bouwsel = require('./lib/bouwsel').perRij(path.join(o.wortel || WORTEL, 'public', 'dist'));
  try {
    for (const rij of rijen) {
      if (rij.gat.werkstroom !== werkstroom) {
        werkstroom = rij.gat.werkstroom;
        log('\n' + K.vet + werkstroom + K.uit);
      }
      if (rij.stand !== 'draait') {
        log('  ' + rij.naam.padEnd(26) +
          (rij.stand === 'gedekt' ? K.dim + 'gedekt door de gewone ronde'
            : rij.stand === 'dubbel' ? K.dim + 'staat hier al in'
              : K.geel + 'NIET GEDRAAID') + K.uit +
          K.dim + '  ' + (rij.waarom || '') + K.uit);
        continue;
      }
      if (rij.reeks) {
        const r = herspeeld(rij, rijen, replays, Object.assign({}, o, { log }));
        gezakt += r.gezakt; gedraaid += r.gedraaid;
        continue;
      }
      /* De boom kan in deze ronde zelf vuil zijn geworden: een eerdere poort schreef
         een register. Een poort die een schone boom vraagt, kijkt daarom vlak
         voor hij draait opnieuw. */
      const nuVuil = (rij.gat.voorzieningen || []).filter(v => v === 'schone-checkout' || v === 'schone-werkboom')
        .map(v => module.exports.voorzieningStaat(v, rij.gat, true, o.wortel)).filter(s => !s.er);
      if (nuVuil.length) {
        rij.stand = 'voorziening';
        vuil++;
        rij.waarom = 'deze ronde maakte de boom vuil: ' + nuVuil.map(s => s.hoe).join('; ');
        log('  ' + rij.naam.padEnd(26) + K.geel + 'NIET GEDRAAID' + K.uit + K.dim + '  ' + rij.waarom + K.uit);
        // Wat op deze rij leunde (een tweeling, een lezer later in de job), draait nu ook niet.
        herzie(rijen, vast);
        continue;
      }
      schrijf('  ' + rij.naam.padEnd(26));
      vast.add(rij);
      let r;
      try { bouwsel.voor(rij.bouwVooraf); r = doe(rij, o.wortel); } finally { bouwsel.na(); }
      gedraaid++;
      boek.poorten[rij.sleutel] = { ms: r.ms, uitslag: r.ok ? 'staat' : 'gezakt', gemeten: new Date().toISOString(), opdracht: rij.opdracht };
      log((r.ok ? K.groen + 'staat' : K.rood + 'GEZAKT (exit ' + r.code + ')') + K.uit + K.dim + '  ' + duur(r.ms) + vormTekst(rij) + K.uit);
      if (!r.ok) {
        gezakt++;
        log(K.dim + staart(r.uit, 14).split('\n').map(s => '    ' + s).join('\n') + K.uit);
      }
    }
  } finally { bouwsel.klaar(); }
  return { gezakt, gedraaid, boek, vuil };
}

/* EEN RIJ VAN EEN HERSPEELDE JOB. De eerste rij van een job speelt de hele job
   (scripts/lib/jobreplay.js); elke rij leest daarna de uitkomst van zijn eigen
   stap. Een stap die niet liep (overgeslagen na een zakker, geannuleerd na de
   tijdslimiet) is nooit `staat` maar NIET GEDRAAID. Een stap zonder poort die
   zakt (npm ci, de checkout, een controle op de kandidaat), laat de job in de
   keten zakken, en telt hier dus ook als gezakt. */
function herspeeld(rij, rijen, replays, o) {
  const log = o.log;
  let gezakt = 0, gedraaid = 0;
  let uitslag = replays.get(rij.reeks);
  if (!uitslag) {
    log('  ' + K.vet + 'herspeeld' + K.uit + K.dim + '  ' + rij.reeks + ' in een wegwerpwerkboom op HEAD (niet-vastgelegd werk doet niet mee)' + K.uit);
    try {
      uitslag = (o.herspeel || JR.speel)(rij.replayModel, { wortel: o.wortel, log: s => log(K.dim + '    ' +
        String(s.naam || s.id || s.soort).padEnd(46) + ' ' + s.outcome + (s.melding ? ' (' + s.melding + ')' : '') + K.uit) });
    } catch (e) { uitslag = { fout: e.message, stappen: [] }; }
    replays.set(rij.reeks, uitslag);
    const poortRegels = new Set(rijen.filter(x => x.reeks === rij.reeks).map(x => x.gat.regel));
    const zonderPoort = uitslag.stappen.filter(s => s.outcome === 'failure' && !poortRegels.has(s.regel));
    /* GEANNULEERD IS GEZAKT (naherstel 1, tegenkeuring). Een job die zijn
       timeout-minutes haalt, eindigt in de keten als cancelled, en dat is geen
       groen. Hier werden zijn rijen NIET GEDRAAID en de ronde ONBEWEZEN, met
       exit 0: de keten-laag stond dan terwijl geen rij liep. */
    const geannuleerd = uitslag.conclusie === 'cancelled' || uitslag.stappen.some(s => s.outcome === 'cancelled');
    if (uitslag.fout || zonderPoort.length || geannuleerd) {
      gezakt += (uitslag.fout ? 1 : 0) + zonderPoort.length + (geannuleerd && !uitslag.fout ? 1 : 0);
      log('  ' + rij.reeks.padEnd(26) + K.rood + 'GEZAKT' + K.uit + K.dim + '  ' + (uitslag.fout ||
        zonderPoort.map(s => (s.naam || s.soort) + ' (' + (s.melding || s.outcome) + ')')
          .concat(geannuleerd ? ['geannuleerd (' + ((uitslag.stappen.find(s => s.outcome === 'cancelled') || {}).melding || 'cancelled') + ')'] : []).join('; ')) + K.uit);
    }
    if (uitslag.map) log(K.dim + '    logs en artefacten: ' + uitslag.map + K.uit);
  }
  const stap = uitslag.stappen.find(s => s.regel === rij.gat.regel);
  if (!stap || !['success', 'failure'].includes(stap.outcome)) {
    rij.stand = 'niet-gedraaid';
    rij.waarom = 'in de replay van ' + rij.reeks + ' ' + (stap ? stap.outcome : 'nooit aan de beurt') + (uitslag.fout ? ': ' + uitslag.fout : '');
    log('  ' + rij.naam.padEnd(26) + K.geel + 'NIET GEDRAAID' + K.uit + K.dim + '  ' + rij.waarom + K.uit);
    return { gezakt, gedraaid };
  }
  gedraaid++;
  if (o.boek) o.boek.poorten[rij.sleutel] = { ms: stap.ms, uitslag: stap.outcome === 'success' ? 'staat' : 'gezakt',
    gemeten: new Date().toISOString(), opdracht: rij.opdracht, reeks: rij.reeks };
  log('  ' + rij.naam.padEnd(26) + (stap.outcome === 'success' ? K.groen + 'staat' : K.rood + 'GEZAKT (' + (stap.melding || 'failure') + ')') +
    K.uit + K.dim + '  ' + duur(stap.ms) + '  (in de replay van ' + rij.reeks + ')' + K.uit);
  if (stap.outcome === 'failure') {
    gezakt++;
    if (stap.log) try { log(K.dim + staart(fs.readFileSync(stap.log, 'utf8'), 14).split('\n').map(s => '    ' + s).join('\n') + K.uit); } catch (e) {}
  }
  return { gezakt, gedraaid };
}

/* `opties` zijn er voor de toetsen (herstelronde 7): de vlaggen, de rijen, de
   draaier, de boom en het register. Zonder opties is het de ronde van de
   opdrachtregel. Zo is te toetsen dat --eis-schoon ook echt gelezen wordt: de
   exitcode en de argumenten van de laag waren getoetst, de draad ertussen
   niet. */
function ronde(opties) {
  const o = opties || {};
  const args = o.argv || process.argv;
  const rijen = o.rijen || plan();
  const extern = o.extern || jobsZonderLokaleVorm();

  if (JSONUIT) {
    console.log(JSON.stringify({ poorten: rijen.map(r => ({ werkstroom: r.gat.werkstroom, regel: r.gat.regel,
      job: r.gat.job, naam: r.naam, doel: r.doel, opdracht: r.opdracht, stand: r.stand, waarom: r.waarom, reeks: r.reeks,
      herleiding: (r.gat.herleiding || []).length ? r.gat.herleiding : undefined, producent: r.producent })),
      zonderLokaleVorm: extern }, null, 2));
    return 0;
  }

  console.log('\n' + K.vet + 'DE KETEN OP DEZE MACHINE' + K.uit + K.dim +
    ' -- afgeleid uit .github/workflows, niet overgetypt' + K.uit);

  if (LIJST) {
    toon(rijen);
    for (const e of extern)
      console.log('\n  ' + K.geel + 'geen lokale vorm' + K.uit + '  ' + e.werkstroom + ' / ' + e.job +
        ': ' + e.acties.join(', ') + ' draait alleen bij GitHub.');
    const telt = rijen.filter(r => r.stand === 'draait').length;
    console.log('\n  ' + telt + ' van de ' + rijen.length + ' poorten zouden hier draaien.\n');
    return 0;
  }

  const voor = boomstand(o.wortel);
  const gepland = new Set(rijen.filter(r => r.stand === 'draait'));
  const boek = register(o.register);
  boek.poorten = boek.poorten || {};
  const { gezakt, gedraaid, vuil } = voerUit(rijen, { boek, wortel: o.wortel, draai: o.draai, log: o.log });

  boek.stempel = new Date().toISOString();
  try { fs.writeFileSync(o.register || REGISTER, JSON.stringify(boek, null, 2) + '\n'); } catch (e) {}

  const na = boomstand(o.wortel);
  const geschreven = voor && na ? [...na].filter(p => !voor.has(p)) : [];
  const nietGedraaid = rijen.filter(r => ['niet-lokaal', 'voorziening', 'overgeslagen', 'informatief', 'niet-gedraaid'].includes(r.stand));
  const dubbel = rijen.filter(r => r.stand === 'dubbel');
  console.log('\n' + K.vet + 'OORDEEL' + K.uit);
  console.log('  gemeten       : ' + gedraaid + ' poorten, ' + gezakt + ' gezakt');
  console.log('  gedekt        : ' + rijen.filter(r => r.stand === 'gedekt').length + ' door de gewone ronde (npm test, npm run check, de a11y-scan)' +
    (dubbel.length ? ', ' + dubbel.length + ' stonden er al in dezelfde vorm in' : ''));
  console.log('  niet gedraaid : ' + nietGedraaid.length + (nietGedraaid.length ? ' -- en dat is geen groen:' : ''));
  for (const r of nietGedraaid) console.log('      ' + r.naam.padEnd(26) + ' ' + K.dim + r.waarom + K.uit);
  for (const e of extern)
    console.log('      ' + (e.job + ' (' + e.werkstroom + ')').padEnd(26) + ' ' + K.dim + e.acties.join(', ') + ' draait alleen bij GitHub' + K.uit);
  if (geschreven.length) {
    console.log('  geschreven    : ' + geschreven.length + ' bestand(en) veranderd door deze ronde -- de keten doet dat op een');
    console.log('                  wegwerpcheckout, hier blijft het staan. Bewaren of terugzetten is een keuze:');
    for (const p of geschreven) console.log('      ' + K.dim + p + K.uit);
  }
  /* HET OORDEEL HEEFT DRIE UITKOMSTEN EN NIET TWEE, en dat verschil komt uit een
     fout die hier op 15 september 2026 echt is gemaakt -- door een lezer van deze
     uitvoer, niet door de code.

     Hierboven staat al "niet gedraaid: N -- en dat is geen groen". Maar het
     OORDEEL eronder keek alleen naar `gezakt`, dus een ronde waarin twintig
     poorten niet draaiden en nul zakten meldde "geen poort gezakt" en gaf exit 0.
     Het proza zei het goede en de exitcode zei het tegenovergestelde; wie het
     laatste leest, leest afwezigheid van falen als bewijs.

     Dat is dezelfde fout die de keten die dag maakte: een geannuleerde CI-run
     heeft geen enkele gezakte job, en las daardoor als "niets rood". Niet
     gemeten is geen goede uitslag (LAT.md regel 12), en een poort bewijst alleen
     zijn eigen bereik (regel 17).

       GEZAKT      een poort is gevallen. Er is iets kapot.
       ONBEWEZEN   niets viel om, maar niet alles is gedraaid. Dit is GEEN groen
                   en ook geen rood -- het is de afwezigheid van een uitspraak.
       BEWEZEN     elke poort die hier hoort te draaien, draaide en staat.

     WAAROM ONBEWEZEN STANDAARD GEEN EXIT 1 GEEFT. Deze draaier is ook het
     gereedschap van een ontwikkelaar die met opzet versmalt (--alleen, --snel).
     Zou hij daarop zakken, dan leert iedereen binnen een week de exitcode te
     negeren, en dan is de strengere stand minder waard dan de oude. Met
     --eis-bewezen zakt hij wel: dat is de stand voor een release-oordeel, waar
     "we hebben het niet gemeten" hetzelfde gewicht hoort te hebben als "het is
     gezakt". */
  const eisBewezen = args.includes('--eis-bewezen');
  const eisSchoon = args.includes('--eis-schoon');
  const onbewezenPoorten = nietGedraaid.length + extern.length;
  const stand = oordeelVan(gezakt, nietGedraaid.length, extern.length);

  boek.oordeel = {
    stand, gezakt, gedraaid,
    nietGedraaid: nietGedraaid.length,
    alleenInDeKeten: extern.length,
    gedekt: rijen.filter(r => r.stand === 'gedekt').length,
    /* Aan WELKE code dit oordeel hangt. Zonder dit is "de ronde stond groen" een
       uitspraak zonder onderwerp -- precies wat scripts/lib/stempel.js voor de
       registers al oplost. */
    commit: (() => { try { return require('./lib/stempel').stempel(); } catch (e) { return null; } })(),
    /* De refs waartegen een rij vergelijkt, en hoe oud ze hier zijn (refStand). */
    basis: [...new Set(rijen.flatMap(r => eisenVan(r.gat)).filter(v => v.startsWith('gitref:')))].sort()
      .map(v => refStand(v.slice(7), o.wortel) || { ref: v.slice(7), sha: null, bijgewerkt: null })
  };

  const kleur = stand === 'GEZAKT' ? K.rood : stand === 'ONBEWEZEN' ? K.geel : K.groen;
  console.log('  OORDEEL       : ' + kleur + stand + K.uit +
    (stand === 'GEZAKT' ? K.rood + '  (' + gezakt + ' poort(en))' + K.uit : '') +
    (stand === 'ONBEWEZEN'
      ? K.dim + '  geen poort gezakt, maar ' + onbewezenPoorten + ' poort(en) leverden hier geen uitspraak' + K.uit
      : ''));
  if (stand === 'ONBEWEZEN') {
    console.log('                  ' + K.dim + 'Afwezigheid van falen is geen bewijs. Draai met --eis-bewezen' +
      '\n                  om hier ook op te zakken.' + K.uit);
  }
  for (const b of boek.oordeel.basis)
    console.log('  basis         : ' + b.ref + ' ' + (b.sha ? b.sha.slice(0, 10) + ', hier bijgewerkt ' + (b.bijgewerkt || 'op een onbekend moment') +
      K.dim + ' (de keten haalt hem vers op)' + K.uit : K.geel + 'bestaat hier niet' + K.uit));
  if (vuil) console.log('  vuil geworden : ' + (eisSchoon ? K.rood : K.geel) + vuil + ' poort(en) draaiden niet omdat deze ronde zelf de boom vuil maakte' +
    (eisSchoon ? ' (--eis-schoon: gezakt)' : '') + K.uit);
  const nietGelopen = rijen.filter(r => gepland.has(r) && r.stand === 'niet-gedraaid').length;
  if (nietGelopen) console.log('  niet gelopen  : ' + (eisSchoon ? K.rood : K.geel) + nietGelopen + ' poort(en) uit het plan liepen niet' +
    (eisSchoon ? ' (--eis-schoon: gezakt)' : '') + K.uit);
  console.log('');

  try { fs.writeFileSync(o.register || REGISTER, JSON.stringify(boek, null, 2) + '\n'); } catch (e) {}

  return eindcode(stand, vuil, { eisBewezen, eisSchoon }, nietGelopen);
}

/* ==========================================================================
   DE CONTROLE -- loopt de lokale ronde niet achter op de keten?

   Twee vragen, en ze zijn allebei een ANDERE dan die van scripts/ci-keten.js
   (dat bewaakt de keten zelf: elke opdracht herkend, elk doel aanwezig).
     1. roept de gewone ronde deze afleiding aan? Zonder dat is dit een script
        dat je met de hand moet aanroepen, en dan is het net zo vergeetbaar als
        de lijst die het vervangt.
     2. draagt elke poort die hier NIET kan draaien een reden? Een lege reden is
        een gat dat als een keuze leest.
   ========================================================================== */
function controle() {
  const fout = [];
  if (!slotsuiteRoeptOns())
    fout.push('de Slotsuite draait scripts/ci-lokaal.js niet -- dan bereikt de gewone ronde de poorten van de keten niet.');
  for (const rij of plan({ gedekt: new Set() })) {
    if (rij.stand === 'niet-lokaal' && !rij.waarom)
      fout.push(rij.gat.werkstroom + ':' + rij.gat.regel + ' ' + rij.naam + ' kan hier niet draaien en zegt niet waarom.');
    if (rij.oordeel.soortReden === 'doel-weg')
      fout.push(rij.gat.werkstroom + ':' + rij.gat.regel + ' ' + rij.oordeel.reden);
  }
  if (fout.length) {
    console.error('De lokale keten loopt achter (' + fout.length + '):');
    fout.forEach(f => console.error(' - ' + f));
    return 1;
  }
  const rijen = plan();
  console.log('De lokale keten staat: ' + rijen.filter(r => r.stand === 'draait').length + ' poorten draaien hier, ' +
    rijen.filter(r => r.stand === 'gedekt').length + ' zitten in de gewone ronde, ' +
    rijen.filter(r => ['niet-lokaal', 'voorziening'].includes(r.stand)).length + ' dragen een reden.');
  return 0;
}

/* De exports EERST: plan() en voerUit() roepen voorzieningStaat, schoneCheckout
   en gitRef via module.exports aan, zodat een toets ze kan vervangen. */
module.exports = { schoneCheckout, voorzieningStaat, npmAnders, vastgelegdeBrowser, gitRef, plan, planOpties, rondeGrens, voerUit, draai, argvVan, vormTekst, kindOmgeving, gewoneRonde, slotsuiteRoeptOns,
  woorden, argsVan, controle, oordeelVan, eindcode, eisenVan, ronde, refStand, REGISTER };

if (require.main === module) process.exitCode = CONTROLE ? controle() : ronde();
