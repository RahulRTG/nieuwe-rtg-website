'use strict';
/* ============================================================================
   DE WERKSTROMEN, ONTLEED -- welke poorten draait de keten, en zijn die hier
   te draaien?

   HET GAT DAT DIT VULT. De keten draait op GitHub tientallen poorten die
   niemand lokaal draait: de deltapoort, het verval, het wettenregister, de
   overleving, het gezag, de envelop, de ladder, de rolronde, de gluurronde.
   Een nieuwe ketenpoort moet vanzelf in de lokale inventaris verschijnen.

   DE AFLEIDING IS HET HELE PUNT. Er komt hier dus GEEN tweede lijst poorten
   naast .github/workflows/ te staan -- die zou binnen een maand achterlopen,
   en dan bewaakt hij niets meer. De lijst wordt GELEZEN uit de werkstromen
   zelf. Een stap die morgen aan ci.yml wordt toegevoegd, staat morgen in de
   lokale ronde, zonder dat iemand iets bijwerkt.

   WAT EEN POORT IS EN WAT NIET. De keten doet twee soorten dingen: hij richt
   een machine in (`npm ci`, apt-get, een map maken) en hij TOETST. Alleen dat
   tweede is een poort. De herkenning is met opzet FAIL-CLOSED: wat de
   inrichtingslijst niet kent, heet `onbekend` en wordt gemeld -- nooit stil
   overgeslagen. Een stap die deze module niet begrijpt, hoort een mens te
   verontrusten en niet stil uit de lokale ronde te verdwijnen.

   WAT DEZE MODULE NIET DOET. Hij speelt de keten niet na. Hij voegt geen
   matrixbenen samen die hij niet als verdeling kan aantonen (benen()
   hieronder), hij zet geen postgres neer en hij haalt geen artefact uit een
   andere job. Waar dat nodig is, zegt de poort dat van zichzelf
   (`lokaal: false` met een reden) in plaats van een uitslag te verzinnen. Een
   poort die hier niet kon draaien is `NIET GEDRAAID` en nooit `staat`.
   ========================================================================== */

const fs = require('fs');
const path = require('path');

const WORTEL = path.join(__dirname, '..', '..');
const MAP = path.join(WORTEL, '.github', 'workflows');

/* ==========================================================================
   1) DE ONTLEDER -- de deelverzameling YAML die in deze bestanden staat.

   Geen dependency: dit huis installeert niets buiten de lockfile om, en een
   YAML-parser erbij halen om de eigen keten te kunnen lezen is een dure manier
   om een klein probleem op te lossen. Wat hier staat is blok-YAML: afbeeldingen,
   reeksen, blokschalen (`|`, `>`) en de enkele vloeireeks (`[ main, master ]`).
   Wat er NIET in staat -- ankers, meerdere documenten, escapes in strings --
   wordt ook niet ondersteund, en dat is een keuze die je hier moet lezen en
   niet ergens moet ontdekken.
   ========================================================================== */

/* Commentaar strippen buiten aanhalingstekens. `uses: actions/checkout@<sha> # v7`
   moet de sha overhouden; `--health-cmd "pg_isready -U postgres"` mag niet
   halverwege worden afgekapt. */
function zonderCommentaar(regel) {
  const s = String(regel);
  let aanhaling = null;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (aanhaling) { if (c === aanhaling) aanhaling = null; continue; }
    if (c === '"' || c === "'") { aanhaling = c; continue; }
    if (c === '#' && (k === 0 || /\s/.test(s[k - 1]))) return s.slice(0, k);
  }
  return s;
}

function ontleed(tekst) {
  const R = String(tekst).split(/\r?\n/);
  let i = 0;

  const leeg = r => !zonderCommentaar(r).trim();
  const diepte = r => r.length - r.trimStart().length;
  const eerste = vanaf => { for (let j = vanaf; j < R.length; j++) if (!leeg(R[j])) return j; return -1; };

  function schaal(ruw) {
    let s = String(ruw).trim();
    if (!s) return '';
    if (s[0] === '"' || s[0] === "'") {
      const q = s[0];
      const eind = s.indexOf(q, 1);
      return eind > 0 ? s.slice(1, eind) : s.slice(1);
    }
    if (s[0] === '[') {
      return s.replace(/^\[|\]$/g, '').split(',').map(d => schaal(d)).filter(d => d !== '');
    }
    return s;
  }

  /* Een blokschaal (`|`, `>`, met of zonder chomp-teken) loopt door zolang de
     inspringing groter is dan die van de sleutel. De regels komen VERBATIM
     terug: in een `run:` staat shell, en daar is een `#` geen YAML-commentaar. */
  function blokschaal(diep) {
    const uit = [];
    let basis = null;
    while (i < R.length) {
      const r = R[i];
      if (!r.trim()) { uit.push(''); i++; continue; }
      const d = diepte(r);
      if (d <= diep) break;
      if (basis === null) basis = d;
      uit.push(r.slice(Math.min(basis, d)));
      i++;
    }
    while (uit.length && !uit[uit.length - 1].trim()) uit.pop();
    return uit.join('\n');
  }

  function merk(obj, nr) { Object.defineProperty(obj, '__regel', { value: nr, enumerable: false }); return obj; }

  function waarde(minimaal) {
    const j = eerste(i);
    if (j < 0) return null;
    const d = diepte(R[j]);
    if (d < minimaal) return null;
    i = j;
    return /^\s*-(\s|$)/.test(zonderCommentaar(R[j])) ? reeks(d) : afbeelding(d);
  }

  function afbeelding(diep) {
    const obj = merk({}, eerste(i) + 1);
    while (i < R.length) {
      if (leeg(R[i])) { i++; continue; }
      const d = diepte(R[i]);
      if (d < diep) break;
      const regel = zonderCommentaar(R[i]);
      const m = /^\s*([^:#\s][^:]*):(?:\s+(.*?))?\s*$/.exec(regel);
      if (!m || d !== diep) break;
      const sleutel = m[1].trim().replace(/^['"]|['"]$/g, '');
      const rest = (m[2] || '').trim();
      const nr = i + 1;
      i++;
      if (/^[|>][-+]?\d*$/.test(rest)) { obj[sleutel] = blokschaal(diep); }
      else if (rest === '') {
        const genest = waarde(diep + 1);
        obj[sleutel] = genest === null ? null : genest;
      } else obj[sleutel] = schaal(rest);
      if (obj[sleutel] && typeof obj[sleutel] === 'object' && !Array.isArray(obj[sleutel]) && !obj[sleutel].__regel)
        merk(obj[sleutel], nr);
    }
    return obj;
  }

  function reeks(diep) {
    const uit = [];
    while (i < R.length) {
      if (leeg(R[i])) { i++; continue; }
      const d = diepte(R[i]);
      if (d !== diep) break;
      const m = /^(\s*)-(?:\s+(.*?))?\s*$/.exec(zonderCommentaar(R[i]));
      if (!m) break;
      const rest = (m[2] || '').trim();
      const nr = i + 1;
      if (!rest) { i++; uit.push(waarde(diep + 1)); continue; }
      /* Een afbeelding waarvan de eerste sleutel op de streepjesregel staat.
         Het streepje wordt door spaties vervangen, zodat de sleutel gewoon op
         zijn eigen kolom staat en de afbeelding daar begint. */
      if (/^[^:\s][^:]*:(\s|$)/.test(rest)) {
        const kolom = R[i].length - R[i].slice(m[1].length + 1).trimStart().length;
        R[i] = ' '.repeat(kolom) + R[i].slice(kolom);
        uit.push(merk(afbeelding(kolom), nr));
        continue;
      }
      i++;
      uit.push(schaal(rest));
    }
    return uit;
  }

  const doc = waarde(0);
  return doc === null ? {} : doc;
}

/* ==========================================================================
   2) WAT IS EEN POORT, EN WAT IS INRICHTING?

   De keten doet twee dingen: een machine klaarzetten en toetsen. Alleen dat
   tweede hoort lokaal na te draaien. De lijst hieronder beschrijft de SHELL --
   installeren, mappen maken, variabelen zetten, stroom sturen -- en niet onze
   eigen poorten. Dat is met opzet: wie er een toets bij zet, hoeft hier niets
   te melden, en wie hier iets vergeet krijgt `onbekend` te zien in plaats van
   stilte.
   ========================================================================== */
const INRICHTING = [
  /^npm\s+ci\b/,
  /^npm\s+(?:i|install|add)\b/,
  /^(?:yarn|pnpm)\s+(?:i|install|add)\b/,
  /^npx\s+playwright\s+install\b/,
  /* Een binary bouwen die de toetsen nodig hebben is klaarzetten, geen toets:
     `cargo build` bewijst niets, `cargo test` wel en blijft dus een poort. */
  /^cargo\s+build\b/,
  /^sudo\b/, /^apt-get\b/,
  /^docker\s+(?:login|build|push|pull|tag|save|inspect|rm|run|compose|info)\b/,
  /* De Rust-binaries BOUWEN is inrichting, net als `docker build`: het zet de
     machine klaar voor de toetsen die ze gebruiken (samlc14n, sentinel,
     magnaat-capabilities). `cargo test` staat er met opzet NIET bij -- dat
     toetst, en is dus een poort die een sport op de ladder hoort te krijgen. */
  /^cargo\s+build\b/,
  /^gh\s/,
  /^git\s+(?:config|add|commit|push|fetch|checkout|switch|remote|tag|rev-parse|show)\b/,
  /^(?:set|export|exit|echo|printf|cat|mkdir|mv|cp|rm|ls|find|touch|tee|shopt|sleep|test|true|false|source|\.|:)\b/,
  /^(?:if|then|else|elif|fi|for|do|done|while|case|esac|function)\b/,
  /^[A-Za-z_][A-Za-z0-9_]*\+?=/,
  /^[{}()]/,
  /^\|\|/,
  /^:(?:\s|$)/,
  /^\[/,
  /^[A-Za-z0-9_:*?.\[\]-]*\)\s/,
  /^node\s+(?:-e|--eval)\b/,
];

/* DRIE EIGEN SCRIPTS DIE GEEN POORT ZIJN, en ze staan hier met hun reden.
   browserinstall.js INSTALLEERT (het is onze `npm ci` voor Chromium) en
   gezakte-toetsen.js RAPPORTEERT (het leest het log van een gezakte stap terug
   en velt zelf geen oordeel). Ze een poort noemen zou de lokale ronde twee
   stappen geven die niets kunnen bewijzen. dekkingsgat.js RAPPORTEERT ook: hij
   zet naast de dekkingsvloer welke productiebestanden de meting niet ziet, en
   eindigt altijd met 0 (besluit eigenaar 14 oktober 2026: eerst meten, dan
   beslissen; de vloer zelf blijft de poort). Er staat verder niets in deze
   lijst, en dat hoort zo te blijven: elke naam hier is een poort die niemand
   meer ziet. */
const GEEN_POORT = ['scripts/browserinstall.js', 'scripts/gezakte-toetsen.js', 'scripts/dekkingsgat.js'];

/* Uit een `run:`-blok de losse opdrachten halen. Regels met een backslash
   lopen door, en een regel valt uiteen in de stukken die de shell los
   uitvoert -- anders verdwijnt `node scripts/gezakte-toetsen.js` achter een
   `if ...; then`, en dat is precies waar een poort zich kan verstoppen.

   HET SPLITSEN KIJKT NAAR AANHALINGSTEKENS EN NAAR $( ), en dat is geen
   nettigheid. De eerste versie sneed gewoon op `|` en `;`, en hakte daarmee elk
   jq-programma en elke echo met een streepje erin in stukken die er als
   onbekende opdrachten uitzagen -- eenenzeventig stuks, allemaal ruis, en ruis
   in een fail-closed melding leert precies het wegkijken aan waar hij tegen is. */
function opdrachtenUit(run) {
  const regels = [];
  let buffer = '';
  let aanhaling = null;
  let heredoc = null;
  for (const ruw of String(run || '').split('\n')) {
    /* Een heredoc is invoer en geen opdracht. Zonder deze grens leest de meter
       de tekst van een issue-bericht regel voor regel als shell -- en meldt
       vervolgens dat "Commit" een onbekende opdracht is. */
    if (heredoc !== null) { if (ruw.trim() === heredoc) heredoc = null; continue; }
    const r = ruw.trim();
    if (!buffer && !aanhaling && (!r || r.startsWith('#'))) continue;
    const hd = /<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/.exec(r);
    const naOpen = aanhalingNa(ruw, aanhaling);
    if (aanhaling || naOpen) {
      /* Een string die over meerdere regels loopt (een `node -e` met een
         programma erin) is EEN opdracht; hem per regel lezen levert brokstukken. */
      buffer += (buffer ? '\n' : '') + r;
      aanhaling = naOpen;
      if (!aanhaling) { regels.push(buffer.trim()); buffer = ''; }
      continue;
    }
    if (r.endsWith('\\')) { buffer += r.slice(0, -1).trim() + ' '; continue; }
    regels.push((buffer + r).trim());
    buffer = '';
    if (hd) heredoc = hd[2];
  }
  if (buffer.trim()) regels.push(buffer.trim());

  const uit = [];
  for (const regel of regels) {
    for (const stuk of splitsShell(regel)) {
      const s = stuk.trim().replace(/^(?:then|else|do)\s+/, '').trim();
      if (s) uit.push({ opdracht: s.replace(/\s+/g, ' '), informatief: /\|\|\s*true\s*$/.test(regel) });
    }
  }
  return uit;
}

/* Welk aanhalingsteken staat er aan het EIND van deze regel nog open? */
function aanhalingNa(regel, begin) {
  let q = begin || null;
  const stapel = [];
  const s = String(regel);
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (c === '\\' && q !== "'") { k++; continue; }
    if (c === '$' && s[k + 1] === '(') { stapel.push(q); q = null; k++; continue; }
    if (c === ')' && stapel.length && !q) { q = stapel.pop(); continue; }
    if (q) { if (c === q) q = null; continue; }
    if (c === '"' || c === "'") q = c;
  }
  return q;
}

/* Splitsen op de plekken waar de shell zelf een nieuwe opdracht begint: `&&`,
   `||`, `;` en de pijp. Wat tussen aanhalingstekens of in een `$( )` staat,
   blijft heel -- dat is een argument of een subshell, geen tweede poort. */
function splitsShell(regel) {
  const uit = [];
  let stuk = '', aanhaling = null;
  const stapel = [];
  const s = String(regel);
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    /* `$(` opent een NIEUWE shell-context, ook binnen aanhalingstekens: in
       "$(node -e "iets")" is het binnenste paar een eigen string. Zonder deze
       stapel loopt de meter vanaf zo'n regel scheef en gaat hij de rest van het
       blok als een aanhaling lezen. */
    if (c === '$' && s[k + 1] === '(') { stapel.push(aanhaling); aanhaling = null; stuk += '$('; k++; continue; }
    if (c === ')' && stapel.length && !aanhaling) { aanhaling = stapel.pop(); stuk += c; continue; }
    if (aanhaling) { stuk += c; if (c === aanhaling) aanhaling = null; continue; }
    if (c === '"' || c === "'" || c === '`') { aanhaling = c; stuk += c; continue; }
    if (!stapel.length) {
      if (c === '&' && s[k + 1] === '&') { uit.push(stuk); stuk = ''; k++; continue; }
      if (c === '|' && s[k + 1] === '|') { uit.push(stuk); stuk = ''; k++; continue; }
      if (c === '|' || c === ';') { uit.push(stuk); stuk = ''; continue; }
    }
    stuk += c;
  }
  uit.push(stuk);
  return uit;
}

function soortVan(opdracht) {
  const s = String(opdracht).trim();
  if (INRICHTING.some(r => r.test(s))) return 'inrichting';
  if (/^npm\s+(?:run\s+)?[A-Za-z0-9:_-]+/.test(s)) return 'toets';
  if (/^(?:node|npx|cargo|sh|bash)\s/.test(s)) return 'toets';
  if (/^git\s+diff\b/.test(s)) return 'toets';
  return 'onbekend';
}

/* WELKE OMGEVINGSNAMEN LEEST DEZE BRON? Niet alleen `process.env.X` en
   `process.env['X']`. Een deel van de code leest via een alias: een
   standaardparameter (`function f(env = process.env)`, ook in een
   destructurering), een `const omgeving = process.env`, `const { env } =
   process`, en daarna `env.X`; of in een keer `const { X, Y: y } =
   process.env`. scripts/ci-lokaal.js las alleen de eerste twee vormen, en
   twaalf namen gingen daardoor uit de shell mee naar een poort, waaronder de
   timer van de bankronde en het webhookgeheim van Stripe Connect. Uit
   `process` mag `env` ook hernoemd zijn en een standaardwaarde dragen; de
   alias is dan de naam voor het is-teken. Een geneste destructurering van
   `env` uit `process` leest deze meting niet. Een alias leest hier alleen
   namen in hoofdletters: dat is de vorm van een omgevingsnaam, en
   `env.length` of `e.message` zijn dat niet. Een naam die via een
   omgevingsobject als argument binnenkomt, ziet deze meting niet; daarom
   werkt de lokale keten sinds de derde tegenkeuring met een toelaatlijst, en
   dient deze meting alleen nog runnerwaardeVan() hieronder. */
function omgevingsNamen(bron) {
  const s = String(bron);
  const uit = new Set();
  for (const m of s.matchAll(/process\.env(?:\s*\.\s*([A-Za-z_][A-Za-z0-9_]*)|\s*\[\s*['"`]([A-Za-z_][A-Za-z0-9_]*)['"`]\s*\])/g))
    uit.add(m[1] || m[2]);
  // `...rest` is geen naam maar de rest van de omgeving.
  const veld = d => /^\s*\.\.\./.test(d) ? '' : d.split(/[:=]/)[0].trim().replace(/^['"]|['"]$/g, '');
  for (const m of s.matchAll(/\{([^{}]*)\}\s*=\s*process\.env\b(?!\s*[.[])/g))
    for (const d of m[1].split(',')) if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(veld(d))) uit.add(veld(d));
  const aliassen = new Set();
  for (const m of s.matchAll(/([A-Za-z_$][\w$]*)\s*=\s*process\.env\b(?!\s*[.[])/g)) aliassen.add(m[1]);
  for (const m of s.matchAll(/\{([^{}]*)\}\s*=\s*process\b(?!\s*[.[])/g))
    for (const d of m[1].split(',')) {
      /* `env`, `env: e`, en elk met een standaardwaarde. De alias is de naam
         voor de `=`: met alles na de dubbele punt als alias (`e = x`) werd
         een lezing `e.NAAM` daarna niet gezien. */
      const v = /^\s*env\s*(?::\s*([A-Za-z_$][\w$]*)\s*)?(?:=|$)/.exec(d);
      if (v) aliassen.add(v[1] || 'env');
    }
  for (const a of aliassen) {
    /* Een alias is hier altijd een naam, en daarin kan alleen het dollarteken
       een regex-teken zijn. De ontsnapping is toch volledig: zo hangt zij
       niet aan de twee patronen hierboven. */
    const e = a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const m of s.matchAll(new RegExp('(?<![\\w$.])' + e +
      '(?:\\s*\\.\\s*([A-Z][A-Z0-9_]*)\\b|\\s*\\[\\s*[\'"`]([A-Z][A-Z0-9_]*)[\'"`]\\s*\\])', 'g'))) uit.add(m[1] || m[2]);
  }
  return uit;
}

const bronnen = new Map();
function bronVan(pad) {
  if (!bronnen.has(pad)) {
    let bron = null;
    try { bron = fs.readFileSync(path.join(WORTEL, pad), 'utf8'); } catch (e) { /* null: onleesbaar */ }
    bronnen.set(pad, bron);
  }
  return bronnen.get(pad);
}

/* De eigen scripts die een opdracht noemt: het doel, en bij `node --test a b`
   ook de rest. De require-sluiting volgen we niet: in de lezer van registers
   (scripts/ci-lokaal.js) is dat geprobeerd en verlaten, omdat een naam dan via
   een gedeelde bibliotheek of commentaar bij elk doel terechtkomt. */
function eigenScripts(gat) {
  const uit = new Set();
  for (const tekst of [gat.opdracht, gat.opgelost])
    for (const m of String(tekst || '').matchAll(/(?:^|[\s'"=])(?:\.\/)*((?:scripts|server|test)\/[^\s'"]+\.js)\b/g))
      uit.add(gat.basis ? path.posix.join(gat.basis, m[1]) : m[1]);
  return [...uit];
}

/* DE WAARDEN DIE DE RUNNER ALTIJD ZET. GitHub zet ze in elke stap, ook als de
   YAML ze niet noemt (de lijst "default environment variables" van GitHub
   Actions), en hier bestaan ze niet: scripts/ci-lokaal.js haalt GITHUB_* en
   RUNNER_* bovendien uit de shell. Leest een eigen script er een, dan draait
   het hier een andere tak. scripts/ci-pg-bewijs.js gooit zonder GITHUB_SHA
   altijd, en telde toch als lokaal: werkstroom.js zag alleen `${{` en
   `$GITHUB_` in de YAML, en niet wat het script zelf leest.
   Niet in de lijst: GITHUB_TOKEN (zet de runner niet vanzelf; staat hij in de
   YAML, dan is het een geheim) en RUNNER_DEBUG (alleen bij debuglogging). Een
   eigen naam als RUNNER_SHA hoort er ook niet bij: die zet de werkstroom, en
   dan staat hij in de stapomgeving (ronde.yml noemde hem zo tot 20 december
   2026; nu WORKFLOW_SHA, zodat scripts/lib/jobreplay.js de job kan spelen). Ook CI telt, als de YAML hem zet: CI,
   GITHUB_* en RUNNER_* gaan hier nooit mee naar een poort (RUNNERNAAM
   hieronder), en een stap die er zelf een zet, draait hier dus niet. */
const RUNNER_STANDAARD = new Set(['CI', 'GITHUB_ACTION', 'GITHUB_ACTION_PATH',
  'GITHUB_ACTION_REPOSITORY', 'GITHUB_ACTIONS', 'GITHUB_ACTOR', 'GITHUB_ACTOR_ID', 'GITHUB_API_URL',
  'GITHUB_BASE_REF', 'GITHUB_ENV', 'GITHUB_EVENT_NAME', 'GITHUB_EVENT_PATH', 'GITHUB_GRAPHQL_URL',
  'GITHUB_HEAD_REF', 'GITHUB_JOB', 'GITHUB_OUTPUT', 'GITHUB_PATH', 'GITHUB_REF', 'GITHUB_REF_NAME',
  'GITHUB_REF_PROTECTED', 'GITHUB_REF_TYPE', 'GITHUB_REPOSITORY', 'GITHUB_REPOSITORY_ID',
  'GITHUB_REPOSITORY_OWNER', 'GITHUB_REPOSITORY_OWNER_ID', 'GITHUB_RETENTION_DAYS', 'GITHUB_RUN_ATTEMPT',
  'GITHUB_RUN_ID', 'GITHUB_RUN_NUMBER', 'GITHUB_SERVER_URL', 'GITHUB_SHA', 'GITHUB_STEP_SUMMARY',
  'GITHUB_TRIGGERING_ACTOR', 'GITHUB_WORKFLOW', 'GITHUB_WORKFLOW_REF', 'GITHUB_WORKFLOW_SHA',
  'GITHUB_WORKSPACE', 'RUNNER_ARCH', 'RUNNER_ENVIRONMENT', 'RUNNER_NAME', 'RUNNER_OS', 'RUNNER_TEMP',
  'RUNNER_TOOL_CACHE']);
function runnerwaardeVan(gat) {
  const uit = new Set();
  for (const pad of eigenScripts(gat))
    for (const naam of omgevingsNamen(bronVan(pad) || ''))
      if (RUNNER_STANDAARD.has(naam)) uit.add(naam);
  return [...uit].sort();
}

/* EN IN WAT DE OPDRACHT LAADT (herstelronde 6). runnerwaardeVan kijkt alleen
   naar de scripts in de opdracht; scripts/lib/runnersluiting.js volgt de
   require-sluiting, ook van de toetsbestanden die een loper laadt. Een lezing
   die in deze job beslist (`runnerBeslist`), maakt de rij hier een andere
   handeling (oordeel hieronder); een open lezing (`runnerSluiting`) laat hem
   draaien, en scripts/bewijsladder.js zet hem dan in lokaalNiet. Een
   voorwaarde die de job inlost, vraagt hier zijn programma. Voor een been
   opnieuw, met zijn eigen opdracht. */
function metSluiting(gat) {
  if (gat.soort !== 'toets') { gat.runnerSluiting = []; gat.runnerBeslist = []; return gat; }
  const s = require('./runnersluiting').vanGat(gat, new Set(gat.jobPakketten || []));
  gat.runnerSluiting = s.open;
  gat.runnerBeslist = s.beslist;
  for (const v of s.voorzieningen) if (!gat.voorzieningen.includes(v)) gat.voorzieningen.push(v);
  return gat;
}

/* DE NODE VAN DE STAP (herstelronde 6). Een job zet zijn node met
   actions/setup-node, uit .nvmrc; een stap na die actie draait in de keten op
   die versie, een stap ervoor op de node van de runner. De Slotsuite-lagen, de
   jobreplay en de kwalificatieroute keken dat al na, een losse rij van
   scripts/ci-lokaal.js niet: onder een andere node draaide hij stil, en dat is
   een ander experiment. Hier staat de versie die de laatste setup-node voor de
   stap zet (null zonder setup-node ervoor); een versie die hier niet te lezen
   is (een bestand in een tweede checkout, een expressie, geen bron), krijgt
   een naam die geen node van deze machine is, zodat de rij dan niet draait. */
function nodeVoor(stappen, stap) {
  const zet = stappen.slice(0, Math.max(0, stappen.indexOf(stap)))
    .filter(s => s && typeof s.uses === 'string' && /^actions\/setup-node@/.test(s.uses.trim()));
  if (!zet.length) return null;
  const met = (zet[zet.length - 1].with && typeof zet[zet.length - 1].with === 'object') ? zet[zet.length - 1].with : {};
  let ruw = met['node-version'] !== undefined ? String(met['node-version']) : null;
  if (ruw === null && met['node-version-file'] !== undefined) {
    const bestand = path.posix.normalize(String(met['node-version-file']).trim());
    try { ruw = fs.readFileSync(path.join(WORTEL, bestand), 'utf8'); } catch (e) { return 'onleesbaar:' + bestand; }
  }
  const versie = String(ruw === null ? '' : ruw).trim().replace(/^v/, '');
  return /^\d+(?:\.\d+){0,2}$/.test(versie) ? versie : 'onleesbaar:' + (versie || 'geen versie');
}

/* DE NAMEN VAN DE RUNNER GAAN HIER NOOIT MEE, ook niet uit de YAML
   (scripts/ci-lokaal.js, kindOmgeving). Een poort die CI of GITHUB_ACTIONS
   ziet, kiest een tak voor de keten, en die moet hier niet open. Zet de
   werkstroom, de job of de stap er zelf een, dan is dezelfde opdracht zonder
   die naam een andere handeling, en draait de stap hier niet. */
const RUNNERNAAM = /^(?:CI|GITHUB_[A-Z0-9_]*|RUNNER_[A-Z0-9_]*)$/i;

let scriptsCache = null;
function pakketScripts() {
  if (!scriptsCache) scriptsCache = JSON.parse(fs.readFileSync(path.join(WORTEL, 'package.json'), 'utf8')).scripts || {};
  return scriptsCache;
}
const scriptsPerMap = new Map();
function pakketScriptsVan(map) {
  if (!map) return pakketScripts();
  if (!scriptsPerMap.has(map)) {
    let scripts = {};
    try { scripts = JSON.parse(fs.readFileSync(path.join(WORTEL, map, 'package.json'), 'utf8')).scripts || {}; } catch (e) { /* geen pakket */ }
    scriptsPerMap.set(map, scripts);
  }
  return scriptsPerMap.get(map);
}

/* HET DOEL IS DE EENHEID, NIET DE OPDRACHTREGEL. `opgelost` is de opdracht
   NADAT de npm-namen door package.json heen zijn vertaald -- die is nodig om
   twee poorten uit elkaar te houden die hetzelfde script met andere vlaggen
   draaien (`overleving:ijking` en `overleving:controle` zijn twee poorten en
   geen een). `npm test`,
   `npm run test:deel -- --deel=2/4` en `npm run test:coverage` zijn drie
   opdrachten en EEN doel: scripts/test-runner.js. Zonder die stap zou de
   lokale ronde dezelfde suite vier keer draaien en toch beweren dat er iets
   niet gedekt is. De npm-namen worden daarvoor door package.json heen
   opgelost -- de enige plek waar die vertaling al staat. */
function doelVan(opdracht, scripts) {
  scripts = scripts || pakketScripts();
  let cmd = String(opdracht).trim();
  let samengesteld = false;
  for (let ronde = 0; ronde < 5; ronde++) {
    const m = /^npm\s+(?:run\s+)?([A-Za-z0-9:_-]+)/.exec(cmd);
    if (!m || !scripts[m[1]]) break;
    if (/&&|\|\|/.test(scripts[m[1]])) { samengesteld = true; cmd = 'npm run ' + m[1]; break; }
    cmd = scripts[m[1]];
  }
  if (samengesteld) return { doel: cmd, opgelost: cmd, samengesteld: true };
  /* Met of zonder `./` ervoor (herstelronde 7): `node ./scripts/x.js` is
     hetzelfde doel, en zonder deze vorm telde hij als een eigen doel zonder
     runnerwaarde en zonder sluiting. Ook in eigenScripts en in
     scripts/lib/runnersluiting.js (beginVan). */
  const js = /(?:^|\s)(?:\.\/)*((?:scripts|server|test)\/[^\s'"]+\.js)/.exec(cmd);
  if (js) return { doel: js[1], opgelost: cmd, samengesteld: false };
  return { doel: cmd.split(/\s+/).slice(0, 2).join(' '), opgelost: cmd, samengesteld: false };
}

/* WELKE VOORZIENING VRAAGT DEZE POORT? Twee komen uit de werkstroom zelf (de
   stap zet DATABASE_URL of REDIS_URL, of de job installeert een browser); de
   derde komt uit de BRON van de poort: een script dat `docker` start, heeft
   docker nodig. Dat is geen lijstje namen maar een meting, en hij blijft dus
   kloppen als er morgen een tweede dockerproef bij komt.

   Een LEGE waarde vraagt niets: `DATABASE_URL: ''` (ronde.yml, de
   prestatieschuld) zet de database juist uit. Die las hier eerst als "deze
   poort vraagt PostgreSQL". */
/* DE HAKEN VAN npm (herstelronde 5). Bij `npm run x` draait npm eerst het
   script prex en daarna postx, als die bestaan; bij `npm test` net zo pretest
   en posttest. package.json zet pretest, pretest:deel, pretest:gate en
   preevidence:run elk op `npm run motor:build`, en dat is `cargo build`: elk
   been van de keten bouwt de Rust-motor van HEAD, en zakt als die niet bouwt.
   Een vorm zonder die haak is een andere handeling, want hij gebruikt wat er
   toevallig in motor/target staat. scripts/slotsuite.js las `npm run test:deel
   -- ...` eerst als `node scripts/test-runner.js ...`.
     hakenVan     de haken van een npm-opdracht, voor en na.
     bladerenVan  wat er in de hele boom uiteindelijk draait: haken en delen,
                  tot vijf lagen diep. Een omhulsel als
                  scripts/lokale-toetsomgeving.js wordt niet geopend.
     rustVan      welke Rust een cargo-opdracht in een map krijgt. rustup leest
                  rust-toolchain(.toml) vanaf de map omhoog: in motor/ is dat
                  het kanaal dat motor/rust-toolchain.toml pint (`rust:<kanaal>`),
                  in de wortel de standaard van de machine (`cargo`). */
/* De diepte van de checkout van deze repo in de job van een rij: 0 is de hele
   geschiedenis, null is geen checkout (of geen job die hier te lezen is).
   scripts/bewijsladder.js (soort `checkout`) en scripts/ci-lokaal.js (de
   inrichting in de sleutel) lezen haar hier, en nergens anders. */
function checkoutDiepte(gat, stromen) {
  const ws = stromen.find(w => w.bestand === gat.werkstroom);
  const job = ws && ws.doc && ws.doc.jobs && gat.job ? ws.doc.jobs[gat.job] : null;
  const stap = job && (job.steps || []).find(s => s && /^actions\/checkout@/.test(String(s.uses || '')) &&
    !(s.with || {}).repository && !(s.with || {}).path);
  if (!stap) return null;
  const d = (stap.with || {})['fetch-depth'];
  return d === undefined ? '1' : String(d).trim();
}
function npmScriptNaam(opdracht) {
  const w = String(opdracht || '').trim().split(/\s+/);
  if (w[0] !== 'npm') return null;
  if (w[1] === 'run' || w[1] === 'run-script') return w[2] && !w[2].startsWith('-') ? w[2] : null;
  return w[1] === 'test' || w[1] === 't' || w[1] === 'tst' ? 'test' : null;
}
function hakenVan(opdracht, scripts) {
  const s = scripts || pakketScripts();
  const heeft = n => Object.prototype.hasOwnProperty.call(s, n);
  const naam = npmScriptNaam(opdracht);
  if (!naam || !heeft(naam)) return { voor: [], na: [] };
  return { voor: heeft('pre' + naam) ? ['pre' + naam] : [], na: heeft('post' + naam) ? ['post' + naam] : [] };
}
function bladerenVan(opdracht, scripts, diepte) {
  const s = scripts || pakketScripts();
  const d = diepte || 0;
  const naam = npmScriptNaam(opdracht);
  if (!naam || !Object.prototype.hasOwnProperty.call(s, naam) || d >= 5) return [String(opdracht || '').trim()];
  const h = hakenVan(opdracht, s);
  return [...h.voor, naam, ...h.na].flatMap(n => opdrachtenUit(s[n]).flatMap(o => bladerenVan(o.opdracht, s, d + 1)));
}
function rustVan(map) {
  let d = map || '';
  for (;;) {
    for (const naam of ['rust-toolchain.toml', 'rust-toolchain']) {
      let tekst;
      try { tekst = fs.readFileSync(path.join(WORTEL, d, naam), 'utf8'); } catch (e) { continue; }
      const m = /^\s*channel\s*=\s*"([\w.-]+)"\s*$/m.exec(tekst) || (naam === 'rust-toolchain' ? /^\s*([\w.-]+)\s*$/.exec(tekst) : null);
      return 'rust:' + (m ? m[1] : 'onleesbaar');
    }
    if (!d) return 'cargo';
    d = path.posix.dirname(d) === '.' ? '' : path.posix.dirname(d);
  }
}

/* WELKE BROWSERS ZET DE JOB NEER? (herstelronde 5) scripts/browserinstall.js
   zet de Chromium van de playwright uit de lockfile neer: `browser`.
   `playwright install` zet de browsers neer die hij noemt, en zonder naam alle
   drie: chromium is `browser`, webkit `webkit`, firefox `firefox`; een andere
   naam (chrome, msedge) heet `playwright:<naam>`, en daar is geen peiling voor.
   Eerst maakte elke `playwright install` van een job een browserjob met
   `browser`, ook `npx playwright install --with-deps webkit`. */
function browsersVan(stappen) {
  const uit = new Set();
  for (const s of stappen) {
    if (!s || typeof s.run !== 'string') continue;
    for (const { opdracht } of opdrachtenUit(s.run)) {
      if (/(?:^|\s)(?:\.\/)?scripts\/browserinstall\.js(?:\s|$)/.test(opdracht)) uit.add('browser');
      const m = /(?:^|\s)playwright\s+install(?:\s+(.*))?$/.exec(opdracht);
      if (!m) continue;
      const namen = String(m[1] || '').split(/\s+/).filter(w => w && !w.startsWith('-'));
      for (const n of namen.length ? namen : ['chromium', 'firefox', 'webkit'])
        uit.add(n === 'chromium' ? 'browser' : n === 'webkit' || n === 'firefox' ? n : 'playwright:' + n);
    }
  }
  return uit;
}

/* De motor van een browsertoets kiest RTG_TEST_MOTOR (test/helper.js,
   testMotor): standaard Chromium, met webkit WebKit en Chromium als referentie
   (testMotoren). Een rij vraagt de browsers van haar motor, en een motor die
   test/helper.js niet kent of een expressie is, vraagt een voorziening zonder
   peiling: die draait hier niet. */
function voorzieningen(gat, jobBrowsers) {
  const uit = new Set();
  for (const [sleutel, waarde] of Object.entries(gat.env || {})) {
    if (waarde === '') continue;
    if (/^DATABASE_URL$/.test(sleutel)) uit.add('postgres');
    if (/^REDIS_URL$/.test(sleutel)) uit.add('redis');
  }
  const browsers = jobBrowsers instanceof Set ? jobBrowsers : new Set(jobBrowsers ? ['browser'] : []);
  if (browsers.size) {
    const motor = String((gat.env || {}).RTG_TEST_MOTOR || 'chromium').trim().toLowerCase();
    if (motor === 'chromium' || browsers.has('browser')) uit.add('browser');
    if (motor === 'webkit') uit.add('webkit');
    else if (motor !== 'chromium') uit.add('browsermotor:' + motor);
  }
  /* Wat een npm-opdracht met haar haken en delen draait, en een cargo-opdracht
     zelf: de Rust van haar map (rustVan, hierboven). */
  const basis = /^npm\s/.test(gat.opdracht) ? pakketMap(gat.basis || '') : gat.werkmap || '';
  const bladeren = /^npm\s/.test(gat.opdracht) ? bladerenVan(gat.opdracht, basis ? pakketScriptsVan(basis) : undefined) : [String(gat.opdracht || '')];
  if (bladeren.some(o => /^cargo(?:\s|$)/.test(o))) uit.add(rustVan(basis));
  // Een herleide waarde brengt haar eigen eis mee (de herleidingstabel hieronder).
  for (const h of gat.herleiding || []) for (const eis of h.eist) uit.add(eis);
  /* TWEE VOORZIENINGEN DIE UIT DE OPDRACHT ZELF KOMEN. Een `git diff
     --exit-code` meet een SCHONE werkboom -- in de keten is dat de checkout, hier
     is het bijna nooit waar, en hem toch draaien geeft rood voor werk in
     uitvoering in plaats van voor een bouwsel dat achterloopt. En een opdracht
     die tegen `origin/main` vergelijkt, heeft die ref nodig; in een ondiepe
     kloon bestaat hij niet. */
  if (/^git\s+diff\b/.test(gat.opdracht) && /--exit-code/.test(gat.opdracht)) uit.add('schone-werkboom');
  for (const ref of String(gat.opdracht).match(/\borigin\/[A-Za-z0-9._\/-]+/g) || []) uit.add('gitref:' + ref);
  if (gat.doel && gat.doel.endsWith('.js')) {
    try {
      const bron = fs.readFileSync(path.join(WORTEL, gat.doel), 'utf8');
      if (/(?:spawnSync|spawn|execFileSync|execFile)\(\s*'docker'/.test(bron)) uit.add('docker');
    } catch (e) { /* geen bestand: dat meldt de poortcontrole al */ }
  }
  return [...uit];
}

const KETENWAARDE = /\$\{\{|\$GITHUB_|\$\{?GITHUB/;
/* EEN GEHEIM IS OOK HET TOKEN VAN DE RUN ZELF. `${{ github.token }}` is
   hetzelfde token als `${{ secrets.GITHUB_TOKEN }}`, maar las hier eerst als
   gewone ketenwaarde, omdat alleen `secrets.` aan het begin van de expressie
   telde. Daarna telde elke expressie die `secrets.` of `github.token` ergens
   noemde, en dat was nog een opsomming van twee schrijfwijzen:
   `secrets['X']`, `github['token']`, `toJSON(secrets)` en `toJSON(github)`
   (de hele context, met het token erin) heetten nog gewone ketenwaarde.

   Nu andersom. Elke verwijzing naar de context `secrets` is een geheim, in
   welke vorm ook. De context `github` is alleen veilig als hij meteen een
   eigenschap met een vaste naam leest die niet `token` is (`github.sha`,
   `github['event']`); de hele context, het token en een berekende sleutel
   (`github[x]`) zijn een geheim. Een naam in een string (`'secrets'`) is geen
   verwijzing. GitHub leest namen in een expressie zonder hoofdlettergevoel,
   en deze regel ook. */
const VEILIG_GITHUB = /(?<![\w.])github\s*(?:\.\s*(?!token\b)[A-Za-z_][\w-]*|\[\s*'(?!token')[^']*'\s*\])/gi;
function geheimIn(tekst) {
  for (const m of String(tekst || '').matchAll(/\$\{\{([\s\S]*?)\}\}/g)) {
    const rest = m[1].replace(VEILIG_GITHUB, ' ').replace(/'(?:[^']|'')*'/g, "''");
    if (/(?<![\w.])(?:secrets|github)\b/i.test(rest)) return true;
  }
  return false;
}

/* DE MATRIX VAN EEN JOB, ZOALS GITHUB HEM UITVOUWT. Een `${{ matrix.x }}`
   heette hier eerst "de keten verdeelt dit", en dan draaide het kale doel
   zonder een enkel argument: `npm run desktop:controle -- --width
   ${{ matrix.width }}` (1440 en 390) werd `node scripts/desktop-audit.js`, dus
   alleen 1440, en het mechanisme telde als lokaal. Een matrix is geen
   verdeling maar een reeks benen; benen() hieronder draait ze een voor een.

   Alleen een matrix die hier letterlijk staat, vouwen we uit: per sleutel een
   lijst waarden, zonder include of exclude, en elke waarde een woord dat GitHub
   en de shell hetzelfde lezen. Een getal als `1.0` of `01` kan GitHub anders
   schrijven dan het hier staat, `true` is een boolean, `a;b` zijn voor de shell
   twee opdrachten; dat raden we niet. Al het andere is `fout`, en dan weigert
   benen(). */
function matrixVan(job) {
  const s = job && job.strategy;
  if (!s || typeof s !== 'object' || s.matrix === undefined) return null;
  const m = s.matrix;
  if (!m || typeof m !== 'object' || Array.isArray(m)) return { fout: 'de matrix is een expressie en geen lijst die hier staat' };
  if ('include' in m || 'exclude' in m) return { fout: 'de matrix heeft include of exclude' };
  const waarden = {};
  for (const [k, v] of Object.entries(m)) {
    if (!Array.isArray(v) || !v.length) return { fout: 'matrix.' + k + ' is geen lijst' };
    const vreemd = v.find(x => !(typeof x === 'string' && (/^(?:0|[1-9]\d*)$/.test(x) ||
      (/^[A-Za-z_][A-Za-z0-9._\/-]*$/.test(x) && !/^(?:true|false|yes|no|on|off|null|y|n)$/i.test(x)))));
    if (vreemd !== undefined)
      return { fout: 'matrix.' + k + ' heeft een waarde die GitHub of de shell anders kan lezen (' + JSON.stringify(vreemd) + ')' };
    waarden[k] = v.slice();
  }
  return { waarden };
}

/* WAAR DE MATRIX NOG MEER IETS BEPAALT. Een been is meer dan zijn opdracht: met
   `if: matrix.width == 390` draait de stap maar in een been, met
   `continue-on-error: ${{ matrix.x }}` telt een zakker in het ene been niet.
   Hier staat geen evaluator voor GitHub-expressies, dus dan weigeren we.
   Wat geen handeling verandert, mag: de naam, het id, een tijdslimiet (die past
   de lokale ronde nergens toe) en de omgeving, die benen() per been invult. */
const MATRIX_MAG = { job: ['name', 'timeout-minutes', 'env', 'strategy', 'steps'], stap: ['name', 'id', 'timeout-minutes', 'run', 'env'] };
function matrixElders(job, stap) {
  const elders = (obj, mag, waar) => Object.keys(obj || {})
    .filter(k => !k.startsWith('__') && !mag.includes(k) && /\bmatrix\b/i.test(JSON.stringify(obj[k])))
    .map(k => waar + '.' + k);
  return [...elders(job, MATRIX_MAG.job, 'job'), ...elders(stap, MATRIX_MAG.stap, 'stap')];
}

/* Leest --deel het doel met de verdeelregel van scripts/lib/delen.js? Alleen
   dan is `--deel=1/1` de vereniging van alle delen: indeling(lijst, 1) is de
   hele lijst. Een doel dat --deel zelf uitlegt, draait per been. */
function verdeeltMetDelen(doel) {
  if (!doel || !/^scripts\/[^\s\/]+\.js$/.test(doel)) return false;
  let bron = '';
  try { bron = fs.readFileSync(path.join(WORTEL, doel), 'utf8'); } catch (e) { return false; }
  return /require\(\s*['"]\.\/lib\/delen['"]\s*\)/.test(bron) && /\bontleedDeel\(/.test(bron) && /\bverdeel\(/.test(bron);
}

/* DE HERLEIDINGSTABEL -- gesloten en beperkt tot expliciet bekende lege vormen.

   Een ketenwaarde blijft een ketenwaarde, behalve waar de keten ZELF een vorm
   draait waarin die waarde leeg is. `${{ github.event.pull_request.base.sha }}`
   bestaat alleen onder pull_request; bij push en workflow_dispatch maakt GitHub
   hem leeg, en dan zoekt scripts/lib/basis.js zelf het aftakpunt van
   origin/main (ci.yml zegt dat bij de deltapoort ook). Die lege waarde is dus
   geen verzinsel maar een vorm die de keten zelf draait, en daarom de enige die
   hier mag. Een berekende sha (merge-base, HEAD) vullen we NIET in: dat is een
   handeling die de keten nooit doet, ook al levert hij bij een verse origin/main
   dezelfde basis op.

   Wat er niet onder valt, blijft ketenwaarde: een andere expressie (head.sha,
   inputs.*, secrets.*, run_id), dezelfde expressie in een samenstelling
   (`base.sha || github.sha` is onder push de commit zelf), een expressie in de
   opdracht, een werkstroom zonder workflow_dispatch of een push zonder filter
   in `on:` (opElkeTak hieronder), en een stap die achter een `if:` staat, in
   de stap, de job of een job waar hij op wacht. Hier staat geen evaluator voor GitHub-expressies, dus of die `if:`
   onder push waar is, valt hier niet te zeggen; dan weigeren we. En een
   run-blok met meer dan deze ene opdracht erin (alleenDezeOpdracht hieronder).

   Lokaal is dit de push- en dispatchvorm, NIET de PR-vorm: de keten vergelijkt
   bij een PR met base.sha en de merge-commit, hier met het aftakpunt van de tak.
   Een verouderde origin/main geeft een ander aftakpunt. Daarom draagt de rij de
   vorm in `herleiding`, en noemt scripts/bewijsladder.js hem bij het mechanisme.

   EN DIE VORM DRAAIT OP EEN CHECKOUT VAN DE COMMIT. Het doel zoekt de basis zelf
   en keurt het verschil tot wat er in de boom staat, ook niet-vastgelegde en
   ongetrackte bestanden (scripts/deltapoort.js). Op een vuile werkboom keurt het
   dan iets wat de keten nooit ziet: een herstel dat alleen in de werkboom staat,
   gaf hier groen op een HEAD die in de keten zakt. Daarom eist de regel ook een
   schone checkout (scripts/ci-lokaal.js: geen niet-vastgelegd en geen ongetrackt
   bestand, gelezen met vlaggen die de git-configuratie niet kan overrulen). */
const HERLEIDING = Object.freeze([Object.freeze({
  atoom: '${{ github.event.pull_request.base.sha }}',
  waarde: '',
  vormen: Object.freeze(['push', 'workflow_dispatch']),
  eist: Object.freeze(['gitref:origin/main', 'schone-checkout'])
}), Object.freeze({
  // Dispatch heeft geen pull_request of before. Alleen dit CURE-veld en deze
  // exacte vorm; push heeft wel before en mag dus nooit tot leeg worden herleid.
  naam: 'RTG_CURE_BASIS',
  atoom: "${{ github.event.pull_request.base.sha || github.event.before || '' }}",
  waarde: '',
  vormen: Object.freeze(['workflow_dispatch']),
  eist: Object.freeze(['gitref:origin/main', 'schone-checkout'])
})]);

/* Draait deze stap onder elke gebeurtenis van de werkstroom? Alleen als er in de
   stap, de job en alles waar de job op wacht geen `if:` staat. Een `needs` naar
   een job die er niet is, telt als onbekend en dus als nee. */
function zonderVoorwaarde(jobs, jobId, stap) {
  if (stap && stap.if !== undefined) return false;
  const gezien = new Set();
  const stapel = [jobId];
  while (stapel.length) {
    const id = stapel.pop();
    if (gezien.has(id)) continue;
    gezien.add(id);
    const job = jobs[id];
    if (!job || typeof job !== 'object' || job.if !== undefined) return false;
    stapel.push(...(Array.isArray(job.needs) ? job.needs : job.needs ? [job.needs] : []));
  }
  return true;
}

/* IS HET RUN-BLOK PRECIES DEZE ENE OPDRACHT? De lokale ronde voert alleen de
   losse opdracht uit, de keten het hele blok. Een eerdere regel in hetzelfde
   blok (`export RTG_BASIS=HEAD~1`, `unset RTG_BASIS`) geeft de opdracht in de
   keten een andere waarde dan de lege die we hier invullen, en dat las hier
   eerst gewoon als herleid. Dus alleen als er niets anders in het blok draait,
   de opdracht de naam zelf niet zet, de shell geen eigen opstartbestand leest
   (BASH_ENV, ENV of een eigen `shell:`) en geen eerdere stap in de job naar
   $GITHUB_ENV schrijft. Welke waarde in dat laatste geval wint, rekenen we hier
   niet uit; dan weigeren we, net als bij een `if:`. */
function alleenDezeOpdracht(ws, job, stap, env, opdracht, namen) {
  const blok = opdrachtenUit(stap.run);
  if (blok.length !== 1 || blok[0].opdracht !== opdracht) return false;
  const noemt = n => new RegExp('(?:^|[^A-Za-z0-9_])' + n.replace(/[^A-Za-z0-9_]/g, '\\$&') + '(?![A-Za-z0-9_])');
  if (namen.some(n => noemt(n).test(opdracht))) return false;
  if (['BASH_ENV', 'ENV'].some(n => Object.prototype.hasOwnProperty.call(env, n))) return false;
  const standaard = d => d && d.defaults && d.defaults.run && d.defaults.run.shell;
  const shell = [stap.shell, standaard(job), standaard(ws.doc)].find(s => s !== undefined);
  if (shell !== undefined && !['bash', 'sh'].includes(shell)) return false;
  const stappen = Array.isArray(job.steps) ? job.steps : [];
  return stappen.slice(0, stappen.indexOf(stap)).every(laatOmgevingStaan);
}

/* KAN EEN EERDERE STAP DE OMGEVING VAN DE JOB ZETTEN? Een run-blok dat naar
   $GITHUB_ENV schrijft wel, maar dat zag deze regel eerst als enige. Een action
   kan het ook (core.exportVariable), en een script dat $GITHUB_ENV zelf opent
   net zo goed. Daarom: een action alleen als hij op de korte lijst staat en op
   een volledige commit is vastgepind (checkout en setup-node zetten geen naam
   van dit huis), en een run-blok alleen als het $GITHUB_ENV niet noemt en geen
   eigen script draait dat het noemt of dat hier niet te lezen is. */
const VERTROUWDE_ACTIE = /^actions\/(?:checkout|setup-node)@[0-9a-f]{40}$/;
function laatOmgevingStaan(s) {
  if (!s || typeof s !== 'object') return false;
  if (typeof s.uses === 'string') return VERTROUWDE_ACTIE.test(s.uses.trim());
  if (typeof s.run !== 'string') return true;
  if (/GITHUB_ENV/.test(s.run)) return false;
  return opdrachtenUit(s.run).every(({ opdracht }) => eigenScripts({ opdracht, opgelost: doelVan(opdracht).opgelost })
    .every(pad => { const bron = bronVan(pad); return bron !== null && !/GITHUB_ENV/.test(bron); }));
}

/* Welke omgevingswaarden van dit gat de tabel herleidt. Leeg als er iets is dat
   hem uitsluit; dan blijft elke `${{` gewoon ketenwaarde. */
/* DRAAIT DE KETEN DEZE GEBEURTENIS OP ELKE TAK? workflow_dispatch wel: wie hem
   start, kiest de tak. push alleen zonder filter. `push: branches: [main]`,
   `push: tags: [v*]` en `push: branches-ignore: ['**']` herleidden eerst
   allemaal tot de pushvorm, terwijl de keten bij die werkstroom op een tak geen
   push draait; dan vergeleek de lokale ronde met het aftakpunt in een vorm die
   de keten zo nooit draait. Een paths-filter maakt de push ook voorwaardelijk. */
function opElkeTak(ws, gebeurtenis) {
  if (gebeurtenis === 'workflow_dispatch') return true;
  if (gebeurtenis !== 'push') return false;
  const p = (ws.doc.on || ws.doc.true || {}).push;
  return p === null || p === undefined || p === '' ||
    (typeof p === 'object' && !Array.isArray(p) && Object.keys(p).length === 0);
}

function herleidingVan(ws, jobs, jobId, stap, env, opdracht) {
  if (KETENWAARDE.test(opdracht) || !zonderVoorwaarde(jobs, jobId, stap)) return [];
  const uit = [];
  for (const [naam, waarde] of Object.entries(env)) {
    const regel = HERLEIDING.find(h => h.atoom === waarde && (!h.naam || h.naam === naam));
    const vorm = regel ? regel.vormen.filter(v => (ws.aanleiding || []).includes(v) && opElkeTak(ws, v)) : [];
    if (vorm.length) uit.push({ naam, atoom: regel.atoom, waarde: regel.waarde, vorm: vorm.join('/'), eist: [...regel.eist] });
  }
  if (uit.length && !alleenDezeOpdracht(ws, jobs[jobId], stap, env, opdracht, uit.map(h => h.naam))) return [];
  const vormen = uit.length ? uit[0].vorm.split('/').filter(v => uit.every(h => h.vorm.split('/').includes(v))) : [];
  return vormen.length ? uit.map(h => ({ ...h, vorm: vormen.join('/') })) : [];
}

/* ==========================================================================
   WAAR DRAAIT DE STAP? Op welk besturingssysteem, in welk image, in welke map
   en op welke code. scripts/ci-lokaal.js draaide elke stap in de wortel van
   deze werkboom, op deze machine. Een stap met `working-directory: motor`, een
   job in `container: node:20-alpine` of op `runs-on: windows-latest` heette
   daardoor `draait` met de vorm van een stap die in de wortel op Linux draait,
   en een job die met `path: tooling` een tweede checkout maakt of met `ref:` een
   andere commit uitcheckt evenzo.

     platform    alleen `ubuntu-latest` en `ubuntu-<versie>` zijn deze machine
                 (Linux, x64). macOS, Windows, ARM, een eigen runner en een
                 expressie zijn een ander platform, en een tweede profiel is niet
                 besloten (D8): niet-lokaal. Zonder runs-on weigert GitHub de
                 werkstroom; dan zegt deze regel niets.
     container   een job in een container draait in een ander image: niet-lokaal.
     werkmap     `working-directory` van de stap, anders van `defaults.run` van
                 de job, anders van de werkstroom. Een map in deze checkout wordt
                 de map waarin scripts/ci-lokaal.js de opdracht start, en staat
                 in de vorm en de sleutel; het doel heet dan naar zijn pad vanaf
                 de wortel (`motor/scripts/x.js`, en bij npm vanaf de
                 dichtstbijzijnde package.json, want daar start npm het script).
                 Een map die hier niet bestaat, buiten de werkruimte valt of een
                 expressie is: niet-lokaal.
     checkout    de map hoort bij de checkout van deze repo in de wortel van de
                 werkruimte, op de commit van de run. Een tweede checkout (`path:
                 tooling`), een andere repo of een andere `ref:` draait andere
                 code dan deze werkboom: niet-lokaal. Het doel heet dan naar zijn
                 pad in die checkout, zodat het hetzelfde mechanisme blijft en
                 scripts/ci-keten.js zijn bestaan nog keurt. Een job zonder enige
                 checkout geldt hier als een checkout in de wortel; zo schrijft
                 elke fixture hem. Twee checkouts op hetzelfde pad voor de stap:
                 in de keten vervangt de laatste de boom van de eerste. Hier
                 telde de eerste (de sortering op padlengte is stabiel), en dan
                 heette een stap na `ref: main` lokaal. Nu is dat in elke
                 volgorde niet-lokaal: welke boom er dan staat, en wat de
                 tweede van de eerste laat liggen, leest deze regel niet.
                 "Hetzelfde pad" was daarbij een vergelijking van letterlijke
                 paden. Een checkout voor de stap met een expressie als pad
                 (`${{ github.workspace }}`), een absoluut pad of een pad
                 buiten de werkruimte kan de wortel zijn, en een tweede
                 checkout in een map van de boom waarin de stap draait
                 (`path: scripts` naast de wortel) vervangt een stuk van die
                 boom of zet er een map bij: ook niet-lokaal, om dezelfde
                 reden. */
const DEZE_MACHINE = /^ubuntu-(?:latest|\d+\.\d+)$/;
const DEZE_REF = /^\$\{\{\s*github\.sha\s*\}\}$/;
function werkplaatsVan(ws, job, stap, stappen) {
  const runsOn = job['runs-on'];
  const platform = runsOn === undefined || (typeof runsOn === 'string' && DEZE_MACHINE.test(runsOn.trim())) ? null
    : 'de job draait op ' + JSON.stringify(runsOn) + ' en niet op Linux zoals deze machine; een tweede profiel is niet besloten (D8)';
  const container = job.container === undefined || job.container === null || job.container === '' ? null
    : 'de job draait in de container ' + JSON.stringify(job.container) + ', een ander image dan deze machine';
  const standaard = d => d && d.defaults && d.defaults.run && d.defaults.run['working-directory'];
  const ruw = [stap['working-directory'], standaard(job), standaard(ws.doc)].find(v => v !== undefined && v !== null);
  const uit = { werkmap: '', pad: '', basis: '', platform, container, reden: null, soort: null };
  const weiger = (soort, reden) => Object.assign(uit, { soort, reden });
  if (ruw !== undefined) {
    const tekst = String(ruw).trim();
    const pad = path.posix.normalize(tekst || '.').replace(/^(?:\.\/)+/, '').replace(/\/+$/, '');
    uit.werkmap = pad === '.' ? '' : pad;
    if (/\$/.test(tekst) || path.posix.isAbsolute(pad) || /^~/.test(pad) || pad === '..' || pad.startsWith('../'))
      return weiger('werkmap', 'de werkmap ' + JSON.stringify(tekst) + ' is een expressie of ligt buiten de werkruimte');
  }
  const eerder = stappen.slice(0, Math.max(0, stappen.indexOf(stap)));
  const checkouts = eerder.filter(s => s && typeof s.uses === 'string' && /^actions\/checkout@/.test(s.uses.trim()))
    .map(s => { const w = (s.with && typeof s.with === 'object') ? s.with : {};
      const ruw = String(w.path || '.').trim();
      const p = path.posix.normalize(ruw || '.').replace(/^(?:\.\/)+/, '').replace(/\/+$/, '');
      const vreemd = /\$/.test(ruw) || path.posix.isAbsolute(p) || /^~/.test(p) || p === '..' || p.startsWith('../');
      return { pad: p === '.' ? '' : p, repo: w.repository, ref: w.ref, ruw, vreemd }; });
  const vreemd = checkouts.find(c => c.vreemd);
  if (vreemd) return weiger('checkout', 'de job checkt voor deze stap uit in ' + JSON.stringify(vreemd.ruw) +
    ', een expressie of een pad buiten de werkruimte; waar die boom landt, en of hij de boom van de stap vervangt, leest deze regel niet');
  if (!stappen.some(s => s && typeof s.uses === 'string' && /^actions\/checkout@/.test(s.uses.trim()))) checkouts.push({ pad: '' });
  const dekt = checkouts.filter(c => !c.pad || uit.werkmap === c.pad || uit.werkmap.startsWith(c.pad + '/'))
    .sort((a, b) => b.pad.length - a.pad.length)[0];
  if (!dekt) return weiger('werkmap', 'de stap draait in ' + (uit.werkmap || 'de wortel van de werkruimte') +
    ', en daar staat in deze job geen checkout van deze repo');
  uit.pad = dekt.pad ? uit.werkmap.slice(dekt.pad.length).replace(/^\//, '') : uit.werkmap;
  const zelfde = checkouts.filter(c => c.pad === dekt.pad);
  if (zelfde.length > 1) return weiger('checkout', 'de job checkt voor deze stap ' + zelfde.length + ' keer uit in ' +
    (dekt.pad ? dekt.pad + '/' : 'de wortel van de werkruimte') + ' (ref ' + zelfde.map(c => c.ref === undefined ? 'zonder' : String(c.ref)).join(', daarna ') +
    '); in de keten vervangt de laatste de boom van de eerste, en welke boom er dan staat leest deze regel niet');
  const erin = checkouts.filter(c => c.pad !== dekt.pad && (!dekt.pad || c.pad.startsWith(dekt.pad + '/')));
  if (erin.length) return weiger('checkout', 'de job checkt voor deze stap ook uit in ' + erin.map(c => c.pad + '/').join(', ') + ', binnen ' +
    (dekt.pad ? dekt.pad + '/' : 'de wortel van de werkruimte') + ' waar de stap draait; in de keten staat daar dan een andere boom of een map erbij, en hier is er alleen deze werkboom');
  if (dekt.repo !== undefined && !/^\$\{\{\s*github\.repository\s*\}\}$/.test(String(dekt.repo)))
    return weiger('checkout', 'de stap draait in een checkout van ' + JSON.stringify(dekt.repo) + ', niet van deze repo');
  if (dekt.pad) return weiger('checkout', 'de stap draait in ' + dekt.pad + '/, een tweede checkout die de keten in deze job maakt' +
    (dekt.ref ? ' (ref ' + dekt.ref + ')' : '') + '; hier is er alleen deze werkboom');
  if (dekt.ref !== undefined && !DEZE_REF.test(String(dekt.ref)))
    return weiger('checkout', 'de job checkt ' + JSON.stringify(dekt.ref) + ' uit en niet de commit van de run; hier staat deze werkboom');
  if (uit.pad && !fs.existsSync(path.join(WORTEL, uit.pad)))
    return weiger('werkmap', 'de werkmap ' + uit.werkmap + ' bestaat in deze werkboom niet');
  return uit;
}
/* Waar npm het script start: de dichtstbijzijnde map met een package.json, vanaf
   de werkmap omhoog tot de wortel. */
function pakketMap(pad) {
  let d = pad || '';
  while (d && !fs.existsSync(path.join(WORTEL, d, 'package.json'))) d = path.posix.dirname(d) === '.' ? '' : path.posix.dirname(d);
  return d;
}

function werkstromen(map) {
  const dir = map || MAP;
  return fs.readdirSync(dir).filter(n => /\.ya?ml$/.test(n)).sort().map(naam => {
    const doc = ontleed(fs.readFileSync(path.join(dir, naam), 'utf8'));
    return { bestand: naam, naam: doc.name || naam, aanleiding: Object.keys(doc.on || doc.true || {}), doc };
  });
}

/* DE POORTEN VAN DE KETEN. Elke uitvoerbare opdracht in elke werkstroom, met
   waar hij staat, wat hij is, en of hij hier te draaien is. Wat niet lokaal
   kan, draagt de REDEN -- er staat nergens een lege waarde en nergens een
   stille nul. */
function poorten(opties) {
  const o = opties || {};
  const uit = [];
  for (const ws of werkstromen(o.map)) uit.push(...poortenVanDoc(ws));
  return uit;
}

/* Dezelfde afleiding voor EEN bestand, zodat scripts/ci-keten.js zijn vijfde
   regel per werkstroom kan stellen zonder de hele map te lezen. */
function poortenVan(bestand, tekst) {
  const doc = ontleed(tekst);
  return poortenVanDoc({ bestand, naam: doc.name || bestand, aanleiding: Object.keys(doc.on || doc.true || {}), doc });
}

/* Een pad is een argument (of omgevingswaarde), geen willekeurige substring:
   actionuitvoer `check` maakt `scripts/check.js` niet afhankelijk. */
function actiepadGebruikt(gat, pad) {
  const letterlijk = pad.replace(/^(?:\.\/)+/, '').replace(/\/+$/, '')
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!letterlijk) return false;
  const grens = new RegExp("(?:^|[\\s\"'=])(?:\\./)*" + letterlijk + "(?=$|[\\s\"'/])");
  return [gat.opdracht, gat.opgelost, ...Object.values(gat.env)].some(v => typeof v === 'string' && grens.test(v));
}

/* WAT EEN SHELLOPDRACHT ALS BESTAND SCHRIJFT (herstelronde 7): het doel van
   een omleiding (`>`, `>>`, ook `2>`) en van `tee`, als het een letterlijk pad
   is. Een variabele ($GITHUB_OUTPUT, "$bestand"), /dev/ en `>&1` zijn geen
   bestand van de checkout. Een ruimere vorm (een script dat zelf schrijft, een
   action met een eigen uitvoer) ziet dit niet; een register heeft daarvoor
   zijn eigen tabel (scripts/ci-lokaal.js, schrijvers). */
function shellUitvoerVan(opdracht) {
  const uit = [];
  const tekst = String(opdracht || '');
  for (const m of tekst.matchAll(/(?:^|[\s;|&(])\d*>>?\s*(?![&>])(["']?)([^\s"'<>|&;()]+)\1/g)) uit.push(m[2]);
  for (const m of tekst.matchAll(/(?:^|[\s;|&(])tee\s+(?:-a\s+)?(["']?)([^\s"'<>|&;()-][^\s"'<>|&;()]*)\1/g)) uit.push(m[2]);
  return uit.filter(p => !/^\$|^\/dev\//.test(p)).map(p => path.posix.normalize(p).replace(/^(?:\.\/)+/, ''));
}
/* WAT EEN STAP ALS PAD MEEGEEFT (herstelronde 8). Een script dat zelf schrijft,
   krijgt zijn pad meestal als argument: in live-monitor.yml schrijft
   `node scripts/sonde.js ... --json=sonde.json` zijn uitslag, en de triage
   leest sonde.json een stap later. De omleiding hierboven ziet dat niet.

   Hier telt de waarde van een vlag (`--json=X`) en een los woord dat een
   bestand noemt (een naam met een extensie, of met een punt vooraan),
   letterlijk: zonder variabele, expressie, URL of jokerteken. `origin/main` is
   een ref en geen bestand, en een map ziet deze meter niet. Het programma en
   het script dat de opdracht start, zijn invoer en tellen niet. Alleen een
   script telt (node, npm, npx, cargo, sh): de argumenten van `find` of `sed`
   zijn een patroon, en wat zo'n programma schrijft, ziet de omleiding
   hierboven of niets (een `cp` of een `curl -o` ziet deze meter niet).

   Of de stap het pad schrijft of alleen leest, ziet deze meter niet, en dat
   hoeft ook niet: een pad dat niet in de checkout staat en niet uit een
   artefact komt, bestaat in de keten alleen doordat de job het maakt, en een
   latere lezer leest hier dan de checkout of een oude versie. Een gevolgd
   bestand telt niet: dat is de checkout zelf. Een pad onder een download ook
   niet: ci.yml leest journalen/scherm/.schermjournaal met dekking.js en daarna
   met attributie.js, dat komt uit een artefact, en twee lezers maken geen
   producent. Of een pad gevolgd is, zegt de index van git en niet wat hier
   toevallig op schijf staat: een oude sonde.json van gisteren is geen checkout.
   En de index van DEZE boom: git draait met stempel.gitOmgeving(), zonder de
   GIT_DIR of GIT_INDEX_FILE van de shell (tegenkeuring D3 ronde 1). */
let gevolgdGemeten = null;
function gevolgd() {
  if (gevolgdGemeten) return gevolgdGemeten;
  let lijst = '';
  try {
    lijst = require('child_process').execFileSync('git', ['ls-files', '-z'], { cwd: WORTEL, encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'], env: require('./stempel').gitOmgeving() });
  } catch (e) { /* geen git: dan is niets gevolgd, en telt elk pad (fail-closed) */ }
  return (gevolgdGemeten = new Set(lijst.split('\0').filter(Boolean)));
}
function argumentPadenVan(opdracht, doel) {
  const woorden = [];
  let woord = null, aanhaling = null;
  // Een expressie van de keten is nooit een letterlijk pad, ook niet met spaties erin.
  for (const c of String(opdracht || '').replace(/\$\{\{[\s\S]*?\}\}/g, '$') + ' ') {
    if (aanhaling) { if (c === aanhaling) aanhaling = null; else woord += c; continue; }
    if (c === '"' || c === "'") { aanhaling = c; woord = woord || ''; continue; }
    if (/\s/.test(c)) { if (woord !== null) woorden.push(woord); woord = null; continue; }
    woord = (woord || '') + c;
  }
  const start = woorden.findIndex((w, i) => i > 0 && !w.startsWith('-'));
  const script = woorden[0] === 'node' && start > 0 && /\.[cm]?js$/.test(woorden[start]) ? start : -1;
  return woorden.map((w, i) => i === 0 || i === script ? null : /^--?[\w-]+=/.test(w) ? w.slice(w.indexOf('=') + 1) : w)
    .filter(w => w && !w.startsWith('-') && !/[$`<>|&;*?[\]{}~]|:\/\/|\.\./.test(w) &&
      /^(?:\.[\w-]+|[^.].*\.[A-Za-z][A-Za-z0-9]*)$/.test(w.split('/').pop()))
    .map(w => path.posix.normalize(w).replace(/^(?:\.\/)+/, '')).filter(w => w !== doel);
}
/* Een pad vanaf de wortel van de checkout: vanaf de werkmap van de stap, en een
   absoluut pad blijft wat het is. */
const vanafWortel = (werkpad, pad) => path.posix.isAbsolute(pad) ? pad : path.posix.join(werkpad || '', pad);
/* Leest deze rij dat bestand: zijn opdracht gebruikt het pad, of de bron van
   zijn doel noemt het als letterlijke tekst (dezelfde regel als
   scripts/ci-lokaal.js, leestRegister). */
const doelBronnen = new Map();
function leestBestand(gat, pad) {
  if (actiepadGebruikt(gat, pad)) return true;
  if (!gat.doel || !/^[^\s]+\.js$/.test(gat.doel)) return false;
  if (!doelBronnen.has(gat.doel)) {
    let bron = '';
    try { bron = fs.readFileSync(path.join(WORTEL, gat.doel), 'utf8'); } catch (e) { /* geen bron: dan leest hij niets */ }
    doelBronnen.set(gat.doel, bron);
  }
  return new RegExp("['\"`](?:\\./)?" + pad.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "['\"`]").test(doelBronnen.get(gat.doel));
}

/* EEN ARTEFACT DAT DEZE MACHINE ZELF MAAKT. Een stap na een download is hier
   niet lokaal, want het artefact komt uit een andere job. Een uitzondering, en
   alleen als alles klopt: de omgeving van de stap wijst letterlijk naar de map
   van de download, en een job in `needs` draait een node-stap die met
   --uit=<die map>/... precies daar schrijft en diezelfde map uploadt. Dan staat
   de invoer hier op dezelfde plek zodra de rijen van die job gedraaid hebben.
   Dat is de vorm van experience-a11y in desktop-standard.yml, waar de lezer
   zelf elk deel aan commit en bron toetst (scripts/lib/experience/a11y-delen.js).
   Elke andere download blijft wat hij was. */
function lokaalGemaakt(jobs, job, stap, naar) {
  const kaal = p => path.posix.normalize(String(p || '')).replace(/\/+$/, '');
  if (!naar || naar === '.' || !Object.values((stap && stap.env) || {}).some(v => kaal(v) === kaal(naar))) return false;
  return [].concat(job.needs || []).some(id => {
    const stappen = Array.isArray((jobs[id] || {}).steps) ? jobs[id].steps : [];
    const upload = stappen.some(s => s && /upload-artifact/.test(String(s.uses || '')) && s.with && kaal(s.with.path) === kaal(naar));
    const maakt = stappen.some(s => s && !s.if && typeof s.run === 'string' && /^node scripts\/[\w-]+\.js /.test(s.run) &&
      s.run.includes(' --uit=' + kaal(naar) + '/'));
    return upload && maakt;
  });
}

function poortenVanDoc(ws) {
  const scripts = pakketScripts();
  const uit = [];
  const jobs = ws.doc.jobs || {};
  for (const jobId of Object.keys(jobs)) {
    const job = jobs[jobId] || {};
    const stappen = Array.isArray(job.steps) ? job.steps : [];
    // Een latere download kan geen invoer van een eerdere stap zijn.
    let artefact = false;
    /* Een action kan ook BINNEN dezelfde job een bestand of map voor een
       volgende shellstap maken. Dat is geen download-artifact, maar lokaal
       bestaat die uitvoer evenmin. We onthouden alleen expliciet benoemde
       `with.output`-paden en koppelen ze pas wanneer de opdracht het pad echt
       gebruikt; een willekeurige action maakt latere, onafhankelijke poorten
       dus niet onnodig onbereikbaar. */
    const actieUitvoer = new Set();
    /* En een shellstap die een bestand schrijft (herstelronde 7): `cat ... >
       DEKKING-LCOV.info` in ronde.yml, en een latere stap van de job leest dat
       bestand. Hier draait zo'n stap nooit (scripts/ci-lokaal.js draait alleen
       poorten, de Slotsuite haar eigen stappen), dus leest de lezer de
       checkout of een oude versie. Zie shellUitvoerVan. */
    const shellUitvoer = [];
    const geladen = [];
    const browser = browsersVan(stappen);
    /* Wat de job met apt neerzet VOOR deze stap: een pakket dat pas daarna komt,
       heeft de stap niet (scripts/lib/runnersluiting.js). */
    const pakkettenVoor = stap => [...require('./runnersluiting').aptPakketten(stappen.slice(0, stappen.indexOf(stap)))].sort();
    for (const stap of stappen) {
      if (stap && typeof stap.uses === 'string' && /download-artifact/.test(stap.uses)) {
        artefact = true;
        // Waar het artefact landt: wat daar staat, maakt geen stap van de job. Zonder letterlijk pad: overal.
        const naar = stap.with && typeof stap.with.path === 'string' && !/\$\{\{/.test(stap.with.path) ? stap.with.path : '';
        geladen.push(path.posix.normalize(naar || '.').replace(/^(?:\.\/)+/, '').replace(/\/+$/, '').replace(/^\.$/, ''));
      }
      if (stap && typeof stap.uses === 'string' && stap.with && typeof stap.with === 'object' &&
          typeof stap.with.output === 'string' && stap.with.output && !/\$\{\{/.test(stap.with.output))
        actieUitvoer.add(stap.with.output);
      if (!stap || typeof stap.run !== 'string') continue;
      const plaats = werkplaatsVan(ws, job, stap, stappen);
      for (const { opdracht, informatief } of opdrachtenUit(stap.run)) {
        const soort = soortVan(opdracht);
        /* Het doel naar zijn pad vanaf de wortel van de checkout (WAAR DRAAIT DE
           STAP, hierboven): vanaf de werkmap, of bij npm vanaf zijn package.json. */
        const basis = /^npm\s/.test(opdracht) ? pakketMap(plaats.pad) : plaats.pad;
        const gevonden = soort === 'toets' ? doelVan(opdracht, basis ? pakketScriptsVan(basis) : scripts) : { doel: null, opgelost: null };
        const { opgelost, samengesteld } = gevonden;
        const doel = !basis || !gevonden.doel ? gevonden.doel
          : /^[^\s]+\.js$/.test(gevonden.doel) ? path.posix.join(basis, gevonden.doel) : gevonden.doel + ' (in ' + basis + ')';
        const gat = {
          werkstroom: ws.bestand, aanleiding: ws.aanleiding,
          job: jobId, jobnaam: typeof job.name === 'string' ? job.name : jobId,
          stap: typeof stap.name === 'string' ? stap.name : '(zonder naam)',
          regel: stap.__regel || 0,
          opdracht, soort, doel, opgelost: opgelost || opdracht, samengesteld: !!samengesteld,
          informatief: !!informatief,
          // De specifiekste YAML-omgeving wint, net als op de GitHub-runner.
          env: Object.assign({}, ...[ws.doc.env, job.env, stap.env]
            .filter(v => v && typeof v === 'object' && !Array.isArray(v))),
          voorwaarde: typeof stap.if === 'string' ? stap.if : '',
          jobVoorwaarde: typeof job.if === 'string' ? job.if : '',
          werkmap: plaats.werkmap, basis, werkplaats: plaats
        };
        if (soort === 'toets' && GEEN_POORT.includes(doel)) gat.soort = 'inrichting';
        /* De YAML-omgeving blijft zoals hij er staat; wat de tabel herleidt,
           staat ernaast en komt pas in stapOmgeving() in de plaats. */
        gat.herleiding = herleidingVan(ws, jobs, jobId, stap, gat.env, opdracht);
        const herleid = new Set(gat.herleiding.map(h => h.naam));
        gat.voorzieningen = gat.soort === 'toets' ? voorzieningen(gat, browser) : [];
        gat.runnerwaarde = gat.soort === 'toets' ? runnerwaardeVan(gat) : [];
        gat.jobPakketten = pakkettenVoor(stap);
        gat.node = nodeVoor(stappen, stap);
        metSluiting(gat);
        gat.runnernaam = Object.keys(gat.env).filter(n => RUNNERNAAM.test(n)).sort();
        gat.artefact = artefact && !(geladen.length === 1 && lokaalGemaakt(jobs, job, stap, geladen[0]));
        gat.actieUitvoer = [...actieUitvoer].find(pad => actiepadGebruikt(gat, pad)) || null;
        /* De laatste stap ervoor die het pad noemt: dat is wat de lezer in de
           keten ziet. `producenten` zijn ze allemaal, in volgorde: wie er een
           van aftrekt (scripts/slotsuite.js, oordeelUitKeten), ziet zo ook een
           eerdere die een ander bestand maakt (tegenkeuring ronde 9). */
        gat.producenten = gat.soort === 'toets' ? shellUitvoer.filter(u => leestBestand(gat, u.pad)) : [];
        gat.producent = gat.producenten[gat.producenten.length - 1] || null;
        const envWaarden = Object.values(gat.env);
        const onopgelosteOmgeving = Object.entries(gat.env)
          .some(([k, v]) => !herleid.has(k) && typeof v === 'string' && /\$\{\{/.test(v));
        // Ook een geheim in de opdracht zelf: dat heette eerst gewone ketenwaarde.
        gat.geheim = [opdracht, ...envWaarden].some(v => typeof v === 'string' && geheimIn(v));
        /* De lokale ronde meet juist ook poorten die GitHub conditioneel
           kiest. Alleen hun ONOPGELOSTE invoer maakt de handeling anders; de
           `if`-expressie zelf is geen reden om een zelfstandig draaibare poort
           weg te laten. */
        gat.ketenwaarde = KETENWAARDE.test(opdracht) || onopgelosteOmgeving;
        gat.matrix = matrixVan(job);
        gat.matrixElders = gat.matrix ? matrixElders(job, stap) : [];
        gat.jobBrowser = browser.size > 0;
        uit.push(gat);
        for (const pad of shellUitvoerVan(opdracht)) shellUitvoer.push({ pad: vanafWortel(plaats.pad, pad), regel: gat.regel, hoe: 'omleiding' });
        for (const pad of (soort === 'toets' ? argumentPadenVan(opdracht, gevonden.doel) : []).map(p => vanafWortel(plaats.pad, p)))
          if (!gevolgd().has(pad) && !geladen.some(d => d === '' || pad === d || pad.startsWith(d + '/')))
            shellUitvoer.push({ pad, regel: gat.regel, hoe: 'argument' });
      }
      /* EN EEN PAD IN DE WERKRUIMTE UIT DE OMGEVING VAN DE STAP (proefdraai van
         de Slotsuite). `RTG_ROUTELOG: ${{ github.workspace }}/routejournaal.log`
         in ronde.yml laat de suite daar het routejournaal schrijven, en de
         meetronde leest het een paar stappen later. Alleen die vorm, een
         letterlijk pad onder de werkruimte. Ook een gevolgd bestand: de stap
         krijgt het pad om erin te schrijven, en routejournaal.log staat in de
         commit (een journaal van september) terwijl de suite het eerst
         weggooit (scripts/test-runner.js); hier leest de lezer dan dat oude.
         En een letterlijk relatief pad dat op een pad lijkt (een / of een
         extensie; productie, 1 of 0.0.0.0 niet), vanaf de werkmap van de stap:
         RTG_ROUTELOG: routejournaal.log schrijft hetzelfde bestand (naherstel
         2, tegenkeuring). */
      for (const v of Object.values(stap.env && typeof stap.env === 'object' ? stap.env : {})) {
        const t = typeof v === 'string' ? v.trim() : '';
        const m = /^\$\{\{\s*github\.workspace\s*\}\}\/([\w.\/-]+)$/.exec(t);
        const rel = !m && /^[\w.\/-]+$/.test(t) && !t.startsWith('/') && (t.includes('/') || /\.[A-Za-z]\w*$/.test(t)) ? vanafWortel(plaats.pad, t) : null;
        const pad = (m || rel) && path.posix.normalize(m ? m[1] : rel).replace(/^(?:\.\/)+/, '');
        if (pad && pad !== '.' && !pad.startsWith('..')) shellUitvoer.push({ pad, regel: stap.__regel || 0, hoe: 'omgeving' });
      }
    }
  }
  return uit;
}

/* ==========================================================================
   3) IS DEZE POORT HIER TE DRAAIEN, EN ZO NEE: WAAROM NIET?

   Vier van de vijf redenen zijn structureel -- de keten geeft iets mee dat op
   deze machine niet bestaat. De vijfde is een DEFECT: een poort die naar een
   bestand wijst dat hier niet staat, draait in de keten ook niet. Daarom komt
   die er als aparte soort uit; `scripts/ci-keten.js` zakt erop.
   ========================================================================== */
const SHELLVARIABELE = /\$(?!\{\{)\{?[A-Za-z_][A-Za-z0-9_]*/;

function oordeel(gat) {
  if (gat.soort !== 'toets') return { lokaal: false, soortReden: 'geen-poort', reden: 'geen poort' };
  const plaats = gat.werkplaats || {};
  /* Een werkmap die hier niet bestaat of buiten de werkruimte valt, gaat voor het
     doel: anders heette `tooling/scripts/x.js` een defect (doel-weg), terwijl
     de keten die map zelf aanmaakt. Een tweede checkout niet: daar keurt de
     volgende regel nog of het doel bestaat. */
  if (plaats.soort === 'werkmap') return { lokaal: false, soortReden: 'werkmap', reden: plaats.reden };
  if (gat.doel && /^[^\s]+\.js$/.test(gat.doel) && !fs.existsSync(path.join(WORTEL, gat.doel)))
    return { lokaal: false, soortReden: 'doel-weg', reden: 'het doel ' + gat.doel + ' staat niet in deze werkboom' };
  if (plaats.platform) return { lokaal: false, soortReden: 'platform', reden: plaats.platform };
  if (plaats.container) return { lokaal: false, soortReden: 'container', reden: plaats.container };
  if (plaats.soort) return { lokaal: false, soortReden: plaats.soort, reden: plaats.reden };
  if (gat.artefact)
    return { lokaal: false, soortReden: 'artefact', reden: 'deze stap volgt op het ophalen van een artefact uit een andere job' };
  if (gat.actieUitvoer)
    return { lokaal: false, soortReden: 'actie-uitvoer',
      reden: 'de opdracht gebruikt ' + gat.actieUitvoer + ', uitvoer van een voorafgaande GitHub-action die hier niet is uitgevoerd' };
  if (gat.geheim)
    return { lokaal: false, soortReden: 'geheim', reden: 'de stap krijgt een geheim uit de keten mee' };
  if (gat.ketenwaarde)
    return { lokaal: false, soortReden: 'ketenwaarde', reden: gat.matrixReden
      ? 'de keten draait deze stap per matrixbeen, en die benen zijn hier niet af te leiden: ' + gat.matrixReden
      : 'de keten geeft hier een waarde mee die hier niet bestaat (context of invoer); dezelfde opdracht zonder die waarde is een ANDERE handeling' };
  if (SHELLVARIABELE.test(gat.opdracht))
    return { lokaal: false, soortReden: 'variabele', reden: 'de opdracht leunt op een variabele uit een eerdere stap' };
  if ((gat.runnerwaarde || []).length)
    return { lokaal: false, soortReden: 'runnerwaarde', reden: 'het script leest zelf ' + gat.runnerwaarde.join(', ') +
      ', een waarde die de runner in elke stap zet en die hier niet bestaat; zonder die waarde is het een ANDERE handeling' };
  if ((gat.runnernaam || []).length)
    return { lokaal: false, soortReden: 'runnerwaarde', reden: 'de werkstroom zet zelf ' + gat.runnernaam.join(', ') +
      ', een naam van de runner die hier nooit meegaat; zonder die naam is het een ANDERE handeling' };
  /* DE VOORZIENING IS DE POORT (herstelronde 6). `git diff --exit-code` vraagt
     schone-werkboom, en die peiling is dezelfde git diff over dezelfde paden,
     vlak voor de rij nog een keer (scripts/ci-lokaal.js, voerUit). Hier kan de
     rij dus niet zakken, alleen niet draaien; in de keten keurt hij wat de bouw
     van zijn job in de checkout verandert. Een herspeelde job
     (scripts/lib/jobreplay.js) draait hem wel in die vorm: verse checkout,
     bouw, en dan de diff.
     De rij van ci.yml (job norm) is het mechanisme `git diff` van de sport
     snel, en dat telt in scripts/bewijsladder.js alleen lokaal door die
     herspeelde job, en die draait alleen onder --alle (eigenaarsbesluit D4).
     Dat is de volledige lokale ronde, de maat van lokaal (eigenaarsbesluit
     van 21 december 2026); de keten-laag van de Slotsuite draait zonder --alle
     en speelt hem niet.
     Commit 4c5e6785 zei dat de rij bij geen mechanisme hoort; dat klopte niet
     (herstelronde 7). */
  if ((gat.voorzieningen || []).includes('schone-werkboom'))
    return { lokaal: false, soortReden: 'tautologie', reden: 'de voorziening schone-werkboom is dezelfde ' +
      '`git diff` als de rij zelf: hier kan hij niet zakken, alleen niet draaien. Lokaal is het een tautologie, en dus een ANDERE handeling' };
  if ((gat.runnerBeslist || []).length) {
    const b = gat.runnerBeslist;
    return { lokaal: false, soortReden: 'runnersluiting', reden: 'wat de opdracht laadt, leest ' + require('./runnersluiting').tekst(b) +
      ', een waarde die de runner in elke stap zet; ' + [...new Set(b.map(x => x.waarom))].join('; ') + ', en de job zet ' +
      [...new Set(b.map(x => x.pakket))].join(', ') + ' niet neer. Hier is het een ANDERE handeling' };
  }
  /* EEN BESTAND VAN EEN EERDERE SHELLSTAP (herstelronde 7, poortenVanDoc):
     `npm run samenhang` in ronde.yml leest DEKKING-LCOV.info, dat de job vlak
     ervoor samenstelt. Hier draait die stap niet, en leest de rij de checkout
     of een oude versie (DEKKING-LCOV.info staat in .gitignore). Als laatste,
     zodat een rij met een eerdere reden die reden houdt. */
  if (gat.producent)
    return { lokaal: false, soortReden: 'producent', reden: 'de opdracht leest ' + gat.producent.pad + ', dat een eerdere stap van zijn job ' +
      '(regel ' + gat.producent.regel + ') ' + (gat.producent.hoe === 'argument' ? 'als argument meekrijgt en in de keten kan maken'
        : gat.producent.hoe === 'omgeving' ? 'in zijn omgeving meekrijgt en in de keten maakt' : 'in de keten maakt') + ', en die stap draait hier niet: hier leest hij de checkout of een oude versie' };
  /* DE STAP DRAAIT ALLEEN NA DE UITSLAG VAN EEN EERDERE STAP (herstelronde 8).
     De triage in live-monitor.yml draait in de keten alleen bij `failure() &&
     steps.meet.outcome == 'failure'`: hij duidt een rode sonde. Hier draait hij
     los, zonder die uitslag. Een voorwaarde die de keten zelf kiest
     (`github.event_name`), of die ook na een rode stap draait (`always()`,
     `!cancelled()`), blijft lokaal: die draait de lokale ronde juist ook.
     `cancelled()` zonder `!` (alleen na een afgebroken run) en `steps.X.outputs`
     (alleen op de uitvoer van een eerdere stap) zijn ook een uitslag van iets
     wat hier niet gebeurt (tegenkeuring D3 ronde 1). */
  const naUitslag = [gat.voorwaarde, gat.jobVoorwaarde].find((v, i) => typeof v === 'string' &&
    (/(?<!!\s*)\b(?:failure|cancelled)\s*\(\s*\)/.test(v) || (i === 0 && /\bsteps\.[A-Za-z_][\w-]*\.(?:outcome|conclusion|outputs)\b/.test(v))));
  if (naUitslag)
    return { lokaal: false, soortReden: 'stapvoorwaarde', reden: 'de keten draait deze ' + (naUitslag === gat.voorwaarde ? 'stap' : 'job') +
      ' alleen na de uitslag van een eerdere ' + (naUitslag === gat.voorwaarde ? 'stap' : 'job') + ' (`if: ' + naUitslag.trim() +
      '`); die draait hier niet, en zonder die uitslag is het een ANDERE handeling' };
  return { lokaal: true, soortReden: null, reden: null };
}

/* ==========================================================================
   4) DE BENEN VAN EEN MATRIXSTAP

   Een stap in een matrixjob draait in de keten een keer per been, elk op een
   eigen machine en met zijn eigen waarde ingevuld. Hier draait hij net zo: een
   gat per been, met `${{ matrix.x }}` ingevuld zoals GitHub dat doet (als tekst,
   voor de shell hem leest), in de opdracht en in de omgeving. `been` zegt welke
   waarden.

   SAMENVOEGEN MAG IN EEN GEVAL: de enige expressie van de stap is het woord
   `--deel=${{ matrix.x }}/N`, x is precies 1..N, en het doel leest --deel met
   scripts/lib/delen.js. Dan draait hier `--deel=1/1`, de vereniging van alle
   delen in de deelvorm van elk been. NIET het doel zonder --deel: dat is een
   andere handeling (scripts/test-runner.js doet dan de volle ronde, en
   scripts/a11y.js velt dan zelf het oordeel). `samengevoegd` zegt het.

   Wat hier niet af te leiden is (geen matrix, een sleutel die er niet in staat,
   een expressie die meer doet dan een waarde lezen, de matrix die ook een
   voorwaarde of de job bepaalt), wordt geen been en geen samenvoeging: het gat
   blijft zoals de keten het schrijft, met `matrixReden`, en het oordeel zegt
   ketenwaarde. Een stap die om een andere reden niet kan draaien, blijft een
   gat; benen erbij maken zegt dan niets.

   En een andere expressie naast de matrix (`inputs.*`, `github.*`) is geen been
   maar een keuze, die je niet wegstreept: `.github/workflows/takken.yml` draait
   `node scripts/takken.js --verwijder --max='${{ inputs.maximum }}'`, en zonder
   die waarde is het een andere handeling. Wie een opdracht kaalplukt tot hij
   lokaal past, verzint een poort.

   `{ perBeen: true }` slaat het samenvoegen over. De Slotsuite vraagt dat voor
   de schermtoetsen: in ci.yml voegt het oordeel daarna de journalen van de
   benen samen, en een been dat leeg blijft, laat het zakken. Met --deel=1/1 is
   er maar een journaal, en dan is dat oordeel een andere handeling.
   ========================================================================== */
const MATRIXATOOM = /^\$\{\{\s*matrix\.([A-Za-z_][\w-]*)\s*\}\}$/;
function benen(gat, opties) {
  const perBeen = !!(opties && opties.perBeen === true);
  const herleid = new Set((gat.herleiding || []).map(h => h.naam));
  const eigen = Object.entries(gat.env || {}).filter(([k, v]) => !herleid.has(k) && typeof v === 'string');
  const expressies = [gat.opdracht, ...eigen.map(([, v]) => v)].flatMap(t => String(t).match(/\$\{\{[\s\S]*?\}\}/g) || []);
  const opMatrix = expressies.filter(e => /(?<![\w.])matrix\b/i.test(e.replace(/'(?:[^']|'')*'/g, "''")));
  if (!opMatrix.length || oordeel(gat).soortReden !== 'ketenwaarde') return [gat];
  const weiger = reden => [Object.assign({}, gat, { matrixReden: reden })];
  if (!gat.matrix) return weiger('de job heeft geen matrix');
  if (gat.matrix.fout) return weiger(gat.matrix.fout);
  if ((gat.matrixElders || []).length)
    return weiger('de matrix bepaalt ook ' + gat.matrixElders.join(', ') + ', en die expressie valt hier niet uit te rekenen');
  const namen = [];
  for (const e of opMatrix) {
    const m = MATRIXATOOM.exec(e);
    if (!m) return weiger(e + ' doet meer dan een waarde van de matrix lezen');
    if (!gat.matrix.waarden[m[1]]) return weiger('matrix.' + m[1] + ' staat niet in de matrix van de job');
    if (!namen.includes(m[1])) namen.push(m[1]);
  }
  // Een andere ketenwaarde ernaast blijft een ketenwaarde; het oordeel noemt hem.
  if (expressies.length > opMatrix.length) return [gat];

  const vul = (tekst, been) => String(tekst).replace(/\$\{\{\s*matrix\.([A-Za-z_][\w-]*)\s*\}\}/g, (x, n) => been[n]);
  const maak = (vervang, extra) => {
    const env = Object.fromEntries(Object.entries(gat.env || {}).map(([k, v]) =>
      [k, herleid.has(k) || typeof v !== 'string' ? v : vervang(v)]));
    const opdracht = vervang(gat.opdracht);
    const nieuw = Object.assign({}, gat, extra, { opdracht, opgelost: vervang(gat.opgelost || gat.opdracht), env });
    nieuw.ketenwaarde = KETENWAARDE.test(opdracht) ||
      Object.entries(env).some(([k, v]) => !herleid.has(k) && typeof v === 'string' && /\$\{\{/.test(v));
    nieuw.geheim = [opdracht, ...Object.values(env)].some(v => typeof v === 'string' && geheimIn(v));
    nieuw.voorzieningen = voorzieningen(nieuw, gat.jobBrowser);
    return metSluiting(nieuw);
  };

  if (!perBeen && namen.length === 1 && expressies.length === 1) {
    const x = namen[0];
    const woord = new RegExp('(^|\\s)--deel=\\$\\{\\{\\s*matrix\\.' + x + '\\s*\\}\\}/([1-9]\\d*)(?=\\s|$)');
    const m = woord.exec(gat.opdracht);
    const waarden = gat.matrix.waarden[x];
    const n = m ? Number(m[2]) : 0;
    if (m && waarden.length === n && new Set(waarden).size === n &&
        waarden.every(w => /^[1-9]\d*$/.test(w) && Number(w) <= n) && verdeeltMetDelen(gat.doel))
      return [maak(t => String(t).replace(woord, '$1--deel=1/1'), { samengevoegd: { naam: x, totaal: n } })];
  }

  let reeks = [{}];
  for (const naam of namen) reeks = reeks.flatMap(b => gat.matrix.waarden[naam].map(w => Object.assign({}, b, { [naam]: w })));
  return reeks.map(been => maak(t => vul(t, been), { been }));
}

/* De omgevingsvariabelen die de STAP zelf zet en die hier ook betekenis
   hebben. Een waarde uit de keten (`${{ ... }}`) hoort daar niet bij: die
   bestaat op deze machine niet, en hem letterlijk doorgeven zou een poort op
   een verzonnen waarde laten draaien. De enige uitzondering is wat de
   herleidingstabel herleidt, en dan met de waarde die de keten zelf geeft:
   leeg, en aanwezig, want leeg is iets anders dan afwezig. */
function stapOmgeving(gat) {
  const uit = {};
  const herleid = new Map((gat.herleiding || []).map(h => [h.naam, h.waarde]));
  for (const [k, v] of Object.entries(gat.env || {}))
    if (herleid.has(k)) uit[k] = herleid.get(k);
    else if (typeof v === 'string' && !/\$\{\{/.test(v)) uit[k] = v;
  return uit;
}

/* ==========================================================================
   5) DE DIENSTEN VAN EEN JOB (`services:`), ZOALS DE RUNNER ZE START

   Voor de eerste stap start de runner elke dienst van de job als container,
   met het image, de omgeving, de poorten en de gezondheidscontrole die hier
   staan, en hij wacht tot elke dienst gezond is. De Slotsuite doet hetzelfde
   voor de PostgreSQL-toetsen (scripts/slotsuite.js) en leest die waarden hier,
   en nergens anders: een ander image in ci.yml (de overgang naar PostgreSQL
   19) staat dan vanzelf ook in de lokale ronde.

   Alleen wat hier letterlijk staat en wat docker net zo leest: een image en
   omgevingswaarden zonder expressie of variabele, poorten als `host:container`
   met twee getallen, en opties die alleen de gezondheidscontrole zetten, elk
   een keer en met een duur die docker zonder raden leest. Al het andere
   (credentials, volumes, een andere optie, een kaal image zonder afbeelding)
   is `fout`, want dan draait hier een andere container dan op de runner, of
   een die afhangt van iets wat hier niet bestaat. Wat de YAML niet zet, neemt
   docker zelf (30s, 30s, 3 en 0s); die staan hier, zodat de Slotsuite weet
   wanneer docker een dienst ongezond had moeten noemen. Een dienst zonder
   gezondheidscontrole is ook een fout: dan weet de Slotsuite niet wanneer hij
   er is, en een toets die op een halve database valt, zegt niets. */
const GEZONDHEID = { '--health-cmd': 'cmd', '--health-interval': 'interval', '--health-timeout': 'timeout',
  '--health-retries': 'retries', '--health-start-period': 'start' };
const DOCKER_STANDAARD = { interval: 30000, timeout: 30000, retries: 3, start: 0 };
const DUUR = { ms: 1, s: 1000, m: 60000, h: 3600000 };
function optieWoorden(tekst) {
  const s = String(tekst);
  if (/[\\$`]/.test(s)) return null;
  const uit = [];
  let woord = null, aanhaling = null;
  for (const c of s) {
    if (aanhaling) { if (c === aanhaling) aanhaling = null; else woord += c; continue; }
    if (c === '"' || c === "'") { aanhaling = c; woord = woord || ''; continue; }
    if (/\s/.test(c)) { if (woord !== null) uit.push(woord); woord = null; continue; }
    woord = (woord || '') + c;
  }
  if (aanhaling) return null;
  if (woord !== null) uit.push(woord);
  return uit;
}
function dienstenVan(job) {
  const s = job && job.services;
  if (s === undefined || s === null) return { diensten: [] };
  const fout = t => ({ diensten: [], fout: t });
  if (typeof s !== 'object' || Array.isArray(s)) return fout('services is geen afbeelding van diensten');
  const uit = [];
  const hosts = new Set();
  for (const [naam, d] of Object.entries(s)) {
    const wie = 'de dienst ' + naam;
    if (!/^[A-Za-z][\w-]*$/.test(naam)) return fout(wie + ' heeft geen naam die docker als container kan dragen');
    if (!d || typeof d !== 'object' || Array.isArray(d)) return fout(wie + ' is geen afbeelding met een image');
    const anders = Object.keys(d).filter(k => !['image', 'env', 'ports', 'options'].includes(k));
    if (anders.length) return fout(wie + ' zet ook ' + anders.join(', ') + ', en die neemt de Slotsuite niet over');
    if (typeof d.image !== 'string' || !/^[A-Za-z0-9][\w./:@-]*$/.test(d.image)) return fout(wie + ' heeft geen letterlijk image: ' + JSON.stringify(d.image));
    const env = d.env === undefined || d.env === null ? {} : d.env;
    if (typeof env !== 'object' || Array.isArray(env) ||
        Object.entries(env).some(([k, v]) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) || typeof v !== 'string' || /[$`\\]/.test(v)))
      return fout(wie + ' heeft een omgeving met een expressie, een variabele of iets anders dan tekst');
    const poorten = [];
    for (const p of Array.isArray(d.ports) ? d.ports : []) {
      const m = /^(\d{1,5}):(\d{1,5})$/.exec(typeof p === 'string' ? p : '');
      const [host, container] = m ? [Number(m[1]), Number(m[2])] : [0, 0];
      if (!m || host < 1 || host > 65535 || container < 1 || container > 65535 || hosts.has(host))
        return fout(wie + ' heeft een poort die geen eigen host:container met twee getallen is: ' + JSON.stringify(p));
      hosts.add(host);
      poorten.push({ host, container });
    }
    if (d.ports !== undefined && !Array.isArray(d.ports)) return fout(wie + ' heeft poorten die geen lijst zijn');
    const woorden = optieWoorden(d.options === undefined ? '' : d.options);
    if (woorden === null) return fout(wie + ' heeft opties met een variabele, een escape of een open aanhaling');
    const gezondheid = Object.assign({}, DOCKER_STANDAARD, { cmd: null });
    const gezien = new Set();
    for (let i = 0; i < woorden.length; i += 2) {
      const vlag = woorden[i], waarde = woorden[i + 1];
      if (!GEZONDHEID[vlag]) return fout(wie + ' zet de optie ' + vlag + ', en alleen de gezondheidscontrole neemt de Slotsuite over');
      if (gezien.has(vlag)) return fout(wie + ' zet ' + vlag + ' twee keer');
      gezien.add(vlag);
      if (waarde === undefined || waarde.startsWith('--')) return fout(wie + ' zet ' + vlag + ' zonder waarde');
      const sleutel = GEZONDHEID[vlag];
      const duur = /^(\d+)(ms|s|m|h)$/.exec(waarde);
      if (sleutel === 'cmd') gezondheid.cmd = waarde;
      else if (sleutel === 'retries' && /^\d+$/.test(waarde)) gezondheid.retries = Number(waarde);
      else if (sleutel !== 'retries' && duur) gezondheid[sleutel] = Number(duur[1]) * DUUR[duur[2]];
      else return fout(wie + ' zet ' + vlag + ' op ' + JSON.stringify(waarde) + ', en dat leest docker niet zonder raden');
    }
    if (!gezondheid.cmd) return fout(wie + ' heeft geen --health-cmd: dan weet de Slotsuite niet wanneer hij er is');
    uit.push({ naam, image: d.image, env: Object.assign({}, env), poorten, opties: woorden,
      gezondheid: { cmd: gezondheid.cmd, interval: gezondheid.interval, timeout: gezondheid.timeout, retries: gezondheid.retries, start: gezondheid.start } });
  }
  return { diensten: uit };
}

/* DE WERKRUIMTE VAN DE RUNNER IS HIER DE WORTEL. `${{ github.workspace }}` is
   op de runner de checkout waarin de stap draait, en hier is dat de werkboom
   zelf: `--require "${{ github.workspace }}/test/toetsnaam.js"` is daar en hier
   hetzelfde bestand (scripts/test-runner.js zet het net zo). Ingevuld alleen in
   de omgeving, alleen in een waarde waarin elke expressie de werkruimte is, en
   met een absolute wortel zonder aanhalingsteken, backslash of $, die de waarde
   anders zou laten lezen. Al het andere blijft zoals het was, en dan is het
   oordeel nog steeds ketenwaarde.

   Het is geen regel van de herleidingstabel, en dat is met opzet. De lokale
   keten leest hem niet: daar zou ook `RTG_TOETSDUUR: ${{ github.workspace
   }}/.toetsduur` de wortel krijgen, en dat bestand groeit hier over elke ronde
   heen (O_APPEND), waar de runner met een lege checkout begint. Alleen de
   Slotsuite gebruikt dit, voor een stap waarvan zij zelf kiest waar de
   duurmeting staat. */
const WERKRUIMTE = /^\$\{\{\s*github\.workspace\s*\}\}$/;
function metWerkruimte(gat, wortel) {
  if (typeof wortel !== 'string' || !path.isAbsolute(wortel) || /["'\\$`\n]/.test(wortel)) return gat;
  const herleid = new Set((gat.herleiding || []).map(h => h.naam));
  const env = {};
  for (const [k, v] of Object.entries(gat.env || {})) {
    const expressies = typeof v === 'string' && !herleid.has(k) ? v.match(/\$\{\{[\s\S]*?\}\}/g) || [] : [];
    env[k] = expressies.length && expressies.every(e => WERKRUIMTE.test(e)) ? v.replace(/\$\{\{[\s\S]*?\}\}/g, () => wortel) : v;
  }
  /* De vlaggen opnieuw, ook als er niets in te vullen viel: wie een gat met een
     waarde minder meegeeft, krijgt het oordeel over dat gat. */
  const nieuw = Object.assign({}, gat, { env });
  nieuw.ketenwaarde = KETENWAARDE.test(nieuw.opdracht) ||
    Object.entries(env).some(([k, v]) => !herleid.has(k) && typeof v === 'string' && /\$\{\{/.test(v));
  nieuw.geheim = [nieuw.opdracht, ...Object.values(env)].some(v => typeof v === 'string' && geheimIn(v));
  nieuw.voorzieningen = nieuw.soort === 'toets' ? voorzieningen(nieuw, gat.jobBrowser) : [];
  return nieuw;
}

module.exports = { nodeVoor, ontleed, zonderCommentaar, opdrachtenUit, splitsShell, aanhalingNa, soortVan, doelVan, pakketScripts,
  werkstromen, poorten, poortenVan, oordeel, benen, matrixVan, stapOmgeving, omgevingsNamen, dienstenVan, metWerkruimte, geheimIn, RUNNER_STANDAARD, RUNNERNAAM,
  hakenVan, bladerenVan, rustVan, pakketScriptsVan, checkoutDiepte,
  HERLEIDING, INRICHTING, GEEN_POORT, MAP, WORTEL };
