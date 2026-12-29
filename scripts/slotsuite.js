/* ============================================================================
   DE SLOTSUITE -- de laatste die spreekt.

   De Beproeving legt het systeem op de pijnbank: volume, geld, misbruik,
   duurzaamheid, elke route in elke rol met rommel erin. De Keuring kijkt naar
   het geheel: klopt het, is het consistent, kan het beter. De testsuite
   bewijst per onderdeel. De Slotsuite doet ze alle drie achter elkaar, in de
   volgorde waarin ze elkaar het meest opleveren, en velt er één oordeel over.

   En dan het stuk dat een gewone testrun niet heeft: de Slotsuite ONTHOUDT.
   Elke ronde legt zij haar bevindingen naast die van de vorige ronde en ziet
   wat er is opgelost, wat er nieuw bij is gekomen, en -- het belangrijkste --
   wat er blijft staan. Een punt dat rondes overleeft klimt vanzelf naar boven
   in de backlog. Zo hoeft niemand te onthouden wat er nog moet: het systeem
   blijft zichzelf de volgende stap voorstellen.

   DE LAGEN (in deze volgorde, en dat is met opzet):
     1  BOUW         eerst de bundels en hashes vers, zodat alles daarna het
                     echte bouwsel toetst en niet dat van gisteren. Stonden ze
                     niet vers, dan zegt de suite dat -- stil repareren zou de
                     huisregel "bewerk de delen, niet de bundel" uithollen.
     2  POORTEN      goedkoop en hard: syntaxis, huisregels, AST, geheimen.
                     Zakt hier iets, dan is de rest tijdverspilling.
     3  KWALIFICATIE het releaseimage bouwen en bewijzen dat zijn runtimebytes
                     die van HEAD zijn, ook na de afbouw op die bytes met de
                     diensten van de job (scripts/kwalificatie.js --lokaal
                     --afbouw). Voor de keten en de Beproeving, want die
                     schrijven registers in de werkboom, en de kwalificatie
                     eist hem schoon.
     4  TESTS        de testsuite in de vorm van ci.yml: elke scherf, elke
                     ijking en de zware toets als eigen been, de dekkingsvloer
                     over hun lcov, de routejournalen samengevoegd, en de
                     toets-routekaart. Zonder de
                     PostgreSQL-toetsen: die hebben in de keten een eigen job,
                     en hier een eigen laag.
     5  POSTGRES     de PostgreSQL-toetsen in de vorm van ci.yml, met de
                     diensten van hun job (PostgreSQL en Redis) via docker:
                     gestart, gezond afgewacht, en na de stap weer weg.
     6  KETEN        de poorten die GitHub straks draait, hier gedraaid. De lijst
                     komt uit .github/workflows zelf (scripts/ci-lokaal.js), dus
                     een poort die er in de keten bij komt, staat hier vanzelf.
     7  TOEGANKELIJK de a11y-scan over alle schermen, in de vorm van ci.yml: elk
                     deel meet, daarna een oordeel over alle delen samen.
     8  SCHERMEN     de schermtoetsen in de vorm van ci.yml: elk deel in de
                     browser, de journalen samengevoegd, en dan de schermdekking.
     9  DEKKING      de waargenomen endpointdekking en de attributie op het
                     routejournaal en het schermjournaal van deze ronde, en
                     het veranderbereik op die journalen en de duurmeting van
                     elk been ervan.
    10  BEPROEVING   de storm: mega volume, geld op de cent, morele grenzen,
                     herstart, elke route in elke rol, geheugenlek-vloer.
    11  KEURING      het logica-oordeel over het geheel.
    12  RAPPORT      RAPPORT-SLOTSUITE.md in de map van de ronde: uitslag, wat
                     is opgelost sinds de vorige ronde, wat is nieuw, en de
                     backlog op volgorde.
   De suite laat de werkboom zoals hij was (DE BOOM NA EEN LAAG, hieronder).
   Een laag met `eist` draait niet als die voorziening hier ontbreekt: de keten
   zonder origin/main, de toegankelijkheid en de schermtoetsen zonder browser,
   de PostgreSQL-toetsen zonder docker, de kwalificatie zonder docker, zonder
   browser of op een vuile boom (WAT EEN LAAG EIST, hieronder). Dan heet hij
   NIET GEDRAAID, met de reden, en is de ronde niet groen. Een laag met `vers` zakt als zijn
   map er al is, een laag met `diensten` als er een niet gezond start. Wat een
   laag leest, schrijft een laag ervoor in dezelfde ronde. Noemt hij die laag
   in `volgtUit` (de dekking), dan draait hij zonder haar niet en heet hij NIET
   GEDRAAID; anders zakt hij zonder die laag (--snel, --alleen) op zijn invoer.

   DRAAIEN:
     node scripts/slotsuite.js            de hele suite (duurt lang; dat hoort)
     node scripts/slotsuite.js --snel     zonder de PostgreSQL-toetsen, de keten, de schermtoetsen, de dekking, de Beproeving en de kwalificatie
     node scripts/slotsuite.js --alleen=poorten,keuring
   Exitcode 0 = elke gevraagde laag staat; met --snel of --alleen is dat geen
   volle ronde, en het oordeel noemt de harde lagen die niet doorlopen zijn.
   1 = er is iets gezakt of STUK, of een gevraagde harde laag draaide niet.
   2 = zij zelf viel om. */
'use strict';
const fs = require('fs');
const path = require('path');
const slots = require('./lib/voorbereidingsslot');
const voorbereiding = require('./lib/pr-voorbereiding');

const WORTEL = path.join(__dirname, '..');
/* Het geheugen: het rapport zoals het in de repository staat. De volgende
   ronde leest het terug (vorigeRonde); het nieuwe rapport gaat naar de map van
   de ronde (RAPPORT, hieronder). */
const GEHEUGEN = path.join(WORTEL, 'RAPPORT-SLOTSUITE.md');
const argv = process.argv.slice(2);
const SNEL = argv.includes('--snel');
const alleenArg = (argv.find(a => a.startsWith('--alleen=')) || '').slice(9);
const ALLEEN = alleenArg ? alleenArg.split(',').map(s => s.trim()).filter(Boolean) : null;

const K = { dim: '\x1b[2m', groen: '\x1b[32m', rood: '\x1b[31m', geel: '\x1b[33m', vet: '\x1b[1m', uit: '\x1b[0m' };
const kop = t => console.log('\n' + K.vet + t + K.uit + '\n' + K.dim + '-'.repeat(t.length) + K.uit);
const duur = ms => (ms < 1000 ? ms + ' ms' : ms < 60000 ? (ms / 1000).toFixed(1) + ' s' : Math.floor(ms / 60000) + 'm ' + Math.round(ms % 60000 / 1000) + 's');

/* ---------- de lagen ---------- */
const NODE = process.execPath;
/* DE DUURMETING VAN DEZE RONDE, en alleen van deze. De testdraaier VOEGT toe
   aan zijn duurregister (test/toetsnaam.js, O_APPEND) en het standaardpad
   .toetsduur overleeft dus elke eerdere ronde, ook een halve. De
   toets-routekaart leest uit dat register WIE er draaide; met de regels van
   gisteren erbij zou een toets die vandaag niet draaide als "draaide, raakte
   niets" tellen. In CI begint elk been met een leeg register; hier krijgt elk
   been een eigen, nieuw pad in de map van de ronde (toetsenVanKeten). */
/* RONDE is de naam van deze ronde buiten de repository; er staat nog niets,
   en wat een laag daar schrijft, is van deze ronde en van geen andere. */
const RONDE = path.join(require('os').tmpdir(), 'rtg-slotsuite-' + process.pid + '-' + Date.now());
/* De toets-routekaart van de ronde, in de map van de ronde (tegenkeuring ronde
   9). Hij stond ernaast (RONDE + '-toetsroutes.json'): na een gezakte laag
   bleef hij staan terwijl het rapport alleen de map noemde. De testlaag
   schrijft de map al voor hij komt (het journaal en de duurmetingen). */
const RONDE_KAART = path.join(RONDE, 'toetsroutes.json');
/* HET RAPPORT LANDT IN DE MAP VAN DE RONDE (proefdraai van de Slotsuite, 21
   december 2026). Het stond in de werkboom, en elke ronde liet die dus vuil
   achter: een volgende ronde met --alleen=keten of --alleen=kwalificatie
   (schone-checkout) zakte op de suite zelf. Wie deze ronde het geheugen wil
   maken, zet het rapport in de repository en legt het vast. Na een groene
   ronde blijven het rapport en wat de boom terugkreeg staan (BLIJFT), de rest
   van de map gaat weg. */
const RAPPORT = path.join(RONDE, 'RAPPORT-SLOTSUITE.md');
const BLIJFT = ['RAPPORT-SLOTSUITE.md', 'boom'];
/* DE MAP VAN DE RONDE GAAT WEG (herstelronde 6). Wat een laag onder RONDE
   schrijft (journalen, metingen, duurregisters, het bouwsel dat opzij stond),
   bleef na elke ronde in de tijdelijke map staan. Nu ruimt suite() hem op in
   zijn finally, en de haak van een onderbreking ook. Alleen na een gezakte
   laag blijft hij staan, voor wie wil zien wat er gebeurde, en dan zeggen het
   rapport en het slotoordeel waar; en ook als de suite zelf omvalt, want dan
   staat niet vast dat het bouwsel al terug is. Elke laag zet het bouwsel in
   zijn eigen finally terug, dus voor deze opruiming. `behoud` (sinds de
   proefdraai): wat na een groene ronde of een onderbreking blijft staan, het
   rapport en wat de boom terugkreeg; is er niets van, dan gaat de map weg. */
function rondeWeg(behoud) {
  if (!behoud) return fs.rmSync(RONDE, { recursive: true, force: true });
  let namen = [];
  try { namen = fs.readdirSync(RONDE); } catch (e) { return; }
  for (const n of namen) if (!behoud.includes(n)) fs.rmSync(path.join(RONDE, n), { recursive: true, force: true });
  if (!fs.readdirSync(RONDE).length) fs.rmdirSync(RONDE);
}

/* WAT DE TOEGANKELIJKHEID EN DE SCHERMTOETSEN ALLEBEI UIT ci.yml LEZEN: de
   acties van een job, het ene oordeel en de job waar het op wacht, de ene
   download waar dat oordeel op draait, de naam van het artefact van elk been,
   en geen andere upload die onder hetzelfde patroon kan vallen. `weiger` zegt
   van welke laag het is. Een map van de download mag geen . of .. zijn: wat
   een laag daar schrijft, blijft in de map van haar ronde. */
const acties = (job, soort) => ((job && job.steps) || []).filter(s => s && typeof s.uses === 'string' && s.uses.startsWith('actions/' + soort + '@'));
const padVan = s => String((s.with || {}).path || '').replace(/\/+$/, '');
/* WELK GAT VAN DE KETEN EEN STAP HIER IS. Een stap die een functie *VanKeten
   hieronder uit een stap van ci.yml (de beproeving: ronde.yml) afleidt, draagt
   dat gat als derde element mee. scripts/bewijsladder.js leest het
   (eigenaarsbesluit D2, 20 december 2026): de lokale keten kan zo'n rij zelf
   niet draaien (een artefact, een ketenwaarde), of laat hem liggen omdat deze
   laag het doel draait, maar deze laag draait hem in dezelfde vorm, en de afleiding
   weigert, en dan laadt de Slotsuite niet, waar die vorm niet te volgen is.
   Dus ontbreekt hij lokaal niet. Een stap die hier met de hand staat, draagt
   het niet, ook niet als hij hetzelfde script draait; test/ketenlokaal.test.js
   houdt bij welke stappen het merk hebben. */
/* `sluiting`: wat het been laadt en dat een waarde van de runner leest
   (scripts/lib/runnersluiting.js, herstelronde 6). De bewijsladder zet het in
   lokaalNiet, en dan voor het been zoals het hier draait, niet voor de stap
   met al zijn benen samen. Een been zonder zo'n lezing draagt het veld niet. */
const gelijkAan = g => ({ keten: Object.assign({ werkstroom: g.werkstroom, regel: g.regel, doel: g.doel },
  (g.runnerSluiting || []).length ? { sluiting: g.runnerSluiting } : {}) });
/* `speelt`: het bestand dat de laag zelf samenstelt, zoals de shellstap van de
   keten (samenvoegingTussen hieronder houdt die stap tegen het licht). Leest
   het oordeel dat bestand, dan is die producent hier ook aanwezig
   (scripts/lib/werkstroom.js, `producent`, herstelronde 7); een ander bestand
   van een shellstap niet. Dat zijn ALLE producenten van het oordeel, niet
   alleen de laatste: achter de samenvoeging verdween een eerdere stap die
   NORM.json maakt (tegenkeuring ronde 9). */
function oordeelUitKeten(W, poorten, jobs, doel, weiger, speelt) {
  const oordelen = poorten.filter(g => g.doel === doel);
  if (oordelen.length !== 1) weiger(oordelen.length + ' oordeelstappen in plaats van een');
  const oordeel = oordelen[0];
  const keten = W.oordeel(oordeel);
  if (keten.soortReden !== 'artefact') weiger('het oordeel draait in de keten niet op een artefact uit een andere job: ' + (keten.reden || 'het haalt er voor zijn stap geen op'));
  const vreemd = (oordeel.producenten || [oordeel.producent].filter(Boolean)).filter(p => !speelt || p.pad !== speelt);
  const zonder = W.oordeel(Object.assign({}, oordeel, { artefact: false, producent: vreemd[vreemd.length - 1] || null }));
  if (!zonder.lokaal) weiger('het oordeel vraagt meer dan de metingen: ' + zonder.reden);
  const wacht = [].concat(jobs[oordeel.job].needs || []);
  if (wacht.length !== 1) weiger('het oordeel wacht niet op precies een job');
  return { oordeel, wacht: wacht[0] };
}
function downloadVan(job, weiger, kandidaten) {
  const [dl, ...meer] = (kandidaten || acties(job, 'download-artifact')).filter(Boolean);
  const d = (dl && dl.with) || {};
  if (!dl || meer.length || dl.if || d.name || d['merge-multiple'] || d['run-id'] || d['github-token'] ||
      !/^[\w.-]+\*?[\w.-]*$/.test(d.pattern || '') || !/^[\w-][\w.-]*(?:\/[\w-][\w.-]*)*$/.test(d.path || ''))
    weiger('de download is niet een patroon uit deze run, zonder samenvoegen, naar een eigen map');
  return { dl, d, patroon: new RegExp('^' + d.pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\*/g, '.*') + '$') };
}
function namenPerBeen(up, benen, d, patroon, weiger) {
  const namen = new Set();
  return benen.map(g => {
    const naam = String(up.with.name || 'artifact').replace(/\$\{\{\s*matrix\.([A-Za-z_][\w-]*)\s*\}\}/g, (x, n) => (g.been || {})[n] || x);
    if (/\$\{\{/.test(naam) || !patroon.test(naam)) weiger('het artefact ' + naam + ' valt niet onder het patroon ' + d.pattern);
    if (namen.has(naam)) weiger('twee benen uploaden dezelfde naam ' + naam);
    namen.add(naam);
    return naam;
  });
}
/* Elke upload met een naam die onder het patroon kan vallen: die haalt de
   keten ook binnen. Wat voor de eerste expressie staat, moet dan al botsen met
   wat voor de ster staat; anders kan hij het niet zijn. */
function uploadsOnder(jobs, d, patroon) {
  const voor = d.pattern.split('*')[0];
  return Object.entries(jobs).flatMap(([job, j]) => acties(j, 'upload-artifact').map(s => ({ job, s, naam: String((s.with || {}).name || 'artifact') })))
    .filter(({ naam }) => naam.includes('${{') ? naam.split('${{')[0].startsWith(voor) || voor.startsWith(naam.split('${{')[0]) : patroon.test(naam));
}
function geenAndereUpload(jobs, up, d, patroon, weiger) {
  for (const { s, naam } of uploadsOnder(jobs, d, patroon))
    if (s !== up) weiger('een andere upload (' + naam + ') kan ook onder het patroon ' + d.pattern + ' vallen');
}
/* Een been als kale aanroep van zijn doel, direct of via een npm-script dat
   precies dat doel is, met de omgeving van zijn stap. `verboden` zijn de
   paden die de Slotsuite zelf kiest; een been dat ze zet, weigert.

   DE HAKEN VAN npm (herstelronde 5). `npm run test:deel -- ...` draait eerst
   pretest:deel, en dat is `npm run motor:build`: elk been van de keten bouwt
   de Rust-motor van HEAD, en zakt als die niet bouwt. Hier werd het been
   `node scripts/test-runner.js ...` en ging die haak verloren: de benen
   gebruikten wat er toevallig in motor/target stond. Met `metHaken` geeft
   deze functie de haken mee (`haken`), en wat ze van de machine vragen
   (`eist`, cargo); het been speelt ze in dezelfde map en met dezelfde
   omgeving (draai hieronder). Zonder `metHaken` weigert een been met een haak:
   die laag speelt geen haken. Een haak die iets anders draait dan node of
   cargo, weigert ook. */
function kaleAanroep(W, scripts, g, verboden, weiger, metHaken) {
  const o = W.oordeel(g);
  if (!o.lokaal) weiger(g.opdracht + ' kan hier niet draaien: ' + o.reden);
  const w = g.opdracht.split(' ').filter(x => x !== '2>&1');
  const npm = w[0] === 'npm' && w[1] === 'run' && scripts[w[2]] === 'node ' + g.doel && (w.length === 3 || w[3] === '--');
  const args = npm ? w.slice(4) : w[0] === 'node' && w[1] === g.doel ? w.slice(2) : null;
  if (!args || !args.every(a => /^[\w./=-]+$/.test(a))) weiger(g.opdracht + ' is geen kale aanroep van ' + g.doel);
  const env = W.stapOmgeving(g);
  if (verboden.some(k => k in env)) weiger(g.opdracht + ' kiest zelf waar zijn journaal of duurmeting staat');
  const haken = npm ? W.hakenVan(g.opdracht, scripts) : { voor: [], na: [] };
  const namen = haken.voor.concat(haken.na);
  if (namen.length && !metHaken) weiger(g.opdracht + ' draait in npm eerst of daarna ' + namen.join(' en ') + ', en deze laag speelt geen haken');
  const bladeren = namen.flatMap(h => W.bladerenVan('npm run ' + h, scripts));
  const vreemd = bladeren.filter(b => !/^(?:node|cargo)\s/.test(b));
  if (vreemd.length) weiger('een haak van ' + g.opdracht + ' draait ' + vreemd.join('; ') + ', en de Slotsuite weet niet wat dat van de machine vraagt');
  return { args, env, haken: namen.length ? haken : null, eist: bladeren.some(b => /^cargo\s/.test(b)) ? [W.rustVan('')] : [] };
}
/* De samenvoeging: precies een stap tussen de download en `tot`, alleen een
   naam en een blok, zonder ketenwaarde en zonder eigen shell of werkmap, die
   uit de map van de download leest en `bestand` schrijft. */
function samenvoegingTussen(doc, job, dl, tot, d, bestand, wat, weiger) {
  const reeks = job.steps || [];
  const van = reeks.indexOf(dl);
  const tussen = van >= 0 && tot > van ? reeks.slice(van + 1, tot) : [];
  const blok = tussen.length === 1 && typeof tussen[0].run === 'string' ? tussen[0].run : '';
  const schrijft = new RegExp('>>?\\s*' + bestand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w./-])');
  if (!blok || Object.keys(tussen[0]).some(k => k !== 'name' && k !== 'run') || doc.defaults || job.defaults ||
      /\$\{\{|\$\{?GITHUB_|\$\{?RUNNER_/.test(blok) || !blok.includes(d.path + '/') || !schrijft.test(blok))
    weiger('tussen de download en ' + wat + ' staat niet precies een samenvoeging die de journalen uit ' + d.path + ' in ' + bestand + ' zet');
  return blok;
}

/* WAT EEN JOB OP ZIJN MACHINE ZET (herstelronde 4). De keten installeert in
   toetsscherf en schermen met apt coturn en espeak-ng (en in toetsscherf ook
   libxml2-utils en redis-server). test/lib/coturn.js zakt in CI als turnserver
   ontbreekt, en slaat zijn toetsen lokaal over: een been dat hier zonder dat
   programma draait, is een andere handeling (zes rtc-relaytoetsen overgeslagen
   waar de keten ze afdwingt), terwijl het hier gelijkAan heette. Nu eist de
   laag die de benen van zo'n job draait, elk programma dat die job installeert
   (`programma:<naam>`, gepeild door voorzieningStaat in scripts/ci-lokaal.js):
   zonder zakt de laag en draait er niets van, zoals in de keten de job zakt.
   Welk programma een pakket levert, staat in PROGRAMMA. Een pakket dat daar
   niet staat, een inrichting onder een voorwaarde, of een andere regel met
   sudo of apt weigert, en dan laadt de Slotsuite niet. Alleen de
   Microsoft-bron van apt uitzetten (een bron, geen programma) en de
   systeemdienst van een net geinstalleerd pakket uitzetten mogen erbij.

   EN DE NODE. Elke job zet zijn node met actions/setup-node, uit .nvmrc. Een
   been op een andere node is een ander experiment (scripts/lib/jobreplay.js en
   scripts/kwalificatie.js nodeAnders zeggen dat al), dus de laag eist ook die
   versie (`node:<versie>`): de node van de Slotsuite zelf, waarmee elke stap
   start, en die op het PATH van een stap. Een job zonder setup-node, met een
   versie die een expressie is, of met een andere versie dan de andere jobs van
   de laag, weigert: dan is hier niet na te gaan welke node de keten draait. */
const PROGRAMMA = Object.freeze({ 'libxml2-utils': 'xmllint', 'redis-server': 'redis-server', coturn: 'turnserver', 'espeak-ng': 'espeak-ng' });
const APT_BRON = ['for source in /etc/apt/sources.list.d/microsoft*.list /etc/apt/sources.list.d/microsoft*.sources; do',
  'if [ -f "$source" ]; then', 'sudo mv "$source" "${source}.disabled"', 'fi', 'done'].join('\n');
const PAKKET = '[a-z0-9][a-z0-9.+-]*';
/* Een stap die de machine inricht: inrichtingVan leest hem regel voor regel. */
const RICHT_IN = /(?:^|[\s;&|(])(?:sudo|apt-get|apt|dpkg)(?:\s|$)/m;
function nodeVan(job, weiger) {
  const zet = ((job && job.steps) || []).filter(s => s && /^actions\/setup-node@/.test(String(s.uses || '')));
  if (zet.length !== 1) weiger('een job van deze benen zet zijn node niet met precies een setup-node');
  const met = zet[0].with || {};
  const ruw = met['node-version'] !== undefined ? String(met['node-version'])
    : met['node-version-file'] !== undefined ? fs.readFileSync(path.join(WORTEL, String(met['node-version-file'])), 'utf8') : '';
  const versie = ruw.trim().replace(/^v/, '');
  if (!/^\d+(?:\.\d+){0,2}$/.test(versie)) weiger('setup-node zet hier geen versie die de Slotsuite kan nagaan: ' + JSON.stringify(ruw.trim()));
  return versie;
}
function inrichtingVan(jobs, weiger) {
  const eist = new Set();
  const nodes = [...new Set(jobs.filter(Boolean).map(j => nodeVan(j, weiger)))];
  if (nodes.length > 1) weiger('een job van deze benen zet een andere node dan de andere (' + nodes.join(', ') + ')');
  for (const n of nodes) eist.add('node:' + n);
  for (const job of jobs) for (const s of (job && job.steps) || []) {
    if (!s || typeof s.run !== 'string' || !RICHT_IN.test(s.run)) continue;
    const regels = s.run.split('\n').map(r => r.trim()).filter(r => r && !r.startsWith('#'));
    if (regels.join('\n') === APT_BRON) continue;
    if (s.if !== undefined || s['continue-on-error'] !== undefined) weiger('de inrichting ' + JSON.stringify(s.name || regels[0]) + ' staat onder een voorwaarde');
    const pakketten = [];
    for (const r of regels) {
      const m = new RegExp('^sudo apt-get update -qq && sudo apt-get install -y -qq (' + PAKKET + '(?: ' + PAKKET + ')*)$').exec(r);
      const dienst = new RegExp('^sudo systemctl disable --now (' + PAKKET + ') \\|\\| true$').exec(r);
      if (m) pakketten.push(...m[1].split(' '));
      else if (!dienst || !pakketten.includes(dienst[1])) weiger('de job richt zijn machine in met een regel die de Slotsuite niet volgt: ' + r);
    }
    for (const p of pakketten) {
      if (!Object.prototype.hasOwnProperty.call(PROGRAMMA, p)) weiger('de job installeert het pakket ' + p + ', en de Slotsuite weet niet welk programma het levert');
      eist.add('programma:' + PROGRAMMA[p]);
    }
  }
  return [...eist].sort();
}

/* DE TOEGANKELIJKHEID IN DE VORM VAN DE KETEN, gelezen uit ci.yml en niet
   overgetypt. Daar meet elk been van de job `a11y` zijn deel van de schermen
   (scripts/a11y.js --deel=k/4 --meting=..., met A11Y_STRICT=1) en velt de job
   `a11y-oordeel` daarna een keer het oordeel over alle delen samen
   (scripts/a11y-oordeel.js <map> --delen=4). Hier draaide eerst de hele scan in
   een proces dat zelf oordeelde: een andere handeling, zonder de deeltelling en
   zonder de controle dat de delen samen elk scherm zagen. Nu dezelfde benen en
   hetzelfde oordeel, met dezelfde argumenten en omgeving.

   Alleen WAAR de metingen liggen verschilt. De keten uploadt de map van elk
   been als artefact, en de download legt elk artefact in <map>/<naam>/; hier
   schrijft elk been meteen naar die plek, onder RONDE, en leest het oordeel
   dezelfde map als in de keten. Die map staat in `vers`: een oude meting in een
   hergebruikte map kon een verdwenen scherm verbergen.

   Wat hier niet zo is af te leiden, weigert, en dan laadt de Slotsuite niet:
   niet precies een oordeelstap, een oordeel dat meer vraagt dan de metingen
   (een geheim, een ketenwaarde), een been dat hier niet kan draaien, een
   download die geen patroon uit deze run zonder samenvoegen is, een been dat
   niet in het artefact van zijn job schrijft, een artefact dat het patroon mist of dat een
   ander been of een andere upload ook levert, en --delen dat niet het aantal
   benen is. */
function a11yVanKeten(tekst, ronde, naam = 'ci.yml') {
  const W = require('./lib/werkstroom');
  const weiger = t => { throw new Error('de a11y-laag van de Slotsuite volgt niet uit ' + naam + ': ' + t); };
  const jobs = W.ontleed(tekst).jobs || {};
  const poorten = W.poortenVan(naam, tekst);
  const { oordeel, wacht } = oordeelUitKeten(W, poorten, jobs, 'scripts/a11y-oordeel.js', weiger);
  const benen = poorten.filter(g => g.job === wacht && g.doel === 'scripts/a11y.js').flatMap(g => W.benen(g));
  if (!benen.length) weiger('de job ' + wacht + ' meet niets met scripts/a11y.js');
  for (const g of [...benen, oordeel]) {
    if (g !== oordeel && !W.oordeel(g).lokaal) weiger(g.opdracht + ' kan hier niet draaien: ' + W.oordeel(g).reden);
    if (!/^node( [\w./=-]+)+$/.test(g.opdracht)) weiger(g.opdracht + ' is geen kale aanroep van node');
  }
  const { d, patroon } = downloadVan(jobs[oordeel.job], weiger);
  const onder = (woord, map) => { const m = /^(--[\w-]+=)?(.*)$/.exec(woord); return m[2] === map || m[2].startsWith(map + '/') ? m : null; };
  const ups = acties(jobs[wacht], 'upload-artifact').filter(s => benen.every(g => g.opdracht.split(' ').slice(2).some(w => onder(w, padVan(s)))));
  if (ups.length !== 1 || ups[0].if || !/^[\w.-]+$/.test(padVan(ups[0]))) weiger('de metingen van elk been gaan niet in precies een artefact van hun job');
  const up = ups[0];
  const verplaats = (woorden, map, naar) => woorden.map(w => { const m = onder(w, map); return m ? (m[1] || '') + naar + m[2].slice(map.length) : w; });
  const namen = namenPerBeen(up, benen, d, patroon, weiger);
  const stappen = benen.map((g, i) => {
    const [script, ...woorden] = g.opdracht.split(' ').slice(1);
    return ['a11y-scan been ' + (i + 1) + '/' + benen.length,
      [NODE, [script, ...verplaats(woorden, padVan(up), path.join(ronde, d.path, namen[i]))], W.stapOmgeving(g)], gelijkAan(g)];
  });
  geenAndereUpload(jobs, up, d, patroon, weiger);
  const [script, ...leest] = oordeel.opdracht.split(' ').slice(1);
  if (!leest.includes('--delen=' + benen.length)) weiger('--delen van het oordeel is niet het aantal benen (' + benen.length + ')');
  if (!leest.includes(d.path)) weiger('het oordeel leest de map van de download niet');
  stappen.push(['a11y-oordeel', [NODE, [script, ...verplaats(leest, d.path, path.join(ronde, d.path))], W.stapOmgeving(oordeel)], gelijkAan(oordeel)]);
  return { vers: [path.join(ronde, d.path)], stappen, eist: inrichtingVan([jobs[wacht], jobs[oordeel.job]], weiger) };
}

/* DE SCHERMTOETSEN EN HUN OORDEEL IN DE VORM VAN DE KETEN, net zo gelezen. In
   ci.yml draait elk been van de job `schermen` zijn deel van de schermtoetsen
   (npm run e2e -- --deel=k/5, met RTG_E2E_STRICT=1 en RTG_EIS_INFRA=browser) en
   uploadt zijn .schermjournaal. De job `schermen-oordeel` haalt die journalen
   op, voegt ze samen (en zakt op een been dat leeg bleef) en laat
   scripts/schermen.js er een keer over oordelen. Dat oordeel draaide hier
   nergens: de lokale keten kan het niet (het leest een artefact), en de
   schermtoetsen draaide zij samengevoegd, als een ronde met --deel=1/1.

   Nu dezelfde benen met dezelfde argumenten en omgeving (benen() met perBeen,
   scripts/lib/werkstroom.js), dezelfde samenvoeging, letterlijk de stap uit
   ci.yml met `bash -e` zoals de runner een stap zonder `shell:` draait, en
   hetzelfde oordeel. Alleen WAAR de journalen liggen verschilt. Zonder
   RTG_SCHERMJOURNAAL schrijft scripts/e2e.js .schermjournaal in de werkmap, en
   dat uploadt de keten; hier schrijft elk been meteen naar de plek waar de
   download het neerlegt. De samenvoeging draait met RONDE als werkmap, en het
   oordeel leest wat zij daar schreef (--lees), waar schermen.js zonder --lees
   .schermjournaal in de repository leest. Elk been krijgt ook een eigen, nieuwe
   duurmeting (RTG_TOETSDUUR): in de keten begint elk been op een schone
   checkout, en .toetsduur staat daar niet in.

   Wat zo niet af te leiden is, weigert, en dan laadt de Slotsuite niet: een
   oordeel met argumenten of dat meer vraagt dan de journalen, niet precies een
   stap schermtoetsen, een been dat hier niet kan draaien, geen kale aanroep
   van scripts/e2e.js is of zelf kiest waar zijn journaal staat, een werkmap,
   het journaal dat niet in precies een artefact van zijn job gaat, de
   download- en naamcontroles van de a11y-laag, en tussen de download en het
   oordeel iets anders dan precies een samenvoeging die zonder ketenwaarde en
   zonder eigen shell of werkmap uit de download leest en .schermjournaal
   schrijft. */
const JOURNAAL = '.schermjournaal';
/* WAAR EEN BEEN ZIJN DUURMETING SCHRIJFT ALS HET ZELF NIETS KIEST:
   scripts/test-runner.js en scripts/e2e.js schrijven dan .toetsduur in de
   werkmap, en dat bestand uploadt de keten. Hier krijgt elk been een eigen,
   nieuw pad in de ronde (RTG_TOETSDUUR), en een been dat er zelf een kiest,
   weigert (kaleAanroep). Het veranderbereik leest ze allemaal. */
const STANDAARDDUUR = '.toetsduur';
function schermaanroepen(W, benen, weiger) {
  const scripts = W.pakketScripts();
  const draaien = benen.map(g => kaleAanroep(W, scripts, g, ['RTG_SCHERMJOURNAAL', 'RTG_TOETSDUUR'], weiger));
  if (benen.some(g => g.werkmap)) weiger('een stap draait in de keten in een eigen werkmap');
  return draaien;
}
function schermenVanKeten(tekst, ronde) {
  const W = require('./lib/werkstroom');
  const weiger = t => { throw new Error('de schermlaag van de Slotsuite volgt niet uit ci.yml: ' + t); };
  const doc = W.ontleed(tekst);
  const jobs = doc.jobs || {};
  const poorten = W.poortenVan('ci.yml', tekst);
  const { oordeel, wacht } = oordeelUitKeten(W, poorten, jobs, 'scripts/schermen.js', weiger, JOURNAAL);
  if (oordeel.opdracht !== 'node ' + oordeel.doel) weiger('het oordeel is niet de kale meter op het samengevoegde journaal: ' + oordeel.opdracht);
  const gaten = poorten.filter(g => g.job === wacht && g.doel === 'scripts/e2e.js');
  if (gaten.length !== 1) weiger('de job ' + wacht + ' draait de schermtoetsen niet in precies een stap');
  const benen = W.benen(gaten[0], { perBeen: true });
  const draaien = schermaanroepen(W, benen, weiger);
  if (oordeel.werkmap) weiger('een stap draait in de keten in een eigen werkmap');
  const ups = acties(jobs[wacht], 'upload-artifact').filter(s => padVan(s) === JOURNAAL);
  if (ups.length !== 1 || ups[0].if) weiger('de benen uploaden hun ' + JOURNAAL + ' niet in precies een artefact van hun job');
  const up = ups[0];
  const { dl, d, patroon } = downloadVan(jobs[oordeel.job], weiger);
  const namen = namenPerBeen(up, benen, d, patroon, weiger);
  geenAndereUpload(jobs, up, d, patroon, weiger);
  const duurmetingen = benen.map((g, i) => ({ job: wacht, been: g.been || null, pad: path.join(ronde, 'schermduur', 'been-' + (i + 1) + '.toetsduur'), bestand: STANDAARDDUUR }));
  const stappen = draaien.map(({ args, env }, i) => ['schermtoetsen been ' + (i + 1) + '/' + benen.length,
    [NODE, ['scripts/e2e.js', ...args], Object.assign({}, env, {
      RTG_SCHERMJOURNAAL: path.join(ronde, d.path, namen[i], JOURNAAL), RTG_TOETSDUUR: duurmetingen[i].pad })], gelijkAan(benen[i])]);
  /* De samenvoeging: precies de stap tussen de download en het oordeel. */
  const tot = (jobs[oordeel.job].steps || []).findIndex(s => s && typeof s.run === 'string' && s.run.trim() === oordeel.opdracht);
  const blok = samenvoegingTussen(doc, jobs[oordeel.job], dl, tot, d, JOURNAAL, 'het oordeel', weiger);
  stappen.push(['schermjournaal samenvoegen', ['bash', ['-e', '-c', blok], {}, ronde]]);
  stappen.push(['schermdekking', [NODE, [oordeel.doel, '--lees', path.join(ronde, JOURNAAL)], W.stapOmgeving(oordeel)], gelijkAan(oordeel)]);
  return { vers: [path.join(ronde, d.path), path.join(ronde, JOURNAAL), path.join(ronde, 'schermduur')], stappen, duurmetingen,
    eist: inrichtingVan([jobs[wacht], jobs[oordeel.job]], weiger), aanroepen: draaien.map(({ args, env }) => ({ args, env })) };
}

/* DEZELFDE BENEN IN EEN TWEEDE WERKSTROOM. De browsercanary van wacht.yml
   draait de schermtoetsen en de a11y-scan in de benen van ci.yml, op een ander
   moment en op de nieuwste runner. Zijn die benen letterlijk dezelfde (elke
   opdracht, elke omgeving, het oordeel, en wat de job op zijn machine zet), dan
   draait de laag die ze uit ci.yml speelt, ook de gaten van wacht.yml in hun
   vorm; dat gat staat dan in `ook` naast het merk (scripts/lib/ketenmerk.js).
   Wijkt er een af, of is hij niet af te leiden, dan is het een andere handeling
   en staat er niets: de rijen van wacht.yml ontbreken dan lokaal, en de
   bewijsladder zegt dat. test/wachtcanary.test.js zakt als het zover komt. */
function schermtweeling(naam, tekst) {
  const W = require('./lib/werkstroom');
  const weiger = t => { throw new Error('de schermtoetsen van ' + naam + ': ' + t); };
  const gaten = W.poortenVan(naam, tekst).filter(g => g.doel === 'scripts/e2e.js');
  if (gaten.length !== 1) weiger(gaten.length + ' stappen in plaats van een');
  const benen = W.benen(gaten[0], { perBeen: true });
  return { benen, aanroepen: schermaanroepen(W, benen, weiger).map(({ args, env }) => ({ args, env })),
    eist: inrichtingVan([(W.ontleed(tekst).jobs || {})[gaten[0].job]], weiger) };
}
function tweelingen(naam, tekst, ronde, { a11y, schermen }) {
  const gelijk = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const probeer = lees => { try { return lees(); } catch (e) { return { reden: e.message }; } };
  const uit = {};
  const a = probeer(() => a11yVanKeten(tekst, ronde, naam));
  const kaal = l => [l.vers, l.eist, l.stappen.map(st => [st[0], st[1]])];
  if (!a.reden && gelijk(kaal(a), kaal(a11y))) a11y.stappen.forEach((st, i) => { st[2].ook = [a.stappen[i][2].keten]; });
  else uit.a11y = a.reden || 'andere benen, inrichting of oordeel dan ci.yml';
  const e = probeer(() => schermtweeling(naam, tekst));
  if (!e.reden && gelijk([e.aanroepen, e.eist], [schermen.aanroepen, schermen.eist]))
    schermen.stappen.slice(0, e.benen.length).forEach((st, i) => { st[2].ook = [gelijkAan(e.benen[i]).keten]; });
  else uit.schermen = e.reden || 'andere benen of inrichting dan ci.yml';
  return uit;
}

/* DE TESTSUITE IN DE VORM VAN DE KETEN, en de twee meters die haar journaal
   lezen. Gelezen uit ci.yml en niet overgetypt, en wel van achteren naar voren.
   De job `dekking` laat scripts/dekking.js en scripts/attributie.js elk een
   keer twee journalen lezen die andere jobs uploadden. Het schermjournaal komt
   van het schermoordeel (schermenVanKeten hierboven voegt het in RONDE samen).
   Het routejournaal komt van `test-volledig`, en die voegt alleen samen: hij
   haalt elk artefact onder routejournaal-* op en plakt de journalen aan
   elkaar. Wie die schrijft, zeggen de uploads: elk been van `toetsscherf`
   (--deel=k/4) en van `ijkingen` (een ijking per been). Waar `test-volledig`
   verder op wacht met een toetsronde zonder journaal (`zware`, ast-grens),
   hoort ook bij de testsuite en draait hier mee; zijn journaal leest niemand.

   Hier draaide eerst scripts/test-runner.js zonder een enkel argument: een
   ronde die de keten nergens draait. Die nam de PostgreSQL-toetsen mee zonder
   database (ze slaan dan over, en een volle ronde zakt daarop), schreef
   SUITE.json in de repository, en had geen verdeling, geen dekking en niet de
   omgeving van een been (RTG_SNELLE_TOETS, RTG_EIS_INFRA). Nu dezelfde benen
   met dezelfde argumenten en omgeving, dezelfde samenvoeging (letterlijk de
   stap uit ci.yml, met `bash -e`) en dezelfde meters. De PostgreSQL-toetsen
   draaien in de keten in een eigen job (scripts/pgtoetsen.js), en hier dus niet
   in deze laag. Dat de benen samen precies de suite zonder die toetsen zijn,
   neemt deze laag niet aan: test/ketenlokaal.test.js rekent het na met --toon.

   Alleen WAAR iets ligt verschilt. Het journaal van een been staat waar de
   download het neerlegt (RTG_ROUTELOG; in de keten de werkmap van de runner),
   de duurmeting in een eigen, nieuw bestand (RTG_TOETSDUUR), de lcov van
   --dekking in de werkruimte van het been (<ronde>/werkruimte/<been>, met
   daarin het pad dat ci.yml het been geeft, zoals `dekking` in de werkmap van
   de runner), en de attributie gaat met --naar naar de ronde in plaats van in
   de repository. `benen` zegt per been waar die werkruimte is. Een `touch` van het journaal
   na de toetsen staat hier als eigen stap, met dezelfde regel: een ijking die
   geen server start, levert zo eerlijk een leeg journaal. De rest van dat blok
   (de lcov hernoemen voor zijn upload, de gezakte toetsen nog eens tonen)
   draait hier niet in deze afleiding: het hernoemen hoort bij de upload van de
   lcov, en die speelt vloerVanKeten hieronder, voor de dekkingsvloer.

   Wat zo niet af te leiden is, weigert, en dan laadt de Slotsuite niet: een
   meter die niet precies een keer kaal op journalen draait of meer vraagt dan
   die journalen; een journaal dat niet uit precies een upload komt van een job
   waar de meters op wachten; een bron die niet het schermoordeel of een
   samenvoeging is; een samenvoeging die niet precies de stap tussen de download
   en de upload is; een journaal onder het patroon dat niet van precies een
   toetsronde komt in een job waar de samenvoeging op wacht, of dat niet altijd
   wordt geupload; een been dat hier niet kan draaien, een voorziening of eigen
   werkmap vraagt of zelf kiest waar zijn journaal staat; en een regel in de
   stap die iets anders met het journaal doet dan het na de toetsen aanraken. */
const TESTDRAAIER = 'scripts/test-runner.js';
function toetsenVanKeten(tekst, ronde) {
  const W = require('./lib/werkstroom');
  const weiger = t => { throw new Error('de testlaag van de Slotsuite volgt niet uit ci.yml: ' + t); };
  const doc = W.ontleed(tekst);
  const jobs = doc.jobs || {};
  const poorten = W.poortenVan('ci.yml', tekst);
  const scripts = W.pakketScripts();
  const vers = new Set();

  /* De meters, en wat ze lezen. */
  const meters = ['scripts/dekking.js', 'scripts/attributie.js'].map(doel => {
    const gaten = poorten.filter(g => g.doel === doel);
    if (gaten.length !== 1) weiger(gaten.length + ' stappen ' + doel + ' in plaats van een');
    const g = gaten[0];
    const keten = W.oordeel(g);
    if (keten.soortReden !== 'artefact') weiger(doel + ' draait in de keten niet op een artefact uit een andere job: ' + (keten.reden || 'het haalt er voor zijn stap geen op'));
    const zonder = W.oordeel(Object.assign({}, g, { artefact: false }));
    if (!zonder.lokaal) weiger(doel + ' vraagt meer dan de journalen: ' + zonder.reden);
    const w = g.opdracht.split(' ');
    const lees = [];
    let kaal = w[0] === 'node' && w[1] === doel && !g.werkmap;
    for (let i = 2; kaal && i < w.length; i++)
      if (w[i] === '--lees' && /^[\w-][\w.-]*(?:\/[\w.-]+)+$/.test(w[i + 1] || '') && !/(^|\/)\.\.?(\/|$)/.test(w[i + 1])) lees.push(w[++i]);
      else kaal = w[i] === '--schrijf' && doel === 'scripts/attributie.js';
    if (!kaal || !lees.length) weiger(g.opdracht + ' is geen kale meter op journalen');
    return { g, lees, schrijf: w.includes('--schrijf') };
  });
  const J = meters[0].g.job;
  if (meters.some(m => m.g.job !== J)) weiger('de meters staan niet in dezelfde job');
  const wacht = [].concat(jobs[J].needs || []);
  const schermJob = oordeelUitKeten(W, poorten, jobs, 'scripts/schermen.js', weiger, JOURNAAL).oordeel.job;
  const uploads = Object.entries(jobs).flatMap(([job, j]) => acties(j, 'upload-artifact').map(s => ({ job, s, naam: String((s.with || {}).name || 'artifact') })));
  const bronnen = new Map();
  for (const p of new Set(meters.flatMap(m => m.lees))) {
    const dls = acties(jobs[J], 'download-artifact').filter(s => p.startsWith(padVan(s) + '/'));
    const d = (dls.length === 1 && dls[0].with) || {};
    const bestand = p.slice(padVan(dls[0] || {}).length + 1);
    if (dls.length !== 1 || dls[0].if || !/^[\w.-]+$/.test(d.name || '') || d.pattern || d['merge-multiple'] || d['run-id'] || d['github-token'] || bestand.includes('/'))
      weiger(p + ' komt niet uit precies een download van een artefact met een naam uit deze run');
    const ups = uploads.filter(u => u.naam.includes('${{') ? d.name.startsWith(u.naam.split('${{')[0]) : u.naam === d.name);
    if (ups.length !== 1 || ups[0].naam !== d.name || ups[0].s.if || padVan(ups[0].s) !== bestand || !wacht.includes(ups[0].job))
      weiger('het artefact ' + d.name + ' is niet precies een upload van ' + bestand + ' door een job waar ' + J + ' op wacht');
    bronnen.set(p, Object.assign({ bestand }, ups[0]));
  }
  const alle = [...bronnen.values()];
  const scherm = alle.filter(b => b.job === schermJob && b.bestand === JOURNAAL);
  const toets = alle.find(b => !scherm.includes(b));
  if (alle.length !== 2 || scherm.length !== 1 || toets.bestand === JOURNAAL)
    weiger('de meters lezen niet precies het schermjournaal van ' + schermJob + ' en een journaal van de toetsen');

  /* De samenvoeging: de laatste download voor de upload, en precies een stap ertussen. */
  const V = jobs[toets.job];
  const tot = (V.steps || []).indexOf(toets.s);
  const dl = (V.steps || []).slice(0, tot).filter(s => acties({ steps: [s] }, 'download-artifact').length).pop();
  const { d, patroon } = downloadVan(V, weiger, [dl]);
  const samen = samenvoegingTussen(doc, V, dl, tot, d, toets.bestand, 'de upload', weiger);
  const samengevoegd = path.join(ronde, toets.bestand);
  vers.add(path.join(ronde, d.path)).add(samengevoegd);

  /* De benen: elke toetsronde in een job waar de samenvoeging op wacht. */
  const makers = uploadsOnder(jobs, d, patroon);
  const wachtV = [].concat(V.needs || []);
  if (!makers.length || new Set(makers.map(m => m.job)).size !== makers.length || makers.some(m => !wachtV.includes(m.job)))
    weiger('niet elk journaal onder ' + d.pattern + ' komt van een eigen job waar ' + toets.job + ' op wacht');
  const stappen = [], duren = [], duurmetingen = [], benenUit = [];
  const hakenEist = new Set();
  for (const job of wachtV) {
    const gaten = poorten.filter(g => g.job === job && g.doel === TESTDRAAIER);
    const maker = makers.find(m => m.job === job);
    if (!gaten.length && !maker) continue;
    if (gaten.length !== 1) weiger('de job ' + job + ' draait de toetsen niet in precies een stap');
    const g = gaten[0];
    let pad = '', aanraken = [];
    if (maker) {
      pad = padVan(maker.s);
      if ((maker.s.if && String(maker.s.if).trim() !== 'always()') || !/^(?!\.\.?$)[\w.-]+$/.test(pad))
        weiger('de job ' + job + ' uploadt zijn journaal niet altijd, of niet als een bestand in de werkmap');
      if ((g.env || {}).RTG_ROUTELOG !== '${{ github.workspace }}/' + pad || g.werkmap)
        weiger('de toetsen van ' + job + ' schrijven hun journaal niet in het bestand dat de job uploadt');
      const blokken = (jobs[job].steps || []).filter(s => s && typeof s.run === 'string' && (typeof s.name === 'string' ? s.name : '(zonder naam)') === g.stap);
      const regels = blokken.length === 1 ? blokken[0].run.split('\n').map(r => r.trim()).filter(r => r && !r.startsWith('#')) : [];
      const draaier = regels.findIndex(r => r.includes(g.opdracht));
      if (draaier < 0 || regels.some(r => /(^|[;&|(]\s*)(cd|pushd|popd)\b/.test(r))) weiger('de stap van ' + job + ' is niet te volgen: de draaier niet gevonden, of een andere map');
      aanraken = regels.filter(r => r.includes(pad) || r.includes('RTG_ROUTELOG'));
      if (regels.some((r, i) => aanraken.includes(r) && (r !== 'touch ' + pad || i < draaier)))
        weiger('de stap van ' + job + ' doet met zijn journaal iets anders dan het na de toetsen aanraken');
    }
    const zonder = Object.assign({}, g, { env: Object.fromEntries(Object.entries(g.env || {}).filter(([k]) => !maker || k !== 'RTG_ROUTELOG')) });
    const benen = W.benen(zonder, { perBeen: true });
    const draaien = benen.map(b => kaleAanroep(W, scripts, b, ['RTG_ROUTELOG', 'RTG_TOETSDUUR'], weiger, true));
    const namen = maker ? namenPerBeen(maker.s, benen, d, patroon, weiger) : [];
    benen.forEach((b, i) => {
      const { args, env, haken, eist } = draaien[i];
      for (const e of eist) hakenEist.add(e);
      /* Wat een been vraagt, mag alleen komen uit zijn haken of uit de inrichting
         van zijn job: die eist de laag. Een programma dat de job met apt neerzet,
         vraagt een been sinds herstelronde 6 zelf, als wat het laadt pas zonder
         dat programma op een waarde van de runner beslist (test/lib/coturn.js,
         scripts/lib/runnersluiting.js). */
      const inJob = inrichtingVan([jobs[job]], weiger).filter(v => v.startsWith('programma:'));
      if ((b.voorzieningen || []).some(v => !eist.includes(v) && !inJob.includes(v)) || b.werkmap)
        weiger(b.opdracht + ' vraagt een voorziening of een eigen werkmap, en de testlaag eist alleen wat zijn haken en de inrichting van zijn job vragen');
      const id = [job, ...Object.values(b.been || {})].join('-');
      const werkruimte = path.join(ronde, 'werkruimte', id);
      let dekking = null;
      const woorden = args.map(a => {
        if (!a.startsWith('--dekking')) return a;
        if (!/^--dekking=[\w-][\w.-]*$/.test(a) || dekking !== null) weiger(a + ' is geen map voor de dekking, of niet de enige');
        vers.add(path.join(ronde, 'werkruimte'));
        dekking = a.slice(10);
        return '--dekking=' + path.join(werkruimte, dekking);
      });
      benenUit.push({ job, been: b.been || null, id, stap: g.stap, opdracht: b.opdracht, werkruimte, dekking });
      const journaal = maker ? path.join(ronde, d.path, namen[i], pad) : path.join(ronde, 'losse-journalen', id, '.routejournaal');
      const duur = path.join(ronde, 'toetsduur', id + '.toetsduur');
      vers.add(path.join(ronde, 'toetsduur'));
      if (!maker) vers.add(path.join(ronde, 'losse-journalen'));
      duren.push(duur);
      duurmetingen.push({ job, been: b.been || null, pad: duur, bestand: STANDAARDDUUR });
      const stap = [NODE, [TESTDRAAIER, ...woorden], Object.assign({}, env, { RTG_ROUTELOG: journaal, RTG_TOETSDUUR: duur })];
      if (haken) stap.push(undefined, undefined, haken);
      stappen.push(['toetsen ' + id, stap, gelijkAan(b)]);
      for (const r of aanraken) stappen.push(['journaal aanraken ' + id, ['bash', ['-e', '-c', r], {}, path.dirname(journaal)]]);
    });
  }
  stappen.push(['routejournaal samenvoegen', ['bash', ['-e', '-c', samen], {}, ronde]]);

  /* De meters, in hun volgorde in ci.yml, op de journalen van deze ronde. */
  const lokaalVan = p => bronnen.get(p) === scherm[0] ? path.join(ronde, JOURNAAL) : samengevoegd;
  const attributie = path.join(ronde, 'ATTRIBUTIE.json');
  const metingen = meters.sort((a, b) => a.g.regel - b.g.regel).map(m => [path.basename(m.g.doel, '.js'), [NODE, [m.g.doel,
    ...m.lees.flatMap(p => ['--lees', lokaalVan(p)]),
    ...(m.schrijf ? ['--schrijf', '--naar', attributie] : [])], W.stapOmgeving(m.g)], gelijkAan(m.g)]);
  return { vers: [...vers], stappen, duren, duurmetingen, benen: benenUit, journaal: samengevoegd,
    eist: [...new Set(inrichtingVan([...new Set(benenUit.map(b => b.job))].map(j => jobs[j]).concat([V]), weiger).concat([...hakenEist]))].sort(),
    meters: { vers: [attributie], stappen: metingen, job: J, journalen: Object.fromEntries([...bronnen.keys()].map(p => [p, lokaalVan(p)])),
      eist: inrichtingVan([jobs[J]], weiger) } };
}
/* DE DEKKINGSVLOER IN DE VORM VAN DE KETEN (stap 15). In ci.yml draait de job
   `test-volledig` scripts/dekkingsvloer.js --scherven 4 op de map waar een
   download alles onder dekking-* neerlegt, samengevoegd (merge-multiple). Wat
   daar binnenkomt, uploaden de benen van de toetsscherven en de ijkingen: hun
   lcov, nadat hun run-blok elk bestand met het nummer van de scherf of de
   naam van de ijking heeft hernoemd. Hier draaide die vloer nergens: de lokale
   keten haalt geen artefact op. De analyse stelde een volle ronde zonder
   --scherven 4 voor; dat is een andere meting (ci.yml zegt het zelf, vlak
   boven de stap), dus die vorm staat hier niet.

   Nu de stap zelf, op de lcov van de benen die de testlaag hierboven al
   draait (toetsenVanKeten): geen tweede ronde, wel elk been apart. Drie
   stappen, na de benen en, net als in test-volledig, voor het samenvoegen van
   de routejournalen:
     hernoemen   per been letterlijk de lussen uit zijn run-blok, met het been
                 ingevuld, in de werkruimte van dat been (bash -e, zoals de
                 runner een run-blok zonder shell draait);
     ophalen     de uploads en de download in een keer, zoals de tabellen van
                 scripts/lib/jobgraaf.js ze lezen: elk artefact uit de
                 werkruimte van zijn been, alles of niets, naar een nieuwe map
                 van de ronde;
     de vloer    met de argumenten van ci.yml, en alleen --map erbij: de map
                 van die download. Zonder map leest de vloer dekking-scherven
                 in de werkboom, en daar hoort niets van deze ronde te staan.
   Alleen WAAR de lcov ligt verschilt; de bestanden en hun namen zijn die van
   de keten. `ophalen` draait als `node -e`: het is geen mechanisme van de
   keten, en scripts/bewijsladder.js telt een stap met een script als doel.

   Wat zo niet af te leiden is, weigert, en dan laadt de Slotsuite niet: niet
   precies een stap van de vloer, of een die meer vraagt dan de lcov; andere
   argumenten dan --scherven <n> (een eigen map, een inventaris in de
   werkboom); een voorwaarde, eigen shell of werkmap; een checkout met een
   eigen pad; geen download vlak voor de vloer, of een naar een andere map dan
   de vloer leest; een download die niet elke run dezelfde uploads ophaalt
   (jobgraaf.js makersVan: een upload van een job waar test-volledig niet op
   wacht, een upload onder een voorwaarde); een maker waarvan de testlaag niet
   precies de benen van zijn matrix heeft, of een been met een andere opdracht
   dan in ci.yml of zonder eigen dekking (geen volle ronde als maker); een
   upload buiten de map van de dekking van het been; een andere stap tussen
   de toetsen en de upload; en een regel in het run-blok die met die map iets
   anders doet dan na de toetsen elk bestand hernoemen. */
const VLOER = 'scripts/dekkingsvloer.js';
const JOBGRAAF = path.join(__dirname, 'lib', 'jobgraaf.js');
function hernoemenUit(regels, draaier, dekking, weiger) {
  const D = dekking.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const raakt = new RegExp('(^|[\\s"\'=(])' + D + '(?=$|[\\s"\'/;)])');
  const lussen = [];
  for (let i = 0; i < regels.length; i++) {
    if (i === draaier) continue;
    const kop = new RegExp('^for ([A-Za-z_]\\w*) in ' + D + '\\/[\\w.*?-]+; do$').exec(regels[i]);
    if (kop && i > draaier) {
      const v = kop[1];
      const mv = new RegExp('^mv "\\$' + v + '" "\\$\\{' + v + '%(\\.[\\w.]+)\\}((?:[\\w.-]|\\$\\{\\{\\s*matrix\\.[A-Za-z_][\\w-]*\\s*\\}\\})+)\\1"$');
      if (!mv.test(regels[i + 1] || '') || regels[i + 2] !== 'done') weiger('het run-blok doet met ' + dekking + ' iets anders dan elk bestand hernoemen: ' + regels.slice(i, i + 3).join(' | '));
      lussen.push(regels[i], regels[i + 1], regels[i + 2]);
      i += 2;
      continue;
    }
    if (raakt.test(regels[i])) weiger('het run-blok doet met ' + dekking + ' iets anders dan na de toetsen elk bestand hernoemen: ' + regels[i]);
  }
  return lussen.join('\n');
}
function vloerVanKeten(tekst, ronde, toetsen) {
  const W = require('./lib/werkstroom');
  const G = require('./lib/jobgraaf');
  const weiger = t => { throw new Error('de dekkingsvloer van de Slotsuite volgt niet uit ci.yml: ' + t); };
  const doc = W.ontleed(tekst);
  const jobs = doc.jobs || {};
  const poorten = W.poortenVan('ci.yml', tekst);
  const gaten = poorten.filter(g => g.doel === VLOER);
  if (gaten.length !== 1) weiger(gaten.length + ' stappen ' + VLOER + ' in plaats van een');
  const g = gaten[0];
  const keten = W.oordeel(g);
  if (keten.soortReden !== 'artefact') weiger('de vloer draait in de keten niet op een artefact uit een andere job: ' + (keten.reden || 'hij haalt er voor zijn stap geen op'));
  const zonder = W.oordeel(Object.assign({}, g, { artefact: false }));
  if (!zonder.lokaal) weiger('de vloer vraagt meer dan de lcov: ' + zonder.reden);
  const job = jobs[g.job];
  const reeks = job.steps || [];
  const stap = reeks.find(s => s && typeof s.run === 'string' && W.opdrachtenUit(s.run).some(x => x.opdracht === g.opdracht));
  if (!stap || W.opdrachtenUit(stap.run).length !== 1 || stap.if !== undefined || stap.shell !== undefined ||
      stap['working-directory'] !== undefined || job.defaults || doc.defaults || g.werkmap)
    weiger('de stap is niet precies ' + g.opdracht + ', zonder voorwaarde, eigen shell of werkmap');
  const woorden = g.opdracht.split(' ');
  const args = woorden.slice(2);
  if (woorden[0] !== 'node' || woorden[1] !== VLOER || args.length % 2 ||
      args.some((a, i) => i % 2 ? !/^[1-9]\d*$/.test(a) : a !== '--scherven'))
    weiger(g.opdracht + ' geeft de vloer meer dan alleen --scherven <n>: een eigen map of een inventaris is een andere stap');
  const checkout = reeks.filter(s => s && typeof s.uses === 'string' && /^actions\/checkout@/.test(s.uses.trim()));
  if (checkout.length !== 1 || ((checkout[0].with || {}).path !== undefined) || reeks.indexOf(checkout[0]) > reeks.indexOf(stap))
    weiger('de job checkt de repository niet precies een keer in de wortel uit voor de vloer');
  const dl = reeks[reeks.indexOf(stap) - 1];
  if (!dl || typeof dl.uses !== 'string' || !/^actions\/download-artifact@/.test(dl.uses.trim()) || dl.if !== undefined)
    weiger('er staat geen download zonder voorwaarde vlak voor de vloer');
  let m;
  try { m = G.makersVan(doc, g.job, dl); } catch (e) { weiger(e.message); }
  const standaard = require('./dekkingsvloer').STANDAARDMAP;
  if (m.download.pad !== standaard) weiger('de download legt de lcov in ' + m.download.pad + ', en de vloer leest zonder map ' + standaard);

  const doel = path.join(ronde, m.download.pad);
  const sleutel = b => JSON.stringify(Object.entries(b || {}).sort());
  const stappen = [], artefacten = [];
  for (const mk of m.makers) {
    const eigen = (toetsen.benen || []).filter(b => b.job === mk.job);
    if (eigen.length !== mk.benen.length || mk.benen.some(x => eigen.filter(b => sleutel(b.been) === sleutel(x.been)).length !== 1))
      weiger('de keten haalt ' + mk.benen.map(x => x.naam).join(', ') + ' op van ' + mk.job + ', en de testlaag heeft daar ' +
        (eigen.map(b => b.id).join(', ') || 'geen been'));
    const namen = [...new Set(eigen.map(b => b.stap))];
    const ci = poorten.filter(p => p.job === mk.job && p.doel === TESTDRAAIER && p.stap === namen[0]);
    const run = (jobs[mk.job].steps || []).filter(s => s && typeof s.run === 'string' && (typeof s.name === 'string' ? s.name : '(zonder naam)') === namen[0]);
    if (namen.length !== 1 || ci.length !== 1 || run.length !== 1) weiger('de benen van ' + mk.job + ' komen niet uit precies een stap met de toetsen');
    /* Het journaalpad is een ketenwaarde naast de matrix, en dan splitst
       W.benen niet; de testlaag laat het om dezelfde reden weg (en toetst het
       daar). Alleen dat pad, en alleen in die vorm: elke andere waarde laat
       het gat heel, en dan weigert de vergelijking hieronder. */
    const journaal = v => typeof v === 'string' && /^\$\{\{ github\.workspace \}\}\/[\w.-]+$/.test(v);
    const ciBenen = W.benen(Object.assign({}, ci[0], { env: Object.fromEntries(Object.entries(ci[0].env || {})
      .filter(([k, v]) => k !== 'RTG_ROUTELOG' || !journaal(v))) }), { perBeen: true });
    const D = eigen[0].dekking;
    for (const b of eigen) {
      const c = ciBenen.find(x => sleutel(x.been) === sleutel(b.been));
      if (!c || c.samengevoegd || c.opdracht !== b.opdracht)
        weiger('het been ' + b.id + ' draait een andere opdracht dan in ci.yml (' + b.opdracht + '): een volle of samengevoegde ronde is geen maker van ' + mk.job);
      if (!b.dekking || b.dekking !== D || !b.werkruimte || !b.werkruimte.startsWith(ronde + path.sep))
        weiger('het been ' + b.id + ' schrijft zijn dekking niet in een eigen werkruimte van deze ronde');
    }
    for (const p of mk.upload.paden) {
      const d = p.split('/');
      if (d.length !== 2 || d[0] !== D) weiger('de upload van ' + mk.job + ' haalt ' + p + ' op, buiten de dekking van het been (' + D + ')');
    }
    const stappenJob = jobs[mk.job].steps;
    const ri = stappenJob.indexOf(run[0]), ui = stappenJob.indexOf(mk.stap);
    if (ui < ri || stappenJob.slice(ri + 1, ui).some(s => !s || typeof s.uses !== 'string' || !/^actions\/upload-artifact@/.test(s.uses.trim())))
      weiger('tussen de toetsen van ' + mk.job + ' en de upload ' + mk.upload.naam + ' staan niet alleen andere uploads');
    if (run[0].shell !== undefined || run[0]['working-directory'] !== undefined || jobs[mk.job].defaults)
      weiger('de toetsen van ' + mk.job + ' draaien met een eigen shell of werkmap');
    const regels = run[0].run.split('\n').map(r => r.trim()).filter(r => r && !r.startsWith('#'));
    const draaier = regels.findIndex(r => r.includes(ci[0].opdracht));
    if (draaier < 0) weiger('de toetsen van ' + mk.job + ' staan niet in het run-blok');
    const lussen = hernoemenUit(regels, draaier, D, weiger);
    for (const x of mk.benen) {
      const b = eigen.find(y => sleutel(y.been) === sleutel(x.been));
      const blok = G.vulMatrix(lussen, x.been);
      if (/\$\{\{/.test(blok)) weiger('het hernoemen van ' + b.id + ' leest een waarde die niet uit te rekenen is');
      if (blok) stappen.push(['dekking hernoemen ' + b.id, ['bash', ['-e', '-c', blok], {}, b.werkruimte]]);
      artefacten.push({ naam: x.naam, wortel: b.werkruimte, paden: mk.upload.paden, verborgen: mk.upload.verborgen, geenBestanden: mk.upload.geenBestanden });
    }
  }
  const spec = { ronde, doel, samen: m.download.samen, artefacten };
  stappen.push(['dekking ophalen', [NODE, ['-e', `require(${JSON.stringify(JOBGRAAF)}).opdracht(process.argv[1])`, JSON.stringify(spec)], {}]]);
  stappen.push(['dekkingsvloer', [NODE, [VLOER, ...args, '--map', doel], W.stapOmgeving(g)], gelijkAan(g)]);
  return { vers: [doel], stappen, eist: inrichtingVan([job], weiger) };
}

/* DE POSTGRESQL-TOETSEN IN DE VORM VAN DE KETEN (eigenaarsbesluit D6, 20
   december 2026). In ci.yml draait de job `keuringen` scripts/pgtoetsen.js met
   twee diensten, PostgreSQL en Redis, die de runner voor de eerste stap start
   en gezond afwacht. Hier draaiden die toetsen nergens: de testlaag laat ze
   bewust weg, en de lokale keten kan de stap niet draaien (een ketenwaarde in
   de omgeving, en geen database).

   Nu dezelfde stap met dezelfde diensten. De diensten leest
   scripts/lib/werkstroom.js (dienstenVan) uit de job, met image, omgeving,
   poorten en gezondheid, en scripts/lib/diensten.js start ze, wacht tot docker
   ze gezond noemt en ruimt ze na de stap op, ook als die zakt (suite()
   hieronder). Er staat hier dus geen image: de PG19-overgang in ci.yml is
   vanzelf de overgang hier. Het run-blok draait letterlijk met `bash -e`: de
   export van RTG_TOETSBRON, en dan de toetsen, met `exec` op de node van de
   Slotsuite (en dezelfde node vooraan in PATH, zodat de export hem ook
   gebruikt). De omgeving is die van de stap, met `${{ github.workspace }}`
   ingevuld als de wortel van deze werkboom (metWerkruimte), en de duurmeting
   (RTG_TOETSDUUR) in een nieuw bestand van deze ronde: in de keten begint de
   checkout zonder .toetsduur, en hier groeit dat bestand over elke ronde
   heen.

   PostgreSQL en Redis zijn daarmee GEEN voorziening van het referentieprofiel
   (scripts/bewijsladder.js). De laag eist docker; de diensten start zij zelf,
   alleen voor haar eigen stap, en daarna zijn ze weg. Een rij van de lokale
   keten die een database vraagt, heeft er in geen enkele ronde een, en mag
   dus niet tellen alsof hij er een had. Een laag die PostgreSQL zou `eisen`,
   zakte bovendien altijd: laagMist peilt voor de laag begint.

   Wat zo niet af te leiden is, weigert, en dan laadt de Slotsuite niet: niet
   precies een stap scripts/pgtoetsen.js; diensten die werkstroom.js geen
   dienst noemt; een voorwaarde op de stap; een run-blok dat iets anders doet
   dan een export van een `node -p` en daarna precies die stap, of met een
   eigen shell; een duurmeting die niet in de werkruimte staat; een naam die de
   stap zelf zet en het blok ook exporteert; een stap die hier niet kan draaien
   (een andere ketenwaarde, een geheim); --mag-overslaan; een andere
   voorziening dan PostgreSQL en Redis; en een DATABASE_URL of REDIS_URL die
   een dienst bereikt die de job niet start. */
const PGTOETSEN = 'scripts/pgtoetsen.js';
const EXPORT_BRON = /^export ([A-Z][A-Z0-9_]*)="\$\(node -p '[^'$`\\]*'\)"$/;
function postgresVanKeten(tekst, ronde) {
  const W = require('./lib/werkstroom');
  const weiger = t => { throw new Error('de PostgreSQL-laag van de Slotsuite volgt niet uit ci.yml: ' + t); };
  const doc = W.ontleed(tekst);
  const gaten = W.poortenVan('ci.yml', tekst).filter(g => g.doel === PGTOETSEN);
  if (gaten.length !== 1) weiger(gaten.length + ' stappen ' + PGTOETSEN + ' in plaats van een');
  const g = gaten[0];
  const job = (doc.jobs || {})[g.job];
  const { diensten, fout } = W.dienstenVan(job);
  if (fout || !diensten.length) weiger('de diensten van de job ' + g.job + ': ' + (fout || 'de job start er geen'));
  const stappen = (job.steps || []).filter(s => s && typeof s.run === 'string' && W.opdrachtenUit(s.run).some(x => x.opdracht === g.opdracht));
  if (stappen.length !== 1) weiger('de stap met ' + g.opdracht + ' staat niet precies een keer in de job');
  const stap = stappen[0];
  if (stap.if !== undefined) weiger('de stap heeft een voorwaarde (' + stap.if + ')');
  const regels = stap.run.split('\n').map(r => r.trim()).filter(r => r && !r.startsWith('#'));
  const exports = regels.slice(0, -1).map(r => EXPORT_BRON.exec(r));
  if (regels[regels.length - 1] !== g.opdracht || exports.some(m => !m) || stap.shell !== undefined || job.defaults || doc.defaults || g.werkmap)
    weiger('het run-blok is niet een export van een node -p en daarna precies ' + g.opdracht + ', zonder eigen shell of werkmap');
  const namen = exports.map(m => m[1]);
  for (const naam of namen) if (naam in (g.env || {}) || naam === 'PATH') weiger('de stap zet ' + naam + ' zelf, en het blok exporteert hem ook');
  const inWerkruimte = /^\$\{\{\s*github\.workspace\s*\}\}\/([\w.-]+)$/.exec((g.env || {}).RTG_TOETSDUUR || '');
  if (!inWerkruimte) weiger('de stap zet zijn duurmeting (RTG_TOETSDUUR) niet als een bestand in de werkruimte');
  const gat = W.metWerkruimte(Object.assign({}, g, { env: Object.fromEntries(Object.entries(g.env).filter(([k]) => k !== 'RTG_TOETSDUUR')) }), WORTEL);
  const { args, env } = kaleAanroep(W, W.pakketScripts(), gat, ['RTG_TOETSDUUR', 'PATH'], weiger);
  if (args.includes('--mag-overslaan')) weiger('--mag-overslaan: een harde laag die zonder database slaagt, kan niet zakken');
  const anders = (gat.voorzieningen || []).filter(v => v !== 'postgres' && v !== 'redis');
  if (anders.length) weiger('de stap vraagt ook ' + anders.join(', ') + ', een voorziening die deze laag niet start');
  const buiten = require('./lib/diensten').bereikt(env, gat.voorzieningen, diensten);
  if (buiten) weiger(buiten);
  const duur = path.join(ronde, 'pg.toetsduur');
  const blok = [...regels.slice(0, -1), 'exec "$0" "$@"'].join('\n');
  return { diensten, vers: [duur], duur, duurmetingen: [{ job: g.job, been: null, pad: duur, bestand: inWerkruimte[1] }], eist: inrichtingVan([job], weiger),
    grens: (Number(job['timeout-minutes']) || 360) * 60000,
    stappen: [['PostgreSQL-toetsen', ['bash', ['-e', '-c', blok, NODE, PGTOETSEN, ...args],
      Object.assign({}, env, { RTG_TOETSDUUR: duur, PATH: path.dirname(NODE) + path.delimiter + (process.env.PATH || '') })], gelijkAan(g)]] };
}

/* HET VERANDERBEREIK IN DE VORM VAN DE KETEN. In ci.yml legt de job `dekking`,
   na de meters, scripts/veranderbereik.js de twee journalen voor en de
   duurmeting van ELK been van de ronde: een download haalt alles onder
   toetsduur-* op (de scherven, de ijkingen, de zware toets, de
   PostgreSQL-toetsen en de schermtoetsen, zeventien bestanden), het run-blok
   zoekt elke .toetsduur in die map en geeft hem als --ronde mee, en
   --vastleggen schrijft VERANDERBEREIK-KENNIS.json en -RONDE.json. Hier
   draaide die meter nergens: de lokale keten kan het niet (artefacten en een
   variabele uit een eerdere regel van het blok).

   Nu dezelfde meter met dezelfde invoer. De journalen zijn die van de meters
   (toetsenVanKeten), en elke --ronde is de duurmeting die een been van deze
   ronde schreef: van de testlaag, van de PostgreSQL-laag en van de
   schermlaag, elk een nieuw pad in hun `vers`. Een duurmeting van een eerdere
   ronde kan er dus niet tussen komen; met de regels van een eerdere ronde erbij
   telde een toets die nu niet draaide als "draaide, raakte niets" (het
   incident van 16 september 2026, scripts/veranderbereik.js). Welke benen dat
   zijn, zegt ci.yml: elke upload onder het patroon van de download hoort bij
   precies de benen van zijn job hier, en hier draait geen been dat de keten
   niet ophaalt. De registers gaan naar een nieuwe map van de ronde
   (RTG_VERANDERBEREIK_MAP); de gevolgde registers in de repository blijven
   zoals ze waren. NOOIT --onvolledig: een ronde die niet elk toetsbestand
   draaide, legt geen RONDE vast en laat de laag zakken, net als in de keten.

   Wat zo niet af te leiden is, weigert, en dan laadt de Slotsuite niet: niet
   precies een stap; een stap buiten de job van de meters, met een andere
   voorwaarde dan always(), een eigen shell of werkmap, of die zelf kiest waar
   zijn registers staan; een run-blok dat iets anders doet dan pipefail
   zetten, de duurmetingen zoeken, eisen dat er een is, en dan precies de
   meter draaien; een ander argument dan een journaal van de meters, die ene
   variabele en --vastleggen; een download die geen patroon uit deze run
   zonder samenvoegen is; een upload onder dat patroon die niet altijd precies
   het gezochte bestand is, van een job waar `dekking` niet op wacht, of van
   een job die hier geen been heeft; een been dat zijn duurmeting in een ander
   bestand schrijft dan zijn job uploadt; en een been dat de keten niet
   ophaalt. */
const VERANDERBEREIK = 'scripts/veranderbereik.js';
const ZOEK_RONDES = /^([A-Za-z_]\w*)=\$\(find ([\w-][\w.-]*(?:\/[\w-][\w.-]*)*) -name ([\w.-]+) -type f \| sed 's\/\^\/--ronde \/' \| tr '\\n' ' '\)$/;
function veranderbereikVanKeten(tekst, ronde, lagen) {
  const W = require('./lib/werkstroom');
  const weiger = t => { throw new Error('het veranderbereik van de Slotsuite volgt niet uit ci.yml: ' + t); };
  const l = lagen || { toetsen: toetsenVanKeten(tekst, ronde), pg: postgresVanKeten(tekst, ronde), schermen: schermenVanKeten(tekst, ronde) };
  const doc = W.ontleed(tekst);
  const jobs = doc.jobs || {};
  const altijd = s => s.if === undefined || String(s.if).trim() === 'always()';
  const gaten = W.poortenVan('ci.yml', tekst).filter(g => g.doel === VERANDERBEREIK);
  if (gaten.length !== 1) weiger(gaten.length + ' stappen ' + VERANDERBEREIK + ' in plaats van een');
  const g = gaten[0];
  const J = l.toetsen.meters.job;
  if (g.job !== J) weiger('de stap staat in de job ' + g.job + ' en niet in die van de meters (' + J + ')');
  const job = jobs[J];
  const stappen = (job.steps || []).filter(s => s && typeof s.run === 'string' && W.opdrachtenUit(s.run).some(x => x.opdracht === g.opdracht));
  if (stappen.length !== 1) weiger('de stap met ' + g.opdracht + ' staat niet precies een keer in de job');
  const stap = stappen[0];
  if (!altijd(stap)) weiger('de stap heeft een andere voorwaarde dan always() (' + stap.if + ')');
  if (stap.shell !== undefined || job.defaults || doc.defaults || g.werkmap) weiger('de stap draait met een eigen shell of in een eigen werkmap');
  const regels = W.opdrachtenUit(stap.run).map(x => x.opdracht);
  const zoek = ZOEK_RONDES.exec(regels[1] || '');
  if (regels.length !== 4 || regels[0] !== 'set -o pipefail' || !zoek || regels[2] !== 'test -n "$' + zoek[1] + '"' || regels[3] !== g.opdracht)
    weiger('het run-blok is niet pipefail, de duurmetingen zoeken, eisen dat er een is, en dan precies ' + g.opdracht);
  const [, naam, map, bestand] = zoek;
  const woorden = g.opdracht.split(' ');
  if (woorden[0] !== 'node' || woorden[1] !== VERANDERBEREIK) weiger(g.opdracht + ' is geen kale aanroep van ' + VERANDERBEREIK);
  if (woorden.includes('--onvolledig')) weiger('--onvolledig: een halve ronde legt zich dan vast, en de laag kan er niet op zakken');
  const keten = W.oordeel(g);
  if (keten.soortReden !== 'artefact') weiger('de stap draait in de keten niet op artefacten uit andere jobs: ' + (keten.reden || 'hij haalt er geen op'));
  const zonder = W.oordeel(Object.assign({}, g, { artefact: false, opdracht: woorden.filter(w => w !== '$' + naam).join(' ') }));
  if (!zonder.lokaal) weiger('de stap vraagt meer dan de journalen en de duurmetingen: ' + zonder.reden);
  const env = W.stapOmgeving(g);
  if ('RTG_VERANDERBEREIK_MAP' in env) weiger('de stap kiest zelf waar zijn registers staan');

  /* De duurmetingen: de download, en elke upload onder zijn patroon. */
  const dls = acties(job, 'download-artifact').filter(s => padVan(s) === map);
  if (dls.length !== 1 || !altijd(dls[0]) || job.steps.indexOf(dls[0]) > job.steps.indexOf(stap)) weiger('de duurmetingen komen niet uit precies een download voor de stap');
  const { d, patroon } = downloadVan(job, weiger, [Object.assign({}, dls[0], { if: undefined })]);
  const voorgangers = new Set();
  for (const stapel = [].concat(job.needs || []); stapel.length;) {
    const n = stapel.pop();
    if (!voorgangers.has(n)) { voorgangers.add(n); stapel.push(...[].concat((jobs[n] || {}).needs || [])); }
  }
  const alle = [].concat(l.toetsen.duurmetingen, l.pg.duurmetingen, l.schermen.duurmetingen);
  const namen = new Set(), rondes = [], gezien = new Set();
  for (const u of uploadsOnder(jobs, d, patroon)) {
    if (!altijd(u.s) || padVan(u.s) !== bestand) weiger('de upload ' + u.naam + ' van ' + u.job + ' is niet altijd precies ' + bestand);
    if (!voorgangers.has(u.job)) weiger('de job ' + u.job + ' uploadt ' + u.naam + ', en ' + J + ' wacht er niet op');
    if (gezien.has(u.job)) weiger('de job ' + u.job + ' uploadt twee duurmetingen onder ' + d.pattern);
    gezien.add(u.job);
    const eigen = alle.filter(x => x.job === u.job);
    if (!eigen.length) weiger('de keten haalt de duurmeting van ' + u.job + ' op (' + u.naam + '), en die job heeft hier geen been');
    if (eigen.some(x => x.bestand !== bestand)) weiger('de toetsen van ' + u.job + ' schrijven hun duurmeting niet in ' + bestand + ', het bestand dat de job uploadt');
    for (const n of namenPerBeen(u.s, eigen, d, patroon, weiger)) {
      if (namen.has(n)) weiger('twee benen uploaden dezelfde naam ' + n);
      namen.add(n);
    }
    rondes.push(...eigen.map(x => x.pad));
  }
  const vreemd = alle.filter(x => !gezien.has(x.job));
  if (vreemd.length) weiger('hier draait een been waarvan de keten de duurmeting niet ophaalt: ' + [...new Set(vreemd.map(x => x.job))].join(', '));

  const args = [];
  for (let i = 2; i < woorden.length; i++) {
    const w = woorden[i];
    if (w === '--lees' && Object.hasOwn(l.toetsen.meters.journalen, woorden[i + 1] || '')) args.push(w, l.toetsen.meters.journalen[woorden[++i]]);
    else if (w === '$' + naam) args.push(...rondes.flatMap(p => ['--ronde', p]));
    else if (w === '--vastleggen') args.push(w);
    else weiger(w + ' is geen journaal van de meters, niet de duurmetingen en niet --vastleggen');
  }
  if (woorden.filter(w => w === '$' + naam).length !== 1 || !args.includes('--lees')) weiger('de meter leest niet de journalen en een keer de duurmetingen');
  const uit = path.join(ronde, 'veranderbereik');
  return { vers: [uit], eist: inrichtingVan([job], weiger),
    stappen: [['veranderbereik', [NODE, [VERANDERBEREIK, ...args], Object.assign({}, env, { RTG_VERANDERBEREIK_MAP: uit })], gelijkAan(g)]] };
}

/* DE BEPROEVING IN DE VORM VAN DE KETEN. In ronde.yml draait de job
   `beproeving` de storm als `npm run beproeving` (in package.json precies
   `node scripts/beproeving.js`, zonder haak), met de omgeving van de job
   (RTG_BEPROEVING_NODE_MAJOR), op de node van setup-node, in de wortel van de
   checkout en zonder bouwsel of motor: de job bouwt niets. Hier stond de stap
   met de hand en zonder die omgeving, een andere vorm: de lokale keten liet
   de rij liggen (andere-vorm) en de bewijsladder telde de storm als keten. Nu
   draagt hij het merk van die rij (gelijkAan), en met dat merk gaan
   public/dist en motor/target opzij, zoals in de job.

   De pijp naar `tee` geeft alleen de uitslag van de storm als de schil
   pipefail zet (ronde.yml, defaults: shell: bash); anders werd een rode storm
   in de keten groen en hier rood. Wat zo niet af te leiden is, weigert, en
   dan laadt de Slotsuite niet: geen job beproeving, niet precies een storm
   daarin, een opdracht die geen kale aanroep is (ook een ander pakketscript),
   een haak, een werkmap, een andere schil, een voorwaarde, een run-blok dat
   meer doet dan de storm naar een log schrijven, een matrix, een voorziening,
   en een inrichting die de Slotsuite niet volgt.

   WAT VOOR DE STORM STAAT (naherstel 2 van de maat, tegenkeuring, code).
   "De job bouwt niets" was een zin over ronde.yml van vandaag en geen
   controle: met een bouw, een naam of map naar GITHUB_ENV of GITHUB_PATH, of
   een klaargezette BEPROEVING.json voor de storm hield de laag het merk van
   de rij. Nu staat elke stap ervoor op een toegestane lijst (voorDeStorm):
   de checkout, setup-node, de binding (`node scripts/beproeving-ci-bewijs.js
   --voorbereiden`, met alleen de verwachte commit als omgeving; hij schrijft
   alleen onder .release), `npm ci` zonder omgeving, en een inrichting die
   inrichtingVan regel voor regel leest; elk zonder voorwaarde, zonder
   continue-on-error, eigen schil of werkmap. De schil is die van de stap, en
   anders de standaard van de job of de werkstroom, zoals bij de storm zelf:
   ongezet of `bash`, en al het andere weigert (slotherstel; met de storm op
   `shell: bash` liet een eigen standaardschil de binding en npm ci in de keten
   onder die schil draaien). Van de checkouts mag alleen de eerste van de job
   er staan: een tweede vervangt in de keten de boom (`ref: main` na de commit
   van de run) of zet er een map naast, en de commit van de storm las de laag
   van de eerste. En `npm ci` draait de levenscyclus van package.json
   (NPM_CI_HAKEN): met `"prepare": "npm run build"` bouwt de keten voor de
   storm en de Slotsuite niet, dus een van die haken naast een npm ci voor de
   storm weigert, en een binding.gyp in de wortel ook (het derde argument is
   die wortel, voor de toets). Een stap na de storm raakt hem niet. Een job
   die mag zakken (continue-on-error) weigert ook. En de grens is die van de
   keten: timeout-minutes van de stap of de job, de kleinste, en zonder grens
   360 minuten, de standaard van GitHub; hier stond de 90 minuten van elke
   andere stap, en dan slaagde een storm die de keten afbreekt. De grens van
   de job is daarbij een BOVENGRENS: in de keten dekt hij de hele job, met de
   checkout, setup-node, de binding en npm ci erbij, en hier krijgt de storm
   hem alleen. Een storm die er net onder blijft, slaagt hier en kan de keten
   afbreken; strenger dan de keten is deze grens dus nooit. */
const BEPROEVING = 'scripts/beproeving.js';
const VOOR_DE_STORM = new Map([['npm ci', []], ['node scripts/beproeving-ci-bewijs.js --voorbereiden', [require('./beproeving-ci-bewijs').VERWACHTE_COMMIT]]]);
/* Wat `npm ci` in de wortel uit package.json draait (npm 11, de npm van de
   node uit .nvmrc): nadat node_modules er staat de drie dependencies-haken
   (arborist, reify), en daarna de zeven van lib/commands/ci.js, prepublish
   incluis. Staat er een in package.json, dan doet de stap `npm ci` meer dan
   installeren. Net zo met een binding.gyp in de wortel: zonder install- of
   preinstall-script draait npm dan `node-gyp rebuild` als install
   (@npmcli/run-script). */
const NPM_CI_HAKEN = Object.freeze(['predependencies', 'dependencies', 'postdependencies', 'preinstall', 'install', 'postinstall',
  'prepublish', 'preprepare', 'prepare', 'postprepare']);
/* De regels van een run-blok, zonder lege regels en commentaar. */
const blokVan = s => (s && typeof s.run === 'string' ? s.run : '').split('\n').map(r => r.trim()).filter(r => r && !r.startsWith('#'));
/* Wat GitHub een run-stap meegeeft: de stap zelf, daarna `defaults.run` van de
   job en van de werkstroom. De schil is de eerste gezette waarde daarvan. */
const runVan = (s, job, doc) => [s, job.defaults, doc.defaults].map((x, i) => (i ? (x || {}).run : x) || {});
const schilVan = (s, job, doc) => runVan(s, job, doc).map(x => x.shell).find(v => v !== undefined);
/* Waarom een stap niet voor de storm mag staan; leeg als hij op de lijst staat. */
function voorDeStorm(s, job, doc) {
  if (!s || typeof s !== 'object') return 'dat is geen stap';
  if (s.if !== undefined || s['continue-on-error'] !== undefined) return 'de stap heeft een voorwaarde of mag zakken';
  if (typeof s.uses === 'string') return s.run === undefined && /^actions\/(?:checkout|setup-node)@[\w.-]+$/.test(s.uses.trim()) ? ''
    : 'de actie is niet de checkout of setup-node';
  if (typeof s.run !== 'string') return 'het is geen run-stap';
  if (s['working-directory'] !== undefined) return 'de stap heeft een eigen werkmap';
  const schil = schilVan(s, job, doc);
  if (schil !== undefined && schil !== 'bash') return 'de stap draait in de schil ' + JSON.stringify(schil) + ' en niet in bash';
  if (RICHT_IN.test(s.run)) return '';
  const regels = blokVan(s);
  const mag = regels.length === 1 && VOOR_DE_STORM.get(regels[0]);
  if (!mag) return 'het run-blok is niet precies `npm ci` of de binding';
  if (s.env === undefined) return '';
  /* `env:` zonder inhoud is in YAML null: geen tabel, en dan valt hier niet na
     te gaan wat de stap meekrijgt. Een weigering, geen TypeError bij het laden. */
  if (!s.env || typeof s.env !== 'object' || Array.isArray(s.env)) return 'de omgeving (env) van de stap is leeg of geen tabel van namen';
  const vreemd = Object.keys(s.env).filter(k => !mag.includes(k));
  return vreemd.length ? 'de stap zet ' + vreemd.join(', ') + ' in zijn omgeving, en dat staat niet op de lijst' : '';
}
function beproevingVanKeten(tekst, scripts, wortel) {
  const W = require('./lib/werkstroom');
  const weiger = t => { throw new Error('de beproevingslaag van de Slotsuite volgt niet uit ronde.yml: ' + t); };
  const doc = W.ontleed(tekst) || {};
  const job = (doc.jobs || {}).beproeving;
  if (!job) weiger('er is geen job beproeving');
  const gaten = W.poortenVan('ronde.yml', tekst).filter(g => g.job === 'beproeving' && g.doel === BEPROEVING);
  if (gaten.length !== 1) weiger(gaten.length + ' stappen ' + BEPROEVING + ' in de job in plaats van een');
  const g = gaten[0];
  const stap = (job.steps || []).find(s => s && s.__regel === g.regel);
  if (!stap || typeof stap.run !== 'string' || stap.if !== undefined || stap['continue-on-error'] !== undefined)
    weiger('de storm is geen run-stap zonder voorwaarde');
  if (g.werkmap || runVan(stap, job, doc).some(x => x['working-directory'] !== undefined)) weiger('de storm draait in een eigen werkmap');
  if (schilVan(stap, job, doc) !== 'bash') weiger('de storm draait niet in bash met pipefail, en dan telt zijn uitslag niet');
  if (g.matrix || job.strategy) weiger('de job heeft een matrix');
  if ((g.voorzieningen || []).length) weiger('de storm vraagt ' + g.voorzieningen.join(', ') + ', en deze laag eist dat niet');
  const regels = stap.run.split('\n').map(r => r.trim()).filter(r => r && !r.startsWith('#'));
  const log = regels.length === 1 && regels[0].startsWith(g.opdracht + ' | tee ') ? regels[0].slice(g.opdracht.length + 7) : '';
  if (regels.length !== 1 || (regels[0] !== g.opdracht && !/^[\w.-]+$/.test(log))) weiger('het run-blok doet meer dan de storm naar een log schrijven');
  if (job['continue-on-error'] !== undefined) weiger('de job mag zakken (continue-on-error), en dan telt de uitslag van de storm in de keten niet');
  const reeks = job.steps || [];
  const ervoor = reeks.slice(0, reeks.indexOf(stap));
  const checkouts = ervoor.filter(s => s && typeof s.uses === 'string' && /^actions\/checkout@/.test(s.uses.trim()));
  for (const s of ervoor) {
    const reden = voorDeStorm(s, job, doc) ||
      (checkouts.indexOf(s) > 0 ? 'een tweede checkout: die zet een andere boom neer of een map erbij, en de Slotsuite draait in deze werkboom' : '');
    if (reden) weiger('voor de storm staat ' + JSON.stringify((s && (s.name || s.uses || s.run)) || s) + ' (' + reden + '), en de Slotsuite draait alleen de storm');
  }
  const pakket = scripts || W.pakketScripts();
  const meer = !ervoor.some(s => blokVan(s).join('\n') === 'npm ci') ? []
    : NPM_CI_HAKEN.filter(h => Object.hasOwn(pakket, h)).map(h => 'de haak ' + h + ' uit package.json')
      .concat(fs.existsSync(path.join(wortel || WORTEL, 'binding.gyp')) ? ['node-gyp rebuild, om binding.gyp in de wortel'] : []);
  if (meer.length) weiger('voor de storm staat npm ci, en dat draait meer dan de installatie: ' + meer.join(', ') + '; de Slotsuite draait alleen de storm');
  const grenzen = [stap, job].map(x => x['timeout-minutes']).filter(v => v !== undefined);
  if (grenzen.some(v => !/^\d+$/.test(String(v).trim()) || !(Number(v) > 0))) weiger('de grens (timeout-minutes) is geen getal minuten: ' + grenzen.join(', '));
  const grens = Math.min(360, ...grenzen.map(Number)) * 60000;
  const { args, env } = kaleAanroep(W, pakket, g, [], weiger);
  return { eist: inrichtingVan([job], weiger), stappen: [['de storm', [NODE, [BEPROEVING, ...args], env, undefined, grens], gelijkAan(g)]] };
}

const CI_YML = fs.readFileSync(path.join(WORTEL, '.github', 'workflows', 'ci.yml'), 'utf8');
const A11Y = a11yVanKeten(CI_YML, RONDE);
const SCHERMEN = schermenVanKeten(CI_YML, RONDE);
/* Wat van de canary niet letterlijk dezelfde benen heeft, met de reden. */
const CANARY_WIJKT_AF = tweelingen('wacht.yml', fs.readFileSync(path.join(WORTEL, '.github', 'workflows', 'wacht.yml'), 'utf8'), RONDE,
  { a11y: A11Y, schermen: SCHERMEN });
const TOETSEN = toetsenVanKeten(CI_YML, RONDE);
const DEKKINGSVLOER = vloerVanKeten(CI_YML, RONDE, TOETSEN);
const PG = postgresVanKeten(CI_YML, RONDE);
const VB = veranderbereikVanKeten(CI_YML, RONDE, { toetsen: TOETSEN, pg: PG, schermen: SCHERMEN });
const BEPROEVINGSLAAG = beproevingVanKeten(fs.readFileSync(path.join(WORTEL, '.github', 'workflows', 'ronde.yml'), 'utf8'));
/* De grens van de lange kwalificatie is die van haar job in release-image.yml
   (timeout-minutes), en scripts/kwalificatie.js houdt hem zelf ook aan. */
const KWALIFICATIE = require('./kwalificatie').lokaalRoute(WORTEL,
  { GITHUB_SHA: 'HEAD', RTG_CANDIDATE_IMAGE: 'x', RTG_CANDIDATE_BACKUP_IMAGE: 'x' }, { afbouw: true });

/* De keten-laag draait scripts/ci-lokaal.js met deze argumenten: zonder
   --alle, zie ZONDER --alle bij de laag. De bewijsladder telt lokaal met de
   volledige lokale ronde (scripts/bewijsladder.js VOLLEDIGE_RONDE) en leest
   deze stap alleen voor het strengere getal ernaast. */
const KETENSTAP = Object.freeze(['scripts/ci-lokaal.js', '--eis-schoon']);

/* `eist` van een laag: wat zij zelf vraagt, en daarna wat de jobs van haar
   benen met apt installeren (inrichtingVan). Leeg is geen eis. */
function eisVan(...lijsten) {
  const eist = [...new Set(lijsten.flat())];
  return eist.length ? { eist } : {};
}
const LAGEN = [
  { id: 'bouw', naam: 'DE BOUW', hard: true, bouw: true },
  { id: 'poorten', naam: 'DE POORTEN', hard: true, stappen: [
    ['huisregels', [NODE, ['scripts/check.js']]],
    ['AST-scan', [NODE, ['scripts/ast-scan.js']]],
    ['geheimen', [NODE, ['scripts/geheimen.js']]],
    /* DE SAMENHANG hoort bij de poorten en niet bij de keuring, want hij is
       goedkoop en hij stelt een andere vraag dan alle stappen hieronder: niet
       "zakt er iets" maar "kijkt er iemand". Een soort ding zonder handhaver is
       precies het gat dat de rest van deze suite per definitie niet ziet -- zij
       draait immers alleen de handhavers die er WEL zijn.
       Het is niet de vorm van de keten (herstelronde 7): ronde.yml draait hem
       na de hele suite, op een DEKKING-LCOV.info die een shellstap van die job
       samenstelt. Hier is dat bestand er niet (of het is een oud, want het staat
       in .gitignore), en meldt de census de servermodules NIET GEMETEN. De
       bewijsladder telt samenhang daarom als keten (andereVorm, soort
       producent). */
    ['samenhang', [NODE, ['scripts/samenhang.js']]]
  ] },
  /* DE RELEASEKWALIFICATIE: de job `image` van
     .github/workflows/release-image.yml tot en met de na-controle, in een
     tijdelijke werkboom op HEAD (scripts/kwalificatie.js --lokaal --afbouw):
     de bouw, de voor-controle, het herstel met het gebouwde back-upimage,
     npm run afbouw:software op die bytes met de diensten van de job, en de
     na-controle. Hard, want een release die niet kan bewijzen dat de geteste
     bytes de geleverde zijn, is geen release; zonder docker-daemon, zonder
     browser (de afbouw eist hem met RTG_EIS_INFRA=alles) of met een vuile
     werkboom zakt hij, en hij slaat niets over. Schoon is hier zonder
     niet-vastgelegd en zonder ongetrackt werk (kwalificatie.js eisen()), dus
     allebei de vormen die de keten kent. Zijn grens is die van de job, niet de
     90 minuten van een andere stap: hij draait de hele afbouw.

     HIJ STAAT VOOR WAT DE WERKBOOM VUIL MAAKT (herstelronde 5). De laag keten
     draait de :vast-rijen van ronde.yml, en die schrijven getrackte registers;
     de Beproeving schrijft LAATSTE_METING.json en BEPROEVING.json. Als laatste
     harde laag zakte de kwalificatie daardoor in elke volle ronde op haar eis
     van een schone werkboom, en draaide de lange route nergens. Nu draait ze
     direct na de bouw en de poorten, op de boom zoals hij is vastgelegd;
     test/ketenlokaal.test.js speelt de echte volgorde na. */
  { id: 'kwalificatie', naam: 'DE RELEASEKWALIFICATIE (image = geteste bytes)', hard: true, overslaanBijSnel: true,
    eist: [...new Set(['docker', 'schone-checkout', 'schone-werkboom', 'browser'].concat(KWALIFICATIE.eist))], stappen: [
    ['image en werkboom', [NODE, ['scripts/kwalificatie.js', '--lokaal', '--afbouw'], undefined, undefined, KWALIFICATIE.duur]]
  ] },
  /* DE TESTSUITE in de vorm van ci.yml (toetsenVanKeten hierboven): elk been
     na elkaar, met de bronmuterende ijkingen elk apart, zoals de keten ze elk
     een eigen runner geeft. Daarna de dekkingsvloer over hun lcov
     (vloerVanKeten), en, net als in test-volledig erna, de samenvoeging van de
     journalen; die is de laatste stap van toetsenVanKeten. */
  { id: 'tests', naam: 'DE TESTSUITE', hard: true, ...eisVan(TOETSEN.eist, DEKKINGSVLOER.eist), vers: TOETSEN.vers.concat(DEKKINGSVLOER.vers),
    stappen: TOETSEN.stappen.slice(0, -1).concat(DEKKINGSVLOER.stappen, TOETSEN.stappen.slice(-1), [
    /* DE TOETS-ROUTEKAART, met de invoer van de ronde hierboven: het
       samengevoegde journaal en de duurmeting van elk been, zoals ci.yml
       (scripts/toetsroutes.js op het journaal, de duurmetingen en het vorige
       register). CI zet de kaart als artefact klaar; hier gaat hij naar een pad
       buiten de repository. Een ronde zonder journaal laat deze stap zakken
       (exitcode 2), net als in de keten. */
    ['toets-routekaart', [NODE, ['scripts/toetsroutes.js', '--lees', TOETSEN.journaal, ...TOETSEN.duren.flatMap(d => ['--ronde', d]),
      '--vorige', 'TOETSROUTES.json', '--naar', RONDE_KAART]]]
  ]) },
  /* DE POSTGRESQL-TOETSEN, in de vorm van ci.yml en met de diensten van hun
     job (postgresVanKeten hierboven). Hard, met docker als eis: zonder daemon
     zakt de laag, en een dienst die niet gezond wordt, een bezette poort of een
     mislukte pull ook. Met --snel overgeslagen, net als de kwalificatie, de
     andere laag met docker. */
  { id: 'postgres', naam: 'DE POSTGRESQL-TOETSEN (met de diensten van de keten)', hard: true, overslaanBijSnel: true,
    ...eisVan(['docker'], PG.eist), vers: PG.vers, diensten: PG.diensten, grens: PG.grens, stappen: PG.stappen },
  /* DE KETEN. Wat GitHub straks over deze wijziging zegt, hoort hier al gezegd
     te zijn -- en dat waren vierentwintig poorten die in geen enkele lokale
     ronde stonden (de deltapoort, het verval, het wettenregister, de overleving,
     het gezag, de envelop, de norm, de ladder, de rolronde, de gluurronde). Deze
     stap heeft met opzet GEEN lijst: scripts/ci-lokaal.js leest .github/workflows
     en draait wat daar staat, dus een poort die er morgen bij komt staat morgen
     in deze suite. Wat hier niet kan draaien (een artefact uit een andere job,
     een geheim, een ontbrekende postgres) meldt hij als NIET GEDRAAID met de
     reden -- en nooit als groen. Hij slaat over wat de lagen hierboven al doen. */
  /* WAT DE KETEN-LAAG EIST, is wat zijn eigen rijen vragen (herstelronde 6).
     origin/main: de deltapoort, het verval, de normbasis en de instroompoort
     vergelijken met die ref. schone-checkout: de deltapoort en het verval
     keuren de commit, en op een vuile boom zouden ze de werkboom keuren. docker
     en browser: de containerproef en de desktopbenen. Zonder een van die vier
     meldt scripts/ci-lokaal.js de rij als NIET GEDRAAID en slaagt de laag toch
     (ONBEWEZEN is exit 0), terwijl de bewijsladder de rij als lokaal telt: het
     referentieprofiel heeft ze. Nu draait de laag niet en is de ronde niet
     groen (zie WAT EEN LAAG EIST), op het
     moment dat hij draait en niet alleen bij de kwalificatie ervoor. En
     --eis-schoon laat hem ook zakken als de ronde zelf de boom vuil maakt voor
     een rij die schoon vraagt. test/ketenlokaal.test.js leidt de lijst af uit
     het plan. schone-werkboom vraagt hier geen rij: de `git diff` van ci.yml is
     los een tautologie (scripts/lib/werkstroom.js). En de node van .nvmrc: elke
     rij hier komt uit een job die hem met setup-node zet (werkstroom.js nodeVoor),
     en op een andere node is het een ander experiment. webkit: de mobiele
     inhoud en de kernroutes in WebKit (desktop-standard.yml:56 en :107)
     draaien op een pull request, dus in deze ronde, en zonder webkit meldde
     ci-lokaal ze NIET GEDRAAID met exit 0. De toets van deze lijst rekende op
     een profiel waar deze eisen zelf al in zaten, en zag dat niet; nu rekent
     een tweede toets met elke voorziening aanwezig.

     ZONDER --alle en met de grens van elke andere stap (90 minuten), zoals op
     main; meer dekt "zoals op main" niet. Verder is de laag strenger dan op
     main, waar ze kaal scripts/ci-lokaal.js draaide, zonder eisen en met een
     ci-lokaal die geen --eis-schoon kende: hier --eis-schoon, de eisen
     hierboven, en sinds 22c680545 webkit. Die eis liet het referentieprofiel
     van de bewijsladder groeien (scripts/bewijsladder.js referentieprofiel),
     en daardoor tellen de twee WebKit-rijen daar lokaal (naherstel 2 van de
     maat, tegenkeuring). De
     eigenaar besliste op 21 december 2026 ('s avonds, via meerkeuze) over de
     maat van lokaal: "Volledige lokale ronde". Een mechanisme telt in de
     bewijsladder als lokaal als scripts/ci-lokaal.js --alle het op het
     referentieprofiel draait (zoals de optie het noemde: ongeveer 2,5 uur;
     gemeten is die duur niet), scripts/bewijsladder.js VOLLEDIGE_RONDE; de
     Slotsuite blijft zoals op main. Wat alleen onder
     --alle draait (de geplande werkstromen, de wachten, release-image en de
     herspeelde jobs van D4, die nooit in de gewone ronde draaien), draait dus
     NIET in deze laag maar in de volledige lokale ronde. Afgewezen: "Alleen
     wat de Slotsuite draait" en "Slotsuite draait --alle mee". De ladder zet
     het strengere getal, als alleen deze stap telde, ernaast
     (telling.alleenKetenGewoneRonde). */
  { id: 'keten', naam: 'DE KETEN (wat de CI straks draait)', hard: true, overslaanBijSnel: true,
    eist: ['browser', 'docker', 'gitref:origin/main', 'node:' + fs.readFileSync(path.join(WORTEL, '.nvmrc'), 'utf8').trim().replace(/^v/, ''), 'schone-checkout', 'webkit'], stappen: [
      ['de poorten van de keten', [NODE, KETENSTAP]]
    ] },
  /* A11Y_STRICT=1, en dat is hier geen detail. scripts/a11y.js slaat zichzelf
     over met exitcode 0 als er geen browser staat -- terecht, want op een kale
     CI wil je daar niet op stuklopen. Maar DIT is de slotsuite: de laatste poort
     voor go-live, waar deze laag als `hard` staat aangemerkt. Een harde laag die
     zonder browser stilletjes "staat" meldt, is een laag die niet kan zakken, en
     dan zegt een groene slotsuite iets wat niet gemeten is. Ontbreekt de
     browser hier, dan hoort dat een gezakte poort te zijn en geen voetnoot.
     (LAT.md regel 3: een meter zakt als zijn invoer ontbreekt.) De benen nemen
     A11Y_STRICT nu uit ci.yml (a11yVanKeten), waar hij ook zo staat; dat hij er
     blijft, bewaakt test/ketenlokaal.test.js, en `eist` zakt de laag zonder
     browser hoe dan ook. */
  { id: 'a11y', naam: 'DE TOEGANKELIJKHEID', hard: true, ...eisVan(['browser'], A11Y.eist), vers: A11Y.vers, stappen: A11Y.stappen },
  /* DE SCHERMTOETSEN EN HUN OORDEEL, in de vorm van ci.yml (schermenVanKeten
     hierboven). Hard, met de browser als eis: RTG_E2E_STRICT=1 en
     RTG_EIS_INFRA=browser laten een been zonder browser al zakken, en `eist`
     zakt de laag hoe dan ook. Met --snel overgeslagen, want vijf benen
     schermtoetsen duren uren. De lokale keten draaide ze eerst zelf, als een
     samengevoegde ronde; nu heten ze daar gedekt. */
  { id: 'schermen', naam: 'DE SCHERMTOETSEN (en hun oordeel)', hard: true, overslaanBijSnel: true, ...eisVan(['browser'], SCHERMEN.eist),
    vers: SCHERMEN.vers, stappen: SCHERMEN.stappen },
  /* DE WAARGENOMEN DEKKING, DE ATTRIBUTIE EN HET VERANDERBEREIK, de job
     `dekking` van ci.yml (toetsenVanKeten en veranderbereikVanKeten hierboven):
     scripts/dekking.js en scripts/attributie.js op het routejournaal van de
     testlaag en het schermjournaal van de schermlaag, en daarna
     scripts/veranderbereik.js op die journalen en de duurmeting van elk been
     van deze ronde. Hard, zoals de stappen in de keten. Een gezakte stap houdt
     de volgende niet tegen, net als always() op het veranderbereik in de keten.
     Met --snel overgeslagen, want zonder de schermlaag is er geen
     schermjournaal, en dan zakt hij op zijn invoer.

     `volgtUit` (proefdraai van de Slotsuite, 21 december 2026): de lagen die
     schrijven wat deze laag leest. Het routejournaal en de duurmeting van de
     benen komen uit de testlaag, de duurmeting van de PostgreSQL-toetsen uit
     die laag, het schermjournaal uit de schermlaag. Draaide een van die niet
     (niet gevraagd, overgeslagen, een eis die ontbrak, diensten die niet
     startten), dan draait deze laag ook niet en heet hij NIET GEDRAAID met
     die reden. Op de proefdraai draaide hij zonder tests en schermen, zakte
     op zijn eigen invoer en gaf een veranderbereik over 74 bestanden: een
     schijnfout die de echte oorzaak verborg. test/ketenlokaal.test.js leidt
     de lijst af uit de paden van de ronde. */
  { id: 'dekking', naam: 'DE WAARGENOMEN DEKKING (de attributie en het veranderbereik)', hard: true, overslaanBijSnel: true,
    volgtUit: ['tests', 'postgres', 'schermen'],
    ...eisVan(TOETSEN.meters.eist, VB.eist),
    vers: TOETSEN.meters.vers.concat(VB.vers), stappen: TOETSEN.meters.stappen.concat(VB.stappen) },
  /* DE BEPROEVING, de storm van ronde.yml#beproeving in zijn vorm
     (beproevingVanKeten hierboven). */
  { id: 'beproeving', naam: 'DE BEPROEVING', hard: true, overslaanBijSnel: true, ...eisVan(BEPROEVINGSLAAG.eist), stappen: BEPROEVINGSLAAG.stappen },
  { id: 'keuring', naam: 'DE KEURING', hard: false, intern: true }
];
/* Elke laag met stappen bewaakt de werkboom (DE BOOM NA EEN LAAG); de bouw
   niet, want die schrijft het bouwsel met opzet, en de keuring draait in dit
   proces en schrijft niets. */
for (const laag of LAGEN) if (laag.stappen) laag.boomwacht = true;

/* DE BOOM NA EEN LAAG. Deze wacht detecteert wijzigingen maar herstelt
   nooit andermans bron. Een veranderde kandidaat stopt de ronde en blijft
   zichtbaar voor beoordeling. Genegeerde meetuitvoer valt buiten gitstatus. */
const afdrukVan = p => { try { return require('crypto').createHash('sha256').update(fs.readFileSync(p)).digest('hex'); } catch (e) { return 'weg'; } };
function boomStand(wortel) {
  const regels = require('./lib/stempel').boomStatus(wortel);
  if (regels === null) return null;
  const stand = new Map();
  for (const r of regels) for (const p of [r.pad, r.oud]) if (p !== undefined) stand.set(p, { xy: r.xy, afdruk: afdrukVan(path.join(wortel, p)) });
  return stand;
}
// Bronwijzigingen blijven voor inspectie staan: deze wacht schrijft niets terug.
function boomTerug(voor, wortel, naar) {
  const na = boomStand(wortel);
  if (!voor || !na) return { bewaard: [], blijft: ['de stand van de werkboom is niet leesbaar'], naar };
  const blijft = [...new Set([...voor.keys(), ...na.keys()])].filter(p => {
    const v = voor.get(p), n = na.get(p);
    return !v || !n || v.xy !== n.xy || v.afdruk !== n.afdruk;
  });
  return { bewaard: [], blijft, naar };
}

/* WAT EEN LAAG EIST (`eist`), en waarom de Slotsuite dat zelf nakijkt.

   scripts/bewijsladder.js telt een voorziening als aanwezig als een harde laag
   hier haar eist: dat is het referentieprofiel van eigenaarsbesluit D1 (20
   december 2026). Een rij van de lokale keten die docker, een browser, een
   schone boom of origin/main vraagt, telt daar dus als lokaal, ook op een
   machine waar die voorziening nu ontbreekt. Dat is alleen waar als een ronde
   zonder die voorziening niet kan slagen. Daarom kijkt de Slotsuite voor elke
   laag met `eist` zelf, met dezelfde peiling als scripts/ci-lokaal.js. Mist er
   iets, dan draait er niets van de laag en is de ronde niet groen: een lijst
   die niets afdwingt, liet de ladder een voorziening tellen die de ronde niet
   had. Voor een rij die alleen onder --alle draait, geldt die reden niet: de
   Slotsuite draait hem niet, de volledige lokale ronde eindigt zonder zo'n
   voorziening ONBEWEZEN met exit 0, en dat de ladder hem toch als lokaal
   telt, rust op het eigenaarsbesluit van 21 december 2026 over de maat van
   lokaal en niet op een ronde die zakt; het strengere getal staat ernaast in
   telling.alleenKetenGewoneRonde.

   NIET GEDRAAID IS GEEN GEZAKT, EN OOK GEEN GROEN (proefdraai van de
   Slotsuite, 21 december 2026). Het rapport noemde zo'n laag GEZAKT, en dan
   waren rood en ongemeten in de tabel niet uit elkaar te houden: een machine
   zonder browser leek op een gebroken toegankelijkheid. Nu heet de laag NIET
   GEDRAAID, met wat er ontbreekt, en een harde laag die niet draaide houdt de
   ronde rood (exitcode 1): een harde laag die niet draaide, is geen geslaagde
   laag. Het oordeel noemt welke. Dat
   kwalificatie.js --lokaal en A11Y_STRICT=1 zelf ook zakken, blijft zo; dit is
   de grendel die niet afhangt van wat een script vandaag nog controleert.
   PostgreSQL en Redis eist geen laag, en die tellen daar dus niet: de
   PostgreSQL-laag eist docker en start ze zelf, alleen voor haar eigen stap
   (postgresVanKeten, hierboven), en de kwalificatie net zo voor de afbouw in
   haar route (scripts/kwalificatie.js, speel).

   `vers` is de andere eis: een map die er bij het begin van de laag nog niet
   mag zijn, omdat wat er al in staat anders als meting van deze ronde meetelt.
   Het is geen voorziening en telt in de bewijsladder dus nergens als aanwezig. */
function laagMist(laag, peil) {
  const staat = peil || require('./ci-lokaal').voorzieningStaat;
  return (laag.eist || []).map(naam => staat(naam, { opdracht: '' }, true, WORTEL)).filter(s => !s.er).map(s => s.hoe)
    .concat((laag.vers || []).filter(p => fs.existsSync(p)).map(p => 'een verse map, en ' + p + ' bestaat al: wat erin staat, telt anders mee'));
}

/* WAT EEN STAP VAN DEZE MACHINE MEEKRIJGT: hetzelfde als een poort van
   scripts/ci-lokaal.js (kindOmgeving). Daar heet een rij `gedekt` als de
   Slotsuite zijn doel draait, en scripts/bewijsladder.js telt dat als lokaal.
   Dat is alleen dezelfde handeling als de shell er hier ook niet in lekt. Eerst
   gaf deze functie de hele process.env door: een DATABASE_URL in de shell liet
   de Beproeving (in ronde.yml de sqlite-schaal) hier de PostgreSQL-megamodus
   nemen (scripts/beproeving.js leest DATABASE_URL), en een RTG_-haak of
   NODE_OPTIONS ging net zo goed mee. Wat de stap zelf zet (A11Y_STRICT,
   RTG_TOETSDUUR), gaat mee. De keuring draait in dit proces zelf en valt
   hierbuiten. `werkmap` is er voor een stap die buiten de repository hoort
   te draaien (een samenvoeging van journalen, het aanraken van een journaal);
   anders is het WORTEL. `grens` is er voor een stap met een eigen grens uit
   de keten (de kwalificatie en de beproeving: die van hun job); anders 90
   minuten. De
   keten-laag krijgt er geen: hij draait zonder --alle en met de 90 minuten
   van elke andere stap, zoals op main (eigenaarsbesluit van 21 december
   2026). */
async function draai(cmd, args, extraEnv, werkmap, grens, haken) {
  return slots.metHost(werkmap || WORTEL, () => draaiBinnen(cmd, args, extraEnv, werkmap, grens, haken));
}
async function draaiBinnen(cmd, args, extraEnv, werkmap, grens, haken) {
  /* De haken van npm (kaleAanroep): eerst `npm run <pre>`, dan de stap, en
     alleen na een geslaagde stap `npm run <post>`, zoals npm het doet; zakt er
     een, dan stopt de reeks. Elk in dezelfde map en met dezelfde omgeving, en
     de grens geldt voor de hele reeks. */
  const h = haken || { voor: [], na: [] };
  const reeks = h.voor.map(n => ['npm', ['run', n]]).concat([[cmd, args]], h.na.map(n => ['npm', ['run', n]]));
  const eind = Date.now() + (grens || 90 * 60 * 1000);
  let uit = '', ms = 0, r = null;
  for (const [c, a] of reeks) {
    r = await require('./lib/onderbreekbaar').draai(c, a, { cwd: werkmap || WORTEL, timeout: Math.max(1, eind - Date.now()),
      maxBuffer: 256 * 1024 * 1024, env: require('./ci-lokaal').kindOmgeving({ omgeving: extraEnv || {} }), groepNa: true });
    uit += r.uit || ''; ms += r.ms || 0;
    if (r.status !== 0 || r.signal || r.fout) break;
  }
  return { ok: r.status === 0 && !r.signal && !r.fout, code: r.status, uit, ms };
}

/* HET BOUWSEL IS ER NIET VOOR EEN BEEN VAN DE KETEN (herstelronde 4). De laag
   bouw draait scripts/build.js in de repository, en public/dist staat in
   .gitignore. server/middleware/compressie.js (statischGzip) levert een vers
   bestand onder public/dist/min aan elke browser die gzip vraagt. De jobs van
   de keten die de toetsen, de schermen en de toegankelijkheid draaien, bouwen
   niet: daar keurt de browser de bron. Hier keurde hij na de bouwlaag het
   verkleinde bouwsel van de eigen minifier, een ander artefact onder dezelfde
   gelijkAan. Nu gaat public/dist opzij (naar de ronde) in een laag met een stap
   die gelijkAan een rij van de keten is, en na die laag komt het terug, zoals
   een laag zonder merk (de keten) het ziet. Wat een stap zelf
   in public/dist schrijft, gaat voor de volgende stap ook opzij: in de keten
   heeft elk been een eigen checkout. De rijen die de laag keten speelt
   (scripts/ci-lokaal.js) krijgen het per rij, alleen na een bouw in hun eigen
   job (scripts/lib/bouwsel.js). */
const BOUWSEL = path.join(WORTEL, 'public', 'dist');
const bouwselOpzij = require('./lib/bouwsel').opzij;
/* EN DE MOTOR (herstelronde 5). motor/target staat ook in .gitignore, en een
   job van de keten heeft hem alleen als hij de motor zelf bouwt: in de
   testbenen via de haak pretest:deel. Hier bleef het binaire bestand van een
   eerdere bouw staan, en dat las een been als de motor van HEAD. Nu gaat
   motor/target in dezelfde lagen opzij, voor de hele laag: de eerste haak
   bouwt hem vers op HEAD, de volgende benen bouwen op dezelfde bron niets
   anders, en een laag zonder haak ziet geen motor, zoals in de keten. Na de
   laag staat de eigen bouw er weer. */
const MOTOR = path.join(WORTEL, 'motor', 'target');

/* Een vingerafdruk over alles wat de bouw schrijft: de samengeplakte bundels,
   het geminificeerde bouwsel en de service-workers. Verandert die door een
   verse bouw, dan liep het bouwsel achter op de bron -- goed om te weten, want
   de lagen erna zouden dan iets anders hebben getoetst dan de code. */
function bouwselAfdruk(wortel = WORTEL) {
  const crypto = require('crypto');
  const h = crypto.createHash('sha256');
  const pak = dir => {
    let items = [];
    try { items = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)); } catch (e) { return; }
    for (const it of items) {
      const p = path.join(dir, it.name);
      if (it.isDirectory()) { if (dir.includes('dist')) pak(p); continue; }
      if (!/\.(js|css|webmanifest)$/.test(it.name)) continue;
      h.update(p.replace(wortel, ''));
      try { h.update(fs.readFileSync(p)); } catch (e) {}
    }
  };
  pak(path.join(wortel, 'public', 'dist'));
  pak(path.join(wortel, 'public', 'apps'));
  for (const sw of ['public/sw.js', 'public/apps/foundation/sw.js'])
    try { h.update(fs.readFileSync(path.join(wortel, sw))); } catch (e) {}
  return h.digest('hex');
}

/* "a", "a en b", "a, b en c". */
const en = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' en ' + l[l.length - 1] : l.join('');

/* De laatste betekenisvolle regels van een gezakte stap: genoeg om te weten
   waar het misging, niet zoveel dat het rapport onleesbaar wordt. */
function staart(tekst, n) {
  return String(tekst).split('\n').map(s => s.replace(/\x1b\[[0-9;]*m/g, '').trimEnd())
    .filter(s => s.trim()).slice(-(n || 12)).join('\n');
}

/* DE HELE UITVOER VAN ELKE STAP (proefdraai van de Slotsuite, 21 december
   2026). De staart van een gezakt been was de lcov-tabel van de dekking: de
   not ok-regels stonden nergens meer, en .release/unit-test-fouten.json werd
   door het volgende been overschreven. Een diagnose vroeg een herhaling van
   twintig minuten. Nu gaat de uitvoer van elke stap naar de map van de ronde
   (uitvoer/<laag>/<nn>-<stap>.log), en tonen de console en het rapport van
   een gezakte stap zijn not ok-regels, de staart en waar de rest staat. Na
   een groene ronde gaat dat weg, na een rode blijft het staan. */
const NOT_OK = 40;
function bewaarUitvoer(laag, nr, naam, tekst) {
  const p = path.join(RONDE, 'uitvoer', laag, String(nr).padStart(2, '0') + '-' +
    (naam.replace(/[^\w.]+/g, '-').replace(/^-+|-+$/g, '') || 'stap') + '.log');
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, tekst || '');
  return p;
}
function zakVan(laag, stap, r, log) {
  const regels = String(r.uit || '').split('\n').map(s => s.replace(/\x1b\[[0-9;]*m/g, '').trimEnd());
  return { laag, stap, code: r.code, log, notOk: regels.filter(s => /^\s*not ok\b/.test(s)), staart: staart(r.uit, 14) };
}
const notOkVan = z => z.notOk.slice(0, NOT_OK).concat(z.notOk.length > NOT_OK ? ['(en nog ' + (z.notOk.length - NOT_OK) + ')'] : []);
function toonZak(z) {
  return K.dim + notOkVan(z).concat(z.notOk.length ? ['...'] : [], z.staart.split('\n'), ['de hele uitvoer: ' + z.log])
    .map(s => '    ' + s).join('\n') + K.uit;
}

/* ---------- het geheugen: de vorige ronde uit het rapport terugleren ---------- */
function vorigeRonde() {
  try {
    const t = fs.readFileSync(GEHEUGEN, 'utf8');
    const m = t.match(/```json\s*([\s\S]*?)```\s*$/);
    return m ? JSON.parse(m[1]) : null;
  } catch (e) { return null; }
}

/* Een bevinding krijgt een sleutel die niet meebeweegt met de bewoording,
   zodat "hetzelfde punt, andere zin" toch als hetzelfde punt telt. */
const sleutelVan = b => [b.groep, b.waar || '-', String(b.tekst).slice(0, 60)].join('|');

const GEWICHT = { stuk: 1000, scheef: 100, beter: 10 };
const GROEPGEWICHT = { privacy: 500, beloftes: 400, dekking: 60, pariteit: 40, 'dode code': 30, dubbeling: 10, i18n: 15, omvang: 20 };

function backlog(bevindingen, vorig) {
  const oud = new Map(((vorig && vorig.backlog) || []).map(b => [b.sleutel, b]));
  const nu = bevindingen.map(b => {
    const sleutel = sleutelVan(b);
    const eerder = oud.get(sleutel);
    const rondes = (eerder ? eerder.rondes : 0) + 1;
    // wie blijft staan, klimt: elke overleefde ronde weegt een kwart extra
    const punten = Math.round((GEWICHT[b.soort] || 10) * (1 + 0.25 * (rondes - 1)) + (GROEPGEWICHT[b.groep] || 0));
    return { sleutel, soort: b.soort, groep: b.groep, tekst: b.tekst, waar: b.waar, hoe: b.hoe, rondes, punten };
  });
  nu.sort((a, b) => b.punten - a.punten || a.groep.localeCompare(b.groep));
  const nuSleutels = new Set(nu.map(b => b.sleutel));
  const opgelost = [...oud.values()].filter(b => !nuSleutels.has(b.sleutel));
  const nieuw = nu.filter(b => b.rondes === 1);
  return { backlog: nu, opgelost, nieuw };
}

/* ---------- rapport ---------- */
function schrijfRapport(uitslagen, keuring, gg, naar, ronde) {
  const { gezakt, nietGedraaid, rondemap, zakkers, overgeslagen = [], teruggezet = [] } = ronde;
  const nu = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const r = [];
  r.push('# Rapport van de Slotsuite');
  r.push('');
  r.push('_Automatisch geschreven door `scripts/slotsuite.js` op ' + nu + ' UTC, in de map van de ronde. Niet met de hand bijwerken.');
  r.push('De volgende ronde leest het JSON-blok onderaan terug als geheugen uit RAPPORT-SLOTSUITE.md in de repository:');
  r.push('wie deze ronde het geheugen wil maken, zet dit bestand daar neer en legt het vast._');
  r.push('');
  r.push('## Oordeel');
  r.push('');
  const niet = nietGedraaid.length ? (nietGedraaid.length === 1 ? '1 harde laag draaide' : nietGedraaid.length + ' harde lagen draaiden') +
    ' niet: ' + nietGedraaid.join(', ') + '.' : '';
  r.push(gezakt ? '**GEZAKT** -- ' + gezakt + ' laag(en) staan niet.' + (niet ? ' En ' + niet : '')
    : niet ? '**NIET GROEN** -- ' + niet + ' Een harde laag die niet draaide, is geen geslaagde laag.'
      : overgeslagen.length ? '**STAAT VOOR DE GEVRAAGDE LAGEN** -- ' + overgeslagen.length + (overgeslagen.length === 1 ? ' harde laag' : ' harde lagen') +
        ' niet doorlopen (--snel of --alleen): ' + overgeslagen.join(', ') + '. Dat is geen volle ronde.'
        : '**ALLES STAAT** -- elke laag is doorlopen zonder breuk.');
  r.push('');
  if (teruggezet.length) r.push('**Let op** -- de boomwacht zette terug wat lagen tijdens de ronde in de werkboom schreven: ' + teruggezet.join('; ') +
    '. Schreef iemand anders in die tijd in deze werkboom, dan staat dat werk nu alleen in `' + path.join(RONDE, 'boom') + '`.', '');
  if (rondemap) r.push('De map van deze ronde blijft staan, met wat de lagen daar schreven: `' + rondemap + '`.', '');
  r.push('| Laag | Uitslag | Tijd | Toelichting |');
  r.push('|---|---|---|---|');
  for (const u of uitslagen)
    r.push('| ' + u.naam + ' | ' + (u.overgeslagen ? 'overgeslagen' : u.nietGedraaid ? 'NIET GEDRAAID' : u.ok ? 'staat' : 'GEZAKT') + ' | ' +
      (u.ms ? duur(u.ms) : '-') + ' | ' + (u.toelichting || '') + ' |');
  r.push('');
  if (zakkers.length) r.push('## Wat zakte', '');
  for (const z of zakkers) {
    r.push('### ' + z.laag + ' -- ' + z.stap + ' (exit ' + z.code + ')', '', 'De hele uitvoer: `' + z.log + '`', '');
    if (z.notOk.length) r.push('De not ok-regels (' + z.notOk.length + '):', '', '```', ...notOkVan(z), '```', '');
    r.push('De staart:', '', '```', z.staart, '```', '');
  }

  if (keuring) {
    r.push('## Het logica-oordeel');
    r.push('');
    r.push('- endpoints die in een test voorkomen: **' + (keuring.cijfers.dekking.gedekt || 0) + ' van ' +
      (keuring.cijfers.dekking.routes || 0) + '** (' + (keuring.cijfers.dekking.pct || 0) + '%)');
    r.push('- genres op pariteit bekeken: **' + (keuring.cijfers.pariteit.genres || 0) + '**');
    r.push('- teksten gescand op beloftes: **' + (keuring.cijfers.beloftes.gescand || 0) + '** bestanden, ' +
      (keuring.cijfers.beloftes.gewogen || 0) + ' zin(nen) eerder gewogen en goedgekeurd');
    r.push('- oordeel: **' + keuring.stuk + ' stuk, ' + keuring.scheef + ' scheef, ' + keuring.beter + ' kan beter**');
    r.push('');
  }

  r.push('## Sinds de vorige ronde');
  r.push('');
  if (gg.overgenomen) r.push('De Keuring draaide deze ronde niet, dus de backlog hieronder is die van de vorige ronde, ongewijzigd overgenomen.');
  else if (!gg.vorigBestond) r.push('Dit is de eerste ronde; er is nog niets om mee te vergelijken.');
  else {
    r.push('- opgelost: **' + gg.opgelost.length + '**');
    r.push('- nieuw: **' + gg.nieuw.length + '**');
    r.push('- blijft staan: **' + (gg.backlog.length - gg.nieuw.length) + '**');
    if (gg.opgelost.length) {
      r.push('');
      r.push('Weg sinds de vorige ronde:');
      for (const b of gg.opgelost.slice(0, 15)) r.push('- ' + b.tekst + (b.waar ? ' `' + b.waar + '`' : ''));
    }
  }
  r.push('');

  r.push('## De backlog -- wat de volgende ronde verdient');
  r.push('');
  r.push('Op volgorde van gewicht. Een punt dat rondes overleeft klimt vanzelf; dat is met opzet,');
  r.push('want wat blijft liggen wordt niet minder waar.');
  r.push('');
  const top = gg.backlog.slice(0, 40);
  for (let i = 0; i < top.length; i++) {
    const b = top[i];
    r.push((i + 1) + '. **[' + b.soort.toUpperCase() + ' / ' + b.groep + ']** ' + b.tekst +
      (b.rondes > 1 ? ' _(' + b.rondes + 'e ronde open)_' : ''));
    if (b.waar) r.push('   - waar: `' + b.waar + '`');
    if (b.hoe) r.push('   - aanpak: ' + b.hoe);
  }
  if (gg.backlog.length > top.length) r.push('');
  if (gg.backlog.length > top.length) r.push('_(nog ' + (gg.backlog.length - top.length) + ' punten van lagere prioriteit; zie het JSON-blok.)_');
  r.push('');

  r.push('## Wat deze suite niet bewijst');
  r.push('');
  for (const l of [
    'Eén machine, één node; geen echte productie-opslag en geen echt netwerk tussen de lagen.',
    'De Keuring leest de code, niet de bedoeling: zij vermoedt, en een mens weegt.',
    'De dekkingscijfers tellen of een endpoint in een test VOORKOMT, niet of hij goed getoetst is.',
    SNEL ? 'De Beproeving is deze ronde overgeslagen (--snel); volume, geld en misbruik zijn dus niet getoetst.' :
      'De Beproeving draaide in sqlite-modus tenzij DATABASE_URL was gezet; de 100M-schaal vraagt Postgres.'
  ]) r.push('- ' + l);
  r.push('');

  r.push('<!-- geheugen van de Slotsuite; hier leest de volgende ronde uit terug -->');
  r.push('```json');
  r.push(JSON.stringify({ ronde: nu, gezakt, nietGedraaid: nietGedraaid.length, backlog: gg.backlog }, null, 1));
  r.push('```');
  /* De map van het rapport is de map van de ronde, en die maakt alleen een laag
     die draait. Draaide er geen (--alleen=keten zonder de voorzieningen), dan
     viel de Slotsuite hier om op ENOENT, na NIET GEDRAAID en zonder rapport. */
  fs.mkdirSync(path.dirname(naar), { recursive: true });
  fs.writeFileSync(naar, r.join('\n') + '\n');
}

/* ---------- de suite ----------
   Alleen draaien als hij zelf wordt aangeroepen. Zonder dit slot start een
   require('./slotsuite') de hele suite, en dat is een valstrik die ik zelf al
   in ben gelopen. */
/* `lagen`, `peil`, `boom` en `rapport` (false of een pad) zijn er voor de
   toetsen: een eigen laag, een eigen peiling, een eigen repository voor de
   boomwacht, en geen of een ander rapport. Geeft de exitcode terug. */
/* EEN ONDERBREKING (herstelronde 4, scripts/lib/onderbreekbaar.js). De haak
   hangt voor de hele ronde, dus ook tijdens de start van de diensten: bij
   SIGINT, SIGTERM of SIGHUP stopt de lopende stap met zijn hele procesgroep,
   komt het bouwsel terug, gaan de containers van de ronde weg op hun label, en
   stopt de ronde met 130, 143 of 129, zonder volgende laag en zonder oordeel.
   Elke stap en elke aanroep van docker is daarvoor asynchroon. */
async function suite(opties = {}) {
  return slots.metHost(opties.boom || WORTEL, () => suiteBinnen(opties), { hostslot: opties.hostslot });
}
async function suiteBinnen(opties) {
  const o = { ...opties };
  const root = o.boom || WORTEL;
  const vroeg = await (o.bronpoort || voorbereiding.bronpoort)(root);
  o.controleer = () => { slots.controleer(); voorbereiding.zelfde(root, vroeg.kandidaat); };
  o.controleer();
  /* EEN TWEEDE RONDE IN HETZELFDE PROCES BEGINT LEEG (tegenkeuring D3 ronde 1).
     RONDE is er een per proces, want de lagen dragen hun paden al bij het
     laden. Na een gezakte laag bleef de map staan, en dan zag een volgende
     aanroep wat de vorige schreef: de testdraaier voegt toe aan zijn
     duurregister. Staat er nog een bouwsel opzij (een ronde viel om voor het
     terug was), dan begint er geen ronde: dat gaat niet weg met de map. */
  if (fs.existsSync(RONDE)) {
    const opzij = ['bouwsel', 'motor'].map(n => path.join(RONDE, n)).filter(p => fs.existsSync(p));
    if (opzij.length) {
      console.error('een eerdere ronde liet een bouwsel opzij staan (' + opzij.join(', ') + '); zet het terug en start opnieuw');
      return 1;
    }
    rondeWeg();
  }
  const OB = require('./lib/onderbreekbaar');
  const lopend = { ronde: null, bouwsel: null };
  const opruimen = async () => {
    if (lopend.bouwsel) for (const b of lopend.bouwsel) b.terug();
    if (lopend.ronde) {
      const weg = await require('./lib/diensten').stop(Object.assign({}, o.diensten, { ronde: lopend.ronde }));
      if (!weg.ok) { slots.behoud(weg.fout); throw new Error(weg.fout); }
      lopend.ronde = null;
    }
  };
  const los = OB.bewaak(opruimen);
  let code = null;
  try { code = await verloop(o, lopend); return code; } finally {
    try { await opruimen(); } finally { los(); }
    if (code === 0) rondeWeg(BLIJFT);
    else if (code === null && fs.existsSync(RONDE)) console.error('de Slotsuite viel om; de map van de ronde blijft staan: ' + RONDE);
  }
}
async function verloop(o, lopend) {
  const t0 = Date.now();
  console.log('\n' + K.vet + 'DE SLOTSUITE' + K.uit + K.dim + ' -- de laatste die spreekt' + K.uit);
  if (SNEL) console.log(K.geel + '  (snelle modus: de Beproeving wordt overgeslagen)' + K.uit);

  const uitslagen = [];
  let keuring = null, gezakt = 0;
  const nietGedraaid = [], zakkers = [];
  /* Harde lagen die --snel of --alleen oversloeg, en wat de boomwacht terugzette:
     het oordeel noemt ze (naherstel 1, tegenkeuring). */
  const overgeslagen = [], teruggezet = [];
  let terugBestanden = 0;
  /* De lagen die deze ronde draaiden, gezakt of niet (`volgtUit`). */
  const gedraaid = new Set();

  try {
  for (const laag of o.lagen || LAGEN) {
    o.controleer();
    const over = ALLEEN && !ALLEEN.includes(laag.id) ? 'niet gevraagd' : SNEL && laag.overslaanBijSnel ? 'overgeslagen (--snel)' : null;
    if (over) { if (laag.hard) overgeslagen.push(laag.naam); uitslagen.push({ naam: laag.naam, overgeslagen: true, ok: true, toelichting: over }); continue; }
    kop(laag.naam);

    const zonder = (laag.volgtUit || []).filter(id => !gedraaid.has(id));
    const volgt = zonder.length ? 'volgt uit ' + en(laag.volgtUit) + ', en ' + en(zonder) + (zonder.length > 1 ? ' draaiden' : ' draaide') + ' deze ronde niet' : '';
    const mist = laagMist(laag, o.peil);
    if (volgt || mist.length) {
      if (laag.hard) nietGedraaid.push(laag.naam);
      if (volgt) console.log('  ' + K.geel + 'NIET GEDRAAID' + K.uit + '  de laag ' + volgt);
      if (mist.length) console.log('  ' + K.geel + 'NIET GEDRAAID' + K.uit + '  de laag eist wat hier ontbreekt:');
      for (const m of mist) console.log('    ' + K.dim + m + K.uit);
      uitslagen.push({ naam: laag.naam, ok: false, nietGedraaid: true, ms: 0,
        toelichting: [volgt, mist.length ? 'ontbreekt: ' + mist.join('; ') : ''].filter(Boolean).join('; ') });
      continue;
    }

    if (laag.bouw) {
      gedraaid.add(laag.id);
      const voor = bouwselAfdruk(o.boom || WORTEL);
      process.stdout.write('  ' + 'bundels + hashes'.padEnd(22));
      /* `bouw` als [opdracht, argumenten] is er voor de toetsen: een bouw die zakt. */
      const r = await draai(...(Array.isArray(laag.bouw) ? laag.bouw : [NODE, ['scripts/build.js']]));
      const log = bewaarUitvoer(laag.id, 1, 'bundels en hashes', r.uit);
      const vers = bouwselAfdruk(o.boom || WORTEL) === voor;
      console.log((r.ok ? K.groen + 'staat' : K.rood + 'GEZAKT (exit ' + r.code + ')') + K.uit + K.dim + '  ' + duur(r.ms) + K.uit);
      if (!r.ok) { gezakt++; zakkers.push(zakVan(laag.naam, 'bundels en hashes', r, log)); console.log(toonZak(zakkers[zakkers.length - 1])); }
      else if (!vers) { gezakt++; console.log('  ' + K.rood + 'GEZAKT' + K.uit + '  bouwsel veranderde; leg de nieuwe kandidaat vast vóór verder testen.'); }
      uitslagen.push({ naam: laag.naam, ok: r.ok && vers, ms: r.ms,
        toelichting: !r.ok ? 'de bouw zelf zakte' : vers ? 'het bouwsel stond al vers' : 'bouwsel gewijzigd; nieuwe kandidaat vereist' });
      if (!r.ok || !vers) break;
      o.controleer();
      continue;
    }

    if (laag.intern) {
      gedraaid.add(laag.id);
      const t1 = Date.now();
      try {
        delete require.cache[require.resolve('./keuring.js')];
        keuring = require('./keuring.js').keur();
        const ok = keuring.stuk === 0;
        if (!ok) gezakt++;
        console.log('  ' + (ok ? K.groen + 'staat' : K.rood + 'GEZAKT') + K.uit + '  ' +
          keuring.stuk + ' stuk, ' + keuring.scheef + ' scheef, ' + keuring.beter + ' kan beter');
        uitslagen.push({ naam: laag.naam, ok, ms: Date.now() - t1,
          toelichting: keuring.stuk + ' stuk, ' + keuring.scheef + ' scheef, ' + keuring.beter + ' kan beter' });
      } catch (e) {
        gezakt++;
        console.log('  ' + K.rood + 'GEZAKT' + K.uit + '  de Keuring zelf viel om: ' + (e && e.message));
        uitslagen.push({ naam: laag.naam, ok: false, ms: Date.now() - t1, toelichting: 'de Keuring zelf viel om' });
      }
      continue;
    }

    /* DE DIENSTEN VAN DE LAAG (de PostgreSQL-laag): gestart en gezond voor de
       eerste stap, en na de laatste weer weg, ook als een stap zakt. Start er
       een niet, dan zakt de laag en draait er niets. Een onderbreking ruimt ze
       op via de haak van suite() (`lopend.ronde`). `o.diensten` is er voor de
       toetsen (een nagemaakte docker). */
    let diensten = null;
    const opruimen = async () => { const weg = await diensten.stop(); if (!weg.ok) slots.behoud(weg.fout); diensten = null; lopend.ronde = null; return weg; };
    let laagOk = true, laagMs = 0;
    const toel = [];
    const ketenvorm = (laag.stappen || []).some(st => st[2] && st[2].keten);
    const bouwsel = bouwselOpzij(o.bouwsel || BOUWSEL, RONDE);
    const motor = bouwselOpzij(o.motor || MOTOR, RONDE, 'motor');
    if (laag.diensten) {
      process.stdout.write('  ' + 'diensten'.padEnd(22));
      const t1 = Date.now();
      lopend.ronde = path.basename(RONDE);
      diensten = await require('./lib/diensten').start(laag.diensten, Object.assign({ ronde: lopend.ronde, grens: laag.grens }, o.diensten));
      laagMs += Date.now() - t1;
      if (!diensten.ok) {
        const fout = diensten.fout;
        const weg = await opruimen();
        if (laag.hard) gezakt++;
        console.log(K.rood + 'GEZAKT' + K.uit + K.dim + '  ' + duur(laagMs) + K.uit + '\n    ' + K.dim + fout + (weg.ok ? '' : '\n    ' + weg.fout) + K.uit);
        uitslagen.push({ naam: laag.naam, ok: false, ms: laagMs, toelichting: 'de diensten: ' + fout + (weg.ok ? '' : '; ' + weg.fout) });
        if (laag.hard || !weg.ok) break;
        continue;
      }
      console.log(K.groen + 'staat' + K.uit + K.dim + '  ' + duur(laagMs) + '  ' + diensten.regels.join(', ') + K.uit);
    }
    gedraaid.add(laag.id);
    const boom = o.boom || WORTEL;
    const stand = laag.boomwacht ? boomStand(boom) : null;
    let boomToel = '';
    try {
      if (ketenvorm) { lopend.bouwsel = [bouwsel, motor]; bouwsel.opzij(); motor.opzij(); }
      let nr = 0;
      for (const [naam, [cmd, args, env, werkmap, grens, haken]] of laag.stappen) {
        o.controleer();
        if (ketenvorm) bouwsel.weg();
        process.stdout.write('  ' + naam.padEnd(22));
        const r = await draai(cmd, args, env, werkmap, grens, haken);
        const log = bewaarUitvoer(laag.id, ++nr, naam, r.uit);
        laagMs += r.ms;
        console.log((r.ok ? K.groen + 'staat' : K.rood + 'GEZAKT (exit ' + r.code + ')') + K.uit + K.dim + '  ' + duur(r.ms) + K.uit);
        if (!r.ok) {
          laagOk = false;
          toel.push(naam + ' gezakt');
          zakkers.push(zakVan(laag.naam, naam, r, log));
          console.log(toonZak(zakkers[zakkers.length - 1]));
          break;
        }
        o.controleer();
      }
    } finally {
      if (ketenvorm) { try { bouwsel.terug(); } finally { motor.terug(); lopend.bouwsel = null; } }
      if (diensten) {
        const weg = await opruimen();
        if (!weg.ok) { laagOk = false; toel.push('opruimen: ' + weg.fout); console.log('  ' + K.rood + 'GEZAKT' + K.uit + '  ' + weg.fout); }
      }
    }
    if (laag.boomwacht) {
      const b = boomTerug(stand, boom, path.join(RONDE, 'boom', laag.id));
      if (b.bewaard.length) {
        teruggezet.push(laag.naam + ' (' + b.bewaard.join(', ') + ')');
        terugBestanden += b.bewaard.length;
        boomToel = 'schreef in de werkboom en staat weer zoals hij was: ' + b.bewaard.join(', ') + ' (bewaard in `' + b.naar + '`)';
        console.log('  ' + K.geel + 'teruggezet' + K.uit + '  ' + boomToel);
      }
      if (b.blijft.length) {
        laagOk = false;
        toel.push('de laag veranderde wat al vuil was, en dat staat er nog: ' + b.blijft.join(', '));
        console.log('  ' + K.rood + 'GEZAKT' + K.uit + '  ' + toel[toel.length - 1]);
      }
    }
    if (!laagOk && laag.hard) gezakt++;
    uitslagen.push({ naam: laag.naam, ok: laagOk, ms: laagMs, toelichting: [toel.join(', ') || 'alle stappen staan'].concat(boomToel || []).join('; ') });
    if (!laagOk && laag.hard) break;
    o.controleer();
  }
  o.controleer();
  } catch (e) {
    gezakt++; uitslagen.push({ naam: 'Kandidaatcontrole', ok: false, toelichting: e.message });
    console.error('[slotsuite] ' + e.message);
  }

  const vorig = vorigeRonde();
  /* Zonder Keuring is er niets nieuws te wegen. De backlog van de vorige ronde
     blijft dan staan zoals hij was: hem leegmaken zou "alles opgelost" liegen. */
  const gg = keuring ? backlog(keuring.bevindingen, vorig)
    : { backlog: (vorig && vorig.backlog) || [], opgelost: [], nieuw: [], overgenomen: true };
  gg.vorigBestond = !!vorig;
  const rondemap = gezakt + nietGedraaid.length && fs.existsSync(RONDE) ? RONDE : null;
  if (o.rapport !== false) schrijfRapport(uitslagen, keuring, gg, typeof o.rapport === 'string' ? o.rapport : RAPPORT,
    { gezakt, nietGedraaid, rondemap, zakkers, overgeslagen, teruggezet });

  kop('SLOTOORDEEL');
  console.log('  doorlooptijd  : ' + duur(Date.now() - t0));
  console.log('  backlog       : ' + gg.backlog.length + ' punten' +
    (gg.vorigBestond ? ' (' + gg.nieuw.length + ' nieuw, ' + gg.opgelost.length + ' opgelost)' : ' (eerste ronde)'));
  if (o.rapport !== false) console.log('  rapport       : ' + (typeof o.rapport === 'string' ? o.rapport : RAPPORT));
  if (rondemap) console.log('  rondemap      : ' + rondemap + ' (blijft staan na een laag die zakte of niet draaide)');
  if (terugBestanden) console.log('  let op        : de boomwacht zette ' + terugBestanden + ' bestand(en) terug; bewaard in ' + path.join(RONDE, 'boom'));
  console.log('  OORDEEL       : ' + (gezakt ? K.rood + gezakt + ' LAAG/LAGEN GEZAKT' + (nietGedraaid.length ? ', ' + nietGedraaid.length + ' NIET GEDRAAID' : '')
    : nietGedraaid.length ? K.geel + 'NIET GROEN -- ' + nietGedraaid.length + ' LAAG/LAGEN NIET GEDRAAID'
      : overgeslagen.length ? K.geel + 'STAAT VOOR DE GEVRAAGDE LAGEN -- ' + overgeslagen.length + ' HARDE LAAG/LAGEN OVERGESLAGEN' : K.groen + 'ALLES STAAT') + K.uit);
  if (gg.backlog.length) {
    console.log('\n  ' + K.vet + 'De volgende ronde verdient:' + K.uit);
    for (const b of gg.backlog.slice(0, 5))
      console.log('    - [' + b.soort + '] ' + b.tekst.slice(0, 96) + (b.rondes > 1 ? K.geel + ' (' + b.rondes + 'e ronde open)' + K.uit : ''));
  }
  console.log('');
  return gezakt + nietGedraaid.length === 0 ? 0 : 1;
}

if (require.main === module) suite().then(code => { process.exitCode = code; })
  .catch(e => { console.error('[slotsuite] ' + e.message); process.exitCode = e.exitcode || 1; });
module.exports = { suite, LAGEN, CANARY_WIJKT_AF, tweelingen, KETENSTAP, RONDE, draai, laagMist, beproevingVanKeten, a11yVanKeten, schermenVanKeten, toetsenVanKeten, vloerVanKeten, postgresVanKeten, veranderbereikVanKeten };
