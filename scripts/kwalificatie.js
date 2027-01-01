#!/usr/bin/env node
/* De releasekwalificatie: test de bytes van het image, niet een tweede bouw.
   Zie scripts/lib/kwalificatie.js voor de keten. Drie standen:

     node scripts/kwalificatie.js --uit-image --image=<lokale tag>
        haalt inhoudsbewijs, Rust-binaries en frontend-build UIT het image in de
        werkboom en legt het image-ID vast;
     node scripts/kwalificatie.js --controle --fase=voor|na
        de werkboom moet byte voor byte de runtime-inhoud van dat image zijn;
     node scripts/kwalificatie.js --gepubliceerd --image=<registryverwijzing>
        het gepubliceerde (en teruggehaalde) image heeft hetzelfde image-ID;
     node scripts/kwalificatie.js --lokaal [--afbouw]
        dezelfde bouw en dezelfde voor-controle als de releaseketen, op deze
        machine; met --afbouw ook de afbouw en de na-controle ertussen (zie
        lokaal() hieronder).

   Elke afwijking is exitcode 1. Er is geen vlag die een verschil toestaat. */
'use strict';

const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const kw = require('./lib/kwalificatie');
const slots = require('./lib/voorbereidingsslot');
const voorbereiding = require('./lib/pr-voorbereiding');

const ROOT = path.join(__dirname, '..');
const ID = /^sha256:[a-f0-9]{64}$/;
/* Alleen de expliciete, door stempelBouw herschreven shelloutputs. Andere
   bronverschillen blijven door de ongewijzigde bytecontrole geweigerd. */
const BOUWSHELL = ['public/apps/app-main.js', 'public/apps/app-main/app-main-01.js',
  'public/apps/app.html', 'public/apps/werkruimte.html'];
const VLAGGEN = new Set(['uit-image', 'controle', 'gepubliceerd', 'image', 'backup', 'fase', 'lokaal', 'afbouw']);

function arg(naam) {
  const v = process.argv.find(a => a.startsWith('--' + naam + '='));
  return v ? v.slice(naam.length + 3) : null;
}

function docker(args, opties = {}) {
  const r = cp.spawnSync('docker', args, { encoding: opties.binair ? 'buffer' : 'utf8', maxBuffer: 1 << 30 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error('docker ' + args[0] + ' stopte met ' + r.status + ': ' +
    String(r.stderr || '').trim().slice(0, 400));
  return opties.binair ? r.stdout : String(r.stdout || '').trim();
}

function imageId(ref) {
  const id = docker(['image', 'inspect', '--format', '{{.Id}}', ref]);
  if (!ID.test(id)) throw new Error('Docker gaf geen geldig image-ID voor ' + ref + '.');
  return id;
}

function vervang(doel, bron) {
  fs.rmSync(doel, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(doel), { recursive: true });
  fs.cpSync(bron, doel, { recursive: true });
}

/* Het backupimage draagt zeven scripts uit deze werkboom. Ze moeten byte voor
   byte gelijk zijn: anders draait de back-up iets anders dan wat getest is. */
const BACKUPSCRIPTS = [
  ['/usr/local/bin/rtg-eap-herstelblokkade', 'scripts/docker/eap-herstelblokkade.sh'],
  ['/usr/local/bin/rtg-eap-herstelarchief', 'scripts/docker/eap-herstelarchief.sh'],['/usr/local/bin/rtg-backup', 'scripts/docker/backup.sh'],
  ['/usr/local/bin/rtg-herstel', 'scripts/docker/herstel.sh'],
  ['/usr/local/bin/rtg-backup-envelop', 'scripts/docker/backup-envelop.sh'],
  ['/usr/local/bin/rtg-backup-controle', 'scripts/docker/backup-controle.sh'],
  ['/usr/local/bin/rtg-backup-sleutel', 'scripts/docker/backup-sleutel.sh']];
function backupscripts(id) {
  const container = docker(['create', id]);
  const uit = {};
  try {
    for (const [binnen, rel] of BACKUPSCRIPTS) {
      const tar = docker(['cp', container + ':' + binnen, '-'], { binair: true });
      const bytes = uitTar(tar);
      const werk = fs.readFileSync(path.join(ROOT, rel));
      if (!bytes.equals(werk)) throw new Error('Backupimage: ' + binnen + ' is niet byte voor byte ' + rel + '.');
      uit[rel] = kw.sha256(werk);
    }
  } finally { cp.spawnSync('docker', ['rm', '-f', container]); }
  return uit;
}

/* Een `docker cp ... -` geeft een tar met een bestand. Header 512 bytes,
   grootte octaal op offset 124. */
function uitTar(tar) {
  const grootte = parseInt(tar.subarray(124, 136).toString('ascii').replace(/\0.*$/, '').trim(), 8);
  if (!Number.isSafeInteger(grootte) || grootte < 0 || 512 + grootte > tar.length)
    throw new Error('Onleesbare tar uit docker cp.');
  return tar.subarray(512, 512 + grootte);
}

function uitImage() {
  const ref = arg('image');
  const backupRef = arg('backup');
  if (!ref || !backupRef) throw new Error('--image=<tag> en --backup=<tag> zijn allebei verplicht.');
  const id = imageId(ref);
  const backupId = imageId(backupRef);
  const backupScripts = backupscripts(backupId);
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'rtg-kwal-'));
  const container = docker(['create', id]);
  try {
    for (const [binnen, buiten] of [['/app/release-bewijs.json', 'release-bewijs.json'],
      ['/app/rtg-motor', 'rtg-motor'], ['/app/rtg-sentinel', 'rtg-sentinel'], ['/app/public/dist', 'dist'],
      ['/app/public/sw.js', 'sw.js'], ['/app/public/apps/foundation/sw.js', 'foundation-sw.js']])
      docker(['cp', container + ':' + binnen, path.join(tmp, buiten)]);
    for (const rel of BOUWSHELL) {
      fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true });
      docker(['cp', container + ':/app/' + rel, path.join(tmp, rel)]);
    }
  } finally { cp.spawnSync('docker', ['rm', '-f', container]); }
  const bewijsBytes = fs.readFileSync(path.join(tmp, 'release-bewijs.json'));
  const bewijs = JSON.parse(bewijsBytes.toString('utf8'));
  const head = cp.spawnSync('git', ['-C', ROOT, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
  const commit = String(head.stdout || '').trim();
  if (!bewijs.bron || String(bewijs.bron.commit || '').toLowerCase() !== commit.toLowerCase())
    throw new Error('Het image is niet uit de commit van deze werkboom gebouwd (' +
      (bewijs.bron && bewijs.bron.commit) + ' tegen ' + commit + ').');
  /* Geen lokaal werk wegschrijven: alleen HEAD of reeds uitgepakte imagebytes.
     Controleer alle doelen vóór de eerste vervanging. */
  for (const rel of BOUWSHELL) {
    const werk = fs.readFileSync(path.join(ROOT, rel));
    const gebouwd = fs.readFileSync(path.join(tmp, rel));
    const bron = cp.spawnSync('git', ['-C', ROOT, 'show', 'HEAD:' + rel]);
    if (!werk.equals(gebouwd) && (bron.status !== 0 || !Buffer.isBuffer(bron.stdout) || !werk.equals(bron.stdout)))
      throw new Error('Kwalificatie weigert lokale wijziging in ' + rel + '.');
  }
  fs.mkdirSync(path.join(ROOT, '.release'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, kw.REL.imageBewijs), bewijsBytes);
  /* De geteste binaries ZIJN de geleverde: op de imagepaden (die het
     inhoudsbewijs noemt) en op het pad waar de toetsen de motor zoeken. */
  for (const bin of ['rtg-motor', 'rtg-sentinel']) {
    vervang(path.join(ROOT, bin), path.join(tmp, bin));
    vervang(path.join(ROOT, 'motor/target/release', bin), path.join(tmp, bin));
    fs.chmodSync(path.join(ROOT, bin), 0o755);
    fs.chmodSync(path.join(ROOT, 'motor/target/release', bin), 0o755);
  }
  vervang(path.join(ROOT, 'public/dist'), path.join(tmp, 'dist'));
  /* De build stempelt beide workers met de hash van hun werkelijke shell.
     Ook die gebouwde bytes moeten daarom uit hetzelfde image komen; alleen
     dist terughalen liet de voor-controle na iedere shellwijziging zakken. */
  vervang(path.join(ROOT, 'public/sw.js'), path.join(tmp, 'sw.js'));
  vervang(path.join(ROOT, 'public/apps/foundation/sw.js'), path.join(tmp, 'foundation-sw.js'));
  for (const rel of BOUWSHELL) vervang(path.join(ROOT, rel), path.join(tmp, rel));
  fs.rmSync(tmp, { recursive: true, force: true });
  kw.schrijfJson(ROOT, kw.REL.image, { formaat: kw.FORMAAT + '-image', image: ref, imageId: id,
    commit, bewijsSha256: kw.sha256(bewijsBytes), inhoudSha256: bewijs.inhoudSha256,
    backup: backupRef, backupImageId: backupId, backupScripts,
    gepubliceerdImageId: null, gepubliceerdBackupImageId: null, uitgepakt: new Date().toISOString() });
  console.log('Kwalificatie: werkboom draagt nu de runtimebytes van ' + id);
}

function controle() {
  const r = kw.fase(ROOT, arg('fase'));
  if (!r.ok) {
    for (const v of r.verschillen) console.error('✗ ' + v.soort + ' ' + (v.pad || ''));
    if (r.aantalVerschillen > r.verschillen.length)
      console.error('✗ plus ' + (r.aantalVerschillen - r.verschillen.length) + ' andere verschillen');
    throw new Error('De werkboom (' + r.fase + ' de tests) is niet byte voor byte het image ' + r.imageId + '.');
  }
  console.log('Kwalificatie ' + r.fase + ': ' + r.bestandAantal + ' runtimebestanden gelijk aan ' + r.imageId +
    (r.extraToegestaan.length ? ' (niet geleverd volgens .dockerignore: ' + r.extraToegestaan.join(', ') + ')' : ''));
}

function gepubliceerd() {
  const ref = arg('image');
  const backupRef = arg('backup');
  if (!ref || !backupRef) throw new Error('--image=<registryverwijzing> en --backup=<registryverwijzing> zijn verplicht.');
  const rec = kw.imageRecord(ROOT);
  const id = imageId(ref);
  const backupId = imageId(backupRef);
  if (id !== rec.imageId)
    throw new Error('Het gepubliceerde image ' + id + ' is niet het gekwalificeerde image ' + rec.imageId + '.');
  if (backupId !== rec.backupImageId)
    throw new Error('Het gepubliceerde backupimage ' + backupId + ' is niet het gekwalificeerde ' + rec.backupImageId + '.');
  kw.schrijfJson(ROOT, kw.REL.image, { ...rec, gepubliceerd: ref, gepubliceerdImageId: id,
    gepubliceerdBackup: backupRef, gepubliceerdBackupImageId: backupId });
  kw.samenvatting(ROOT);
  console.log('Kwalificatie: gepubliceerd image is het geteste image (' + id + ').');
}

/* ---------- DE KWALIFICATIE OP DEZE MACHINE ----------

   WAAROM HIJ ALLEEN IN DE KETEN STOND. De drie standen hierboven hangen aan
   een image dat .github/workflows/release-image.yml net heeft gebouwd, en ze
   SCHRIJVEN in de werkboom: --uit-image vervangt public/dist en de
   Rust-binaries door de bytes uit het image. scripts/ci-lokaal.js kan zo'n
   stap hier niet draaien (de tags komen uit een eerdere stap), en dat is
   terecht: in iemands eigen werkboom zou hij diens bouwsel overschrijven.

   WAT --lokaal DOET. Precies de bouw en de voor-controle van de keten, maar in
   een TIJDELIJKE werkboom op HEAD, zodat de werkboom van de ontwikkelaar
   nergens wordt aangeraakt:
     1. de twee `docker build`-opdrachten, GELEZEN uit release-image.yml (geen
        kopie hier die achter kan lopen), met lokale tags in plaats van de
        registrytags en de commit van HEAD in plaats van $GITHUB_SHA;
     2. --uit-image en --controle --fase=voor, ook gelezen uit de werkstroom;
     3. opruimen: de tijdelijke werkboom en de twee lokale images.
   Dat is de korte route, en die draait .github/workflows/kwalificatie-lokaal.yml
   op elke wijziging waar hij van afhangt.

   WAT --lokaal --afbouw ERBIJ DOET (de Slotsuite). De job verder, tot en met de
   na-controle, op de imagebytes in diezelfde werkboom: `npm ci`, het herstel
   met het gebouwde back-upimage, `npm run afbouw:software` met de omgeving van
   zijn stap en de diensten van de job (PostgreSQL en Redis, gestart zoals de
   runner ze start, scripts/lib/diensten.js), en dan --controle --fase=na. Pas
   met de afbouw ertussen kan de na-controle zakken; zonder draait hij niet.

   WAT GEEN VAN BEIDE DOET, en dat staat er met opzet (lokaalGrens hieronder,
   en de bewijsladder leest het). Publiceren (--gepubliceerd) vraagt een
   registry. Een stap met een geheim, of een script dat zelf een waarde van de
   runner leest, speelt de route niet: hier is dat een andere handeling. Zo
   blijft de stuklijst van de keten: scripts/imageherkomst.js leest zelf
   GITHUB_WORKFLOW, GITHUB_RUN_ID en RUNNER_NAME.

   EIS, geen terugval: een schone werkboom (het image komt uit HEAD; een
   wijziging die niet gecommit is, zit er niet in en zou als gekwalificeerd
   lezen), een draaiende docker-daemon, de node die setup-node in de keten zet
   (nodeAnders) en een clone met de hele geschiedenis, want zo checkt de keten
   uit. Ontbreekt er een, dan zakt hij -- een overgeslagen kwalificatie telt
   nooit als groen. De lange route vraagt daarbij de diensten van de job op
   hun eigen poorten (scripts/lib/diensten.js zakt op een bezette poort) en
   wat de afbouw met RTG_EIS_INFRA eist; daar zakt de afbouw zelf op. */
const LOKAAL_WAARDEN = ['GITHUB_SHA', 'RTG_CANDIDATE_IMAGE', 'RTG_CANDIDATE_BACKUP_IMAGE'];

function woorden(opdracht) {
  const uit = [];
  let huidig = '', aanhaling = null, heeft = false;
  for (const c of String(opdracht)) {
    if (aanhaling) { if (c === aanhaling) aanhaling = null; else huidig += c; continue; }
    if (c === '"' || c === "'") { aanhaling = c; heeft = true; continue; }
    if (/\s/.test(c)) { if (heeft || huidig) uit.push(huidig); huidig = ''; heeft = false; continue; }
    if (/[;&|<>`\\]/.test(c)) throw new Error('Kwalificatie lokaal: de opdracht "' + opdracht + '" is geen enkelvoudige opdracht.');
    huidig += c; heeft = true;
  }
  if (aanhaling) throw new Error('Kwalificatie lokaal: open aanhaling in "' + opdracht + '".');
  if (heeft || huidig) uit.push(huidig);
  return uit;
}

/* DE ROUTE, uit de werkstroom zelf. Elke stap van de job `image` tot de
   na-controle (de korte route: tot en met de voor-controle) wordt hier gelezen,
   en elke stap valt in een van drie soorten; wat in geen ervan past, maakt de
   route ongeldig in plaats van stil anders.

     SPEELT     de route draait de opdracht letterlijk, met alleen de drie
                ketenwaarden ingevuld (LOKAAL_WAARDEN). Een andere $-verwijzing
                gooit. Een poort moet bovendien hier te draaien zijn zoals de
                lokale keten dat oordeelt (werkstroom.js, oordeel): geen geheim,
                geen ketenwaarde, geen script dat zelf de runner leest.
     VERVANGT   inrichting die de route niet speelt en waarvoor ze iets anders
                in de plaats heeft: de tag (de lokale waarden, en ook in de
                omgeving van elke stap erna, zoals GITHUB_ENV dat doet), de
                apt-installatie en Chromium (de afbouw eist die soorten met
                RTG_EIS_INFRA, en een volle testronde zakt op elke overgeslagen
                toets), de checkout (de tijdelijke werkboom, met de geschiedenis
                van deze repository) en setup-node (de node van dit proces).
     LAAT       een andere poort: een eigen doel met een eigen rij op de
                bewijsladder, dat hier niet draait (een geheim of de runner).
   `opties.afbouw` kiest de lange route. */
const SPEELT = [
  { vorm: /^npm ci$/, afbouw: true },
  { vorm: /^docker build\b/ },
  { vorm: /^node scripts\/kwalificatie\.js --(?:uit-image|controle --fase=voor)\b/ },
  { vorm: /^node scripts\/backupcontainerproef\.js --image=/, afbouw: true },
  { vorm: /^npm run afbouw:software$/, afbouw: true, verplicht: true },
  { vorm: /^node scripts\/kwalificatie\.js --controle --fase=na\b/, afbouw: true }
];
const NA = /^node scripts\/kwalificatie\.js --controle --fase=na\b/;
const VOOR = /^node scripts\/kwalificatie\.js --controle --fase=voor\b/;
const TAG = [/^[a-z_]+="\$\{GITHUB_REPOSITORY,,\}"$/, /^echo "([A-Z_]+)=[^"]*" >> "\$GITHUB_ENV"$/];
/* Wat de apt-stap levert, en de soort van test/infra.js die de afbouw ervoor eist. */
const PAKKET = { 'libxml2-utils': 'xmllint', 'redis-server': 'redis-server' };
const INFRA = ['pg', 'redis', 'redis-server', 'browser', 'xmllint', 'openssl', 'proc', 'ps'];
const ACTIE = /^actions\/(checkout|setup-node)@/;

function lokaalRoute(root, waarden, opties) {
  const W = require('./lib/werkstroom');
  const afbouw = !!(opties && opties.afbouw);
  const weiger = t => { throw new Error('Kwalificatie lokaal: ' + t); };
  const tekst = fs.readFileSync(path.join(root, '.github/workflows/release-image.yml'), 'utf8');
  const doc = W.ontleed(tekst);
  const job = (doc.jobs || {}).image || {};
  if (doc.env || doc.defaults || job.env || job.defaults || job.container)
    weiger('de werkstroom of de job `image` zet een omgeving, standaarden of een container; de route is niet af te leiden.');
  const { diensten, fout } = W.dienstenVan(job);
  if (fout) weiger('de diensten van de job `image`: ' + fout);
  const gaten = W.poortenVan('release-image.yml', tekst).filter(g => g.job === 'image');
  const vul = t => t.replace(/\$\{?([A-Z_]+)\}?/g, (m, naam) => {
    if (!LOKAAL_WAARDEN.includes(naam) || !waarden[naam]) weiger('"' + t + '" leunt op $' + naam + ', en die bestaat hier niet.');
    return waarden[naam];
  });
  /* Wat de afbouw met RTG_EIS_INFRA eist: daarop leunt de lange route voor wat
     de apt-stap en browserinstall.js op de runner leveren. */
  const afbouwGat = gaten.find(g => SPEELT.some(r => r.verplicht && r.vorm.test(g.opdracht)));
  if (afbouw && !afbouwGat) weiger('de lange route speelt de afbouw, en die staat niet in release-image.yml.');
  const infra = String(((afbouwGat || {}).env || {}).RTG_EIS_INFRA || '').trim();
  const eist = new Set(infra === 'alles' ? INFRA : infra.split(',').map(x => x.trim()));
  const stappen = [];
  const kandidaat = {};
  const gelaten = [];
  /* Wat de gespeelde stappen van de machine vragen, zonder de diensten die de
     route zelf start: de Slotsuite eist het voor haar laag. */
  const eisen = new Set();
  let nodeBestand = null;
  for (const stap of job.steps || []) {
    if (stap && typeof stap.uses === 'string') {
      const m = ACTIE.exec(stap.uses);
      if (!m) weiger('de stap ' + stap.uses + ' kent de route niet; de route is niet af te leiden.');
      /* De checkout is de tijdelijke werkboom: de hele geschiedenis van deze
         repository, zonder credentials. setup-node is de node van dit proces,
         en lokaal() eist dat dat de versie uit het bestand is. */
      const met = stap.with || {};
      const wil = m[1] === 'checkout' ? { 'fetch-depth': '0', 'persist-credentials': 'false' }
        : Object.assign({ 'node-version-file': String(met['node-version-file']) }, 'cache' in met ? { cache: 'npm' } : {});
      const goed = (m[1] === 'checkout' || /^(?!.*\.\.)[\w.-]+(?:\/[\w.-]+)*$/.test(String(met['node-version-file']))) &&
        Object.keys(met).length === Object.keys(wil).length && Object.entries(wil).every(([k, v]) => k in met && String(met[k]) === v);
      if (!goed || stap.if !== undefined || stap.env !== undefined)
        weiger('de stap ' + stap.uses + ' zet ' + JSON.stringify(met) + (stap.if !== undefined || stap.env !== undefined ? ' met een voorwaarde of omgeving' : '') +
          ', en de route speelt alleen een volledige checkout zonder credentials en een node uit een versiebestand.');
      if (m[1] === 'setup-node') nodeBestand = met['node-version-file'];
      continue;
    }
    if (!stap || typeof stap.run !== 'string') weiger('een stap zonder run of uses; de route is niet af te leiden.');
    for (const o of W.opdrachtenUit(stap.run)) {
      const g = gaten.find(x => x.opdracht === o.opdracht && x.stap === (stap.name || '(zonder naam)'));
      if (!g) weiger('"' + o.opdracht + '" staat niet in de poorten van werkstroom.js.');
      const regel = SPEELT.find(r => r.vorm.test(o.opdracht));
      if (regel && regel.afbouw && !afbouw) continue;
      if (regel) {
        if (stap.if !== undefined || stap.shell !== undefined || stap['working-directory'] !== undefined || stap['continue-on-error'] !== undefined)
          weiger('"' + o.opdracht + '" heeft een voorwaarde, een eigen shell of werkmap; de route speelt hem niet anders.');
        const ingevuld = vul(o.opdracht);
        const env = Object.assign({}, stap.env || {});
        let anders = null;
        if (g.soort === 'toets') {
          const oordeel = W.oordeel(Object.assign({}, g, { opdracht: ingevuld }));
          /* EEN LEZING VAN DE RUNNER IN WAT DE STAP LAADT (herstelronde 6,
             scripts/lib/runnersluiting.js). De afbouw laadt test/lib/coturn.js,
             dat in CI gooit als turnserver ontbreekt, en deze job zet coturn
             niet neer: in de keten zakt de afbouw daar, hier niet. De route
             speelt hem toch, want zonder afbouw kan de na-controle niet zakken,
             maar zegt het (`anders`); scripts/bewijsladder.js telt hem dan niet
             als dezelfde vorm. Elke andere reden weigert, zoals voorheen. */
          if (!oordeel.lokaal && oordeel.soortReden === 'runnersluiting') anders = oordeel.reden;
          else if (!oordeel.lokaal) weiger('"' + o.opdracht + '" is hier een andere handeling: ' + oordeel.reden + '.');
          /* cargo: `npm test` in de afbouw bouwt eerst de Rust-motor (pretest,
             scripts/lib/werkstroom.js hakenVan); de laag van de Slotsuite eist
             hem (`eist` hieronder), net als docker en de browser. */
          const vreemd = (g.voorzieningen || []).filter(v => !['docker', 'browser', 'postgres', 'redis', W.rustVan('')].includes(v));
          if (vreemd.length) weiger('"' + o.opdracht + '" vraagt ' + vreemd.join(', ') + ', en dat levert de route niet.');
          const buiten = require('./lib/diensten').bereikt(env, g.voorzieningen, diensten);
          if (buiten) weiger(buiten);
        }
        for (const [k, v] of Object.entries(env))
          if (/\$\{\{|\$[A-Za-z_{]/.test(String(v))) weiger('de stap van "' + o.opdracht + '" zet ' + k + ' op een waarde van de keten.');
        if (g.soort === 'toets') for (const v of g.voorzieningen || []) if (v !== 'postgres' && v !== 'redis') eisen.add(v);
        stappen.push(Object.assign({ stap: stap.name || '', regel: g.regel, opdracht: o.opdracht, doel: g.soort === 'toets' ? g.doel : null,
          argv: woorden(ingevuld), env: Object.assign({}, kandidaat, env),
          diensten: (g.voorzieningen || []).some(v => v === 'postgres' || v === 'redis') }, anders ? { anders } : {}));
      } else if (TAG.some(re => re.test(o.opdracht))) {
        const m = TAG[1].exec(o.opdracht);
        if (m && !LOKAAL_WAARDEN.includes(m[1])) weiger('de tagstap zet ' + m[1] + ', en die waarde kent de route niet.');
        if (m) kandidaat[m[1]] = waarden[m[1]];
      } else if (/^sudo apt-get update\b/.test(o.opdracht)) {
        continue;
      } else if (/^sudo apt-get install\b/.test(o.opdracht)) {
        /* De korte route gebruikt niets van wat deze stap levert. */
        for (const pk of o.opdracht.split(/\s+/).slice(3).filter(w => !w.startsWith('-')))
          if (afbouw && (!PAKKET[pk] || !eist.has(PAKKET[pk]))) weiger('de apt-stap installeert ' + pk + ', en de route weet niet hoe de afbouw dat hier eist.');
      } else if (/^node scripts\/browserinstall\.js$/.test(o.opdracht)) {
        if (afbouw && !eist.has('browser')) weiger('Chromium komt uit browserinstall.js, en de afbouw eist geen browser.');
      } else if (g.soort !== 'toets') {
        weiger('"' + o.opdracht + '" kent de route niet; de route is niet af te leiden.');
      } else {
        gelaten.push(o.opdracht);
      }
    }
    if (stappen.some(s => (afbouw ? NA : VOOR).test(s.opdracht))) return klaar();
  }
  weiger('release-image.yml heeft geen voor- en na-controle meer; het plan is niet af te leiden.');
  function klaar() {
    if (!stappen.some(s => VOOR.test(s.opdracht))) weiger('release-image.yml heeft geen voor-controle meer; het plan is niet af te leiden.');
    if (!gaten.some(g => NA.test(g.opdracht))) weiger('release-image.yml heeft geen voor- en na-controle meer; het plan is niet af te leiden.');
    for (const r of SPEELT) if (r.verplicht && afbouw && !stappen.some(s => r.vorm.test(s.opdracht)))
      weiger('de lange route speelt de afbouw, en die staat niet voor de na-controle in release-image.yml.');
    if (!nodeBestand) weiger('de job zet geen node met setup-node; welke node de runner dan heeft, weet de route niet.');
    return { stappen, gelaten, nodeBestand, diensten: stappen.some(s => s.diensten) ? diensten : [], eist: [...eisen].sort(),
      duur: (Number(job['timeout-minutes']) || 360) * 60000 };
  }
}
function lokaalPlan(root, waarden, opties) { return lokaalRoute(root, waarden, opties).stappen; }

/* WAT DE LOKALE ROUTE NIET DOET, afgeleid en niet opgeschreven: elke
   kwalificatie-opdracht van release-image.yml die niet in de route staat.
   scripts/bewijsladder.js zet deze lijst bij het mechanisme (`lokaalNiet`),
   zodat "draait ook lokaal" nooit leest als "draait lokaal volledig". Komt er
   in de keten een vijfde stand bij, dan staat hij hier vanzelf, met de reden
   dat de lokale route hem niet kent. */
const GRENS_REDEN = [
  [/--controle --fase=na\b/, 'de na-controle hoort na de afbouw op de imagebytes (npm run afbouw:software); zonder die afbouw ertussen kan hij niet zakken'],
  [/--gepubliceerd\b/, 'vraagt een registry: het image wordt gepusht en teruggehaald']
];
function lokaalGrens(root, opties) {
  const W = require('./lib/werkstroom');
  const doc = W.ontleed(fs.readFileSync(path.join(root, '.github/workflows/release-image.yml'), 'utf8'));
  const waarden = { GITHUB_SHA: 'x', RTG_CANDIDATE_IMAGE: 'x', RTG_CANDIDATE_BACKUP_IMAGE: 'x' };
  const gespeeld = new Set(lokaalPlan(root, waarden, opties).map(s => s.opdracht));
  const uit = [];
  for (const stap of ((doc.jobs || {}).image || {}).steps || []) {
    if (!stap || typeof stap.run !== 'string') continue;
    for (const { opdracht } of W.opdrachtenUit(stap.run)) {
      if (!/^node scripts\/kwalificatie\.js\b/.test(opdracht) || gespeeld.has(opdracht)) continue;
      const reden = GRENS_REDEN.find(([re]) => re.test(opdracht));
      uit.push({ stap: stap.name || '', opdracht,
        waarom: reden ? reden[1] : 'staat in de keten en niet in de lokale route (kwalificatie.js --lokaal)' });
    }
  }
  return uit;
}

function git(args, opties = {}) {
  const r = cp.spawnSync('git', ['-C', opties.cwd || ROOT].concat(args), { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('git ' + args[0] + ' stopte met ' + r.status + ': ' + String(r.stderr || '').trim().slice(0, 300));
  return String(r.stdout || '').trim();
}

/* De twee eisen, los van het uitvoeren zodat ze te toetsen zijn: `status` is
   de uitvoer van `git status --porcelain`, `info` het resultaat van
   `docker info`. Geeft de reden waarom het niet mag, of null. */
function eisen(status, info) {
  if (String(status || '').trim()) return 'De werkboom is niet schoon. Het image komt uit HEAD; commit eerst, anders ' +
    'leest een niet-gecommitte wijziging als gekwalificeerd.';
  if (!info || info.error || info.status !== 0) return 'Geen draaiende docker-daemon. Deze kwalificatie bouwt het releaseimage ' +
    'en kan zonder niet; overslaan zou een kwalificatie als groen tellen die niet is gedaan.';
  return null;
}

/* setup-node zet de versie uit het bestand; de route speelt hem met de node van
   dit proces, en dat is alleen dezelfde stap als het dezelfde versie is. Een
   versiebestand met alleen een major laat setup-node de nieuwste van die major
   kiezen; dan is elke van die major goed. Geeft de reden waarom niet, of null. */
function nodeAnders(heeft, wil) {
  const w = String(wil || '').trim().replace(/^v/, '');
  if (w && (heeft === w || heeft.startsWith(w + '.'))) return null;
  return 'Deze node is ' + heeft + ', en de keten zet met setup-node ' + (w || '(niets)') +
    '. Een route op een andere node is een ander experiment; draai hem met de node uit .nvmrc.';
}

/* DE STAPPEN VAN EEN ROUTE, in `boom`, met de diensten van de job eromheen: die
   starten voor de eerste stap, zoals de runner ze start, en gaan na de laatste
   weg, ook als een stap zakt. Elke stap krijgt wat een poort van de lokale
   keten krijgt (scripts/lib/kindomgeving.js: niets uit de shell dan de
   machine, en dus geen CI, GITHUB_*, RUNNER_* of RTG_*), plus de omgeving
   van zijn stap en de tag, met de node van dit proces voorop in PATH, zoals
   setup-node die van de runner voorop zet. De hele route heeft de grens van
   de job: daarna breekt de runner hem af, en hier zakt hij dan. `o.draai`,
   `o.start` en `o.nu` zijn er voor de toetsen; `o.lopend` is de handgreep
   voor een onderbreking. */
async function speel(route, boom, o) {
  /* Asynchroon en in een eigen procesgroep (scripts/lib/onderbreekbaar.js),
     zodat de haak van lokaal() een onderbreking ziet terwijl een stap loopt. */
  const draai = o.draai || (async (cmd, args, opties) => {
    const r = await require('./lib/onderbreekbaar').draai(cmd, args,
      { cwd: opties.cwd, env: opties.env, timeout: opties.timeout, stdio: ['ignore', 'inherit', 'inherit'] });
    return { status: r.status, signal: r.signal, error: r.fout };
  });
  const nu = o.nu || Date.now;
  const { kindOmgeving } = require('./lib/kindomgeving');
  const einde = nu() + route.duur;
  let fout = null;
  try {
    if (route.diensten.length) {
      o.lopend = await (o.start || require('./lib/diensten').start)(route.diensten, { ronde: o.ronde, grens: route.duur });
      if (!o.lopend.ok) throw new Error('De diensten van de job: ' + o.lopend.fout);
      console.log('[kwalificatie lokaal] diensten: ' + o.lopend.regels.join(', '));
    }
    for (const s of route.stappen) {
      if (o.controleer) o.controleer();
      const rest = einde - nu();
      if (rest <= 0) throw new Error('de grens van de job (' + route.duur / 60000 + ' minuten) is voorbij voor "' + s.opdracht + '"; daar breekt de runner de job af.');
      console.log('\n[kwalificatie lokaal] ' + s.stap + '\n  ' + s.argv.join(' ') +
        (s.anders ? '\n  let op, in een andere vorm dan de keten: ' + s.anders : ''));
      const [cmd, ...args] = s.argv[0] === 'node' ? [process.execPath].concat(s.argv.slice(1)) : s.argv;
      const env = kindOmgeving({ omgeving: Object.assign({ PATH: path.dirname(process.execPath) + path.delimiter + (process.env.PATH || '') }, s.env) });
      const r = await draai(cmd, args, { cwd: boom, stdio: 'inherit', env, timeout: rest });
      if (r.error || r.signal) {
        if (!o.draai) slots.behoud('Onderbroken imagekwalificatie: afloop van Docker-daemonwerk vereist inspectie.');
        if (r.error?.code === 'ETIMEDOUT') throw new Error('"' + s.opdracht + '" haalde de grens van de job (' + route.duur / 60000 + ' minuten) niet.');
        throw r.error || new Error('Imagekwalificatie onderbroken.');
      }
      if (r.status !== 0) throw new Error('"' + s.argv.join(' ') + '" stopte met ' + (r.status === null ? r.signal : r.status) + '.');
      if (o.controleer) o.controleer();
    }
  } catch (e) { fout = e; }
  if (o.lopend) {
    const weg = await o.lopend.stop();
    o.lopend = null;
    if (!weg.ok) {
      if (!o.draai) slots.behoud(weg.fout);
      fout = new Error((fout ? fout.message + ' En: ' : '') + weg.fout);
    }
  }
  if (fout) throw fout;
}

/* MAG DE LOKALE ROUTE HIER? Een schone werkboom en een docker-daemon (eisen),
   de node van .nvmrc (nodeAnders), en de hele geschiedenis: de checkout van de
   keten heeft fetch-depth: 0, en de tijdelijke werkboom die van deze clone.
   `f` zijn de feiten, zodat dit zonder docker en zonder git te toetsen is:
   { status, info, node, nodeBestand, ondiep }. Geeft de reden, of null. */
function lokaalMag(f) {
  return eisen(f.status, f.info) || nodeAnders(f.node, f.nodeBestand) ||
    (f.ondiep !== 'false' ? 'Deze clone is ondiep, en de keten checkt de hele geschiedenis uit; haal hem eerst op (git fetch --unshallow).' : null);
}

async function ruimLokaalOp(boom, images) {
  const fouten = [];
  const env = require('./lib/kindomgeving').kindOmgeving({ omgeving: {} });
  const draai = async (cmd, args) => {
    try { return await slots.proces(cmd, args, { env, timeout: 30000, opruimen: true }); }
    catch (error) { return { status: null, error }; }
  };
  const lijst = await draai('git', ['-C', ROOT, 'worktree', 'list', '--porcelain']);
  if (lijst.error || lijst.status !== 0) fouten.push('werkboomregistratie');
  else if (String(lijst.stdout).split('\n').includes('worktree ' + boom)) {
    const weg = await draai('git', ['-C', ROOT, 'worktree', 'remove', '--force', boom]);
    if (weg.error || weg.status !== 0) fouten.push('tijdelijke werkboom');
  }
  const na = await draai('git', ['-C', ROOT, 'worktree', 'list', '--porcelain']);
  if (na.error || na.status !== 0 || String(na.stdout).split('\n').includes('worktree ' + boom)) fouten.push('werkboomregistratie na opruimen');
  if (fs.existsSync(boom)) fouten.push('werkboom staat nog op schijf');
  for (const tag of images) {
    let r = await draai('docker', ['image', 'inspect', tag]);
    const ontbreekt = u => !u.error && u.status === 1 && /No such image|No such object/.test(u.stderr);
    if (ontbreekt(r)) continue;
    if (r.error || r.status !== 0) { fouten.push(tag); continue; }
    r = await draai('docker', ['image', 'rm', '-f', tag]);
    if (r.error || r.status !== 0 || !ontbreekt(await draai('docker', ['image', 'inspect', tag]))) fouten.push(tag);
  }
  if (fouten.length) {
    const reden = 'Opruimen niet bewezen: ' + fouten.join(', ');
    slots.behoud(reden);
    throw new Error(reden);
  }
}
async function lokaal(opties) {
  return slots.metHost(ROOT, () => lokaalBinnen(opties));
}
async function lokaalBinnen(opties) {
  const bron = (await voorbereiding.bronpoort(ROOT)).kandidaat;
  const controleer = () => { slots.controleer(); voorbereiding.zelfde(ROOT, bron); };
  controleer();
  const afbouw = !!(opties && opties.afbouw);
  const commit = git(['rev-parse', 'HEAD']);
  const merk = commit.slice(0, 12) + '-' + process.pid;
  const waarden = { GITHUB_SHA: commit, RTG_CANDIDATE_IMAGE: 'rtg-kwalificatie-lokaal:' + merk,
    RTG_CANDIDATE_BACKUP_IMAGE: 'rtg-kwalificatie-lokaal:backup-' + merk };
  const route = lokaalRoute(ROOT, waarden, { afbouw });
  const nee = lokaalMag({ status: git(['status', '--porcelain']),
    info: cp.spawnSync('docker', ['info', '--format', '{{.ServerVersion}}'], { encoding: 'utf8', timeout: 20000, env: require('./lib/kindomgeving').kindOmgeving({ omgeving: {} }) }),
    node: process.versions.node, nodeBestand: fs.readFileSync(path.join(ROOT, route.nodeBestand), 'utf8'),
    ondiep: git(['rev-parse', '--is-shallow-repository']) });
  if (nee) throw new Error(nee);
  // Git registreert het fysieke pad, ook als de tijdelijke map via een symlink bereikbaar is.
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(require('os').tmpdir(), 'rtg-kwal-lokaal-')));
  const boom = path.join(tmp, 'boom');
  const ronde = { ronde: 'rtg-kwal-' + merk, lopend: null, controleer };
  /* Ook na een onderbreking (de haak hieronder): de diensten op hun label,
     ook als hun start nog liep, de werkboom en de twee images. */
  let weg = false;
  const opruimen = async () => {
    if (weg) return;
    const D = require('./lib/diensten');
    const dienst = route.diensten.length ? await (ronde.lopend ? ronde.lopend.stop() : D.stop({ ronde: ronde.ronde })) : { ok: true };
    if (!dienst.ok) { slots.behoud(dienst.fout); throw new Error(dienst.fout); }
    await ruimLokaalOp(boom, [waarden.RTG_CANDIDATE_IMAGE, waarden.RTG_CANDIDATE_BACKUP_IMAGE]);
    weg = true;
  };
  const los = require('./lib/onderbreekbaar').bewaak(opruimen);
  try {
    controleer();
    const gemaakt = await slots.proces('git', ['worktree', 'add', '--detach', boom, commit], { cwd: ROOT, env: require('./lib/stempel').gitOmgeving(), timeout: 30000 });
    if (gemaakt.error || gemaakt.status !== 0) throw gemaakt.error || new Error('Tijdelijke kwalificatiewerkboom kon niet worden gemaakt.');
    await speel(route, boom, ronde);
    const rapport = path.join(tmp, 'rapport');
    fs.mkdirSync(rapport);
    for (const rel of [kw.REL.image, kw.REL.voor].concat(afbouw ? [kw.REL.na] : []))
      fs.copyFileSync(path.join(boom, rel), path.join(rapport, path.basename(rel)));
    const voor = kw.leesJson(boom, kw.REL.voor);
    const niet = (afbouw ? [] : ['de afbouw tussen voor en na (dat is --lokaal --afbouw)'])
      .concat(lokaalGrens(ROOT, { afbouw }).map(g => g.opdracht), route.gelaten);
    console.log('\nKwalificatie lokaal: ' + voor.bestandAantal + ' runtimebestanden van ' + commit.slice(0, 12) +
      ' zijn byte voor byte het image ' + voor.imageId + (afbouw ? ', voor en na npm run afbouw:software met de diensten van de job' : '') +
      '.\n  Rapport: ' + rapport + '\n  Niet hier: ' + niet.join('; ') + '.');
  } finally {
    try { await opruimen(); } finally { los(); }
  }
}

function hoofd() {
  const onbekend = process.argv.slice(2).filter(a => a.startsWith('--'))
    .map(a => a.slice(2).split('=')[0]).filter(n => !VLAGGEN.has(n));
  if (onbekend.length) throw new Error('Onbekende vlag: --' + onbekend.join(', --'));
  if (process.argv.includes('--uit-image')) return uitImage();
  if (process.argv.includes('--controle')) return controle();
  if (process.argv.includes('--gepubliceerd')) return gepubliceerd();
  if (process.argv.includes('--afbouw') && !process.argv.includes('--lokaal'))
    throw new Error('--afbouw hoort bij --lokaal: hij kiest de lange route van de lokale kwalificatie.');
  if (process.argv.includes('--lokaal')) return lokaal({ afbouw: process.argv.includes('--afbouw') });
  throw new Error('Gebruik --uit-image, --controle --fase=voor|na, --gepubliceerd of --lokaal [--afbouw].');
}

module.exports = { lokaalPlan, lokaalRoute, lokaalGrens, woorden, eisen, nodeAnders, lokaalMag, speel, uitImage, ruimLokaalOp };

if (require.main === module) {
  Promise.resolve().then(hoofd).catch(e => { console.error('[kwalificatie] ' + e.message); process.exitCode = e.exitcode || 1; });
}
