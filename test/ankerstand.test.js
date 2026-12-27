'use strict';
/* De stand van de vertrouwensankers (scripts/lib/ankerstand.js), zoals
   scripts/check.js regel 54 en scripts/productie-status.js hem tonen. Met echte
   sleutels, een echte git-geschiedenis en het echte workflowbestand. Dit leest
   alleen ankers en tekent niets, dus het loopt op elke Node hetzelfde. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');
const { stand, handtekeningen, stappenZonder } = require('../scripts/lib/ankerstand');
const trust = require('../server/config/release-trust');
const { trustFixture, tweedeAnkers } = require('./release-trust-fixture');
const { ed25519, losAnker, pem } = require('./lib/hybride-sleutels');

const BRON = path.join(__dirname, '..');
const TWEEDE = naam => trust.ROLES[naam].hybride.publicFile;

function boom(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ankerstand-'));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  const keys = trustFixture(root);
  const git = (...a) => { const r = spawnSync('git', a, { cwd:root, encoding:'utf8' }); assert.equal(r.status, 0, a.join(' ') + ': ' + r.stderr); return r.stdout; };
  const leg = () => { git('add', '-A'); git('-c', 'user.name=Ankerstand', '-c', 'user.email=ankerstand@example.invalid', 'commit', '--quiet', '--allow-empty', '-m', 'stand'); };
  const zet = (rel, inhoud) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive:true }); fs.writeFileSync(path.join(root, rel), inhoud); };
  git('init', '--quiet'); leg();
  return { root, keys, git, leg, zet, weg:rel => fs.rmSync(path.join(root, rel)) };
}

test('een rol met een anker is geen fout, maar wordt met naam genoemd', t => {
  const { root, keys } = boom(t);
  assert.deepEqual(stand(root), { aanwezig:true, klachten:[],
    meldingen:['nog alleen Ed25519, zonder ML-DSA-87-anker: BUILD, EVIDENCE, PROMOTION (zie deploy/TRUST.md)'] });
  tweedeAnkers(root, keys, ['BUILD']);
  assert.match(stand(root).meldingen[0], /ML-DSA-87-anker: EVIDENCE, PROMOTION/);
  assert.deepEqual(handtekeningen(root).rollen, { BUILD:'ed25519+ml-dsa-87', EVIDENCE:'ed25519', PROMOTION:'ed25519' });
  tweedeAnkers(root, keys, ['EVIDENCE', 'PROMOTION']);
  assert.deepEqual(stand(root), { aanwezig:true, klachten:[], meldingen:[] });
  assert.equal(handtekeningen(root).gat, '');
});

test('een beschadigd of los tweede anker laat de controle zakken', t => {
  const { root, zet, weg } = boom(t);
  zet(TWEEDE('EVIDENCE'), 'geen sleutel');
  assert.match(stand(root).klachten[0], /ML-DSA-87-vertrouwensanker is ongeldig: evidence-sleutel\.mldsa87\.pub/);
  assert.match(handtekeningen(root).fout, /evidence-sleutel\.mldsa87\.pub/);
  for (const rol of Object.values(trust.ROLES)) weg(rol.publicFile);
  const los = stand(root);
  assert.equal(los.aanwezig, true, 'een tweede anker zonder eerste is geen "nog geen bootstrap"');
  assert.match(los.klachten[0], /Ed25519-vertrouwensanker ontbreekt/);
});

test('een gecommit tweede anker mag vervangen worden en niet verdwijnen', t => {
  const { root, keys, leg, zet, weg } = boom(t), rel = TWEEDE('PROMOTION');
  tweedeAnkers(root, keys); leg();
  zet(rel, losAnker()); leg();
  assert.deepEqual(stand(root).klachten, [], 'vervangen is rotatie');
  weg(rel);
  const klacht = /deploy\/promotie-sleutel\.mldsa87\.pub is weggehaald terwijl deploy\/promotie-sleutel\.pub er nog staat/;
  assert.match(stand(root).klachten.join(), klacht, 'ook voor het gecommit is');
  leg();
  assert.match(stand(root).klachten.join(), klacht);
});

/* Git toont van een samenvoeging uit zichzelf geen bestanden. */
test('ook een tweede anker dat pas in een samenvoeging ontstond, mag niet verdwijnen', t => {
  const { root, leg, zet, weg, git } = boom(t), rel = TWEEDE('BUILD'), hoofd = git('branch', '--show-current').trim();
  git('checkout', '--quiet', '-b', 'zij'); zet('zij.txt', 'zij'); leg();
  git('checkout', '--quiet', hoofd); zet('hoofd.txt', 'hoofd'); leg();
  git('-c', 'user.name=Ankerstand', '-c', 'user.email=ankerstand@example.invalid', 'merge', '--quiet', '--no-commit', '--no-ff', 'zij');
  zet(rel, losAnker()); leg();
  assert.equal(git('rev-list', '--min-parents=2', '--count', 'HEAD').trim(), '1', 'het anker hoort in een echte samenvoeging te ontstaan');
  weg(rel); leg();
  assert.match(stand(root).klachten.join(), /release-sleutel\.mldsa87\.pub is weggehaald/);
});

/* Git noemt dat een verplaatsing en geen toevoeging; het anker heeft er wel gestaan. */
test('ook een tweede anker dat door hernoemen ontstond, mag niet verdwijnen', t => {
  const { root, leg, zet, weg, git } = boom(t), rel = TWEEDE('EVIDENCE');
  zet('deploy/concept.mldsa87.pub', losAnker()); leg();
  git('mv', 'deploy/concept.mldsa87.pub', rel); leg();
  assert.deepEqual(stand(root).klachten, [], 'het concept hoorde bij geen enkel eerste anker');
  weg(rel); leg();
  assert.match(stand(root).klachten.join(), /evidence-sleutel\.mldsa87\.pub is weggehaald/);
});

test('is de geschiedenis er niet of is zij afgekapt, dan staat dat erbij', t => {
  const { root, keys, leg, weg } = boom(t);
  tweedeAnkers(root, keys); leg(); weg(TWEEDE('BUILD')); leg(); leg();
  assert.match(stand(root).klachten.join(), /release-sleutel\.mldsa87\.pub is weggehaald/);
  const ondiep = path.join(root, 'ondiep');
  assert.equal(spawnSync('git', ['clone', '--quiet', '--depth=1', pathToFileURL(root).href, ondiep]).status, 0);
  const kort = stand(ondiep);
  assert.deepEqual(kort.klachten, []);
  assert.match(kort.meldingen.join('\n'), /afgekapt: of er ooit een tweede anker is weggehaald, is niet na te gaan/);
  fs.rmSync(path.join(root, '.git'), { recursive:true });
  assert.match(stand(root).meldingen.join('\n'), /geen git-geschiedenis: of er ooit/);
});

test('de meetrunner: een versie met een sleutel wordt genoemd, en is geen weg terug', t => {
  const { root, leg, zet, weg } = boom(t), runner = v => 'deploy/evidence-runner-' + v;
  zet(runner('v1.pub'), pem(ed25519().publicKey));
  assert.match(stand(root).meldingen.join('\n'), /meetrunner v1 tekent nog alleen met Ed25519/);
  zet(runner('v1.mldsa87.pub'), losAnker()); leg();
  assert.doesNotMatch(stand(root).meldingen.join('\n'), /meetrunner/);
  // Intrekken mag: dan is die versie helemaal weg. Terug naar een sleutel mag niet.
  weg(runner('v1.pub')); weg(runner('v1.mldsa87.pub')); leg();
  assert.deepEqual(stand(root).klachten, []);
  zet(runner('v2.pub'), pem(ed25519().publicKey)); leg();
  assert.match(stand(root).klachten.join(), /meetrunner v2 heeft alleen een Ed25519-anker, terwijl een eerdere versie er twee had/);
  zet(runner('v2.mldsa87.pub'), losAnker()); leg();
  assert.deepEqual(stand(root).klachten, []);
});

test('een half auditanker is een klacht; geen auditanker is hier geen fout', t => {
  const { root, zet, weg } = boom(t), [eerste, tweede] = require('../server/kern/auditboek/sleutels').BESTANDEN;
  assert.deepEqual(stand(root).klachten, [], 'de productiestart weigert dan al');
  zet(eerste, pem(ed25519().publicKey));
  assert.match(stand(root).klachten.join(), /auditanker vraagt twee publieke sleutels\. .*audit-anker\.mldsa87\.pub/);
  zet(tweede, losAnker());
  assert.deepEqual(stand(root).klachten, []);
  weg(eerste);
  assert.match(stand(root).klachten.join(), /auditanker vraagt twee publieke sleutels\. .*audit-anker\.pub/);
});

test('de meetrunner en het auditanker delen met niemand een sleutel, in geen van beide stelsels', t => {
  const { root, keys, zet } = boom(t), lees = rel => fs.readFileSync(path.join(root, rel), 'utf8');
  tweedeAnkers(root, keys);
  const audit = require('../server/kern/auditboek/sleutels').BESTANDEN, runner = ['deploy/evidence-runner-v1.pub', 'deploy/evidence-runner-v1.mldsa87.pub'];
  const eigen = () => { for (const [ed, ml] of [audit, runner]) { zet(ed, pem(ed25519().publicKey)); zet(ml, losAnker()); } };
  eigen();
  assert.deepEqual(stand(root).klachten, []);
  for (const [rel, bron, tekst] of [
    [audit[0], trust.ROLES.BUILD.publicFile, /^BUILD en het auditanker delen een ed25519-sleutel; dan kan de een tekenen als de ander$/],
    [audit[1], TWEEDE('PROMOTION'), /^PROMOTION en het auditanker delen een ml-dsa-87-sleutel/],
    [runner[0], trust.ROLES.EVIDENCE.publicFile, /^EVIDENCE en de meetrunner v1 delen een ed25519-sleutel/],
    [runner[1], TWEEDE('EVIDENCE'), /^EVIDENCE en de meetrunner v1 delen een ml-dsa-87-sleutel/],
    [audit[1], runner[1], /^de meetrunner v1 en het auditanker delen een ml-dsa-87-sleutel/]]) {
    zet(rel, lees(bron));
    const { klachten } = stand(root);
    assert.equal(klachten.length, 1, klachten.join()); assert.match(klachten[0], tekst);
    eigen();
  }
});

test('vraagt BUILD twee handtekeningen, dan moet elke tekenstap in de workflows beide secrets krijgen', t => {
  const { root, keys, zet } = boom(t), rol = trust.ROLES.BUILD, map = path.join(BRON, '.github', 'workflows');
  const bestanden = fs.readdirSync(map).filter(n => fs.readFileSync(path.join(map, n), 'utf8').includes(rol.secret));
  assert.deepEqual(bestanden.sort(), ['release-image.yml', 'release-native.yml']);
  const regel = /^( *)RTG_RELEASE_SIGN_KEY: .*$/gm, extra = '$1RTG_RELEASE_SIGN_KEY_PQ: ${{ secrets.RTG_RELEASE_SIGN_KEY_PQ }}';
  // De echte workflows, eerst ontdaan van een eventueel al toegevoegde tweede regel.
  const zonder = n => fs.readFileSync(path.join(map, n), 'utf8').replace(/^ *RTG_RELEASE_SIGN_KEY_PQ: .*\n/gm, '');
  const leg = f => bestanden.forEach(n => zet('.github/workflows/' + n, f(zonder(n))));
  leg(x => x);
  assert.deepEqual(stand(root).klachten, [], 'zonder tweede anker is er niets te eisen');
  tweedeAnkers(root, keys);
  const aantal = bestanden.reduce((n, b) => n + zonder(b).match(regel).length, 0), klachten = stand(root).klachten;
  assert.equal(klachten.length, aantal);
  assert.equal(aantal, 6);
  assert.match(klachten[0], /^release-image\.yml, stap "Ondertekeningsrollen vóór bouw bewijzen": krijgt wel RTG_RELEASE_SIGN_KEY maar niet RTG_RELEASE_SIGN_KEY_PQ/);
  leg(x => x.replace(regel, '$&\n' + extra));
  assert.deepEqual(stand(root).klachten, []);
  leg(x => x.replace(regel, '$&\n' + extra.replace('$1', '$1# ')));
  assert.equal(stand(root).klachten.length, aantal, 'een regel in commentaar geeft geen secret');
  let n = 0;
  leg(x => x.replace(regel, (r, inspringing) => ++n === 4 ? r : r + '\n' + extra.replace('$1', inspringing)));
  assert.deepEqual(stand(root).klachten.map(k => /stap "([^"]+)"/.exec(k)[1]), ['Artefact (digest en image-id) ondertekend vastleggen']);
});

test('ook een secret boven de stappen telt, en een leeg secret niet', () => {
  const beoordeel = t => stappenZonder(t, 'A_KEY', 'A_KEY_PQ');
  assert.deepEqual(beoordeel('env:\n  A_KEY: x\n  A_KEY_PQ: y\njobs:\n  a:\n    steps:\n      - name: bouw\n        run: x\n'), []);
  assert.deepEqual(beoordeel('env:\n  A_KEY: x\njobs:\n  a:\n    steps:\n      - name: bouw\n'), ['een stap zonder naam']);
  assert.deepEqual(beoordeel('steps:\n  - name: bouw\n    env:\n      A_KEY: x\n      A_KEY_PQ:\n  - uses: iets\n'), ['bouw']);
});

// Wat er op het scherm komt, staat in test/signing-repetitie.test.js, als proces.
test('het rapport van de productiestatus noemt per rol waarmee zij tekent', t => {
  const { root, keys, zet } = boom(t), { maak } = require('../scripts/productie-status');
  fs.mkdirSync(path.join(root, 'test'));
  assert.deepEqual(maak(root).handtekeningen, { rollen:{ BUILD:'ed25519', EVIDENCE:'ed25519', PROMOTION:'ed25519' },
    meetrunner:null, gat:'nog alleen Ed25519, zonder ML-DSA-87-anker: BUILD, EVIDENCE, PROMOTION (zie deploy/TRUST.md)' });
  tweedeAnkers(root, keys);
  assert.equal(maak(root).handtekeningen.gat, '');
  // Drie rollen met twee sleutels, en een meetrunner met een: dan is er nog een gat.
  zet('deploy/evidence-runner-v1.pub', pem(ed25519().publicKey));
  assert.deepEqual([maak(root).handtekeningen.meetrunner, maak(root).handtekeningen.gat],
    ['ed25519', 'de externe meetrunner v1 tekent nog alleen met Ed25519 (zie deploy/EVIDENCE-RUNNER.md)']);
  zet('deploy/evidence-runner-v1.mldsa87.pub', losAnker());
  assert.deepEqual([maak(root).handtekeningen.meetrunner, maak(root).handtekeningen.gat], ['ed25519+ml-dsa-87', '']);
  zet('deploy/evidence-runner-v1.mldsa87.pub', '');
  assert.match(maak(root).handtekeningen.fout, /ML-DSA-87-vertrouwensanker is ongeldig: evidence-runner-v1\.mldsa87\.pub/);
});
