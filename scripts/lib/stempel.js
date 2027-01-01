/* ============================================================================
   HET STEMPEL -- WANNEER IS DIT GEMETEN, EN WAARTEGEN?

   Een register zonder tijdstempel is niet na te lopen. Je ziet er de getallen
   in, je ziet niet of ze van vanochtend zijn of van drie maanden geleden, en je
   ziet al helemaal niet of de code sindsdien is veranderd. Gemeten: van de
   vierentwintig registers in de wortel droegen er DRIE een datum, en maar EEN
   (DEKKING.json) ook de commit waarop hij is gemaakt.

   Dat is precies het soort stilte waar dit huis al vaker last van had. Een
   verouderd register ziet er identiek uit aan een verse -- geruststellend, en
   onwaar. De poortwacht liep 196 routes achter zonder dat iemand het kon zien;
   dat kostte een halve sessie om te ontdekken.

   WAT ER IN HET STEMPEL ZIT, en waarom elk veld:

     op          wanneer. Zonder dit is "vers" een gevoel.
     commit      waartegen. Twee registers van verschillende commits zijn niet
                 met elkaar te vergelijken, en een register van een oudere commit
                 dan HEAD is per definitie achterhaald.
     boomVuil    stond er ongecommit CODE in de boom tijdens het meten? Zo ja,
                 dan hoort die meting NIET bij die commit -- hij hoort bij iets
                 wat nergens is vastgelegd. Dat is geen detail: precies zo
                 ontstaat een register dat niemand kan reproduceren.

                 CODE, EN NIET DE HELE BOOM. Hier stond `git status --porcelain`
                 over alles, en daarmee was een schone stand onbereikbaar --
                 exact de fout die bij `versheid()` verderop al een keer is
                 gemaakt en gerepareerd. De reden is dezelfde en de vorm ook:
                 zodra de eerste meetronde zijn register WEGSCHRIJFT, is de boom
                 vuil, en stempelt elke volgende meting van diezelfde ronde
                 zichzelf als onreproduceerbaar. Gemeten op 2 september 2026:
                 van drie generatoren achter elkaar kwam alleen de EERSTE schoon
                 binnen; de meetronde schrijft in stap 1 POORTWACHT.json, en
                 daarna weigerden stap 2 tot en met 7 op de uitvoer van hun
                 eigen ronde. Zes van de negen registers zijn zo nooit in een
                 volle ronde bijgewerkt.
     boomAnders   hoeveel ongecommitte bestanden er BUITEN de code stonden. Nul
                 of niet, het staat er -- een uitzondering die je niet kunt
                 tellen, is een uitzondering die je niet kunt narekenen.

   WAT "CODE" HIER IS, en waarom dat een grens is en geen versoepeling. Een
   register dat naast je ligt is een UITKOMST en geen invoer van de code. Wat
   een meting onreproduceerbaar maakt, is ongecommitte CODE -- en dat zijn
   TWEE lijsten die elkaar omvatten, met een reden per verschil:

     CODE        wat een MEETUITKOMST kan veranderen: server, scripts, public,
                 test, motor en de pakketlijst. Dit is de grens van `boomVuil`
                 en van de poort vooraf (`eisSchoneBoom`). `test` staat erin
                 omdat de mutatiemotor de toetsen MEET, en package.json omdat de
                 meter `dependencies` hem rechtstreeks leest -- juist daarop is
                 een keuring omgevallen toen een gestrand ijkproces er even een
                 pakket in had bijgeschreven.
     CODEPADEN   de code die gemeten WORDT: server, scripts, public. Dit is de
                 grens van `versheid()` -- is een register nog van deze code? --
                 en die vraag wordt onder scripts/ bovendien per instrument
                 versmald (`sluiting()`). Een commit die alleen een toets of de
                 pakketlijst raakt, veroudert een register hier dus niet; wie
                 dat wel wil, hoort het via de sluiting per instrument te doen
                 en niet door deze lijst te verbreden, anders is "alles
                 tegelijk vers" opnieuw onbereikbaar (LAT.md regel 9).

   De ene lijst is een deelverzameling van de andere, en beide staan hieronder
   op EEN plek. Wie CODE uitbreidt: neem er alleen iets in op dat een
   meetuitkomst kan veranderen -- documenten en registers horen er nooit in.
     instrument   WELK script deze meting heeft geschreven, als pad in de repo.
                 Niet om het na te vertellen: hiermee is uit te rekenen welke
                 wijzigingen onder scripts/ deze meting werkelijk raken. Zie
                 `sluiting()` verderop.
     node        welke node. Een meting op een andere runtime is een andere
                 meting; scripts/norm.js maakt dat onderscheid al voor prestatie.

   BEWUST NIET: de duur, het aantal geslaagde stappen, of iets anders wat je uit
   het register zelf kunt herrekenen. Een stempel dat gaat samenvatten wordt een
   tweede waarheid (LAT.md regel 4). */
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const WORTEL = path.join(__dirname, '..', '..');

/* De drie mappen waarin een wijziging een register veroudert: de code die
   gemeten WORDT. `versheid()` gebruikt deze constante, en niets anders --
   twee lijsten die hetzelfde horen te zeggen lopen uiteen (LAT.md regel 4). */
// GRENZEN bestuurt runtimebevoegdheden: JSON is hier bron, geen meetuitkomst.
// Raakvlak en Experience nemen dezezelfde bronclassificatie over.
const CODEPADEN = ['server', 'scripts', 'public', 'GRENZEN.json'];

/* WAT ALS CODE TELT VOOR HET STEMPEL. Alles waarvan een wijziging een
   MEETUITKOMST kan veranderen -- en verder niets. Registers (*.json in de
   wortel) en documenten zijn doorgaans uitkomsten; die maken een meting niet
   onreproduceerbaar. De expliciete runtimebron GRENZEN.json hierboven wel.

   `test` staat er wel bij en dat is geen slordigheid: de mutatiemotor MEET de
   toetsen, dus een ongecommitte toets verandert daar de uitslag. Hetzelfde
   geldt voor de pakketlijst -- de meter `dependencies` leest hem rechtstreeks,
   en juist daar is een keuring op omgevallen. AFGELEID van CODEPADEN, zodat de
   twee lijsten elkaar niet kunnen tegenspreken: wat een register veroudert,
   maakt een meting ook onreproduceerbaar. */
const CODE = CODEPADEN.concat(['test', 'motor', 'package.json', 'package-lock.json',
  'Dockerfile', '.dockerignore', 'docker-compose.yml', 'docker-compose.live.yml',
  'deploy', '.github/workflows']);

/* Compose-bestanden kunnen later een derde overlay krijgen. Die mag niet door
   de exacte namen hierboven glippen: alles wat Docker bouwt of een uitrol
   bestuurt is releasecode, ook als het bestand tijdens een afbouw ontstaat. */
function isCodePad(padNaam) {
  const p = String(padNaam || '').replace(/\\/g, '/');
  return CODE.some(c => p === c || p.startsWith(c + '/')) ||
    /^docker-compose(?:\.[^/]+)?\.ya?ml$/.test(p);
}

function git(args, wortel) {
  try {
    return execFileSync('git', args, { cwd: wortel || WORTEL, encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch (e) { return ''; }
}

/* DE STAND VAN DE BOOM, ZOALS DE DELTAPOORT HEM ZIET. `git status --porcelain`
   volgt de configuratie, en `status.showUntrackedFiles=no` (uit de repo, de
   gebruiker, het systeem of GIT_CONFIG_COUNT/KEY/VALUE in de shell) verbergt
   dan elk ongetrackt bestand. scripts/deltapoort.js keurt die wel (`git ls-files
   --others --exclude-standard`), en zo heette een werkboom met een nieuw bestand
   hier schoon: de herleide deltapoort keurde dan de werkboom en niet de commit,
   en een register droeg boomVuil: false naast ongetrackte code.

   Daarom expliciete vlaggen, en een vlag wint van de configuratie: elk
   ongetrackt bestand los (`git ls-files --others`, ook in een nieuwe map; zie
   hieronder waarom niet meer `git status --untracked-files=all`) en elke
   submodule (`--ignore-submodules=none`). git draait zonder de GIT_-namen
   van de shell: GIT_CONFIG_* zet configuratie, en GIT_DIR, GIT_WORK_TREE en
   GIT_INDEX_FILE wijzen een andere boom of index aan dan de wortel; een poort
   van de lokale keten krijgt ze ook niet mee (scripts/ci-lokaal.js). En `-z`:
   zonder die vlag zet git een pad met een niet-ASCII-teken tussen
   aanhalingstekens, en dan herkende isCodePad `"server/é.js"` niet als code.
   Faalt git, dan null: onbekend is niet schoon.

   En zonder de configuratie van de ontwikkelaar (herstelronde 6): HOME gaat
   mee, en daarmee lazen git en elk kind ~/.gitconfig en /etc/gitconfig, met
   bijvoorbeeld core.quotepath=false. De runner heeft geen van beide. Een vaste
   lege configuratie (GIT_VAST) in plaats daarvan, hier en in elk kind van de
   lokale keten (scripts/lib/kindomgeving.js).

   OOK WAT GIT ZONDER CONFIGURATIE UIT HOME LEEST (herstelronde 7). De
   standaard van core.excludesFile en core.attributesFile is
   ~/.config/git/ignore en ~/.config/git/attributes, en die leest git ook met
   GIT_CONFIG_GLOBAL=/dev/null. Met `lib/` in die ignore (een gangbaar
   sjabloon) zag deze lezing een ongevolgd test/lib-bestand niet, en heette
   een werkboom schoon waarin een toets iets laadt dat de commit niet heeft.
   Beide staan daarom op /dev/null, op het niveau van de opdrachtregel
   (GIT_CONFIG_COUNT), zodat ook een waarde in .git/config niet wint.

   DE REPO VAN DEZE KLOON IS NIET DIE VAN DE KETEN. .git/config en
   .git/info/exclude zijn van deze kloon; actions/checkout maakt ze vers.
   Een ongevolgd bestand telt daarom zonder .git/info/exclude: alleen een
   .gitignore uit de commit verbergt het (`git ls-files --others` met alleen
   die per map), en dat heeft de keten ook. Wat .git/config verder zet, blijft
   een gat: git heeft geen vlag die de configuratie van de repo overslaat.
   Wat ertoe doet, zet deze lezing met een vlag vast (de vlaggen hierboven,
   -z), en GIT_VAST zet de twee bestanden vast.

   EN WAT GIT NIET MEER BEKIJKT (herstelronde 8). Een gevolgd bestand met
   skip-worktree of assume-unchanged (`git update-index`) laat git weg uit
   status, ook als het gewijzigd is, en ls-files --others ziet het niet. Een
   verse checkout van de keten heeft zo'n vlag nooit. `git ls-files -v` toont
   de vlag (S, of een kleine letter), en zo'n bestand telt als niet schoon,
   ook als het nog gelijk is: wat git niet bekijkt, weet hij niet. Een sparse
   checkout zet die vlag ook, en mist bestanden die de keten heeft: ook niet
   schoon. */
const GIT_VAST = Object.freeze({ GIT_CONFIG_GLOBAL: require('os').devNull, GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_COUNT: '2', GIT_CONFIG_KEY_0: 'core.excludesFile', GIT_CONFIG_VALUE_0: require('os').devNull,
  GIT_CONFIG_KEY_1: 'core.attributesFile', GIT_CONFIG_VALUE_1: require('os').devNull });
/* Onder het invoerspoor (scripts/lib/invoerspoor-preload.js) is deze kopie
   van de omgeving stil: hij gaat naar git en niet naar de meting. Draait git
   over de commit (rev-parse, status, de twee ls-files hierboven), dan is dat
   het stempel; draait hij iets anders, dan staat dat subproces al in
   `onwaarneembaar` en is de meting onbekend. Een generator die de omgeving
   ZELF kopieert, blijft gezien (test/invoerspoor.test.js, toets 9). */
function gitOmgeving() {
  const spoor = global.__rtgInvoerspoor;
  if (spoor) spoor.stil = (spoor.stil || 0) + 1;
  try {
    return Object.assign(Object.fromEntries(Object.entries(process.env).filter(([naam]) => !/^GIT_/i.test(naam))), GIT_VAST);
  } finally { if (spoor) spoor.stil -= 1; }
}
function boomStatus(wortel) {
  let uit, los, vlag;
  const opties = { cwd: wortel || WORTEL, encoding: 'utf8', env: gitOmgeving(), stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 * 1024 * 1024 };
  /* Alleen hier zijn de twee ls-files stil onder het invoerspoor (invoerspoor-preload.js, BOOMSTAND). */
  const spoor = global.__rtgInvoerspoor;
  if (spoor) spoor.boomstand = (spoor.boomstand || 0) + 1;
  try {
    uit = execFileSync('git', ['status', '--porcelain', '-z', '--untracked-files=no', '--ignore-submodules=none'], opties);
    los = execFileSync('git', ['ls-files', '-z', '--others', '--exclude-per-directory=.gitignore'], opties);
    vlag = execFileSync('git', ['ls-files', '-z', '-v'], opties);
  } catch (e) { return null; } finally { if (spoor) spoor.boomstand -= 1; }
  const delen = uit.split('\0');
  const regels = [];
  for (let i = 0; i < delen.length; i++) {
    if (!delen[i]) continue;
    const r = { xy: delen[i].slice(0, 2), pad: delen[i].slice(3) };
    // Bij een hernoeming of kopie volgt na het nieuwe pad het oude.
    if (/[RC]/.test(r.xy)) r.oud = delen[++i];
    regels.push(r);
  }
  for (const pad of los.split('\0')) if (pad) regels.push({ xy: '??', pad });
  const gezien = new Set(regels.map(r => r.pad));
  for (const r of vlag.split('\0')) if (/^(?:S|[a-z]) /.test(r) && !gezien.has(r.slice(2))) regels.push({ xy: r[0] + '!', pad: r.slice(2) });
  return regels;
}

/* Welk script draait hier? process.argv[1] en niet een naam die het instrument
   zelf opgeeft: een naam die je moet intikken, gaat afwijken van het bestand
   dat werkelijk meet. Buiten de repo (of geen script) -> null, en dan valt de
   versheid terug op de strengste regel. */
function instrumentPad(wortel) {
  const a = process.argv[1];
  if (!a) return null;
  const rel = path.relative(wortel || WORTEL, a).replace(/\\/g, '/');
  return (rel && !rel.startsWith('..')) ? rel : null;
}

/* ============================================================================
   DE SLUITING VAN EEN INSTRUMENT -- welke scripts leest dit script mee?

   WAAROM DIT NODIG WAS. De versheid rekende elke wijziging onder scripts/ aan
   elk register toe. Een reparatie in de staatproef verklaarde daarmee ook de
   poortwacht, de ketenronde en de sabotageronde verouderd, en na de volgende
   reparatie weer. Alle registers tegelijk vers was daarmee onbereikbaar, en een
   meter die nooit groen kan worden meet niets (LAT.md regel 9). Die regel staat
   ook nog eens in dit bestand zelf, twintig regels verderop.

   WAT DIT WEL EN NIET VERSOEPELT. server/ en public/ blijven onverkort tellen:
   dat is de code die gemeten WORDT. Onder scripts/ telt voortaan alleen wat dit
   instrument werkelijk inleest -- zichzelf en alles wat het via require()
   bereikt, hoe diep ook. `scripts/lib/routes.js` raakt daarmee nog steeds bijna
   elk register, en terecht.

   EN WAT ER GEBEURT ALS HET NIET LUKT. Een require die niet statisch te lezen
   is (een naam uit een variabele), een bestand dat niet bestaat, of een register
   zonder `instrument` in zijn stempel: dan is de sluiting ONBEKEND en geldt de
   oude, strengste regel. Onbekend als "raakt mij niet" lezen is precies de fout
   die dit bestand elders bestrijdt. */
function sluiting(startPad) {
  const start = path.join(WORTEL, startPad);
  if (!fs.existsSync(start)) return null;
  const gezien = new Set();
  const wachtrij = [start];
  while (wachtrij.length) {
    const f = wachtrij.shift();
    const rel = path.relative(WORTEL, f).replace(/\\/g, '/');
    if (gezien.has(rel)) continue;
    gezien.add(rel);
    let bron;
    try { bron = fs.readFileSync(f, 'utf8'); } catch (e) { return null; }
    /* Alleen RELATIEVE requires: een pakket uit node_modules staat niet in deze
       boom en kan een meting dus niet verouderen. Een require met iets anders
       dan een letterlijke tekst erin maakt de sluiting onbekend -- dan weet dit
       niet wat er wordt ingelezen, en dat mag geen stilte worden. */
    for (const m of bron.matchAll(/\brequire\(\s*([^)]*?)\s*\)/g)) {
      const arg = m[1].trim();
      const lit = /^'([^']*)'$|^"([^"]*)"$/.exec(arg);
      if (!lit) {
        /* EEN BEREKENDE REQUIRE MAAKT DE SLUITING ONBEKEND -- tenzij er geen
           enkel PAD in kan zitten. scripts/lib/scherm.js doet
           `require(p ? require.resolve('playwright', ...) : 'playwright')`: dat
           laadt een pakket uit node_modules, en dat kan deze boom niet
           verouderen. Staat er wel een relatieve tekst in de uitdrukking, dan
           weet dit niet wat er wordt ingelezen, en dan is onbekend het enige
           eerlijke antwoord. */
        if (/['"]\.{1,2}\//.test(arg)) return null;
        continue;
      }
      const naam = lit[1] !== undefined ? lit[1] : lit[2];
      if (!naam.startsWith('.')) continue;
      let doel = path.resolve(path.dirname(f), naam);
      if (!fs.existsSync(doel) || fs.statSync(doel).isDirectory()) {
        const kandidaten = [doel + '.js', path.join(doel, 'index.js'), doel + '.json'];
        doel = kandidaten.find(k => fs.existsSync(k)) || null;
      }
      if (!doel) return null;
      wachtrij.push(doel);
    }
  }
  return gezien;
}

/* `extra` komt er ONGEWIJZIGD bij, voor wat alleen dit instrument weet -- het
   aantal routes van dat moment, de gebruikte seed, de opstelling. Zie
   scripts/poortwacht.js, die zijn omgevingsvlaggen meegeeft. */
function stempel(extra, opties) {
  const wortel = opties && opties.wortel ? path.resolve(opties.wortel) : WORTEL;
  const commit = git(['rev-parse', '--short', 'HEAD'], wortel) || null;
  /* --porcelain geeft een regel per gewijzigd bestand; leeg = schone boom.
     Faalt git (geen repo, geen git), dan is het ONBEKEND en niet 'schoon':
     onbekend als schoon lezen is precies de fout die dit veld moet voorkomen. */
  const vuil = commit === null ? null : vuileBoom(wortel);
  return Object.assign({
    op: new Date().toISOString(),
    commit,
    boomVuil: vuil === null ? null : vuil.code.length > 0,
    boomAnders: vuil === null ? null : vuil.anders.length,
    instrument: instrumentPad(wortel),
    node: process.version,
    /* De gemeten invoer (ARCHITECTOPDRACHT.md fase 2), alleen als de generator
       met scripts/lib/invoerspoor-preload.js draait; anders undefined, en dan
       valt het veld uit de JSON en is dit stempel ongewijzigd. */
    invoer: global.__rtgInvoerspoor ? require('./invoerspoor').blok((opties && opties.uitvoer) || []) : undefined
  }, extra || {});
}

/* Productiebewijs gebruikt geen verkorte Git-identiteit. Een prefix is handig
   voor mensen, maar twee bewijsbestanden horen exact aan dezelfde commit. */
function exactStempel(extra, opties) {
  const wortel = opties && opties.wortel ? path.resolve(opties.wortel) : WORTEL;
  const uit = stempel(extra, { wortel });
  uit.commit = git(['rev-parse', '--verify', 'HEAD'], wortel) || null;
  return uit;
}

/* Wat er ongecommit staat, gesplitst in code (de lijst CODE hierboven) en de
   rest. Faalt git, dan null: onbekend als schoon lezen is precies de fout die
   dit veld moet voorkomen. */
function vuileBoom(wortel) {
  const root = wortel || WORTEL;
  /* NIET UIT GETRIMDE TEKST TELLEN. `git()` trimt zijn uitvoer, en daarmee
     verdween de spatie waarmee " M pad" begint -- een vaste positie tellen gaf
     dan een pad dat een letter miste, en elk gewijzigd codebestand belandde
     stilzwijgend bij "buiten de code". boomStatus() leest de velden los (`-z`). */
  const regels = boomStatus(root);
  if (regels === null || (!regels.length && !git(['rev-parse', '--short', 'HEAD'], root))) return null;
  const code = [], anders = [];
  for (const r of regels) {
    /* Bij een hernoeming tellen beide kanten mee, en de regel zegt "XY oud -> nieuw". */
    const tekst = (r.xy + ' ' + (r.oud !== undefined ? r.oud + ' -> ' : '') + r.pad).trim();
    ([r.pad, r.oud].filter(p => p !== undefined).some(isCodePad) ? code : anders).push(tekst);
  }
  return { code, anders };
}

/* ============================================================================
   DE POORT VOORAF -- weiger te beginnen aan een meting die toch niet telt.

   HET PROBLEEM. `stempel()` wordt aan het EIND van een ronde genomen. Staat er
   dan ongecommit werk in de boom, dan draagt het register `boomVuil: true` en
   is de hele meting waardeloos: hij hoort bij een stand die nergens is
   vastgelegd. Dat is precies wat het veld moet melden, en het meldt het te
   laat -- de tien minuten zijn dan al op.

   Gemeten in één zitting: drie rondes verspild. Twee keer omdat ik tijdens de
   ronde een script bewerkte, een keer omdat een ander instrument ondertussen
   een register wegschreef. Aan de uitvoer was tot het einde niets te zien.

   WAT DEZE POORT DOET. Hij kijkt VOORAF of de boom schoon is en laat het
   instrument stoppen voordat het begint. `sta toe` is geen vlag maar een
   uitgeschreven besluit: RTG_METEN_OP_VUILE_BOOM=1 zegt "ik weet dat deze
   uitslag niet telt" -- bijvoorbeeld bij het uitproberen van een nieuwe familie,
   waar de vorige meting toch al wordt weggegooid.

   WAT HIJ NIET DOET. Hij kijkt niet of de boom schoon BLIJFT. Wie halverwege
   een bestand aanraakt, krijgt nog steeds `boomVuil: true` aan het eind -- en
   dat hoort ook zo, want dat is wat er dan echt aan de hand is. Deze poort
   voorkomt de verspilling die vooraf te zien was, niet die van later. */
function eisSchoneBoom(naam, opties) {
  /* EERST DE AFBOUW EN DAARNA PAS GIT, want dit is de striktere vraag. Een
     motor die de bron muteert (de mutatiemotor, de meterijking) zet bestanden
     neer en haalt ze weg; wie daar middenin meet, meet die aanbouw mee. Git
     ziet dat wel, maar alleen op het moment dat je kijkt -- een ronde die in
     een schoon venster begint en er middenin belandt, komt er anders langs.

     De lezer is INJECTEERBAAR omdat de toets hierop het echte slot niet kan
     gebruiken: scripts/test-runner.js HOUDT dat slot terwijl de suite draait. */
  const geenAfbouw = require('../afbouw-slot').eisGeenAfbouw(naam, opties && opties.afbouw);
  if (!geenAfbouw.ok) return geenAfbouw;
  const commit = git(['rev-parse', '--short', 'HEAD']);
  if (!commit) return { ok: true, reden: 'geen git; er valt niets te ijken' };
  if (process.env.RTG_METEN_OP_VUILE_BOOM === '1') {
    return { ok: true, reden: 'toegestaan met RTG_METEN_OP_VUILE_BOOM=1; deze uitslag telt niet als bewijs' };
  }
  const vuil = vuileBoom();
  if (!vuil || vuil.code.length === 0) {
    return { ok: true, buitenDeCode: vuil ? vuil.anders.length : 0,
      reden: 'geen ongecommitte code op ' + commit +
        (vuil && vuil.anders.length ? ' (' + vuil.anders.length + ' bestand(en) buiten de code; die maken een meting niet onreproduceerbaar)' : '') };
  }
  return { ok: false, commit, bestanden: vuil.code.slice(0, 8),
    reden: (naam || 'deze meting') + ' zou een uitslag opleveren met boomVuil: true, en die telt nergens mee. ' +
      vuil.code.length + ' codebestand(en) niet gecommit. Commit ze eerst, of zet RTG_METEN_OP_VUILE_BOOM=1 ' +
      'als u weet dat deze ronde niet als bewijs hoeft te tellen.' };
}

/* DE GRENDEL OP HET SCHRIJFMOMENT, voor een generator die ongevraagd schrijft.
   Het incident van 15 september (STEMPELVEILIGHEID.json) was een register met
   `boomVuil: true` dat meeliep in een commando dat als CONTROLE leest, en dat
   een brede add de commit in veegde. Weigeren te METEN is daar te veel: de
   uitslag op het scherm en de afsluitcode zijn de controle, en die horen te
   blijven. Wat niet mag, is dat de meting zich als repo-waarheid wegschrijft.

   Dus: de aanroeper vraagt zelf eisSchoneBoom() (zodat de grendel in zijn eigen
   code staat, waar scripts/stempelveiligheid.js hem leest), en deze functie zegt
   alleen ja of nee en meldt hardop WAT er niet is geschreven en waarom. Een
   register dat blijft staan zoals het was, wijst naar de commit waarop het
   gemeten is; dat is de eerlijke stand. RTG_METEN_OP_VUILE_BOOM=1 blijft de
   uitgeschreven ontsnapping. */
function magSchrijven(poort, doel) {
  if (poort && poort.ok) return true;
  console.error('[' + path.basename(String(doel || 'register')) + ' niet geschreven] ' +
    ((poort && poort.reden) || 'de schone-boompoort gaf geen antwoord'));
  for (const f of (poort && poort.bestanden) || []) console.error('    ' + f);
  return false;
}

/* Is dit stempel nog van deze code? Geeft een REDEN terug en niet alleen een
   ja/nee, want "verouderd" zonder waarom leidt tot een tweede onderzoek. */
function versheid(gemeten, huidigeCommit) {
  if (!gemeten || !gemeten.op) return { vers: false, reden: 'geen stempel: dit register zegt niet wanneer het is gemeten' };
  if (!gemeten.commit) return { vers: false, reden: 'gemeten zonder commit; niet te herleiden tot een versie van de code' };
  if (gemeten.boomVuil) return { vers: false, reden: 'gemeten met ongecommit werk in de boom (commit ' + gemeten.commit + '); niet reproduceerbaar' };
  const nu = huidigeCommit || git(['rev-parse', '--short', 'HEAD']);
  if (!nu) return { vers: false, reden: 'de huidige commit is niet vast te stellen' };
  if (gemeten.commit === nu) return { vers: true, reden: 'gemeten op de huidige commit (' + nu + ')' };

  /* NIET "ANDERE COMMIT" MAAR "ANDERE CODE", en dat verschil is het verschil
     tussen een bruikbare meter en een die altijd rood staat.

     De eerste versie vergeleek de commit van de meting met HEAD. Dat klinkt
     streng en het is onwerkbaar: zodra je de verse registers COMMIT, verspringt
     HEAD en verklaart de meter zijn eigen meting van een minuut oud verouderd.
     Vers was daarmee onbereikbaar -- een meter die nooit groen kan worden, meet
     niets (LAT.md regel 9).

     Wat telt is of er sinds de meting CODE is veranderd. Een commit die alleen
     registers, documentatie of een tekstbestand aanraakt, maakt een meting niet
     ongeldig. Een commit in server/, scripts/ of public/ wel. */
  const gewijzigd = git(['diff', '--name-only', gemeten.commit + '..' + nu, '--'].concat(CODEPADEN));
  /* De wijzigingen onder scripts/ die dit instrument niet inleest, tellen niet
     mee -- zie `sluiting()`. Lukt de sluiting niet, dan blijft alles tellen. */
  let raakt = gewijzigd.split('\n').filter(Boolean);
  let buiten = 0;
  if (raakt.length && gemeten.instrument) {
    const sl = sluiting(gemeten.instrument);
    if (sl) {
      const voor = raakt.length;
      raakt = raakt.filter(f => !f.startsWith('scripts/') || sl.has(f));
      buiten = voor - raakt.length;
    }
  }
  if (raakt.length === 0) {
    /* Lege uitvoer betekent OOK "de vergelijking mislukte" (onbekende commit na
       een rebase, of geen git). Daarom apart nagaan of de commit bestaat: een
       mislukte vergelijking als "geen wijzigingen" lezen zou een meting van een
       verdwenen commit vers noemen. */
    const bestaat = git(['cat-file', '-e', gemeten.commit + '^{commit}']) === '' &&
      git(['rev-parse', '--quiet', '--verify', gemeten.commit + '^{commit}']) !== '';
    if (!bestaat) return { vers: false, reden: 'gemeten op commit ' + gemeten.commit + ', die hier niet meer bestaat' };
    return { vers: true, reden: 'gemeten op ' + gemeten.commit + '; sindsdien is er geen code gewijzigd' +
      (buiten ? ' die dit instrument raakt (' + buiten + ' wijziging(en) in scripts die het niet inleest)' : '') };
  }
  return { vers: false, reden: 'gemeten op ' + gemeten.commit + ', sindsdien zijn ' + raakt.length +
    ' codebestand(en) gewijzigd' + (buiten ? ' (' + buiten + ' andere buiten dit instrument gelaten)' : '') };
}

const nuCommit = () => git(['rev-parse', '--short', 'HEAD']) || null;

/* HET STEMPEL VAN EEN REGISTER, en waarom die vraag hierheen is verhuisd.

   Er zijn TWEE vormen, en dat is historie en geen smaak: DEKKING.json en
   POORTWACHT.json zetten hun tijdstempel onder `gemeten`, de rest onder
   `stempel`. Een van de twee hernoemen breekt een bestand dat een toets al
   leest, dus wordt het verschil hier opgevangen -- op EEN plek.

   Dat het er twee waren, was op zichzelf niet erg. Erg was dat er ook twee
   LEZERS waren en er maar een van beide vormen kende: scripts/versheid.js ving
   ze allebei op, scripts/vertrouwen.js las alleen `j.stempel.op`. Gevolg:
   POORTWACHT.json -- het OUDSTE register van de stapel -- viel bij vertrouwen.js
   stilzwijgend buiten de berekening, en de ouderdom van het bewijs kwam uit de
   registers die er wel in zaten. Het bewijs zag er dus verser uit dan het was,
   en juist die meter bestaat om dat te voorkomen (LAT.md regel 4: twee plekken
   voor een waarheid, en de zwakste wint zodra iemand hem gebruikt). */
function stempelVan(bestand) {
  try {
    const j = JSON.parse(fs.readFileSync(path.isAbsolute(bestand) ? bestand : path.join(WORTEL, bestand), 'utf8'));
    return j.stempel || (j.gemeten && j.gemeten.op ? j.gemeten : null);
  } catch (e) { return undefined; }   // undefined = het bestand is er niet; null = wel, maar zonder stempel
}

module.exports = { stempel, exactStempel, eisSchoneBoom, magSchrijven, versheid, vuileBoom, boomStatus, gitOmgeving, GIT_VAST, sluiting,
  nuCommit, stempelVan, isCodePad, CODEPADEN, CODE, WORTEL };
