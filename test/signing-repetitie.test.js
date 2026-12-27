'use strict';
/* DE GENERALE REPETITIE VAN SIGNING (deploy/TRUST.md, "Repetities gebruiken
   uitsluitend geisoleerde synthetische testidentiteiten").

   De losse stukken hadden al toetsen, elk met een stub waar de rest van de
   keten had moeten zitten: imageherkomst tekent, live-kandidaat controleert,
   productie-promotie weigert een build-sleutel. Wat nog NOOIT had gelopen is de
   keten zoals .github/workflows/release-image.yml hem draait: de scripts als
   PROCES, met de sleutel in een omgevingsvariabele en de ankers als bestanden
   in een gecommitte boom, waarbij de uitvoer van de ene stap de invoer van de
   volgende is. Er is nul keer een release doorheen gegaan, dus de eerste echte
   tag zou ook de eerste keer zijn dat deze stappen elkaar zien.

   Wat hier wel en niet bewezen wordt:
   - WEL: de stappen van de workflow, in die volgorde en met die vlaggen,
     sluiten op elkaar aan; drie gescheiden rollen, en een sleutel van de
     verkeerde rol of zonder anker stopt de keten voor er iets ontstaat.
   - NIET: docker. De pakketlijst komt uit een vast bestand (--pakketten) in
     plaats van uit een gebouwd image, en de digests zijn synthetisch. Wat een
     echte registry teruggeeft, bewijst pas de eerste echte tag.
   - NIET: de bevoegdheid van een echte custodian. Dit zijn testsleutels in het
     geheugen van deze toets; ze komen nooit in de repository.

   De repetitie loopt twee keer: met een anker per rol, zoals vandaag, en met twee
   (Ed25519 en ML-DSA-87), zoals na de tweede sleutelceremonie. Een Node die geen
   ML-DSA tekent, moet dan bij de sleutelcontrole EN bij het binden weigeren. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const trust = require('../server/config/release-trust');
const { tweedeAnkers, geheimen } = require('./release-trust-fixture');
const { maakGetekendeVrijgave } = require('./foundation-vrijgave-fixture');
const { KAN_TEKENEN, KAN_CONTROLEREN, tweedePaar } = require('./lib/hybride-sleutels');
const VAST = require('./fixtures/hybride-handtekening.json');

const BRON = path.join(__dirname, '..');
const STARTPUNTEN = ['scripts/imageherkomst.js', 'scripts/kwalificatie.js', 'scripts/bron-release-bewijs.js',
  'scripts/release-bewijs.js', 'scripts/lib/productie-vrijgave.js', 'scripts/external-release-teken.js', 'scripts/productie-status.js'];
const DATA = ['package.json', 'package-lock.json', 'motor/Cargo.lock', '.nvmrc'];

/* Alleen wat de stappen werkelijk laden, gevolgd over hun eigen require's
   (ook de luie binnen een functie), zodat de boom klein blijft en een module
   die er ontbreekt de repetitie laat zakken in plaats van stil te ontbreken. */
function sluiting() {
  const gezien = new Set();
  const rij = STARTPUNTEN.map(r => path.join(BRON, r));
  while (rij.length) {
    const bestand = rij.pop();
    if (gezien.has(bestand)) continue;
    gezien.add(bestand);
    const tekst = fs.readFileSync(bestand, 'utf8');
    for (const m of tekst.matchAll(/require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) {
      const basis = path.resolve(path.dirname(bestand), m[1]);
      const kandidaat = [basis, basis + '.js', basis + '.json', path.join(basis, 'index.js')]
        .find(p => fs.existsSync(p) && fs.statSync(p).isFile());
      if (kandidaat) rij.push(kandidaat);
    }
  }
  return [...gezien].map(p => path.relative(BRON, p));
}

function pem(key, soort) { return key.export({ type: soort, format: 'pem' }).toString(); }

// welke vlaggen de repetitie per stand werkelijk meegaf (voor de derde toets)
const GEBRUIKT = {};
function run(root, args, env = {}) {
  if (args[0] === 'scripts/imageherkomst.js') {
    const stand = args[1].slice(2);
    GEBRUIKT[stand] = GEBRUIKT[stand] || new Set();
    for (const a of args.slice(1)) GEBRUIKT[stand].add(a.slice(2).split('=')[0]);
  }
  return spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8',
    env: { PATH: process.env.PATH, HOME: process.env.HOME, ...env } });
}

function opstelling(t, hybride = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-signing-repetitie-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const rel of [...sluiting(), ...DATA]) {
    const doel = path.join(root, rel);
    fs.mkdirSync(path.dirname(doel), { recursive: true });
    fs.copyFileSync(path.join(BRON, rel), doel);
  }
  fs.writeFileSync(path.join(root, '.gitignore'), '.release/\n/rtg-motor\n/rtg-sentinel\npublic/dist/\n');
  // drie verschillende rollen, zoals de bootstrap ze vraagt; alleen de publieke helften gaan in de boom
  const rollen = {};
  for (const [naam, rol] of Object.entries(trust.ROLES)) {
    rollen[naam] = crypto.generateKeyPairSync('ed25519');
    fs.mkdirSync(path.join(root, 'deploy'), { recursive: true });
    fs.writeFileSync(path.join(root, rol.publicFile), pem(rollen[naam].publicKey, 'spki'));
  }
  if (hybride) tweedeAnkers(root, rollen, hybride === true ? undefined : hybride);
  const runner = crypto.generateKeyPairSync('ed25519');
  fs.writeFileSync(path.join(root, 'deploy', 'evidence-runner-v1.pub'), pem(runner.publicKey, 'spki'));
  const git = (...a) => spawnSync('git', a, { cwd: root, encoding: 'utf8' });
  for (const a of [['init', '--quiet'], ['config', 'user.email', 'repetitie@test.invalid'],
    ['config', 'user.name', 'Repetitie'], ['add', '.'], ['commit', '--quiet', '-m', 'kandidaat']])
    assert.equal(git(...a).status, 0, 'git ' + a.join(' '));
  const commit = git('rev-parse', 'HEAD').stdout.trim();
  return { root, rollen, runner, commit };
}

const CI = { GITHUB_WORKFLOW: 'Release-imagekandidaat', GITHUB_RUN_ID: '4242', RUNNER_NAME: 'repetitie' };
const DIGEST = 'sha256:' + 'a1'.repeat(32);
const BACKUP_DIGEST = 'sha256:' + 'b2'.repeat(32);

const WEIGERT = /niet met ML-DSA-87 tekenen; gebruik Node 24\.7 of nieuwer/;

for (const hybride of [false, true]) test('generale repetitie' + (hybride ? ' met twee ankers per rol' : '') +
  ': de signingstappen van release-image.yml lopen als proces op elkaar aan', t => {
  const { root, rollen, commit } = opstelling(t, hybride);
  const bouwSleutel = geheimen(rollen, 'BUILD');
  assert.equal(Object.keys(bouwSleutel).length, hybride ? 2 : 1);
  const kanTekenen = !hybride || KAN_TEKENEN;
  const image = 'ghcr.io/rtg/repetitie:candidate-' + commit.slice(0, 12) + '-4242';
  const backup = 'ghcr.io/rtg/repetitie:candidate-backup-' + commit.slice(0, 12) + '-4242';
  const stap = (naam, args, env) => {
    const r = run(root, args, env);
    assert.equal(r.status, 0, naam + ' faalde:\n' + r.stdout + r.stderr);
    return r;
  };

  // "Ondertekeningsrollen vóór bouw bewijzen"
  const vooraf = run(root, ['scripts/imageherkomst.js', '--sleutelcontrole'], bouwSleutel);
  assert.equal(vooraf.status, kanTekenen ? 0 : 1, vooraf.stdout + vooraf.stderr);
  if (!kanTekenen) assert.match(vooraf.stderr, WEIGERT);
  else {
    for (const v of trust.anchors(root).BUILD.vingerafdrukken) assert.ok(vooraf.stdout.includes(v.algoritme + ' sha256 ' + v.sha256));
    if (hybride) assert.doesNotMatch(vooraf.stdout, /LET OP/);
    else assert.match(vooraf.stdout, /LET OP: nog alleen Ed25519, zonder ML-DSA-87-anker: BUILD, EVIDENCE, PROMOTION/, 'het gat is stil');
  }
  // De productiestatus zakt hier op ontbrekend bewijs; het gat staat er toch bij.
  fs.mkdirSync(path.join(root, 'test'));
  const status = run(root, ['scripts/productie-status.js']);
  assert.match(status.stdout, /^PRODUCTION_STATUS=/, status.stderr);
  assert.equal(/LET OP: nog alleen Ed25519, zonder ML-DSA-87-anker: BUILD, EVIDENCE, PROMOTION/.test(status.stdout), !hybride, status.stdout);

  // "Bevries CI-uitvoering en exacte Git-bron" (de suites zelf draaien hier niet)
  fs.mkdirSync(path.join(root, '.release'), { recursive: true });
  for (const f of ['ci-suite.json', 'ci-schermsuite-bewijs.json', 'ci-pg-bewijs.json',
    'prerelease-workflows.json'])
    fs.writeFileSync(path.join(root, '.release', f), JSON.stringify({ repetitie: f }) + '\n');
  stap('bronbewijs', ['scripts/bron-release-bewijs.js']);

  // "Het releasebewijs UIT het image halen" en de kwalificatie: zonder docker
  // staan de runtimebytes van het image (binaries, frontend) al in de werkboom,
  // en het inhoudsbewijs is uit precies die werkboom gemaakt. De kwalificatie
  // loopt als PROCES, voor en na, en een gewijzigd runtimebestand laat haar zakken.
  for (const [rel, inhoud] of Object.entries({ 'public/dist/app.js': 'bouw', 'rtg-motor': 'motor', 'rtg-sentinel': 'sentinel' })) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), inhoud);
  }
  const manifest = run(root, ['-e', "process.stdout.write(JSON.stringify(require('./scripts/release-bewijs').maakManifest(process.argv[1])))", root],
    { RTG_RELEASE_COMMIT: commit });
  assert.equal(manifest.status, 0, manifest.stderr);
  fs.writeFileSync(path.join(root, '.release', 'image-release-bewijs.json'), manifest.stdout + '\n');
  const inhoud = JSON.parse(manifest.stdout).inhoudSha256;
  const APP_ID = 'sha256:' + 'c3'.repeat(32), BACKUP_ID = 'sha256:' + 'd4'.repeat(32);
  const kw = require(path.join(root, 'scripts', 'lib', 'kwalificatie.js'));
  const imageRecord = { formaat: 'rtg-kwalificatie-v1-image', image, imageId: APP_ID, commit,
    bewijsSha256: kw.sha256(Buffer.from(manifest.stdout + '\n')), inhoudSha256: inhoud,
    backup, backupImageId: BACKUP_ID, backupScripts: {}, gepubliceerdImageId: null, gepubliceerdBackupImageId: null };
  kw.schrijfJson(root, kw.REL.image, imageRecord);
  stap('kwalificatie voor', ['scripts/kwalificatie.js', '--controle', '--fase=voor']);
  // een stap die runtime-invoer verandert, laat de na-meting zakken
  fs.appendFileSync(path.join(root, 'scripts/release-bewijs.js'), '\n// gewijzigd\n');
  assert.notEqual(run(root, ['scripts/kwalificatie.js', '--controle', '--fase=na']).status, 0,
    'een gewijzigd runtimebestand bleef gekwalificeerd');
  spawnSync('git', ['checkout', 'scripts/release-bewijs.js'], { cwd: root });
  stap('kwalificatie na', ['scripts/kwalificatie.js', '--controle', '--fase=na']);
  // zonder bewijs dat het gepubliceerde image het geteste is, wordt er niet getekend
  const zonderPublicatie = run(root, ['scripts/imageherkomst.js', '--binden', '--rol=app', '--image=' + image, '--digest=' + DIGEST,
    '--bewijs=.release/image-release-bewijs.json', '--sbom=.release/sbom.json', '--uit=.release/herkomst.json'],
  { ...bouwSleutel, ...CI });
  assert.notEqual(zonderPublicatie.status, 0, 'herkomst getekend zonder gepubliceerd = getest');
  // "--gepubliceerd" vraagt docker; hier legt de repetitie dezelfde ID's vast
  kw.schrijfJson(root, kw.REL.image, { ...imageRecord, gepubliceerdImageId: APP_ID, gepubliceerdBackupImageId: BACKUP_ID });

  // "Stuklijst (SBOM) uit het gepubliceerde image" -- met --eis-image, dus een bron-stuklijst zakt
  fs.writeFileSync(path.join(root, '.release', 'pakketten.txt'), 'base-files\t13\tamd64\nlibc6\t2.36\tamd64\n');
  for (const [img, uit] of [[image, 'sbom.json'], [backup, 'sbom-backup.json']])
    stap('sbom', ['scripts/imageherkomst.js', '--sbom', '--image=' + img, '--pakketten=.release/pakketten.txt',
      '--bewijs=.release/image-release-bewijs.json', '--uit=.release/' + uit, '--eis-image']);

  // "Herkomst binden aan het digest en tekenen"
  if (!kanTekenen) {
    const binden = run(root, ['scripts/imageherkomst.js', '--binden', '--rol=app', '--image=' + image, '--digest=' + DIGEST,
      '--bewijs=.release/image-release-bewijs.json', '--sbom=.release/sbom.json', '--uit=.release/herkomst.json'], { ...bouwSleutel, ...CI });
    assert.equal(binden.status, 1);
    assert.match(binden.stderr, WEIGERT);
    return assert.equal(fs.existsSync(path.join(root, '.release', 'herkomst.json')), false, 'er ligt een herkomst zonder twee handtekeningen');
  }
  for (const [img, dg, sbom, uit, rol] of [[image, DIGEST, 'sbom.json', 'herkomst.json', 'app'],
    [backup, BACKUP_DIGEST, 'sbom-backup.json', 'herkomst-backup.json', 'backup']])
    stap('binden', ['scripts/imageherkomst.js', '--binden', '--rol=' + rol, '--image=' + img, '--digest=' + dg,
      '--bewijs=.release/image-release-bewijs.json', '--sbom=.release/' + sbom, '--uit=.release/' + uit],
    { ...bouwSleutel, ...CI });

  // "Controleer de eigen publicatie"
  const controle = (img, dg, sbom, herkomst, extra = {}) => run(root, ['scripts/imageherkomst.js', '--controle',
    '--eis-kandidaat', '--herkomst=.release/' + herkomst, '--sbom=.release/' + sbom, '--image=' + img,
    '--draait=' + (extra.draait || dg), '--commit=' + commit, '--bewijs-inhoud=' + inhoud,
    '--rol=' + (extra.rol || 'app'), '--image-id=' + (extra.id || APP_ID)]);
  for (const r of [controle(image, DIGEST, 'sbom.json', 'herkomst.json'),
    controle(backup, BACKUP_DIGEST, 'sbom-backup.json', 'herkomst-backup.json', { rol: 'backup', id: BACKUP_ID })])
    assert.equal(r.status, 0, 'controle faalde:\n' + r.stdout + r.stderr);
  // een opnieuw gebouwd image (ander ID) of de verkeerde rol is geen kandidaat
  assert.notEqual(controle(image, DIGEST, 'sbom.json', 'herkomst.json', { id: 'sha256:' + 'e5'.repeat(32) }).status, 0,
    'een ander image-ID ging door als gekwalificeerd');
  assert.notEqual(controle(image, DIGEST, 'sbom.json', 'herkomst.json', { id: BACKUP_ID }).status, 0,
    'het backup-ID ging door als app-kwalificatie');
  assert.notEqual(controle(image, DIGEST, 'sbom.json', 'herkomst.json', { rol: 'backup', id: BACKUP_ID }).status, 0,
    'de app-herkomst ging door als backup');

  // de handtekening hoort bij het BUILD-anker en bij niets anders
  const doc = JSON.parse(fs.readFileSync(path.join(root, '.release', 'herkomst.json'), 'utf8'));
  const zonder = { ...doc }; delete zonder.handtekening;
  const H = require(path.join(root, 'scripts', 'imageherkomst.js'));
  const anker = naam => hybride ? trust.anchors(root)[naam] : pem(rollen[naam].publicKey, 'spki');
  assert.equal(H.controleerHandtekening(zonder, doc.handtekening.waarde, anker('BUILD')), true);
  assert.equal(H.controleerHandtekening(zonder, doc.handtekening.waarde, anker('PROMOTION')), false,
    'een buildhandtekening klopt ook onder het promotieanker');
  assert.equal(doc.handtekening.algoritme, hybride ? 'ed25519+ml-dsa-87' : 'ed25519');
  if (hybride) {
    // dezelfde bouwsleutel, maar alleen de klassieke helft: dat was gisteren genoeg
    const bestand = path.join(root, '.release', 'herkomst.json'), goed = fs.readFileSync(bestand);
    fs.writeFileSync(bestand, JSON.stringify({ ...zonder, handtekening: { ...doc.handtekening,
      waarde: H.teken(zonder, rollen.BUILD.privateKey) } }, null, 2) + '\n');
    const half = controle(image, DIGEST, 'sbom.json', 'herkomst.json');
    assert.notEqual(half.status, 0, 'een klassieke handtekening ging door na het tweede anker');
    assert.match(half.stderr, /alleen Ed25519; sinds zijn tweede anker vraagt BUILD beide handtekeningen/);
    fs.writeFileSync(bestand, goed);
  }

  // Een nieuw prerelease-dossier na de ondertekening hoort niet meer bij deze
  // kandidaat. De strenge controle herberekent alle bevroren uitvoeringsbytes.
  fs.appendFileSync(path.join(root, '.release', 'prerelease-workflows.json'), 'gewijzigd\n');
  assert.notEqual(controle(image, DIGEST, 'sbom.json', 'herkomst.json').status, 0,
    'gewijzigd voorafgaand workflowbewijs bleef geldig onder BUILD');
  fs.writeFileSync(path.join(root, '.release', 'prerelease-workflows.json'),
    JSON.stringify({ repetitie:'prerelease-workflows.json' }) + '\n');

  // wat er draait is een ander image: dan is het niet deze kandidaat
  assert.notEqual(controle(image, DIGEST, 'sbom.json', 'herkomst.json', { draait: BACKUP_DIGEST }).status, 0,
    'een ander draaiend digest ging door de controle');
  // een byte in het herkomstdocument veranderen breekt de handtekening
  const gewijzigd = { ...doc, gemaakt: '2000-01-01T00:00:00.000Z' };
  fs.writeFileSync(path.join(root, '.release', 'herkomst.json'), JSON.stringify(gewijzigd, null, 2) + '\n');
  assert.notEqual(controle(image, DIGEST, 'sbom.json', 'herkomst.json').status, 0,
    'een gewijzigd herkomstdocument ging door de controle');
});

test('generale repetitie: de verkeerde rol, geen sleutel of een ontbrekend anker stopt de keten vóór de bouw', t => {
  const { root, rollen } = opstelling(t);
  const probeer = env => run(root, ['scripts/imageherkomst.js', '--sleutelcontrole'], env);

  const evidence = probeer({ RTG_RELEASE_SIGN_KEY: pem(rollen.EVIDENCE.privateKey, 'pkcs8') });
  assert.equal(evidence.status, 1);
  assert.match(evidence.stderr, /hoort niet bij het vaste vertrouwensanker voor BUILD/);
  assert.equal(probeer({ RTG_RELEASE_SIGN_KEY: pem(rollen.PROMOTION.privateKey, 'pkcs8') }).status, 1);
  const leeg = probeer({});
  assert.equal(leeg.status, 1);
  assert.match(leeg.stderr, /RTG_RELEASE_SIGN_KEY ontbreekt/);

  // een van de drie ankers weg: de bouwsleutel alleen is niet genoeg
  fs.unlinkSync(path.join(root, trust.ROLES.EVIDENCE.publicFile));
  const zonderAnker = probeer({ RTG_RELEASE_SIGN_KEY: pem(rollen.BUILD.privateKey, 'pkcs8') });
  assert.equal(zonderAnker.status, 1);
  assert.match(zonderAnker.stderr, /vertrouwensanker ontbreekt/);
});

test('generale repetitie met twee ankers: een ontbrekend, verwisseld of beschadigd tweede deel stopt de keten vóór de bouw', t => {
  const { root, rollen } = opstelling(t, true);
  const goed = geheimen(rollen, 'BUILD'), anker = path.join(root, trust.ROLES.BUILD.hybride.publicFile);
  const probeer = (env, tekst) => {
    const r = run(root, ['scripts/imageherkomst.js', '--sleutelcontrole'], env);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, tekst);
    assert.doesNotMatch(r.stdout + r.stderr, /PRIVATE KEY/);
  };
  // de secret van gisteren alleen is niet genoeg, en de nieuwe alleen ook niet
  probeer({ RTG_RELEASE_SIGN_KEY: goed.RTG_RELEASE_SIGN_KEY }, /RTG_RELEASE_SIGN_KEY_PQ ontbreekt/);
  probeer({ RTG_RELEASE_SIGN_KEY_PQ: goed.RTG_RELEASE_SIGN_KEY_PQ }, /RTG_RELEASE_SIGN_KEY ontbreekt/);
  // de tweede helft van een andere rol
  probeer({ ...goed, RTG_RELEASE_SIGN_KEY_PQ: rollen.EVIDENCE.pq.prive },
    KAN_TEKENEN ? /RTG_RELEASE_SIGN_KEY_PQ hoort niet bij het vaste vertrouwensanker/ : WEIGERT);
  // een beschadigd tweede anker is geen reden om terug te vallen op het eerste
  fs.writeFileSync(anker, rollen.BUILD.pq.publiek.slice(0, 400));
  probeer(goed, /ML-DSA-87-vertrouwensanker is ongeldig.*niet terug op alleen Ed25519/);
  fs.writeFileSync(anker, tweedePaar().publiek);
  probeer(goed, KAN_TEKENEN ? /RTG_RELEASE_SIGN_KEY_PQ hoort niet bij/ : WEIGERT);
});

/* De tweede ondertekenaar: de beoordelaar van het externe dossier. Zijn script
   draait op zijn eigen host, dus ook met de Node die daar toevallig staat. */
for (const hybride of [false, true]) test('generale repetitie' + (hybride ? ' met twee ankers voor de beoordelaar' : '') +
  ': external-release-teken.js tekent als proces alleen een dossier dat bij zijn anker hoort', t => {
  const { root, rollen, runner, commit } = opstelling(t, hybride && ['EVIDENCE']);
  const dossier = path.join(root, '.release', 'external-release.json'), sig = path.join(root, '.release', 'external-release.sig');
  maakGetekendeVrijgave(root, { commit, sleutels: rollen.EVIDENCE, buildKeys: rollen.BUILD, runnerKeys: runner, runtimeBewijs: false, ongetekend: true });
  const teken = env => run(root, ['scripts/external-release-teken.js'], env);
  const weigert = (env, tekst) => {
    const r = teken(env);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, tekst);
    assert.doesNotMatch(r.stdout + r.stderr, /PRIVATE KEY/);
    assert.equal(fs.existsSync(sig), false, 'er ligt een handtekening die er niet mag zijn');
  };
  const goed = geheimen(rollen, 'EVIDENCE');
  weigert({}, /RTG_EVIDENCE_SIGN_KEY ontbreekt/);
  weigert({ RTG_EVIDENCE_SIGN_KEY: pem(rollen.BUILD.privateKey, 'pkcs8'), RTG_EVIDENCE_SIGN_KEY_PQ: goed.RTG_EVIDENCE_SIGN_KEY_PQ || '' },
    hybride && !KAN_TEKENEN ? /hoort niet bij het vaste vertrouwensanker|gebruik Node 24\.7/ : /RTG_EVIDENCE_SIGN_KEY hoort niet bij het vaste vertrouwensanker/);
  if (hybride) {
    weigert({ RTG_EVIDENCE_SIGN_KEY: goed.RTG_EVIDENCE_SIGN_KEY }, /RTG_EVIDENCE_SIGN_KEY_PQ ontbreekt/);
    // een dossier dat nog voor de ratel is opgemaakt
    const bytes = fs.readFileSync(dossier);
    fs.writeFileSync(dossier, JSON.stringify({ ...JSON.parse(bytes), ondertekenDomein: 'RTG:EXTERNAL-EVIDENCE:v1' }));
    weigert(goed, /Dossier geweigerd: ondertekendomein-is-niet:RTG:EXTERNAL-EVIDENCE:v2/);
    fs.writeFileSync(dossier, bytes);
    if (!KAN_TEKENEN) return weigert(goed, WEIGERT);
  }
  const r = teken(goed);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Extern dossier ondertekend voor /);
  assert.match(fs.readFileSync(sig, 'ascii'), hybride ? /^v2\.[A-Za-z0-9+/=]{88}\.[A-Za-z0-9+/=]{6172}\n$/ : /^[A-Za-z0-9+/]{86}==\n$/);
});

test('een hybride herkomst van een andere uitvoering is als proces na te kijken, ook door een Node die niet kan tekenen', t => {
  const { root } = opstelling(t);
  fs.writeFileSync(path.join(root, trust.ROLES.BUILD.publicFile), VAST.ed25519);
  fs.writeFileSync(path.join(root, trust.ROLES.BUILD.hybride.publicFile), VAST.mldsa87);
  fs.mkdirSync(path.join(root, '.release'), { recursive: true });
  fs.writeFileSync(path.join(root, '.release', 'sbom.json'), VAST.sbom);
  const document = JSON.parse(VAST.inhoud);
  const controle = waarde => {
    fs.writeFileSync(path.join(root, '.release', 'herkomst.json'),
      JSON.stringify({ ...document, handtekening: { algoritme: VAST.profiel, waarde } }));
    return run(root, ['scripts/imageherkomst.js', '--controle', '--herkomst=.release/herkomst.json',
      '--sbom=.release/sbom.json', '--draait=' + document.image.digest]);
  };
  const r = controle(VAST.handtekening);
  assert.equal(r.status, KAN_CONTROLEREN ? 0 : 1, r.stdout + r.stderr);
  if (!KAN_CONTROLEREN) assert.match(r.stderr, /niet met ML-DSA-87 controleren; gebruik Node 24\.7/);
  const [versie, ed, ml] = VAST.handtekening.split('.');
  assert.equal(controle([versie, ed, ml.replace(/^./, c => c === 'A' ? 'B' : 'A')].join('.')).status, 1, 'de ML-DSA-helft wordt niet nagekeken');
  assert.equal(controle([versie, ed.replace(/^./, c => c === 'A' ? 'B' : 'A'), ml].join('.')).status, 1, 'de Ed25519-helft wordt niet nagekeken');
});

/* ---- de ceremonie uit deploy/TRUST.md ---------------------------------------
   De opdrachten worden uit het document gelezen en zo uitgevoerd: klopt er een niet,
   dan zakt dit. `gh` en `security` (de Keychain van macOS) zijn namaak. Bewezen is dus
   dat de regels goed in elkaar zitten en de private helft nergens anders komt, en niet
   dat GitHub of macOS ze aannemen. */
const TRUST_MD = fs.readFileSync(path.join(BRON, 'deploy', 'TRUST.md'), 'utf8');
function blok(naam) {
  const m = new RegExp('<!-- ceremonie:' + naam + ' -->\\n```sh\\n([\\s\\S]*?)```').exec(TRUST_MD);
  assert.ok(m, 'deploy/TRUST.md mist het blok ' + naam);
  return m[1];
}
const OPENSSL_35 = /^OpenSSL (?:3\.(?:[5-9]|\d\d)|[4-9]|\d\d)/.test(spawnSync('openssl', ['version'], { encoding: 'utf8' }).stdout || '');
function ceremonie(t) {
  const { root, rollen } = opstelling(t), kluis = path.join(root, '.release', 'kluis'), bin = path.join(root, '.release', 'bin');
  for (const m of [kluis, bin]) fs.mkdirSync(m, { recursive: true });
  const log = path.join(bin, 'aanroepen');
  fs.writeFileSync(log, '');
  const nep = (naam, tekst) => fs.writeFileSync(path.join(bin, naam), '#!/bin/sh\necho "' + naam + ' $*" >> "' + log + '"\n' + tekst, { mode: 0o755 });
  fs.symlinkSync(process.execPath, path.join(bin, 'node'));
  nep('gh', `[ "$1 $2 $#" = "secret set 3" ] || exit 64
waarde=$(cat); [ -n "$waarde" ] && printf %s "$waarde" > "${kluis}/$3"
`);
  nep('security', `if [ "$1" = -i ]; then
  while IFS= read -r regel; do
    [ \${#regel} -lt 4096 ] || exit 1
    eval "set -- $regel"
    [ "$1 $2 $3 $4 $6:$7:$8 $#" = "add-generic-password -a rtg-owner -s -T::-w 9" ] && printf %s "$9" > "${kluis}/$5" || exit 64
  done
  exit 0
fi
[ "$1 $2 $3 $4 $6 $#" = "find-generic-password -a rtg-owner -s -w 6" ] && cat "${kluis}/$5" && echo
`);
  const sh = (tekst, met = ['sh', '-s'], invoer = tekst) => spawnSync(met[0], met.slice(1), { cwd: root, encoding: 'utf8', input: invoer,
    env: { PATH: bin + ':' + process.env.PATH, HOME: root, LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH || '' } });
  return { root, rollen, kluis, log, sh, inKluis: () => fs.readdirSync(kluis).sort(),
    tweede: () => fs.readdirSync(path.join(root, 'deploy')).filter(n => n.endsWith('.mldsa87.pub')).sort() };
}

for (const [gereedschap, kan] of [['node', KAN_TEKENEN], ['openssl', OPENSSL_35]]) test('de ceremonie uit TRUST.md met ' + gereedschap +
  (kan ? ': drie tweede ankers, en de private helft alleen in de kluis' : ': dit gereedschap kent ML-DSA niet, dus er ontstaat niets'), t => {
  const { root, rollen, kluis, log, sh, inKluis, tweede } = ceremonie(t), maak = blok('maak-' + gereedschap) + '\n';
  const uitvoer = ['build', 'evidence', 'promotion'].map(b => sh(maak + blok(b))).map(r => r.stdout + r.stderr).join('');
  if (!kan) {
    assert.deepEqual([tweede(), inKluis()], [[], []]);
    return assert.doesNotMatch(uitvoer, /PRIVATE KEY|LS0tLS1CRUdJTi/);
  }
  assert.deepEqual(inKluis(), ['RTG_RELEASE_SIGN_KEY_PQ', 'nl.rtg.release.evidence.mldsa87.v1', 'nl.rtg.release.promotion.mldsa87.v1']);
  const ankers = trust.anchors(root), geheim = inKluis().map(n => fs.readFileSync(path.join(kluis, n), 'utf8'));
  assert.equal(trust.gat(ankers), '');
  // Nergens anders: niet op het scherm, niet in een argument, niet in een bestand van de checkout.
  const git = spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: root, encoding: 'utf8' }).stdout.trim().split('\n').map(r => r.slice(3)).sort();
  assert.deepEqual(git, Object.values(trust.ROLES).map(r => r.hybride.publicFile).sort(), 'er kwamen precies drie bestanden bij');
  const overal = uitvoer + fs.readFileSync(log, 'utf8') + git.map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('');
  for (const g of geheim) { assert.match(g, /^[A-Za-z0-9+/=]{100,400}$/); assert.ok(!overal.includes(g) && !overal.includes(Buffer.from(g, 'base64').toString().split('\n')[1])); }
  assert.doesNotMatch(overal, /PRIVATE KEY/);
  // De vingerafdruk van stap 3 is die van de controle.
  const vingers = sh(blok('vingerafdruk'));
  for (const a of Object.values(ankers)) assert.ok(vingers.stdout.includes(a.vingerafdrukken[1].sha256), vingers.stdout + vingers.stderr);
  // Nog een keer overschrijft niets.
  const voor = fs.readFileSync(path.join(root, trust.ROLES.BUILD.hybride.publicFile), 'utf8');
  sh(maak + blok('build'));
  assert.equal(fs.readFileSync(path.join(root, trust.ROLES.BUILD.hybride.publicFile), 'utf8'), voor);
  assert.equal(fs.readFileSync(path.join(kluis, 'RTG_RELEASE_SIGN_KEY_PQ'), 'utf8'), geheim[0]);
  // En daarna kijkt iedere bewaarder zijn eigen paar na, met de opdracht van stap 4.
  for (const rol of ['EVIDENCE', 'PROMOTION']) {
    const naam = rol.toLowerCase(), eerste = path.join(kluis, 'nl.rtg.release.' + naam + '.ed25519.v1');
    fs.writeFileSync(eerste, Buffer.from(pem(rollen[rol].privateKey, 'pkcs8')).toString('base64'));
    const controle = blok('controle').replaceAll('EVIDENCE', rol).replaceAll('evidence', naam), r = sh(controle);
    assert.equal(r.status, KAN_TEKENEN ? 0 : 1, r.stdout + r.stderr);
    if (!KAN_TEKENEN) { assert.match(r.stderr, WEIGERT); continue; }
    for (const v of ankers[rol].vingerafdrukken) assert.ok(r.stdout.includes(rol + ' ' + v.algoritme + ' sha256 ' + v.sha256), r.stdout);
    fs.writeFileSync(eerste, Buffer.from(pem(rollen.BUILD.privateKey, 'pkcs8')).toString('base64'));
    assert.match(sh(controle).stderr, new RegExp('RTG_' + rol + '_SIGN_KEY hoort niet bij het vaste vertrouwensanker'));
  }
  const bouw = run(root, ['scripts/imageherkomst.js', '--sleutelcontrole'], { RTG_RELEASE_SIGN_KEY: pem(rollen.BUILD.privateKey, 'pkcs8'), RTG_RELEASE_SIGN_KEY_PQ: geheim[0] });
  assert.equal(bouw.status, KAN_TEKENEN ? 0 : 1, bouw.stdout + bouw.stderr);
});

test('de ceremonie uit TRUST.md zet een private sleutel nooit op het scherm', t => {
  const { root, sh, tweede } = ceremonie(t), bestand = path.join(root, '.release', 'proef.sh');
  for (const gereedschap of ['node', 'openssl']) for (const soort of ['ed25519', 'ml-dsa-87']) {
    fs.writeFileSync(bestand, blok('maak-' + gereedschap) + '\nmaak ' + soort + ' deploy/proef.mldsa87.pub\necho "uitslag $?"\n');
    // `script` geeft de opdracht een echt terminalscherm.
    const r = sh('', process.platform === 'darwin' ? ['script', '-q', '/dev/null', 'sh', bestand] : ['script', '-qec', 'sh ' + bestand, '/dev/null']);
    assert.ifError(r.error);
    assert.match(r.stdout, /uitslag 1/, gereedschap + ' ' + soort + ': ' + r.stdout + r.stderr);
    assert.doesNotMatch(r.stdout, /LS0tLS1CRUdJTi|PRIVATE KEY/);
    assert.deepEqual(tweede(), []);
  }
});

test('--sleutelcontrole kent alleen de drie rollen', t => {
  const { root } = opstelling(t);
  const r = spawnSync(process.execPath, ['scripts/imageherkomst.js', '--sleutelcontrole', '--rol=AUDIT'], { cwd: root, encoding: 'utf8', env: { PATH: process.env.PATH } });
  assert.equal(r.status, 1); assert.match(r.stderr, /Onbekende release-trustrol/);
});

/* De repetitie typt de stappen van de workflow na, en een naschrift loopt uit
   de pas zodra de workflow verandert. Daarom per stand dezelfde vlaggen: wat de
   workflow meegeeft, gaf de repetitie hierboven ook mee (vastgelegd in run()).
   De enige toegestane afwijking is --pakketten, de vervanging voor docker. */
test('generale repetitie: de vlaggen per stap zijn die van release-image.yml', () => {
  const wf = fs.readFileSync(path.join(BRON, '.github', 'workflows', 'release-image.yml'), 'utf8')
    .replace(/\\\n\s*/g, ' ');
  for (const stand of ['sleutelcontrole', 'sbom', 'binden', 'controle']) {
    const inWorkflow = new Set();
    for (const m of wf.matchAll(new RegExp('imageherkomst\\.js --' + stand + '[^\\n]*', 'g')))
      for (const v of m[0].matchAll(/--([a-z-]+)/g)) inWorkflow.add(v[1]);
    assert.ok(inWorkflow.size, 'de workflow heeft geen stap --' + stand + ' meer');
    const gebruikt = new Set(GEBRUIKT[stand] || []);
    gebruikt.delete('pakketten');
    assert.deepEqual([...gebruikt].sort(), [...inWorkflow].sort(),
      'de repetitie van --' + stand + ' loopt uit de pas met de workflow');
  }
});
