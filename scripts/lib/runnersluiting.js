'use strict';
/* ============================================================================
   WAT EEN RIJ LAADT, EN WELKE WAARDE VAN DE RUNNER DAARIN GELEZEN WORDT
   (herstelronde 6).

   HET GAT. scripts/lib/werkstroom.js (runnerwaardeVan) keek alleen naar de
   scripts die letterlijk in de opdracht staan. test/lib/coturn.js gooit in CI
   als turnserver ontbreekt en slaat lokaal over; dat bestand laadt geen
   opdracht rechtstreeks, maar `npm test` laadt test/rtc-relay.test.js, en die
   laadt het. De job `image` van release-image.yml installeert geen coturn: in
   de keten zakt de afbouw daar op, hier slaagt hij (of slaat hij over). Een
   lokaal groene afbouw bewees zo iets anders dan de keten doet
   (BEWIJSMACHINE.md par. 6a).

   WAT DIT DOET. Per rij de require-sluiting van alles wat de opdracht laadt:
   de scripts in de opdracht, wat een npm-script daarvan maakt (ook een
   `npm run x` als argument van een omhulsel als scripts/lokale-toetsomgeving.js),
   en de toetsbestanden die een loper uit LOPERS laadt. In elk bestand daarvan
   de namen van de runner die het leest (W.RUNNER_STANDAARD), in code en niet
   in commentaar of tekst. Elke lezing heeft een van drie gevolgen:

     open        niemand heeft nagegaan wat de lezing beslist. De rij draait
                 hier, maar een deel van wat hij laadt kan een andere tak
                 nemen: scripts/bewijsladder.js zet hem in lokaalNiet, soort
                 `runnersluiting`. Zo zijn checkout en jobinrichting ook
                 geteld: de rij draait, een premisse verschilt.
     etiket      de lezing zet alleen een etiket dat zegt waar er gemeten is.
     voorwaarde  de lezing beslist alleen als een programma ontbreekt. Zet de
                 job het met apt neer, dan beslist ze niets en vraagt de rij
                 hier dat programma (`programma:<naam>`). Zet de job het niet
                 neer, dan beslist ze wel, en is de rij hier een ANDERE
                 handeling (W.oordeel, soort `runnersluiting`).
   Een etiket en een voorwaarde staan met de hand in UITZONDERING, met hun
   reden; test/runnersluiting.test.js speelt beide na. Wat daar niet staat, is
   open: een nieuwe lezing valt nooit stil weg.

   EN WAT EEN STARTER ALS KIND START (herstelronde 7). Een kind (spawn met
   `node --test x` of `node scripts/x.js`) is geen require. scripts/sabotage.js
   start zijn wachters zo, en hun sluiting leest scripts/plan.js
   (GITHUB_ACTIONS, GITHUB_RUN_ID), terwijl de rij van sabotage hier zonder
   lezing stond. KINDEREN zegt per starter waar hij zijn kinderen vandaan
   haalt, uit dezelfde bron als de starter zelf, en de sluiting volgt ze. Een
   starter start alleen als hij zelf draait: de rij of een starter start hem.
   Wie hem met require laadt (scripts/ci-keten.js leest STAPPEN), start niets.

   EEN LETTERLIJK KIND VOLGT DE SLUITING ZELF (tegenkeuring D3 ronde 1).
   check.js start mutatiecontract, servicecaps, language-proof en
   trust-evidence-plane, norm.js start keuring.js, nieuweroutes.js en
   scripts/lib/routes.js starten routekaart.js: met een letterlijk pad in de
   argumenten van spawn, exec, execFile of fork. Die stonden niet in KINDEREN,
   en een lezing van de runner in zo'n kind telde dan stil als lokaal. Nu volgt
   de sluiting elk bestand dat zo'n argument letterlijk noemt (gestart
   hieronder), in elk bestand van de sluiting, ook een toets. Dat faalt dicht:
   een kind dat met een eigen omgeving start, telt mee alsof het de omgeving
   van de runner krijgt, tenzij zijn starter in EIGEN_OMGEVING staat, met de
   code die het laat zien (tegenkeuring D3 ronde 2).

   WAT DIT NIET DOET. Een kind dat via een variabele start (een lijst stappen,
   een omhulsel als draai(cmd)), volgt de sluiting alleen als zijn starter in
   KINDEREN staat; de meetronde staat er (zijn STAPPEN en elk letterlijk pad in
   een draai([...])), scripts/release-gate.js,
   scripts/docker/start.js en scripts/pr-ready.js met zijn keuze uit de toetsen
   niet. scripts/bewijsladder.js zegt dat in zijn grens. Een naam die via een variabele wordt gelezen
   (`process.env[naam]`), ziet de meting niet. Een require in commentaar telt
   wel mee: dat maakt de sluiting groter en nooit kleiner.
   ========================================================================== */
const fs = require('fs');
const path = require('path');

const WORTEL = path.join(__dirname, '..', '..');

/* DE CODE ZONDER COMMENTAAR EN ZONDER TEKST. Een tekst blijft alleen staan als
   hij een sleutel is (`process.env['CI']`): elders is `'process.env.GITHUB_SHA'`
   een voorbeeld in een toets en geen lezing. Een sjabloon houdt zijn `${ }`.
   Wat deze lezer niet rond krijgt, geeft null; dan leest de meting de ruwe
   bron, en vindt hij eerder te veel dan te weinig. */
const REGEX_VOOR = /(?:^|[(,=:[!&|?{};+\-*%<>~^]|\.\.\.|(?<![\w$.])(?:return|typeof|case|do|else|in|of|void|delete|new|throw|yield|await))\s*$/;
function code(bron) {
  const s = String(bron);
  const n = s.length;
  const uit = [];
  let staart = '', i = 0;
  const stapel = [];
  const schrijf = t => { uit.push(t); staart = (staart + t).slice(-24); };
  const sjabloon = () => {
    for (;;) {
      if (i >= n) return false;
      const x = s[i];
      if (x === '\\') { i += 2; continue; }
      if (x === '`') { schrijf('`'); i++; return true; }
      if (x === '$' && s[i + 1] === '{') { schrijf('${'); i += 2; stapel.push('sjabloon'); return true; }
      i++;
    }
  };
  while (i < n) {
    const c = s[i], d = s[i + 1];
    if (c === '/' && d === '/') { while (i < n && s[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const e = s.indexOf('*/', i + 2); if (e < 0) return null; schrijf(' '); i = e + 2; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && s[j] !== c) { if (s[j] === '\\') j++; else if (s[j] === '\n') return null; j++; }
      if (j >= n) return null;
      schrijf(/[\w$)\]]\s*\[\s*$/.test(staart) ? s.slice(i, j + 1) : c + c);
      i = j + 1; continue;
    }
    if (c === '`') { schrijf('`'); i++; if (!sjabloon()) return null; continue; }
    if (c === '{') { stapel.push('blok'); schrijf(c); i++; continue; }
    if (c === '}') {
      const was = stapel.pop();
      schrijf(c); i++;
      if (was === 'sjabloon' && !sjabloon()) return null;
      continue;
    }
    if (c === '/' && REGEX_VOOR.test(staart)) {
      let j = i + 1, klasse = false;
      while (j < n) {
        const x = s[j];
        if (x === '\\') { j += 2; continue; }
        if (x === '\n') return null;
        if (klasse) { if (x === ']') klasse = false; } else if (x === '[') klasse = true; else if (x === '/') break;
        j++;
      }
      if (j >= n) return null;
      schrijf('/r/'); i = j + 1;
      while (i < n && /[a-z]/.test(s[i])) i++;
      continue;
    }
    // Een stuk gewone code in een keer, tot het volgende teken dat iets opent.
    let j = i + 1;
    while (j < n && !/[/"'`{}]/.test(s[j])) j++;
    schrijf(s.slice(i, j)); i = j;
  }
  return stapel.length ? null : uit.join('');
}

/* Per bestand een keer: welke bestanden het met een relatief pad laadt, en
   welke namen van de runner het leest. */
const KANDIDAAT = /\b(?:CI|GITHUB_[A-Z0-9_]+|RUNNER_[A-Z0-9_]+)\b/;
const bestanden = new Map();
function infoVan(wortel, pad) {
  const sleutel = wortel + '\0' + pad;
  if (bestanden.has(sleutel)) return bestanden.get(sleutel);
  let bron = null;
  try { bron = fs.readFileSync(path.join(wortel, pad), 'utf8'); } catch (e) { /* null: niet te lezen */ }
  let info = null;
  if (bron !== null) {
    const W = require('./werkstroom');
    const laadt = [...bron.matchAll(/\brequire\s*\(\s*(['"`])(\.{1,2}\/[^'"`\n]*)\1\s*\)/g)].map(m => m[2]);
    let namen = [];
    if (KANDIDAAT.test(bron)) {
      const c = code(bron);
      namen = [...W.omgevingsNamen(c === null ? bron : c)].filter(x => W.RUNNER_STANDAARD.has(x)).sort();
    }
    info = { laadt, namen, start: gestart(wortel, pad, bron) };
  }
  bestanden.set(sleutel, info);
  return info;
}
/* WAT EEN BESTAND LETTERLIJK ALS KIND START (tegenkeuring D3 ronde 1). De
   teksten in de argumenten van spawn, exec, execFile en fork (ook Sync) die een
   bestand hier noemen: een pad vanaf de wortel (`'scripts/x.js'`, `'node
   scripts/x.js --y'`), een naam naast het bestand (`path.join(__dirname,
   'x.js')`) of een naam na zijn map (`path.join(ROOT, 'scripts', 'x.js')`).
   Een tekst die geen bestand is, volgt niets; een woord dat op een starter
   lijkt (`re.exec(`), maakt de sluiting hooguit groter. */
const STARTER = /\b(?:spawn|spawnSync|exec|execSync|execFile|execFileSync|fork)\s*\(/g;
/* EEN KIND MET EEN EIGEN OMGEVING (tegenkeuring D3 ronde 2). Start een starter
   een kind met een env-object van letterlijke waarden, dan krijgt het kind de
   waarden van de runner niet, en beslist een lezing daarin niets over de rij.
   De toets van deze sluiting start de coturn-helper zo, met alleen PATH, HOME
   en een CI die de toets kiest; daardoor heette de rij van pr-ready in ci.yml
   een andere handeling, en dat was hij niet. Of een env-object geen waarde van
   de runner doorgeeft, is niet in het algemeen uit code af te leiden. Dus staat
   het per starter hier, met het aaneengesloten stuk code (zonder commentaar)
   dat de omgeving opbouwt en het kind daarmee start. Alleen een start BINNEN
   dat stuk volgt de sluiting niet. Staat het stuk er niet meer precies zo, of
   start het bestand het kind ook elders, dan volgt hij het wel (dicht falen);
   de toets van deze sluiting speelt dat na. De paden staan hieronder zonder
   hun .js en het haakje na spawnSync als \x28: gestart() leest ook deze bron,
   na elk woord dat op een starter lijkt, en zou een letterlijk pad of een start
   hier als kind volgen, in elke sluiting met dit bestand erin. */
const JS = '.js';
const EIGEN_OMGEVING = Object.freeze({
  ['test/runnersluiting.test' + JS]: Object.freeze({ kind: 'test/lib/coturn' + JS,
    waarom: 'de toets start coturn.js met alleen PATH, HOME en, als hij dat kiest, CI=true: de CI van de runner bereikt het kind niet',
    tekst: "    const env = { PATH: (metTurn ? path.join(nep, 'bin') + path.delimiter : '') + '/usr/bin:/bin', HOME: nep };\n    if (ci) env.CI = 'true';\n    const r = spawnSync\x28process.execPath, ['-e',\n      \"try { const c = require('./test/lib/coturn" + JS + "'); console.log(JSON.stringify({ h: c.HEEFT_COTURN, skip: !!c.opts.skip })); }\" +\n      \" catch (e) { console.log(JSON.stringify({ gooit: e.message })); }\"], { cwd: WORTEL, env, encoding: 'utf8' });" })
});
function eigenOmgeving(van, bron) {
  const r = EIGEN_OMGEVING[van];
  if (!r) return null;
  const waar = bron.indexOf(r.tekst);
  if (waar < 0 || !require('./bron').zonderCommentaar(bron).includes(r.tekst)) return null;
  return { kind: r.kind, van: waar, tot: waar + r.tekst.length };
}
const KINDPAD = /(?:^|[\s'"=}/])(?:\.\/)*((?:scripts|server|test)\/[^\s'"`$]+?\.c?js)(?![\w/.-])/g;
function bestaat(wortel, p) {
  try { return fs.statSync(path.join(wortel, p)).isFile(); } catch (e) { return false; }
}
function gestart(wortel, van, bron) {
  const uit = new Set();
  const eigen = eigenOmgeving(van, bron);
  for (const m of bron.matchAll(STARTER)) {
    const binnen = eigen && m.index >= eigen.van && m.index < eigen.tot;
    const teksten = [];
    let diep = 1, q = null, begin = 0;
    for (let i = m.index + m[0].length, tot = Math.min(bron.length, i + 4000); i < tot && diep > 0; i++) {
      const c = bron[i];
      if (q) { if (c === '\\') i++; else if (c === q) { teksten.push(bron.slice(begin, i)); q = null; } continue; }
      if (c === '"' || c === "'" || c === '`') { q = c; begin = i + 1; } else if ('([{'.includes(c)) diep++; else if (')]}'.includes(c)) diep--;
    }
    teksten.forEach((t, k) => {
      const kand = [...t.matchAll(KINDPAD)].map(x => x[1]);
      if (/^(?:\.\/)*[\w.-]+\.c?js$/.test(t)) {
        kand.push(path.posix.join(path.posix.dirname(van), t));
        if (k > 0 && /^[\w.-]+(?:\/[\w.-]+)*$/.test(teksten[k - 1])) kand.push(path.posix.join(teksten[k - 1], t));
      }
      for (const p of kand) if (!p.startsWith('../') && p !== van && !(binnen && p === eigen.kind) && bestaat(wortel, p)) uit.add(p);
    });
  }
  return [...uit].sort();
}
function oplossen(wortel, van, spec) {
  const basis = path.posix.normalize(path.posix.join(path.posix.dirname(van), spec));
  if (basis.startsWith('../')) return null;
  for (const k of [basis, basis + '.js', basis + '/index.js']) {
    if (!/\.c?js$/.test(k)) continue;
    try { if (fs.statSync(path.join(wortel, k)).isFile()) return k; } catch (e) { /* volgende vorm */ }
  }
  return null;
}
function sluiting(wortel, begin) {
  const gezien = new Set();
  const rij = [...begin];
  while (rij.length) {
    const p = rij.pop();
    if (gezien.has(p)) continue;
    const info = infoVan(wortel, p);
    if (!info) continue;
    gezien.add(p);
    for (const spec of info.laadt) {
      const q = oplossen(wortel, p, spec);
      if (q && !gezien.has(q)) rij.push(q);
    }
    for (const q of info.start) if (!gezien.has(q)) rij.push(q);
  }
  return gezien;
}

/* DE LOPERS: een script dat zelf toetsbestanden laadt. scripts/test-runner.js
   alle test/*.test.js, scripts/e2e.js alle test/*.e2e.js; met een letterlijke
   --bestanden= alleen die. Een --deel= laadt een deel, en de keten draait alle
   delen: dan telt de vereniging, dus alles. Een --bestanden= met een
   ketenwaarde erin ook. test/runnersluiting.test.js leest in de lopers na dat
   ze zo kiezen.

   DE WAARDE ZOALS DE LOPER HEM KRIJGT (tegenkeuring ronde 9). De lezer nam
   alles tot de eerste spatie, met de aanhalingstekens erbij: bij
   --bestanden="x.e2e.js" zocht hij een bestand met " in de naam, vond er
   geen, en dan laadde de rij niets, terwijl de shell de aanhalingstekens
   weghaalt en de loper precies dat bestand draait. Nu leest hij de woorden
   zoals de shell (woorden hieronder). Een variabele of een subshell in de
   waarde ($, `) kan de meting niet weten, en dan telt alles: onbekend is niet
   leeg. Een lijst zonder naam ook, want dan kiest de loper zelf alles. Een
   selectie die geen bestand vindt, laadt niets: de loper stopt dan met
   "geen testbestanden geselecteerd" (exitcode 2), in de keten net zo. */
const LOPERS = Object.freeze({
  'scripts/test-runner.js': { eind: '.test.js', vul: n => (n.endsWith('.test.js') ? n : n + '.test.js') },
  'scripts/e2e.js': { eind: '.e2e.js', vul: n => n }
});
/* De woorden van een opdracht na de aanhalingstekens en de backslash van de
   shell. Een expressie van de keten wordt `$`: GitHub vult hem in voor de
   shell hem leest, ook tussen enkele aanhalingstekens. */
function woorden(tekst) {
  const s = String(tekst || '').replace(/\$\{\{[\s\S]*?\}\}/g, '$');
  const uit = [];
  let w = null, q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q === "'") { if (c === "'") q = null; else w += c; continue; }
    if (q === '"') {
      if (c === '"') q = null;
      else if (c === '\\' && '"\\$`'.includes(s[i + 1] || '')) w += s[++i];
      else w += c;
      continue;
    }
    if (c === '\\' && i + 1 < s.length) { w = (w || '') + s[++i]; continue; }
    if (c === "'" || c === '"') { q = c; w = w || ''; continue; }
    if (/\s/.test(c)) { if (w !== null) uit.push(w); w = null; continue; }
    w = (w || '') + c;
  }
  if (w !== null) uit.push(w);
  return uit;
}
function geladenDoor(wortel, loper, tekst) {
  const l = LOPERS[loper];
  let alle = [];
  try { alle = fs.readdirSync(path.join(wortel, 'test')).filter(n => n.endsWith(l.eind)).sort(); } catch (e) { /* geen toetsmap */ }
  const alles = alle.map(n => 'test/' + n);
  const w = woorden(tekst).find(x => x.startsWith('--bestanden='));
  const waarde = w === undefined ? '' : w.slice('--bestanden='.length);
  if (/[$`]/.test(waarde)) return alles;
  const wil = new Set(waarde.split(',').map(x => path.posix.basename(x.trim())).filter(Boolean).map(l.vul));
  return wil.size ? alle.filter(n => wil.has(n)).map(n => 'test/' + n) : alles;
}

/* DE KINDEREN, per starter, uit dezelfde bron als de starter ze kiest:
     scripts/sabotage.js       de wachters van het wetboek (WETTEN.json): een
                               toets of e2e met `node --test`, `check` is
                               scripts/check.js, `script` de scripts in zijn
                               opdracht (sabotage.js, draai);
     scripts/registerklopt.js  de toetsbestanden die vind() kiest;
     scripts/pr-ready.js       de scripts van STAPPEN in
                               scripts/lib/pr-voorbereiding.js (--voorbereiding);
     scripts/pgtoetsen.js      de toetsbestanden van TOETSEN in
                               scripts/lib/pg-toetslijst.js;
     scripts/meetronde.js      de scripts van STAPPEN (cmd), en voor een stap
                               zonder cmd het script met zijn id, dat de ronde
                               zelf met draai() start (de poortwacht); en elk
                               letterlijk pad in een draai([...]) van de ronde
                               (kaart.js en bewijs.js na de metingen,
                               tegenkeuring D3 ronde 2).
   pr-ready start daarnaast een keuze uit de toetsen (het plan van de
   geraakte toetsen); die hangt van de wijziging af en volgt de sluiting niet.
   scripts/dekking.js start de hele suite alleen zonder --lees, en elke rij
   in de werkstromen geeft --lees mee; de toets zakt als dat verandert.
   test/runnersluiting.test.js leest na dat ze zo kiezen. Een bron die niet te
   lezen is, laat de meting zakken: onbekend is niet leeg. */
const PAD = /(?:^|[\s'"=])(?:\.\/)*((?:scripts|server|test)\/[^\s'"]+\.c?js)\b/g;
const KINDEREN = Object.freeze({
  'scripts/sabotage.js': () => {
    /* De lezer van sabotage.js zelf (wetboek.lees); niet te lezen gooit hij. */
    const Wb = require('./wetboek');
    const boek = Wb.lees().boek;
    const uit = new Set();
    for (const wet of boek.wetten || []) for (const x of (wet.sabotage && wet.sabotage.wachters) || []) {
      const w = Wb.ontleedWachter(x);
      if (!w) continue;
      if (w.soort === 'check') uit.add('scripts/check.js');
      else if (w.soort === 'script') for (const m of w.doel.matchAll(PAD)) uit.add(m[1]);
      else uit.add(w.doel.replace(/^(?:\.\/)+/, ''));
    }
    return [...uit].sort();
  },
  'scripts/registerklopt.js': wortel => require('../registerklopt').vind(path.join(wortel, 'test')).map(n => 'test/' + n),
  'scripts/pr-ready.js': () => require('./pr-voorbereiding').STAPPEN.map(s => s.script),
  'scripts/pgtoetsen.js': () => require('./pg-toetslijst').TOETSEN.slice(),
  'scripts/meetronde.js': () => {
    const bron = fs.readFileSync(require.resolve('../meetronde'), 'utf8');
    const zelf = [...bron.matchAll(/\bdraai\(\s*\[\s*(['"`])([^'"`\n]+)\1/g)].map(m => m[2]).filter(p => /\.c?js$/.test(p));
    return [...new Set(require('../meetronde').STAPPEN.map(s => (s.cmd ? s.cmd[0] : 'scripts/' + s.id + '.js')).concat(zelf))].sort();
  }
});
/* De sluiting van wat de rij start: het begin, en de kinderen van elke starter
   die daarin staat of die een starter start, tot er niets bijkomt. */
function metKinderen(wortel, begin) {
  const alle = new Set(begin);
  const rij = [...begin];
  while (rij.length) {
    const p = rij.pop();
    if (!KINDEREN[p]) continue;
    for (const k of KINDEREN[p](wortel)) if (!alle.has(k)) { alle.add(k); rij.push(k); }
  }
  return sluiting(wortel, [...alle]);
}

/* De teksten die de rij uitvoert: de opdracht, wat npm ervan maakt (met de
   haken), en een `npm run x` of `npm test` die als argument van een omhulsel
   staat. */
function tekstenVan(gat) {
  const W = require('./werkstroom');
  const scripts = W.pakketScriptsVan(gat.basis || '');
  const begin = [gat.opdracht, gat.opgelost].filter(Boolean).map(String);
  const gezien = new Set();
  const rij = [...begin];
  while (rij.length && gezien.size < 400) {
    const t = rij.shift();
    if (gezien.has(t)) continue;
    gezien.add(t);
    for (const m of t.matchAll(/(?:^|[\s'"])(npm\s+(?:run(?:-script)?\s+[\w:.-]+|test|t|tst)(?=\s|$|['"]))/g))
      for (const b of W.bladerenVan(m[1], scripts)) if (!gezien.has(b)) rij.push(b);
  }
  return [...gezien];
}
function beginVan(gat, wortel) {
  const uit = new Set();
  const teksten = tekstenVan(gat);
  for (const t of teksten)
    for (const m of t.matchAll(PAD))
      uit.add(gat.basis ? path.posix.join(gat.basis, m[1]) : m[1]);
  for (const loper of Object.keys(LOPERS)) {
    if (!uit.has(loper)) continue;
    const tekst = teksten.filter(t => t.includes(loper) || t === gat.opdracht).join(' ');
    for (const b of geladenDoor(wortel, loper, tekst)) uit.add(b);
  }
  return [...uit].sort();
}

/* WAT EEN LEZING NIET BESLIST, met de hand en met een reden. Elke regel is een
   bewering over een bestand, en test/runnersluiting.test.js speelt hem na:
   coturn.js met en zonder CI, met en zonder turnserver; meetbron.js met en
   zonder GITHUB_ACTIONS. */
const UITZONDERING = Object.freeze({
  'test/lib/coturn.js': Object.freeze({
    CI: Object.freeze({ soort: 'voorwaarde', programma: 'turnserver', pakket: 'coturn',
      waarom: 'CI beslist alleen als turnserver ontbreekt: dan gooit het bestand in de keten en slaat het hier over' })
  }),
  'scripts/lib/meetbron.js': Object.freeze({
    GITHUB_ACTIONS: Object.freeze({ soort: 'etiket',
      waarom: 'alleen het etiket ci of lokaal in de bron van de duurmeting; de loper kiest er niets mee' })
  })
});

/* De pakketten die een job met apt neerzet, uit zijn stappen. */
function aptPakketten(stappen) {
  const uit = new Set();
  for (const s of stappen || []) {
    if (!s || typeof s.run !== 'string') continue;
    for (const m of s.run.matchAll(/apt(?:-get)?\s+install\b([^\n&|;]*)/g))
      for (const w of m[1].trim().split(/\s+/)) if (w && !w.startsWith('-')) uit.add(w);
  }
  return uit;
}

/* Het oordeel voor een rij: `open` (lezingen die niemand heeft nagegaan),
   `beslist` (een voorwaarde die in deze job beslist) en `voorzieningen` (het
   programma dat een voorwaarde hier vraagt). `pakketten` zijn die van de job
   van de rij. */
const uitkomsten = new Map();
function vanGat(gat, pakketten, opties) {
  const wortel = (opties && opties.wortel) || WORTEL;
  const begin = beginVan(gat, wortel);
  const sleutel = wortel + '\0' + begin.join('\n');
  let lezingen = uitkomsten.get(sleutel);
  if (!lezingen) {
    lezingen = [];
    for (const p of [...metKinderen(wortel, begin)].sort())
      for (const naam of infoVan(wortel, p).namen) lezingen.push({ bestand: p, naam });
    uitkomsten.set(sleutel, lezingen);
  }
  const open = [], beslist = [], voorzieningen = new Set();
  for (const l of lezingen) {
    const u = (UITZONDERING[l.bestand] || {})[l.naam];
    if (!u) { open.push(l); continue; }
    if (u.soort === 'etiket') continue;
    if (pakketten && pakketten.has(u.pakket)) voorzieningen.add('programma:' + u.programma);
    else beslist.push(Object.assign({}, l, { programma: u.programma, pakket: u.pakket, waarom: u.waarom }));
  }
  return { open, beslist, voorzieningen: [...voorzieningen].sort() };
}

/* Voor een reden: `bestand (NAAM, NAAM)` per bestand. */
function tekst(lezingen) {
  const per = new Map();
  for (const l of lezingen) per.set(l.bestand, (per.get(l.bestand) || []).concat([l.naam]));
  return [...per].map(([b, namen]) => b + ' (' + namen.join(', ') + ')').join(', ');
}

module.exports = { code, sluiting, metKinderen, geladenDoor, beginVan, vanGat, aptPakketten, tekst, woorden, LOPERS, KINDEREN, UITZONDERING, EIGEN_OMGEVING };
