'use strict';
/* De stand van de vertrouwensankers, voor scripts/check.js (regel 54) en voor
   scripts/productie-status.js. Wat een anker NU is, zegt release-trust.js. Dit
   bestand kijkt naar vier dingen die daar niet te zien zijn.

   1. HET GAT STAAT ERBIJ. Een rol zonder tweede anker tekent nog met alleen
      Ed25519. Dat mag, maar niet zwijgend.
   2. DE RATEL GELDT OOK VOOR GIT. Dat een rol twee handtekeningen vraagt, hangt
      aan een bestand in deploy/. Wie dat bestand weghaalt, zet de rol stil terug
      op een. Een tweede anker mag dus vervangen worden en niet verdwijnen zolang
      het eerste er nog staat.
   3. ELKE TEKENSTAP KRIJGT BEIDE SECRETS. Staat het tweede BUILD-anker er en mist
      een stap in een workflow het tweede secret, dan stopt de release pas als hij
      al loopt. Hier valt het bij de pull request op, met de naam van de stap.
   4. IEDERE ONDERTEKENAAR HEEFT EIGEN SLEUTELS. Release-trust.js vergelijkt de drie
      releaserollen. De meetrunner en het auditanker lezen hun anker zelf, dus dat
      zij niemands sleutel delen is alleen hier te zien. Een half auditanker is er
      geen: dat boek kent geen stand met een sleutel. */
const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const trust = require('../../server/config/release-trust');
const runnerTrust = require('../../server/config/evidence-runner-trust');
const auditSleutels = require('../../server/kern/auditboek/sleutels');

const TWEEDE = '.mldsa87.pub';
const RUNNER = /^evidence-runner-(v[1-9][0-9]{0,3})\.pub$/;
// lstat en niet exists: een link die nergens heen wijst, staat er ook.
const staatEr = (root, rel) => Boolean(fs.lstatSync(path.join(root, rel), { throwIfNoEntry:false }));

/* Waarmee iedere ondertekenaar nu tekent, en het gat in woorden. De meetrunner hoort
   erbij: zijn handtekening staat onder het externe dossier. Zonder runneranker is er
   geen runner, en dat is geen gat. `fout` noemt elk anker dat er staat en niet deugt. */
function handtekeningen(root) {
  const uit = { rollen:null, meetrunner:null }, gaten = [], fouten = [];
  try {
    const ankers = trust.anchors(root);
    uit.rollen = Object.fromEntries(Object.entries(ankers).map(([naam, a]) => [naam, a.algoritme]));
    gaten.push(trust.gat(ankers));
  } catch (e) { fouten.push(e.message); }
  const runner = meetrunner(root);
  if (runner) { uit.meetrunner = runner.algoritme; gaten.push(runner.gat); fouten.push(runner.fout); }
  return { ...uit, gat:gaten.filter(Boolean).join('; '), ...(fouten.some(Boolean) ? { fout:fouten.filter(Boolean).join(' ') } : {}) };
}
/* `wie` is een lijst [naam, vingerafdrukken]. */
function gedeeldeSleutels(wie) {
  const van = new Map(), klachten = [];
  for (const [naam, afdrukken] of wie) for (const { algoritme, sha256 } of afdrukken) {
    if (van.has(sha256)) klachten.push(van.get(sha256) + ' en ' + naam + ' delen een ' + algoritme + '-sleutel; dan kan de een tekenen als de ander');
    else van.set(sha256, naam);
  }
  return klachten;
}

function nieuwsteRunner(root) {
  let namen;
  try { namen = fs.readdirSync(path.join(root, 'deploy')); } catch { return null; }
  const versies = namen.map(n => RUNNER.exec(n)).filter(Boolean).map(m => m[1]);
  return versies.sort((a, b) => Number(b.slice(1)) - Number(a.slice(1)))[0] || null;
}
/* De nieuwste versie van de meetrunner, of null als er geen is. */
function meetrunner(root) {
  const versie = nieuwsteRunner(root);
  if (!versie) return null;
  try {
    const { anker } = runnerTrust.laad(root, versie);
    return { versie, anker, algoritme:anker.algoritme, fout:'',
      gat:anker.hybride ? '' : 'de externe meetrunner ' + versie + ' tekent nog alleen met Ed25519 (zie deploy/EVIDENCE-RUNNER.md)' };
  } catch (e) { return { versie, anker:null, algoritme:null, gat:'', fout:e.message }; }
}

/* Alle tweede ankers die ooit in deze geschiedenis gecommit zijn. `null` met een
   reden als dat niet te zien is: dan is er niets vastgesteld, ook geen "in orde". */
function ooitGecommit(root) {
  const git = (...a) => cp.spawnSync('git', a, { cwd:root, encoding:'utf8', maxBuffer:16 * 1024 * 1024 });
  const ondiep = git('rev-parse', '--is-shallow-repository');
  if (ondiep.error || ondiep.status !== 0) return { paden:null, reden:'er is hier geen git-geschiedenis' };
  // -m: zonder die vlag toont git van een samenvoeging geen bestanden, en een anker dat
  // pas IN de samenvoeging ontstond, heeft er dan nooit gestaan.
  const uit = git('log', '--full-history', '-m', '--no-renames', '--diff-filter=A', '--format=', '--name-only', 'HEAD', '--', 'deploy/*' + TWEEDE);
  if (uit.status !== 0) return { paden:null, reden:'de git-geschiedenis is niet te lezen' };
  return { paden:[...new Set(uit.stdout.split('\n').filter(Boolean))],
    reden:ondiep.stdout.trim() === 'true' ? 'de git-geschiedenis is hier afgekapt' : '' };
}

/* De stappen die `secret` krijgen maar `tweede` niet. Alles voor de eerste stap (env
   van de job of het workflow) is een blok. Een regel in commentaar of zonder waarde
   geeft niets, dus die telt niet. */
function stappenZonder(tekst, secret, tweede) {
  const krijgt = (blok, naam) => new RegExp('^[ \\t]*' + naam + ':[ \\t]*[^\\s#]', 'm').test(blok);
  return tekst.split(/^(?=\s*- (?:name|uses|run|id|if|env):)/m).filter(blok => krijgt(blok, secret) && !krijgt(blok, tweede))
    .map(blok => (/- name:\s*(.+)/.exec(blok) || [])[1] || 'een stap zonder naam');
}
function workflowKlachten(root) {
  const map = path.join(root, '.github', 'workflows'), rol = trust.ROLES.BUILD;
  if (!fs.existsSync(map)) return [];
  return fs.readdirSync(map).filter(n => /\.ya?ml$/.test(n)).sort().flatMap(n =>
    stappenZonder(fs.readFileSync(path.join(map, n), 'utf8'), rol.secret, rol.hybride.secret).map(stap =>
      n + ', stap "' + stap + '": krijgt wel ' + rol.secret + ' maar niet ' + rol.hybride.secret + ', terwijl BUILD twee handtekeningen vraagt'));
}

/* { aanwezig, klachten, meldingen }. Een klacht laat de controle zakken, een
   melding zegt wat er nog openstaat of hier niet te zien is. */
function stand(root) {
  const klachten = [], meldingen = [], wie = [], rollen = Object.values(trust.ROLES);
  const aanwezig = rollen.some(r => staatEr(root, r.publicFile) || staatEr(root, r.hybride.publicFile));
  if (aanwezig) {
    try {
      const ankers = trust.anchors(root);
      for (const [naam, anker] of Object.entries(ankers)) wie.push([naam, anker.vingerafdrukken]);
      meldingen.push(trust.gat(ankers));
    } catch (e) { klachten.push(e.message); }
  }
  if (staatEr(root, trust.ROLES.BUILD.hybride.publicFile)) klachten.push(...workflowKlachten(root));

  const runner = meetrunner(root), ooit = ooitGecommit(root), half = runner && runner.anker && !runner.anker.hybride;
  if (runner) { klachten.push(runner.fout); meldingen.push(runner.gat); }
  if (runner && runner.anker) wie.push(['de meetrunner ' + runner.versie, runner.anker.vingerafdrukken]);
  if (auditSleutels.BESTANDEN.some(rel => staatEr(root, rel))) {
    const { publiek, reden } = auditSleutels.laadPubliek({}, root);
    if (publiek) wie.push(['het auditanker', publiek.sleutels]);
    else klachten.push('het auditanker vraagt twee publieke sleutels. ' + reden);
  }
  klachten.push(...gedeeldeSleutels(wie));
  for (const rel of ooit.paden || []) {
    const eerste = rel.slice(0, -TWEEDE.length) + '.pub';
    if (!staatEr(root, rel) && staatEr(root, eerste))
      klachten.push(rel + ' is weggehaald terwijl ' + eerste + ' er nog staat: dan telt een handtekening weer alleen. Zet het terug of vervang het (deploy/TRUST.md)');
  }
  if (half && (ooit.paden || []).some(rel => RUNNER.test(path.basename(rel).replace(TWEEDE, '.pub'))))
    klachten.push('de externe meetrunner ' + runner.versie + ' heeft alleen een Ed25519-anker, terwijl een eerdere versie er twee had');
  if (ooit.reden) meldingen.push(ooit.reden + ': of er ooit een tweede anker is weggehaald, is niet na te gaan');
  return { aanwezig, klachten:klachten.filter(Boolean), meldingen:meldingen.filter(Boolean) };
}

module.exports = { handtekeningen, stand, stappenZonder };
