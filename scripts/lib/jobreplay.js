'use strict';
/* ============================================================================
   DE JOB HERSPEELD -- een hele job van de keten, stap voor stap, in een
   wegwerpwerkboom op HEAD (eigenaarsbesluit D4, 20 december 2026).

   WAAROM EEN HELE JOB. Een deel van de mechanismen bestaat in de keten alleen
   als reeks. scripts/staging-ci-bewijs.js leest het bestand dat de stap ervoor
   schreef (.release/staging-runner.json, vlak voor de stagingrepetitie), en
   scripts/appbewijs-ci-bewijs.js leest de uitkomst van zeven stappen ervoor
   (`${{ toJSON(steps) }}`). Zo'n stap los draaien, op een .release van gisteren
   of zonder die uitkomsten, is een geldige uitslag van een ander experiment
   (BEWIJSMACHINE.md par. 6a). scripts/ci-lokaal.js draait daarom, alleen met
   --alle, zo'n job hier in zijn geheel: elk run-blok onder de shell van de job,
   in zijn werkmap, met zijn voorwaarde en continue-on-error, op een verse
   checkout van HEAD. Niet-vastgelegd werk doet dus niet mee, en een oude
   .release uit deze werkboom ook niet.

   DE CHECKOUT ZOALS DE KETEN HEM MAAKT. Met fetch-depth 0 haalt de keten de
   hele geschiedenis op; dan is het een werkboom van deze repo (`git worktree
   add --detach`). Zonder fetch-depth, of met een getal, haalt actions/checkout
   precies zoveel commits op, zonder tags; dan is het hier ook zo: een lege repo
   die HEAD ophaalt tot die diepte (`git fetch --no-tags --depth=N`). Een
   werkboom met de hele geschiedenis zou daar meer geven dan de keten: een
   script dat `git log` leest, slaagt dan hier en zakt daar.

   WAT HERSPEELBAAR IS (herspeelbaar() hieronder, fail-closed). Een job op
   ubuntu, zonder matrix, services of container; elke `uses:` een
   vastgepinde actions/checkout, setup-node, upload-artifact of cache (geen
   download-artifact: dat is een andere job); een checkout van deze repo in de
   wortel, van de commit van de run of de kandidaat (allebei HEAD), met een
   diepte die een getal is en zonder bewaarde credentials; elke voorwaarde een
   van de statusfuncties; geen stap die de
   machine inricht (apt-get, sudo), behalve de Chromium-installatie, die de
   voorziening `browser` vervangt zoals overal in de lokale keten; geen naam van
   de runner in de YAML; en geen script in de job dat zelf een waarde van de
   runner leest. En elk atoom in env, run en de `with` die de replay uitvoert,
   staat in HERLEIDING, of is een expressie die de evaluator hieronder
   uitrekent uit niets anders dan HERLEIDING, een naam uit de env van de
   werkstroom of de job, en (alleen met een besluit, STANDAARD_MAG) de
   standaardwaarde van een invoer (standaardInvoer).
   Een atoom in NOOIT, of in geen van alle, laat de job staan zoals hij was:
   elke rij houdt zijn eigen stand en reden.

   NEEDS EN DE VOORWAARDE VAN DE JOB ZEGGEN WANNEER, NIET WAT. Ze bepalen of de
   keten de job draait: na welke jobs, en bij welke uitslag of uitvoer van de
   voorpoort (ci.yml#adversarial: `if: needs.preflight.outputs.mode == 'full'
   || ...`). De replay speelt het geval dat hij draait, zoals --alle elke rij
   draait ongeacht zijn gebeurtenis. Wat een job van een andere job GEBRUIKT,
   loopt via needs.* in env, run of with (NOOIT) of via download-artifact (geen
   actie van de replay), en dat laat hem staan.

   WAT HIER ANDERS IS, EN DAT STAAT BIJ ELK MECHANISME. De kandidaat is hier
   HEAD, en de workflowrevisie ook: in de keten kan de job kandidaat X meten
   met de werkstroom van Y, hier is X altijd Y. En een binding als `test "$(git
   rev-parse HEAD)" = "$CANDIDATE_SHA"` is hier een tautologie: beide kanten
   komen uit dezelfde werkboom. scripts/bewijsladder.js zet dat per mechanisme
   in lokaalNiet (soort `kandidaat`), bij elke rij die zo'n waarde gebruikt of
   na een checkout van zo'n waarde draait.

   EEN INVOER MET ZIJN STANDAARDWAARDE (stap 16) SPEELT DE REPLAY NIET, tot de
   eigenaar dat besluit. D4 staat twee waarden toe, inputs.candidate en
   github.sha, en verder niets; de start met de hand waarin niemand iets
   invult (ronde.yml: profile=false) is een verbreding van D4, en in de keten
   kan wie start een andere waarde kiezen (profile=true, een diagnose die
   nooit een schuld sluit). Een job die zo'n invoer leest, blijft dus staan,
   soort `ketenwaarde` (STANDAARD_MAG hieronder). standaardInvoer() rekent de
   waarde wel uit, zodat het besluit een regel is: staat het er, dan komt de
   invoer met zijn waarde per mechanisme in lokaalNiet (soort `standaard`).

   WAT EEN STAP ACHTERLAAT. In de keten loopt een achtergrondproces van een
   stap door tot het eind van de job, en dan ruimt de runner het op; een stap
   die zijn tijdslimiet haalt, gaat met alles wat hij startte. Elke stap draait
   hier daarom in een eigen procesgroep (scripts/lib/procesgroep.js): bij de
   limiet gaat de hele groep, aan het eind van de job alle groepen van de job.
   Werd een replay onderbroken (dan loopt zijn finally niet), dan ruimt de
   volgende replay zijn werkboom en zijn groepen op (ruimOudeReplaysOp). Wat
   anders blijft: de runner vindt ook een proces dat zijn groep verliet
   (setsid) via een merk in de omgeving; hier gaat alleen de groep mee. Geen
   herspeelde job start zo'n proces.

   NOOIT. Geen geheim, geen token, geen variabele van de repository, geen
   uitvoer of uitslag van een andere job, geen run-identiteit, en nooit CI,
   GITHUB_* of RUNNER_*: een script dat die ziet, kiest de tak voor de keten.
   ========================================================================== */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const W = require('./werkstroom');

const WORTEL = path.join(__dirname, '..', '..');

/* DE HERLEIDING -- gesloten. Alleen deze expressies krijgen hier een waarde, en
   elk met de waarde die de replay zelf heeft: HEAD, de werkboom, of de uitkomst
   van een stap die hier liep. Hoofdletters precies zoals hier: een andere
   schrijfwijze valt naar NOOIT of naar onbekend, en dan speelt de job niet. */
const HERLEIDING = Object.freeze([
  { atoom: 'github.sha', patroon: /^github\.sha$/, soort: 'kandidaat',
    waarde: 'HEAD van de wegwerpwerkboom: de commit die hier herspeeld wordt' },
  { atoom: 'inputs.candidate', patroon: /^inputs\.candidate$/, soort: 'kandidaat',
    waarde: 'HEAD van de wegwerpwerkboom: de kandidaat is hier de workflowrevisie' },
  { atoom: 'github.workspace', patroon: /^github\.workspace$/, soort: 'werkruimte', waarde: 'de wegwerpwerkboom' },
  { atoom: 'toJSON(steps)', patroon: /^toJSON\(\s*steps\s*\)$/, soort: 'stappen',
    waarde: 'de stappen met een id die in deze replay al aan de beurt waren, met hun echte uitkomst' },
  { atoom: 'steps.<id>.outcome', patroon: /^steps\.[A-Za-z_][\w-]*\.outcome$/, soort: 'stappen',
    waarde: 'de uitkomst van die stap in deze replay' }
].map(Object.freeze));

/* NOOIT -- wat de replay nooit invult, met de reden. De volgorde telt: de eerste
   regel die past, zegt waarom. De laatste regels vangen een hele context; een
   atoom dat ook daar niet in past, is onbekend, en dat laat test/jobreplay.test.js
   zakken met bestand en regel: een nieuw soort waarde hoort een mens te
   bereiken en niet stil in een tabel te vallen. */
const geheim = e => W.geheimIn('${{ ' + e + ' }}');
const NOOIT = Object.freeze([
  { atoom: 'secrets.* en github.token', past: geheim, soortReden: 'geheim',
    waarom: 'een geheim of het token van de run' },
  { atoom: 'vars.*', past: e => /(?<![\w.])vars\b/i.test(e), soortReden: 'ketenwaarde',
    waarom: 'een variabele die de eigenaar in GitHub zet' },
  { atoom: 'needs.*', past: e => /(?<![\w.])needs\b/i.test(e), soortReden: 'artefact',
    waarom: 'de uitvoer of uitslag van een andere job' },
  { atoom: 'runner.*', past: e => /^runner\.[A-Za-z_][\w-]*$/i.test(e), soortReden: 'runnerwaarde',
    waarom: 'een waarde van de runner (besturingssysteem, map, architectuur)' },
  { atoom: 'run_id, run_attempt, run_number', past: e => /(?<![\w])github\s*\.\s*run_(?:id|attempt|number)\b/i.test(e),
    soortReden: 'ketenwaarde', waarom: 'de identiteit van een run op GitHub' },
  { atoom: 'samengesteld', past: e => /\|\||&&|==|!=|[!<>()]|\[/.test(e), soortReden: 'ketenwaarde',
    waarom: 'een samengestelde expressie die de evaluator niet uitrekent (alleen ||, && en format(), elk pad met een waarde)' },
  { atoom: 'inputs.ci_run', past: e => /^inputs\.ci_run$/i.test(e), soortReden: 'ketenwaarde',
    waarom: 'een andere run van de keten' },
  { atoom: 'inputs.previous_*', past: e => /^inputs\.previous_[\w-]+$/i.test(e), soortReden: 'ketenwaarde',
    waarom: 'een eerdere release die hier niet bestaat' },
  { atoom: 'inputs.*', past: e => /^inputs\.[A-Za-z_][\w-]*$/i.test(e), soortReden: 'ketenwaarde',
    waarom: 'een keuze van wie de werkstroom start, zonder standaardwaarde die de replay mag spelen' },
  { atoom: 'matrix.*', past: e => /^matrix\.[A-Za-z_][\w-]*$/i.test(e), soortReden: 'ketenwaarde',
    waarom: 'een matrixbeen; de replay speelt geen matrix' },
  { atoom: 'steps.<id>.outputs', past: e => /^steps\.[A-Za-z_][\w-]*\.(?:outputs|conclusion)\b/i.test(e), soortReden: 'ketenwaarde',
    waarom: 'uitvoer via $GITHUB_OUTPUT of een conclusie, die de replay niet zet' },
  { atoom: 'env.*', past: e => /^env\.[A-Za-z_][\w-]*$/i.test(e), soortReden: 'ketenwaarde',
    waarom: 'een naam die de werkstroom of de job niet zet, die de stap zelf zet, of op het niveau van de job' },
  { atoom: 'github.event*', past: e => /^github\.event(?:_name|\.[\w.-]+)$/i.test(e), soortReden: 'ketenwaarde',
    waarom: 'de gebeurtenis van de run' },
  { atoom: 'github.*', past: e => /^github\.[A-Za-z_][\w-]*$/i.test(e), soortReden: 'ketenwaarde',
    waarom: 'een waarde van de run of de repository op GitHub' }
].map(Object.freeze));
/* Een naam van de runner in de tekst van een run-blok (`$GITHUB_STEP_SUMMARY`,
   `process.env.GITHUB_SHA` in een `node -e`): de replay zet hem nooit, dus het
   blok leest hier leeg waar de runner een waarde gaf. */
const RUNNERTEKST = /(?<![A-Za-z0-9_])(?:GITHUB_[A-Z0-9_]+|RUNNER_[A-Z0-9_]+)(?![A-Za-z0-9_])|\$\{?CI(?![A-Za-z0-9_])|\benv\s*\.\s*CI\b/g;
const NOOIT_RUNNER = Object.freeze({ atoom: 'CI, GITHUB_* en RUNNER_*', soortReden: 'runnerwaarde',
  waarom: 'een naam van de runner; de replay zet die nooit' });

function atomenIn(tekst, isRun) {
  const s = String(tekst === undefined || tekst === null ? '' : tekst);
  const uit = [...s.matchAll(/\$\{\{([\s\S]*?)\}\}/g)].map(m => ({ tekst: m[0], expressie: m[1].trim() }));
  if (isRun) for (const m of s.replace(/\$\{\{[\s\S]*?\}\}/g, ' ').matchAll(RUNNERTEKST)) uit.push({ tekst: m[0], runner: true });
  return uit;
}
/* In welke tabel valt een atoom? null is onbekend. Zonder `ctx` is het de
   tabel zoals hij hierboven staat (test/jobreplay.test.js leest hem zo over
   alle werkstromen). Met `ctx` ({ invoer, env }, uit herspeelbaar()) kan een
   expressie ook `expressie` zijn: de evaluator hieronder rekent haar uit, en
   elk pad erin heeft een waarde (HERLEIDING, een invoer in ctx.invoer, of
   env.X met X in ctx.env). Het eerste pad zonder waarde geeft zijn eigen
   reden uit NOOIT, of maakt de expressie onbekend; een geheim ergens in de
   expressie gaat voor alles. */
const EXPRESSIE = Object.freeze({ atoom: '||, && en format()', soort: 'expressie', waarde: 'uitgerekend door de evaluator, met de waarden van zijn paden' });
const STANDAARD = Object.freeze({ atoom: 'inputs.<naam> met een standaardwaarde', soort: 'standaard',
  waarde: 'de standaardwaarde uit workflow_dispatch: de start met de hand waarin niemand iets invult' });
const OMGEVING = Object.freeze({ atoom: 'env.<naam> van de werkstroom of de job', soort: 'omgeving', waarde: 'de waarde die de YAML daar zet, zelf ook herleid' });
const heeft = (o, k) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
function padIndeling(p, ctx) {
  const h = HERLEIDING.find(r => r.patroon.test(p));
  if (h) return { tabel: 'herleiding', regel: h };
  const n = NOOIT.find(r => r.past(p));
  if (n && n.atoom === 'inputs.*' && /^inputs\./.test(p) && heeft(ctx.invoer, p.slice(7))) return { tabel: 'standaard', regel: STANDAARD };
  if (n && n.atoom === 'env.*' && /^env\./.test(p) && heeft(ctx.env, p.slice(4))) return { tabel: 'omgeving', regel: OMGEVING };
  return n ? { tabel: 'nooit', regel: n } : null;
}
function indeling(atoom, ctx) {
  if (atoom.runner) return { tabel: 'nooit', regel: NOOIT_RUNNER };
  const h = HERLEIDING.find(r => r.patroon.test(atoom.expressie));
  if (h) return { tabel: 'herleiding', regel: h };
  const boom = ctx && !geheim(atoom.expressie) ? ontleed(atoom.expressie) : null;
  if (boom) {
    const delen = paden(boom).map(p => Object.assign({ pad: p }, padIndeling(p, ctx)));
    const mis = delen.find(d => !['herleiding', 'standaard', 'omgeving'].includes(d.tabel));
    if (!mis) return { tabel: 'expressie', regel: EXPRESSIE, delen };
    return mis.tabel === 'nooit' ? { tabel: 'nooit', regel: mis.regel } : null;
  }
  const n = NOOIT.find(r => r.past(atoom.expressie));
  return n ? { tabel: 'nooit', regel: n } : null;
}

/* DE STANDAARDWAARDE VAN EEN INVOER (stap 16). Alleen waar de start met de
   hand de enige manier is waarop de job draait: geen workflow_call in de
   werkstroom (daar geeft de aanroeper de invoer), en de werkstroom kent geen
   andere aanleiding of de voorwaarde van de job eist hem
   (`github.event_name == 'workflow_dispatch' && ...`, zonder ||). Bij een
   andere gebeurtenis is een invoer leeg en niet zijn standaardwaarde. Een
   invoer die de voorwaarde van de job noemt, krijgt er geen: die voorwaarde
   kiest hem (ronde.yml: scope). En alleen een expliciete standaardwaarde van
   een boolean, string of choice; inputs.candidate staat in HERLEIDING en
   ci_run en previous_* in NOOIT, en daar verandert dit niets aan. */
/* Besluit open (herstelronde 4): de eigenaar heeft D4 niet verbreed. */
const STANDAARD_MAG = false;
function standaardInvoer(ws, jobId) {
  const on = ws && ws.doc && ws.doc.on;
  const job = (((ws && ws.doc) || {}).jobs || {})[jobId] || {};
  const start = on && typeof on === 'object' && !Array.isArray(on) ? on.workflow_dispatch : null;
  if (!start || typeof start !== 'object' || heeft(on, 'workflow_call')) return Object.freeze({});
  const als = String(job.if === undefined ? '' : job.if).trim().replace(/^\$\{\{\s*([\s\S]*?)\s*\}\}$/, '$1');
  const alleenMetDeHand = Object.keys(on).filter(k => !k.startsWith('__')).length === 1 ||
    (!/\|\|/.test(als) && /^github\.event_name\s*==\s*'workflow_dispatch'\s*(?:&&|$)/.test(als));
  const uit = {};
  if (alleenMetDeHand) for (const [naam, def] of Object.entries(start.inputs || {})) {
    if (naam.startsWith('__') || !heeft(def, 'default') || HERLEIDING.some(r => r.patroon.test('inputs.' + naam))) continue;
    if ((NOOIT.find(r => r.past('inputs.' + naam)) || {}).atoom !== 'inputs.*') continue;
    if (new RegExp('inputs\\s*\\.\\s*' + naam.replace(/[^\w]/g, '\\$&') + '(?![\\w-])', 'i').test(als)) continue;
    const soort = def.type === undefined ? 'string' : def.type, v = def.default;
    if (soort === 'boolean' && ['true', 'false', true, false].includes(v)) uit[naam] = v === true || v === 'true';
    else if ((soort === 'string' || soort === 'choice') && typeof v === 'string') uit[naam] = v;
  }
  return Object.freeze(uit);
}

/* DE EXPRESSIE (stap 16) -- fail-closed, en alleen dit: `||`, `&&`, format()
   met een letterlijke opmaak, een letterlijke tekst tussen enkele quotes,
   true, false en null, en een pad (github.sha, inputs.profile, env.X). Geen
   ==, !=, !, < of >, geen haakjes om te groeperen, geen getal, index of * en
   geen andere functie: daar geeft ontleed() null, en dan blijft de expressie
   wat ze was (NOOIT, `samengesteld`). Wat een pad waard is, zegt reken() niet
   zelf; dat vraagt hij aan wie rekent, en die gooit bij een pad zonder waarde.

   DE REGELS VAN GITHUB. `a || b` geeft a als a waar is en anders b, `a && b`
   geeft a als a onwaar is en anders b, en && bindt sterker dan ||. Onwaar zijn
   false, null, '', 0 en NaN. In een `${{ }}` wordt de uitkomst tekst: null
   wordt '', een boolean 'true' of 'false'. format('{0}/x', a) zet de tekst
   van argument N op {N}, {{ en }} zijn een letterlijke accolade, en een
   opmaak die daar niet in past of een argument noemt dat er niet is, is een
   fout van de werkstroom: hier null. Een functie heet precies `format`; een
   andere schrijfwijze valt, net als in HERLEIDING, buiten de tabel. */
const TOKEN = /\s+|(\|\||&&|[(),])|'((?:[^']|'')*)'|([A-Za-z_][\w-]*(?:\.[A-Za-z_][\w-]*)*)/y;
function opmaak(vorm, args) {
  return vorm.replace(/\{\{|\}\}|\{(\d+)\}|[{}]/g, (t, n) => {
    if (t === '{{' || t === '}}') return t[0];
    if (n === undefined || Number(n) >= args.length) throw new Error('ongeldige opmaak ' + JSON.stringify(vorm));
    return args[Number(n)];
  });
}
function ontleed(expressie) {
  const s = String(expressie), t = [];
  for (let i = 0; i < s.length;) {
    TOKEN.lastIndex = i;
    const m = TOKEN.exec(s);
    if (!m) return null;
    i = TOKEN.lastIndex;
    if (m[1]) t.push({ op: m[1] });
    else if (m[2] !== undefined) t.push({ tekst: m[2].replace(/''/g, "'") });
    else if (m[3]) t.push({ pad: m[3] });
  }
  let p = 0;
  const neem = op => (t[p] && t[p].op === op ? ++p : 0);
  const fout = () => { throw new Error('buiten de grammatica'); };
  const term = () => {
    const x = t[p++] || fout();
    if (x.tekst !== undefined) return { lit: x.tekst };
    if (!x.pad) fout();
    if (neem('(')) {
      const vorm = x.pad === 'format' ? t[p++] : fout();
      if (!vorm || vorm.tekst === undefined) fout();
      const args = [];
      while (neem(',')) args.push(of());
      if (!neem(')')) fout();
      opmaak(vorm.tekst, args.map(() => ''));
      return { format: vorm.tekst, args };
    }
    return x.pad === 'true' || x.pad === 'false' ? { lit: x.pad === 'true' } : x.pad === 'null' ? { lit: null } : { pad: x.pad };
  };
  const en = () => { let l = term(); while (neem('&&')) l = { en: [l, term()] }; return l; };
  const of = () => { let l = en(); while (neem('||')) l = { of: [l, en()] }; return l; };
  try { const boom = of(); return p === t.length ? boom : null; } catch (e) { return null; }
}
const paden = b => b.pad ? [b.pad] : b.format !== undefined ? b.args.flatMap(paden) : b.en || b.of ? (b.en || b.of).flatMap(paden) : [];
const onwaar = v => v === false || v === null || v === '' || v === 0 || (typeof v === 'number' && Number.isNaN(v));
function alsTekst(v) {
  if (v === null) return '';
  if (typeof v === 'string' || typeof v === 'boolean') return String(v);
  throw new Error('geen tekst: ' + JSON.stringify(v));
}
function reken(b, waarde) {
  if ('lit' in b) return b.lit;
  if (b.pad) return waarde(b.pad);
  if (b.format !== undefined) return opmaak(b.format, b.args.map(a => alsTekst(reken(a, waarde))));
  const links = reken((b.en || b.of)[0], waarde);
  return (b.en ? onwaar(links) : !onwaar(links)) ? links : reken((b.en || b.of)[1], waarde);
}

const ACTIE = /^actions\/(checkout|setup-node|upload-artifact|cache|cache\/restore|cache\/save)@[0-9a-f]{40}$/;
const MET = {
  checkout: ['ref', 'fetch-depth', 'persist-credentials'],
  'setup-node': ['node-version-file', 'node-version', 'cache', 'cache-dependency-path'],
  'upload-artifact': ['name', 'path', 'if-no-files-found', 'retention-days', 'include-hidden-files', 'compression-level', 'overwrite'],
  cache: ['path', 'key', 'restore-keys', 'enableCrossOsArchive', 'fail-on-cache-miss', 'lookup-only'],
  'cache/restore': ['path', 'key', 'restore-keys', 'enableCrossOsArchive', 'fail-on-cache-miss', 'lookup-only'],
  'cache/save': ['path', 'key', 'enableCrossOsArchive']
};
const JOBSLEUTELS = ['needs', 'name', 'if', 'runs-on', 'timeout-minutes', 'permissions', 'env', 'steps', 'defaults', 'concurrency', 'outputs', 'continue-on-error'];
const STAPSLEUTELS = ['name', 'id', 'if', 'run', 'uses', 'with', 'env', 'shell', 'working-directory', 'continue-on-error', 'timeout-minutes'];
/* De shell zoals de runner hem start (`{0}` is het scriptbestand). Zonder
   `shell:` neemt de runner op Linux `bash -e {0}`, met `shell: bash` de vorm
   met pipefail. */
const SHELL = { standaard: ['bash', '-e'], bash: ['bash', '--noprofile', '--norc', '-eo', 'pipefail'], sh: ['sh', '-e'] };
const STATUS = { '': 'success', 'success()': 'success', 'always()': 'always', 'failure()': 'failure',
  'cancelled()': 'cancelled', '!cancelled()': 'niet-geannuleerd' };
const ZES_UUR = 360 * 60 * 1000;

const minuten = v => v === undefined ? null : /^\d+(?:\.\d+)?$/.test(String(v).trim()) ? Number(v) * 60000 : NaN;
const vlag = v => v === undefined ? false : v === true || v === 'true' ? true : v === false || v === 'false' ? false : null;
const eigenEnv = o => (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};

/* KAN DEZE JOB HIER IN ZIJN GEHEEL? `gaten` zijn de poorten van de job zoals
   scripts/lib/werkstroom.js ze leest (voor hun voorzieningen en wat hun scripts
   zelf lezen). Geeft het model van de replay, of { ja: false } met de reden. */
/* `opties.standaard` is er voor de toetsen van het mechanisme zelf; de lokale
   keten geeft hem nooit, en dan geldt STANDAARD_MAG. */
function herspeelbaar(ws, jobId, gaten, opties) {
  const magStandaard = opties && opties.standaard !== undefined ? opties.standaard === true : STANDAARD_MAG;
  const job = (ws.doc.jobs || {})[jobId];
  const reeks = ws.bestand + '#' + jobId;
  const nee = (waarom, soortReden) => ({ ja: false, reeks, waarom, soortReden: soortReden || 'replay' });
  if (!job || typeof job !== 'object' || !Array.isArray(job.steps)) return nee('de job heeft geen stappen die hier te lezen zijn');
  const vreemd = Object.keys(job).filter(k => !k.startsWith('__') && !JOBSLEUTELS.includes(k));
  if (vreemd.length) return nee('de job zet ook ' + vreemd.join(', ') + ' (matrix, services, container of een andere werkstroom), en die speelt de replay niet');
  const wacht = job.needs === undefined ? [] : Array.isArray(job.needs) ? job.needs : [job.needs];
  if (wacht.some(n => typeof n !== 'string' || n === jobId || !Object.prototype.hasOwnProperty.call(ws.doc.jobs, n)))
    return nee('de job wacht op ' + JSON.stringify(job.needs) + ', en dat is niet een andere job van deze werkstroom');
  if (typeof job['runs-on'] !== 'string' || !/^ubuntu-(?:latest|\d+\.\d+)$/.test(job['runs-on'].trim()))
    return nee('de job draait op ' + JSON.stringify(job['runs-on']) + ' en niet op Linux zoals deze machine', 'platform');
  const defaults = d => (d && d.defaults && d.defaults.run) || {};
  const omgevingen = [eigenEnv(ws.doc.env), eigenEnv(job.env)];
  const jobEnv = Object.assign({}, ...omgevingen);
  const invoer = standaardInvoer(ws, jobId);
  const runner = Object.keys(Object.assign({}, ...omgevingen, ...job.steps.map(s => eigenEnv(s && s.env)))).filter(n => W.RUNNERNAAM.test(n));
  if (runner.length) return nee('de werkstroom zet zelf ' + runner.sort().join(', ') + ', een naam van de runner die de replay nooit zet', 'runnerwaarde');
  const leest = [...new Set((gaten || []).flatMap(g => g.runnerwaarde || []))].sort();
  if (leest.length) return nee('een script in de job leest zelf ' + leest.join(', ') + ', een waarde van de runner', 'runnerwaarde');
  /* Ook wat een stap laadt (herstelronde 6, scripts/lib/runnersluiting.js): een
     lezing van de runner die in deze job beslist, speelt de replay net zo min. */
  const beslist = (gaten || []).flatMap(g => g.runnerBeslist || []);
  if (beslist.length)
    return nee('wat een stap laadt, leest ' + require('./runnersluiting').tekst(beslist) + ', een waarde van de runner die in deze job beslist', 'runnersluiting');
  const jobMs = minuten(job['timeout-minutes']);
  if (Number.isNaN(jobMs)) return nee('de tijdslimiet van de job is een expressie');

  const stappen = [];
  const ids = new Set();
  const voorzieningen = new Set();
  for (const g of gaten || []) for (const v of g.voorzieningen || [])
    if (v !== 'schone-werkboom' && v !== 'schone-checkout') voorzieningen.add(v);
  let checkout = null;
  for (const [index, stap] of job.steps.entries()) {
    /* Een id telt vanaf de stap erna: een stap leest zijn eigen uitkomst niet. */
    const vorige = stappen[stappen.length - 1];
    if (vorige && vorige.id) ids.add(vorige.id);
    const waar = ws.bestand + ':' + (stap && stap.__regel);
    if (!stap || typeof stap !== 'object') return nee(waar + ' is geen stap');
    const anders = Object.keys(stap).filter(k => !k.startsWith('__') && !STAPSLEUTELS.includes(k));
    if (anders.length) return nee(waar + ' zet ook ' + anders.join(', '));
    const eigen = eigenEnv(stap.env);
    const env = Object.assign({}, jobEnv, eigen);
    /* Waar een atoom staat, bepaalt wat het mag lezen. In de env van de
       werkstroom of de job bestaat de env-context nog niet; in een stap wel,
       maar alleen de namen die de stap niet zelf zet (dan is niet zeker welke
       waarde geldt, en dat raadt de replay niet). */
    const opJob = { invoer };
    const inStap = { invoer, env: Object.fromEntries(Object.entries(jobEnv).filter(([n]) => !heeft(eigen, n))) };
    const ruw = String(stap.if === undefined ? '' : stap.if).trim().replace(/^\$\{\{\s*([\s\S]*?)\s*\}\}$/, '$1');
    if (!Object.prototype.hasOwnProperty.call(STATUS, ruw))
      return nee(waar + ' draait onder de voorwaarde ' + JSON.stringify(stap.if) + ', en die valt hier niet uit te rekenen');
    const doorgaan = vlag(stap['continue-on-error']);
    const stapMs = minuten(stap['timeout-minutes']);
    if (doorgaan === null || Number.isNaN(stapMs)) return nee(waar + ' zet continue-on-error of een tijdslimiet met een expressie');
    const model = { index, regel: stap.__regel || 0, naam: typeof stap.name === 'string' ? stap.name : null,
      id: typeof stap.id === 'string' ? stap.id : null, als: STATUS[ruw], doorgaan, timeoutMs: stapMs, env };
    /* Welke atomen voert deze stap uit, en mag dat? De naam van een artefact is
       een etiket en wordt niet uitgevoerd: daar mag elk atoom staan. */
    const metWaarden = stap.with && typeof stap.with === 'object' ? stap.with : {};
    const metCtx = (teksten, ctx, isRun) => teksten.flatMap(v => atomenIn(v, isRun).map(a => [a, ctx]));
    const uitgevoerd = [...metCtx(Object.entries(jobEnv).filter(([n]) => !heeft(eigen, n)).map(([, v]) => v), opJob),
      ...metCtx(Object.values(eigen), inStap), ...metCtx([stap.run], inStap, true),
      ...metCtx(Object.entries(metWaarden).filter(([k]) => !(k === 'name' && /upload-artifact/.test(String(stap.uses)))).map(([, v]) => v), inStap),
      ...metCtx(['shell', 'working-directory'].map(k => stap[k]), inStap)];
    const bladeren = [];
    for (const [a, ctx] of uitgevoerd) {
      const d = indeling(a, ctx);
      if (!d) return nee(waar + ' gebruikt ' + a.tekst + ', en dat staat in HERLEIDING noch in NOOIT', 'onbekend');
      if (d.tabel === 'nooit') return nee(waar + ' gebruikt ' + a.tekst + ': ' + d.regel.waarom, d.regel.soortReden);
      for (const x of d.tabel === 'expressie' ? d.delen : [{ pad: a.expressie, tabel: d.tabel, regel: d.regel }]) {
        const stapId = /^steps\.([A-Za-z_][\w-]*)\.outcome$/.exec(x.pad);
        if (stapId && !ids.has(stapId[1])) return nee(waar + ' leest ' + a.tekst + ', en die stap komt in deze job niet eerder aan de beurt');
        if (x.tabel === 'standaard' && !magStandaard)
          return nee(waar + ' leest ' + x.pad + ' met zijn standaardwaarde (in ' + a.tekst + '); D4 staat de replay alleen inputs.candidate ' +
            'en github.sha toe, en of hij een standaardwaarde mag spelen, beslist de eigenaar', 'ketenwaarde');
        bladeren.push(x);
      }
    }
    /* Een stap na een checkout van de kandidaat meet die kandidaat, ook als hij
       de waarde zelf niet leest; en zo ook een checkout die een invoer met zijn
       standaardwaarde koos. */
    model.kandidaat = [...new Set(bladeren.filter(x => x.regel.soort === 'kandidaat').map(x => x.pad)
      .concat(checkout ? checkout.kandidaat : []))].sort();
    model.standaard = [...new Set(bladeren.filter(x => x.tabel === 'standaard').map(x => x.pad + '=' + JSON.stringify(invoer[x.pad.slice(7)]))
      .concat(checkout ? checkout.standaard : []))].sort();
    model.omgeving = inStap.env;

    if (typeof stap.uses === 'string') {
      const m = ACTIE.exec(stap.uses.trim());
      if (!m) return nee(waar + ' gebruikt ' + stap.uses + ', en de replay kent alleen een vastgepinde checkout, setup-node, upload-artifact en cache', 'actie');
      const vreemdeMet = Object.keys(metWaarden).filter(k => !k.startsWith('__') && !MET[m[1]].includes(k));
      if (vreemdeMet.length) return nee(waar + ' zet ' + vreemdeMet.join(', ') + ' voor ' + m[1] + ', en dat speelt de replay niet');
      model.soort = m[1].startsWith('cache') ? 'cache' : m[1];
      model.met = Object.assign({}, metWaarden);
      if (m[1] === 'checkout') {
        if (checkout) return nee(waar + ' is een tweede checkout');
        /* Zonder ref de commit van de run, en die is hier HEAD; een ref moet
           een expressie zijn die de kandidaat of die commit oplevert (ook via
           de evaluator: `env.X` met X = `inputs.candidate || github.sha`). Een
           tak, tag of andere commit is een andere boom dan HEAD, en die bouwt
           de replay niet. */
        const ref = metWaarden.ref === undefined ? null : String(metWaarden.ref).trim();
        if (ref !== null && !naarKandidaat(ref, inStap))
          return nee(waar + ' checkt ' + JSON.stringify(ref) + ' uit, en de replay checkt alleen HEAD uit', 'checkout');
        const diepte = metWaarden['fetch-depth'] === undefined ? '1' : String(metWaarden['fetch-depth']).trim();
        if (!/^\d+$/.test(diepte)) return nee(waar + ' haalt de geschiedenis op tot ' + JSON.stringify(metWaarden['fetch-depth']) + ', en die diepte valt hier niet te lezen', 'checkout');
        model.diepte = Number(diepte);
        if (String(metWaarden['persist-credentials']) !== 'false') return nee(waar + ' bewaart de credentials van de run in de checkout', 'geheim');
        checkout = model;
      } else if (!checkout && m[1] !== 'cache/save') return nee(waar + ' komt voor de checkout');
      if (m[1] === 'setup-node' && !metWaarden['node-version-file'] === !metWaarden['node-version'])
        return nee(waar + ' noemt geen of twee bronnen voor de nodeversie');
      if (m[1] === 'upload-artifact' && (typeof metWaarden.path !== 'string' ||
          metWaarden.path.split('\n').some(p => /^\s*(?:!|\/|~|\.\.(?:\/|$))|\*\*|[[\]{}]|\/\.\.(?:\/|$)/.test(p))))
        return nee(waar + ' uploadt een pad dat de replay niet zonder raden leest (een uitsluiting, **, een klasse of buiten de werkruimte)');
      stappen.push(model);
      continue;
    }
    if (typeof stap.run !== 'string') return nee(waar + ' heeft geen run en geen uses');
    const shell = stap.shell !== undefined ? stap.shell : defaults(job).shell !== undefined ? defaults(job).shell : defaults(ws.doc).shell;
    if (shell !== undefined && !SHELL[shell]) return nee(waar + ' draait onder de shell ' + JSON.stringify(shell));
    const map = [stap['working-directory'], defaults(job)['working-directory'], defaults(ws.doc)['working-directory']].find(v => v !== undefined);
    const werkmap = path.posix.normalize(String(map === undefined ? '.' : map).trim() || '.').replace(/\/+$/, '');
    if (/\$/.test(werkmap) || path.posix.isAbsolute(werkmap) || werkmap === '..' || werkmap.startsWith('../'))
      return nee(waar + ' draait in ' + JSON.stringify(map) + ', buiten de werkruimte of als expressie', 'werkmap');
    const opdrachten = W.opdrachtenUit(stap.run).map(x => x.opdracht);
    if (opdrachten.some(o => /^(?:sudo|apt-get|apt)\b/.test(o)) || /(?:^|[\s;&|(])(?:sudo|apt-get)\s/.test(stap.run))
      return nee(waar + ' richt de machine in (sudo of apt-get); dat doet de runner op een wegwerpmachine', 'inrichting');
    const browser = opdrachten.filter(o => /^npx\s+playwright\s+install\b/.test(o));
    if (browser.length) {
      const wat = browser.length === opdrachten.length && browser.every(o => o.split(/\s+/).slice(3).filter(w => !w.startsWith('-')).join(' ') === 'chromium');
      if (!wat) return nee(waar + ' installeert ' + browser.join('; ') + ', en alleen Chromium is hier een voorziening (`browser`)', 'inrichting');
      voorzieningen.add('browser');
      Object.assign(model, { soort: 'browser', run: stap.run });
      stappen.push(model);
      continue;
    }
    /* De Rust van de map (scripts/lib/werkstroom.js, rustVan): in motor/ pint
       motor/rust-toolchain.toml het kanaal (`rust:<kanaal>`), en dat is een
       andere voorziening dan de standaard-cargo van de wortel, die de testlaag
       van de Slotsuite eist (herstelronde 5). */
    if (opdrachten.some(o => /^cargo\s/.test(o))) voorzieningen.add(W.rustVan(werkmap === '.' ? '' : werkmap));
    Object.assign(model, { soort: 'run', run: stap.run, shell: SHELL[shell === undefined ? 'standaard' : shell], werkmap: werkmap === '.' ? '' : werkmap });
    stappen.push(model);
  }
  if (!checkout) return nee('de job checkt deze repo niet uit');
  return { ja: true, reeks, werkstroom: ws.bestand, job: jobId, regel: job.__regel || 0, timeoutMs: jobMs === null ? ZES_UUR : jobMs,
    stappen, voorzieningen: [...voorzieningen].sort(), invoer };
}

/* Levert een ref, uitgerekend, de kandidaat op? Een merkteken staat voor HEAD;
   een ref die een andere tekst geeft, of meer dan een expressie is, niet. */
const KANDIDAAT = '\u0000kandidaat';
function naarKandidaat(ref, ctx) {
  if (!/^\$\{\{(?:(?!\}\})[\s\S])*\}\}$/.test(ref)) return false;
  try { return vul(ref, { sha: KANDIDAAT, werkruimte: '', steps: {}, invoer: ctx.invoer, omgeving: ctx.env }) === KANDIDAAT; } catch (e) { return false; }
}

/* De tekst van een stap met de herleide atomen ingevuld, en alleen die. Met
   `w.invoer` (de replay geeft hem altijd) rekent de evaluator een expressie
   uit; zonder is er alleen de tabel HERLEIDING. Een pad zonder waarde gooit. */
function vul(tekst, w) {
  return String(tekst).replace(/\$\{\{([\s\S]*?)\}\}/g, (heel, binnen) => {
    const e = binnen.trim();
    if (/^toJSON\(\s*steps\s*\)$/.test(e)) return JSON.stringify(w.steps, null, 2);
    const boom = w.invoer ? ontleed(e) : { pad: e };
    if (!boom) throw new Error('niet herleid: ' + heel);
    try { return alsTekst(reken(boom, p => waardeVan(p, w))); } catch (fout) { throw new Error('niet herleid: ' + heel + ' (' + fout.message + ')'); }
  });
}
function waardeVan(p, w) {
  if (/^(?:github\.sha|inputs\.candidate)$/.test(p)) return w.sha;
  if (p === 'github.workspace') return w.werkruimte;
  const s = /^steps\.([A-Za-z_][\w-]*)\.outcome$/.exec(p);
  if (s) return (w.steps[s[1]] || {}).outcome || '';
  if (/^inputs\./.test(p) && heeft(w.invoer, p.slice(7))) return w.invoer[p.slice(7)];
  if (/^env\./.test(p) && heeft(w.omgeving, p.slice(4))) return vul(w.omgeving[p.slice(4)], Object.assign({}, w, { omgeving: null }));
  throw new Error('geen waarde voor ' + p);
}

function gitIn(wortel, args) {
  return spawnSync('git', args, { cwd: wortel, encoding: 'utf8', env: require('./stempel').gitOmgeving(), timeout: 120000 });
}

const PROCESGROEP = path.join(__dirname, 'procesgroep.js');
/* Een zombie (gedood, nog niet opgeruimd door zijn ouder) leeft niet. */
const leeft = pid => {
  try { process.kill(pid, 0); } catch (e) { if (e.code !== 'EPERM') return false; }
  try { const st = fs.readFileSync('/proc/' + pid + '/stat', 'utf8'); return st.slice(st.lastIndexOf(')') + 2, st.lastIndexOf(')') + 3) !== 'Z'; }
  catch (e) { return true; }
};
function groepenVan(map) {
  try { return fs.readFileSync(path.join(map, 'groepen'), 'utf8').split('\n').map(Number).filter(n => Number.isInteger(n) && n > 1); }
  catch (e) { return []; }
}

/* Het eind van de job: elke groep die een stap van DEZE replay startte, gaat
   weg, zoals de runner na de job opruimt. De groepen zijn net gemaakt; een
   groepsnummer dat intussen van een ander is, kan alleen een groep zijn die
   zelf een nieuwe leider kreeg met precies dat nummer. */
function doodGroepen(map) {
  for (const g of groepenVan(map)) try { process.kill(-g, 'SIGKILL'); } catch (e) { /* al weg */ }
}

/* Na een onderbreking: de groepen van een oude replay kunnen intussen een
   ander nummer dragen dan toen, dus hier gaat alleen een proces weg dat in
   zo'n groep zit EN zijn werkmap in de map van die replay heeft. Dat kan
   alleen op Linux (/proc); elders blijft het bij de werkboom. */
function doodVerweesd(map) {
  if (!fs.existsSync('/proc/self/stat')) return;
  const groepen = new Set(groepenVan(map));
  if (!groepen.size) return;
  const echt = fs.realpathSync(map);
  for (const n of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(n)) continue;
    try {
      const stat = fs.readFileSync('/proc/' + n + '/stat', 'utf8');
      const pgid = Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[2]);
      if (!groepen.has(pgid)) continue;
      const cwd = fs.readlinkSync('/proc/' + n + '/cwd');
      if (cwd === echt || cwd.startsWith(echt + path.sep)) process.kill(Number(n), 'SIGKILL');
    } catch (e) { /* weg, of niet van ons */ }
  }
}

/* EEN ONDERBROKEN REPLAY OPRUIMEN. Bij Ctrl-C of SIGTERM loopt de finally van
   speel() niet: de werkboom blijft in de repo geregistreerd, met een volle
   checkout (en node_modules) eronder, en wat de job op de achtergrond startte,
   draait door. Een replay schrijft daarom zijn eigenaar in zijn map, en elke
   replay ruimt bij de start op wat een replay naliet waarvan de eigenaar niet
   meer leeft: de werkbomen van de repo die in zo'n map staan, en de mappen
   rtg-replay-* in de tijdelijke map. Een registratie van een replaywerkboom
   waarvan de map al weg is, gaat ook weg. Van een replay zonder eigenaar of met
   een levende eigenaar blijft alles staan. */
function ruimOudeReplaysOp(wortel) {
  const lijst = gitIn(wortel, ['worktree', 'list', '--porcelain']);
  const bomen = new Map();
  for (const r of String(lijst.stdout || '').split('\n')) {
    if (!r.startsWith('worktree ')) continue;
    const boom = r.slice(9);
    if (path.basename(boom) === 'werkruimte') bomen.set(path.dirname(boom), boom);
  }
  const mappen = new Set(bomen.keys());
  try { for (const n of fs.readdirSync(os.tmpdir())) if (n.startsWith('rtg-replay-')) mappen.add(path.join(os.tmpdir(), n)); } catch (e) {}
  for (const map of mappen) {
    if (bomen.has(map) && !fs.existsSync(map) && /^rtg-replay-/.test(path.basename(map))) {
      gitIn(wortel, ['worktree', 'remove', '--force', bomen.get(map)]);
      continue;
    }
    let eigenaar = null;
    try { eigenaar = JSON.parse(fs.readFileSync(path.join(map, 'eigenaar.json'), 'utf8')); } catch (e) { continue; }
    if (!eigenaar || eigenaar.replay !== true || !Number.isInteger(eigenaar.pid) || leeft(eigenaar.pid)) continue;
    doodVerweesd(map);
    if (bomen.has(map)) gitIn(wortel, ['worktree', 'remove', '--force', bomen.get(map)]);
    fs.rmSync(path.join(map, 'werkruimte'), { recursive: true, force: true });
    fs.rmSync(path.join(map, 'eigenaar.json'), { force: true });
  }
}

/* Een upload-pad naar de bestanden die de action zou meenemen: een letterlijk
   pad, een map (met alles erin) of een `*` binnen een deel. Zonder
   include-hidden-files laat upload-artifact elk pad met een deel dat met een
   punt begint weg. */
function uploadBestanden(werkruimte, patronen, verborgen) {
  const uit = new Set();
  const alles = (rel) => {
    const abs = path.join(werkruimte, rel);
    let st; try { st = fs.statSync(abs); } catch (e) { return; }
    if (st.isDirectory()) for (const n of fs.readdirSync(abs)) alles(path.posix.join(rel, n));
    else uit.add(rel);
  };
  for (const ruw of patronen.split('\n').map(p => p.trim()).filter(Boolean)) {
    const delen = path.posix.normalize(ruw).replace(/\/+$/, '').split('/');
    let kandidaten = [''];
    for (const deel of delen) {
      const re = new RegExp('^' + deel.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + '$');
      kandidaten = kandidaten.flatMap(k => {
        if (!/[*?]/.test(deel)) return [path.posix.join(k, deel)];
        try { return fs.readdirSync(path.join(werkruimte, k)).filter(n => re.test(n)).map(n => path.posix.join(k, n)); } catch (e) { return []; }
      });
    }
    for (const k of kandidaten) alles(k);
  }
  return [...uit].filter(r => verborgen || !r.split('/').some(d => d.startsWith('.'))).sort();
}

function versieVan(werkruimte, met) {
  if (met['node-version']) return String(met['node-version']).trim().replace(/^v/, '');
  return fs.readFileSync(path.join(werkruimte, met['node-version-file']), 'utf8').trim().replace(/^v/, '');
}

/* SPEEL DE JOB. `wortel` is de repo waarvan HEAD herspeeld wordt; `omgeving`
   maakt de omgeving van een kind (scripts/ci-lokaal.js kindOmgeving: de machine
   en wat de YAML zet, nooit CI, GITHUB_* of RUNNER_*); `map` is waar de replay
   zijn werkboom, scripts, logs en artefacten neerlegt. De werkboom gaat na
   afloop weg; logs en artefacten blijven in `map`. */
function speel(model, opties) {
  const o = opties || {};
  const wortel = o.wortel || WORTEL;
  const log = o.log || (() => {});
  const omgeving = o.omgeving || (env => require('../ci-lokaal').kindOmgeving({ omgeving: env }));
  const voorziening = o.voorziening || (naam => require('../ci-lokaal').voorzieningStaat(naam, { opdracht: '' }, true, wortel));
  const kop = gitIn(wortel, ['rev-parse', '--verify', 'HEAD^{commit}']);
  if (kop.status !== 0) throw new Error('HEAD is in ' + wortel + ' niet te lezen: ' + String(kop.stderr).trim());
  const sha = String(kop.stdout).trim();
  ruimOudeReplaysOp(wortel);
  const map = o.map || fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-replay-'));
  const werkruimte = path.join(map, 'werkruimte');
  for (const d of ['werkruimte', 'stappen', 'log', 'artefacten']) fs.mkdirSync(path.join(map, d), { recursive: true });
  fs.writeFileSync(path.join(map, 'eigenaar.json'), JSON.stringify({ replay: true, pid: process.pid }));
  const steps = {};
  const uitkomst = [];
  let mislukt = false, geannuleerd = false, boom = false;
  const einde = Date.now() + model.timeoutMs;
  try {
    for (const stap of model.stappen) {
      const moet = { success: !mislukt && !geannuleerd, always: true, failure: mislukt, cancelled: geannuleerd,
        'niet-geannuleerd': !geannuleerd }[stap.als];
      const t0 = Date.now();
      const logpad = path.join(map, 'log', stap.index + '.log');
      let outcome = 'skipped', melding = '';
      /* Na de tijdslimiet van de job draait er niets meer, ook always() niet. */
      if (geannuleerd) outcome = 'cancelled';
      else if (moet) {
        const r = voer(stap, { sha, werkruimte, steps, map, logpad, einde, wortel, omgeving, voorziening, invoer: model.invoer || {},
          boomGemaakt: () => { boom = true; } });
        outcome = r.outcome; melding = r.melding || '';
        if (r.geannuleerd) geannuleerd = true;
      }
      const conclusion = outcome === 'failure' && stap.doorgaan ? 'success' : outcome;
      if (conclusion === 'failure') mislukt = true;
      if (stap.id) steps[stap.id] = { outputs: {}, outcome, conclusion };
      const uit = { index: stap.index, regel: stap.regel, naam: stap.naam, id: stap.id, soort: stap.soort, outcome, conclusion,
        ms: Date.now() - t0, log: fs.existsSync(logpad) ? logpad : null, melding };
      uitkomst.push(uit);
      log(uit);
    }
  } finally {
    doodGroepen(map);
    if (boom) gitIn(wortel, ['worktree', 'remove', '--force', werkruimte]);
    fs.rmSync(werkruimte, { recursive: true, force: true });
    fs.rmSync(path.join(map, 'eigenaar.json'), { force: true });
  }
  return { reeks: model.reeks, sha, map, stappen: uitkomst, steps,
    conclusie: geannuleerd ? 'cancelled' : mislukt ? 'failure' : 'success' };
}

function voer(stap, c) {
  const rest = c.einde - Date.now();
  if (rest <= 0) return { outcome: 'cancelled', geannuleerd: true, melding: 'de tijdslimiet van de job is op' };
  const schrijf = t => fs.appendFileSync(c.logpad, t + '\n');
  try {
    if (stap.soort === 'checkout') {
      if (fs.readdirSync(c.werkruimte).length) return { outcome: 'failure', melding: 'de werkruimte is voor de checkout niet leeg' };
      if (stap.diepte === 0) {
        const r = gitIn(c.wortel, ['worktree', 'add', '--detach', c.werkruimte, c.sha]);
        schrijf(String(r.stdout) + String(r.stderr));
        if (r.status !== 0) return { outcome: 'failure', melding: 'git worktree add zakte' };
        c.boomGemaakt();
        return { outcome: 'success', melding: 'werkboom op ' + c.sha };
      }
      /* Ondiep, zoals actions/checkout met fetch-depth N: alleen HEAD en N-1
         voorouders, geen tags, geen andere tak en geen remote. */
      for (const args of [['init', '--quiet', c.werkruimte], ['-C', c.werkruimte, 'fetch', '--quiet', '--no-tags', '--depth=' + stap.diepte, c.wortel, c.sha],
        ['-C', c.werkruimte, 'checkout', '--quiet', '--detach', c.sha]]) {
        const r = gitIn(c.wortel, args);
        schrijf('git ' + args.join(' ') + '\n' + String(r.stdout) + String(r.stderr));
        if (r.status !== 0) return { outcome: 'failure', melding: 'git ' + args[args[0] === '-C' ? 2 : 0] + ' zakte' };
      }
      const kop = gitIn(c.werkruimte, ['rev-parse', '--verify', 'HEAD^{commit}']);
      if (String(kop.stdout).trim() !== c.sha) return { outcome: 'failure', melding: 'de ondiepe checkout staat niet op ' + c.sha };
      return { outcome: 'success', melding: 'ondiepe checkout (diepte ' + stap.diepte + ') op ' + c.sha };
    }
    /* De node die de keten zet, en de npm die bij die node hoort: setup-node
       zet ze samen neer, en `npm ci` en `npm run` in de stappen erna draaien
       op die npm (tegenkeuring ronde 9; dezelfde peiling als node:<versie>
       voor een losse rij, met de omgeving van de stappen). */
    if (stap.soort === 'setup-node') {
      const wil = versieVan(c.werkruimte, stap.met);
      const env = c.omgeving({});
      const r = spawnSync('node', ['--version'], { encoding: 'utf8', env, timeout: 30000 });
      const heeft = String(r.stdout || '').trim().replace(/^v/, '');
      schrijf('node ' + heeft + ', de keten zet ' + wil);
      if (!heeft || (heeft !== wil && !heeft.startsWith(wil + '.')))
        return { outcome: 'failure', melding: 'node ' + (heeft || '(geen)') + ' op deze machine, de keten zet ' + wil };
      const npm = require('../ci-lokaal').npmAnders(env);
      schrijf(npm || 'de npm op het PATH is die van deze node');
      return npm ? { outcome: 'failure', melding: npm } : { outcome: 'success' };
    }
    if (stap.soort === 'cache') {
      schrijf('geen cache: de replay speelt een lege cache, een uitkomst die de keten ook kent');
      return { outcome: String(stap.met['fail-on-cache-miss']) === 'true' ? 'failure' : 'success' };
    }
    if (stap.soort === 'browser') {
      const v = c.voorziening('browser');
      schrijf('vervangen door de voorziening browser: ' + (v.er ? 'aanwezig' : v.hoe));
      return v.er ? { outcome: 'success', melding: 'vervangen door de voorziening browser' } : { outcome: 'failure', melding: v.hoe };
    }
    if (stap.soort === 'upload-artifact') {
      const verborgen = String(stap.met['include-hidden-files']) === 'true';
      const lijst = uploadBestanden(c.werkruimte, stap.met.path, verborgen);
      const doel = path.join(c.map, 'artefacten', String(stap.index));
      for (const rel of lijst) {
        fs.mkdirSync(path.dirname(path.join(doel, rel)), { recursive: true });
        fs.copyFileSync(path.join(c.werkruimte, rel), path.join(doel, rel));
      }
      schrijf(lijst.length + ' bestand(en) naar ' + doel + (lijst.length ? ':\n' + lijst.join('\n') : ''));
      const geen = (stap.met['if-no-files-found'] || 'warn') === 'error' && !lijst.length;
      return geen ? { outcome: 'failure', melding: 'geen bestand gevonden voor ' + JSON.stringify(stap.met.path) } : { outcome: 'success' };
    }
    const w = { sha: c.sha, werkruimte: c.werkruimte, steps: c.steps, invoer: c.invoer || {}, omgeving: stap.omgeving };
    const script = path.join(c.map, 'stappen', stap.index + '.sh');
    fs.writeFileSync(script, vul(stap.run, w));
    const env = c.omgeving(Object.fromEntries(Object.entries(stap.env).map(([k, v]) => [k, vul(v, w)])));
    const ms = Math.min(rest, stap.timeoutMs || rest);
    const uitslag = path.join(c.map, 'stappen', stap.index + '.uitslag.json');
    const fd = fs.openSync(c.logpad, 'a');
    let r;
    /* De stap in een eigen procesgroep (scripts/lib/procesgroep.js), met de
       omgeving op stdin; de ruime tijd hier is alleen een vangnet voor als dat
       programma zelf blijft hangen. */
    try {
      r = spawnSync(process.execPath, [PROCESGROEP, String(ms), path.join(c.map, 'groepen'), uitslag,
        path.join(c.werkruimte, stap.werkmap), ...stap.shell, script],
      { input: JSON.stringify(env), env: {}, stdio: ['pipe', fd, fd], timeout: ms + 30000, killSignal: 'SIGKILL' });
    } finally { fs.closeSync(fd); }
    let u = null;
    try { u = JSON.parse(fs.readFileSync(uitslag, 'utf8')); } catch (e) { /* geen uitslag */ }
    if (!u) return { outcome: 'failure', melding: 'de stap gaf geen uitslag' + (r.error ? ' (' + r.error.message + ')' : '') };
    if (u.verlopen) return ms === rest
      ? { outcome: 'cancelled', geannuleerd: true, melding: 'de tijdslimiet van de job is op' }
      : { outcome: 'failure', melding: 'de tijdslimiet van de stap is op' };
    if (u.fout) return { outcome: 'failure', melding: u.fout };
    return u.status === 0 ? { outcome: 'success' } : { outcome: 'failure', melding: 'exit ' + (u.status === null ? u.signal : u.status) };
  } catch (e) {
    schrijf(String(e && e.stack || e));
    return { outcome: 'failure', melding: e.message };
  }
}

module.exports = { HERLEIDING, NOOIT, NOOIT_RUNNER, atomenIn, indeling, herspeelbaar, speel, vul, uploadBestanden,
  ontleed, reken, paden, alsTekst, standaardInvoer, STANDAARD_MAG };

/* node scripts/lib/jobreplay.js <werkstroom>#<job> -- een job met de hand. */
if (require.main === module) {
  const [werkstroom, jobId] = String(process.argv[2] || '').split('#');
  const ws = W.werkstromen().find(w => w.bestand === werkstroom);
  if (!ws || !jobId) { console.error('Gebruik: node scripts/lib/jobreplay.js ronde.yml#staging'); process.exit(2); }
  const gaten = W.poorten().filter(g => g.werkstroom === werkstroom && g.job === jobId && g.soort === 'toets');
  const model = herspeelbaar(ws, jobId, gaten);
  if (!model.ja) { console.error('Niet herspeelbaar: ' + model.waarom); process.exit(1); }
  const mist = model.voorzieningen.map(v => [v, require('../ci-lokaal').voorzieningStaat(v, gaten[0] || { opdracht: '' }, true, WORTEL)]).filter(([, s]) => !s.er);
  if (mist.length) { console.error('NIET GEDRAAID: ' + mist.map(([v, s]) => v + ': ' + s.hoe).join('; ')); process.exit(1); }
  const uit = speel(model, { log: s => console.log('  ' + (s.naam || s.id || s.soort).padEnd(48) + ' ' + s.outcome +
    (s.melding ? ' (' + s.melding + ')' : '') + '  ' + Math.round(s.ms / 1000) + ' s') });
  console.log('\n' + model.reeks + ' op ' + uit.sha + ': ' + uit.conclusie + '\n  logs en artefacten: ' + uit.map);
  process.exitCode = uit.conclusie === 'success' ? 0 : 1;
}
