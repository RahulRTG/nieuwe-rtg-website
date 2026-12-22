'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const lees = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('alle Docker- en deployinvoer telt als releasecode', () => {
  const { isCodePad } = require('../scripts/lib/stempel');
  for (const rel of ['Dockerfile', '.dockerignore', 'docker-compose.yml',
    'docker-compose.live.yml', 'docker-compose.nood.yaml', 'deploy/live.env.example',
    '.github/workflows/release-image.yml']) assert.equal(isCodePad(rel), true, rel);
  /* EN DE TEGENPROEF: registers en documenten zijn uitkomsten en geen code. Zonder
     deze kant bleef de toets groen als isCodePad ALLES code noemde -- dan telt
     elke meting als onreproduceerbaar en zegt het stempel niets meer. */
  for (const rel of ['LAT.md', 'docs/money-012.md', 'MUTATIES.json', 'Dockerfile.bak',
    'docker-compose', 'deployment/x.yml']) assert.equal(isCodePad(rel), false, rel);
});

test('de releasepoort weigert servicebevoegdheden zonder echte lezer', () => {
  const bron = lees('scripts/release-gate.js');
  assert.match(bron, /scripts\/servicecaps\.js', '--controle'/);
  assert.ok(bron.indexOf('scripts/servicecaps.js') > bron.indexOf('scripts/check.js'));
  assert.ok(bron.indexOf('scripts/servicecaps.js') < bron.indexOf('scripts/mutatiepoort.js'));
});

test('de releasepoort en READY-uitspraak vereisen het actuele codecredentialregister', () => {
  const poort = lees('scripts/release-gate.js');
  const oordeel = lees('scripts/lib/productie-oordeel.js');
  assert.match(poort,
    /\['Codecredentialregister', process\.execPath, \['scripts\/codecredentials\.js', '--bewijs'\]\]/);
  assert.ok(poort.indexOf('scripts/codecredentials.js') < poort.indexOf('scripts/release-bewijs.js'));
  assert.match(oordeel, /'Codecredentialregister'/,
    'PRODUCTION_STATUS kan een releasegate zonder credentialpoort nog vertrouwen');
});

test('de oude bouwende productieroute is gesloten en wijst naar de kandidaatpromotie', () => {
  const bron = lees('scripts/uitrol.js');
  assert.match(bron, /oude bouw-en-uitrolroute is gesloten/);
  assert.doesNotMatch(bron, /compose\(\['build'/,
    'scripts/uitrol.js kan nog na READY een ander image herbouwen');
  const pakket = JSON.parse(lees('package.json'));
  assert.equal(pakket.scripts['deploy:productie'], 'npm run live:deploy');
});

test('de volledige afbouw eindigt met een aparte READY-uitspraak', () => {
  const pakket = JSON.parse(lees('package.json'));
  assert.match(pakket.scripts['afbouw:software'], /schermsuite:bewijs/,
    'de 203 .e2e.js-bestanden ontbreken in de productie-afbouw');
  assert.match(pakket.scripts['afbouw:alles'], /live:golive.*productie:status/,
    'PostgreSQL/Redis wordt niet vers in exact de geïsoleerde CI-kandidaat bewezen');
  assert.match(pakket.scripts['afbouw:alles'], /live:golive.*productie:status/,
    'golive kan groen eindigen zonder de P0-P3-bewijzen samen te voegen');
  const status = lees('scripts/productie-status.js') + lees('scripts/lib/productie-vrijgave.js');
  for (const bron of ['SUITE.json', 'schermsuite-bewijs.json', 'release-gate-bewijs.json', 'staging-bewijs.json',
    'golive-bewijs.json', 'release-bewijs.json', 'pg-bewijs.json', 'external-release.json'])
    assert.match(status, new RegExp(bron.replace('.', '\\.')));
  assert.match(status, /PRODUCTION_STATUS/);
  assert.match(lees('scripts/test-runner.js'), /code === 0 && !zonderStilte.*code = 1/,
    'een volle unitronde met skips, todo of ontbrekende TAP mag exitcode nul houden');
});

test('live:deploy eist READY en wisselt uitsluitend naar het bewezen immutable image', () => {
  const live = lees('scripts/docker/live.sh');
  const deploy = live.slice(live.indexOf('  deploy|pg-migratie)'), live.indexOf('  status)'));
  assert.ok(deploy.length > 1000, 'het uitrolblok is niet gevonden');
  const eerstePoort = deploy.indexOf('node scripts/live-vrijgave.js');
  const eersteDocker = deploy.indexOf('docker/controle.js --publiek');
  const wissel = deploy.indexOf('compose up -d --no-build');
  assert.ok(eerstePoort >= 0 && eerstePoort < eersteDocker && eersteDocker < wissel);
  assert.doesNotMatch(deploy, /docker build/, 'live:deploy bouwt na READY opnieuw uit onbewezen bron');
  assert.match(deploy, /IMAGE="\$kandidaat"/);
  assert.match(deploy, /BACKUP_IMAGE="\$kandidaat_backup"/);
  assert.match(deploy, /docker image inspect --format='\{\{\.Id\}\}' "\$kandidaat"/);
  assert.ok(deploy.indexOf('node scripts/live-vrijgave.js', eerstePoort + 1) > eersteDocker,
    'de bron en bewijsset worden vlak vóór de wissel niet opnieuw gecontroleerd');
  const keuring = live.slice(live.indexOf('  golive)'), live.indexOf('  probe)'));
  assert.doesNotMatch(keuring, /docker build|--build-arg/,
    'de productiehost mag geen lokaal alternatief voor de ondertekende CI-kandidaat bouwen');
  assert.match(keuring, /docker pull "\$kandidaat"/);
  assert.match(keuring, /--controle --eis-kandidaat[\s\S]*--sbom=\.release\/sbom\.json/);
  assert.ok(keuring.indexOf('node scripts/imageherkomst.js --controle --eis-kandidaat') <
    keuring.indexOf('docker run --rm --entrypoint node "$kandidaat_registry"'),
  'code uit het kandidaatimage draait voordat de vaste signer en registrydigest zijn bewezen');
  assert.match(keuring, /up -d --no-build --wait[\s\S]*keurmotor keurapp/,
    'het kandidaatimage wordt niet als echte geïsoleerde app gestart');
  assert.match(keuring, /exec -T keurapp node scripts\/sonde\.js/,
    'het gestarte kandidaatproces doorloopt geen readiness/probereis');
  assert.match(keuring, /keurapp node scripts\/pgtoetsen\.js --bewijs-stdout/,
    'PostgreSQL/Redis wordt niet opnieuw in exact het kandidaatimage bewezen');
  assert.match(keuring, /keur_compose run --rm --no-deps[\s\S]*keurgolive node scripts\/golive\.js --bewijs-stdout/);
  const dockerfile = lees('Dockerfile');
  assert.match(dockerfile, /ARG RTG_RELEASE_COMMIT/);
  assert.equal((dockerfile.match(/^FROM [^\n]+@sha256:[a-f0-9]{64}/gm) || []).length, 3,
    'iedere Dockerfile-base hoort aan een immutable multiarch digest vast te staan');
  assert.doesNotMatch(dockerfile, /^COPY \. \.$/m, 'ongekende contextbestanden belanden nog in het image');
  assert.doesNotMatch(lees('docker-compose.live.yml'), /scripts\/docker\/(?:backup|herstel)\.sh:/,
    'een hostscript kan de getekende backupimage na READY nog overschrijven');
});

test('de kandidaat gebruikt een eigen project en uitsluitend vluchtige keurinfra', () => {
  const live = lees('scripts/docker/live.sh');
  const keuring = live.slice(live.indexOf('  golive)'), live.indexOf('  probe)'));
  assert.match(live, /docker compose --project-name "\$KEUR_PROJECT"/);
  assert.match(keuring, /up -d --no-build --wait[\s\S]*keurpostgres keurredis keurclamav keurmotor keurapp/);
  assert.doesNotMatch(keuring, /--wait\s+(?:postgres|redis|clamav|motor|app)(?:\s|$)/,
    'kandidaatkeuring mag geen productiedienst starten of recreëren');

  const compose = lees('docker-compose.yml');
  const blok = naam => {
    const begin = compose.indexOf('\n  ' + naam + ':');
    assert.ok(begin >= 0, naam + ' ontbreekt');
    const volgende = /^  [A-Za-z][A-Za-z0-9_-]*:\s*$/gm;
    volgende.lastIndex = begin + 4;
    const raak = volgende.exec(compose);
    const einde = raak ? raak.index - 1 : compose.length;
    return compose.slice(begin, einde < 0 ? compose.length : einde);
  };
  for (const naam of ['keurmotor', 'keurapp', 'keurredis', 'keurpostgres', 'keurclamav']) {
    const service = blok(naam);
    assert.doesNotMatch(service, /\brtg_env\b/, naam + ' leest nog productieconfiguratie');
    assert.doesNotMatch(service, /\brtg-(?:data|pg|pgdata|redis|motor|clamav|sentinel):/, naam + ' koppelt een live volume');
    assert.doesNotMatch(service, /^\s+- (?:data|edge)$/m, naam + ' hangt aan een live netwerk');
  }
  const app = blok('keurapp');
  assert.doesNotMatch(app, /@postgres:5432|redis:\/\/redis:6379|depends_on:[\s\S]*(?:^\s{6}(?:postgres|redis|motor|clamav):)/m);
  assert.match(blok('keurpostgres'), /tmpfs:[\s\S]*\/tmp\/pgdata/);
  assert.match(blok('keurredis'), /tmpfs:[\s\S]*\/data/);
  assert.match(compose, /keurdata:\n\s+internal: true/);
  assert.match(blok('keurgolive'), /RTG_ENV_FILE: \/run\/secrets\/rtg_env/,
    'alleen de eenmalige niet-serverkeuring mag liveconfig read-only beoordelen');
});

test('container-golive draagt papieren en gebruikt een geverifieerd imagebewijs', () => {
  const ignore = lees('.dockerignore');
  assert.match(ignore, /!VERWERKINGSREGISTER\.md/);
  assert.match(ignore, /!DATALEK\.md/);
  assert.match(lees('scripts/golive.js'), /runtime-release-stempel/);
  const bewijs = lees('scripts/release-bewijs.js');
  assert.match(bewijs, /filter\(n => n\.endsWith\('\.json'\)\)/,
    'rootregisters vallen nog buiten het imagebewijs');
  assert.match(lees('scripts/lib/live-kandidaat.js'), /live-kandidaat-runtime-bewijs\.json/);
  assert.match(lees('scripts/lib/live-kandidaat.js'), /bron-release-bewijs\.json/);
  assert.match(lees('scripts/lib/live-kandidaat.js'), /image-release-bewijs\.json/);
  assert.doesNotMatch(lees('scripts/lib/live-kandidaat.js'), /motor\/target\/release\/rtg-motor.*rtg-motor/s,
    'een verse checkout wordt nog ten onrechte met lokale Rust-buildbytes vergeleken');
  assert.match(lees('docker-compose.yml'), /test: \["CMD", "node", "scripts\/motor-health\.js"\]/,
    'motor-health leunt nog op kale /api/leeft-liveness');
  assert.match(lees('scripts/lib/motor-proef.js'), /snapshotGeldig[\s\S]*api\/bank\/status/,
    'geld-readiness bewijst niet beide grootboeken en de snapshotstatus');
  assert.ok(require('../server/config/external-release').ALLE_CONTROLES.includes('deploymentRollback'),
    'de geïsoleerde readinessreis mag de echte externe rollbackrepetitie niet vervangen');
  assert.doesNotMatch(lees('docker-compose.yml'), /RTG_MOTOR_GELD:\s*\$\{/,
    'Compose overschrijft de gekeurde motorautoriteit uit het productiesecret');
  assert.doesNotMatch(lees('scripts/docker/controle.js'), /RTG_BETALEN_UIT !== '1'/,
    'de hostcheck maakt een volwaardige geldrelease structureel onmogelijk');
});

test('rollback herstelt app, motor, sentinel, backup en de vorige bewijs-pin', () => {
  const live = lees('scripts/docker/live.sh');
  assert.match(live, /vorig_backup/);
  assert.match(live, /vorige_pin/);
  assert.match(live, /IMAGE="\$vorig"[\s\S]*BACKUP_IMAGE="\$vorig_backup"[\s\S]*RTG_RELEASE_BEWIJS_SHA256="\$vorige_pin"/);
  assert.match(live, /compose up -d --no-build motor app sentinel backup/);
  assert.match(live, /RTG_EERSTE_UITROL.*BEVESTIGD-ZONDER-ROLLBACK/,
    'een eerste uitrol zonder hersteldoel gebeurt nog stilzwijgend');
});

test('de imageworkflow publiceert alleen een getekende kandidaat en geen officiële release', () => {
  const bron = lees('.github/workflows/release-image.yml');
  assert.match(bron, /permissions:[\s\S]*?actions:\s*read[\s\S]*?packages:\s*write/,
    'commitgebonden workflowbewijs mist leesrecht op de Actions-autoriteit');
  assert.match(bron, /actions\/checkout@[^\n]*\n\s+with:[\s\S]*?fetch-depth: 0\n\s+persist-credentials: false/,
    'historische releaseproeven vereisen de volledige Git-geschiedenis');
  const afbouw = bron.indexOf('npm run afbouw:software');
  const vooraf = bron.indexOf('node scripts/release-workflow-bewijs.js');
  const gereedschap = bron.indexOf('sudo apt-get install -y -qq libxml2-utils redis-server');
  assert.ok(gereedschap >= 0 && gereedschap < afbouw,
    'de volledige suite vereist xmllint en een eigen redis-server executable, ook naast de servicecontainer');
  assert.match(lees('.github/workflows/ci.yml'), /sudo apt-get install -y -qq libxml2-utils redis-server/,
    'de gewone testscherven moeten dezelfde echte Redis-protocolproef kunnen uitvoeren');
  const pg = bron.indexOf('run: node scripts/ci-pg-bewijs.js');
  const bootstrap = bron.indexOf('imageherkomst.js --sleutelcontrole');
  const sleutel = bron.indexOf('imageherkomst.js --sleutelcontrole', afbouw);
  const kandidaat = bron.indexOf('docker push "$RTG_CANDIDATE_IMAGE"');
  const teken = bron.indexOf('imageherkomst.js --binden');
  const controle = bron.indexOf('imageherkomst.js --controle');
  assert.ok(vooraf >= 0 && vooraf < afbouw && vooraf < kandidaat,
    'voorafgaande workflowbewijzen worden niet vóór afbouw en publicatie geweigerd');
  assert.match(bron.slice(Math.max(0, vooraf - 350), vooraf + 100),
    /GITHUB_TOKEN:\s*\$\{\{ github\.token \}\}[\s\S]*RTG_RELEASE_EXPECTED_COMMIT:\s*\$\{\{ github\.sha \}\}/,
    'de workflowpoort is niet aan GitHub-authoriteit en exact de kandidaatcommit gebonden');
  assert.match(bron.slice(Math.max(0, vooraf - 500), vooraf),
    /RTG_RELEASE_BRON:\s*\$\{\{ github\.ref_type == 'branch' && github\.ref_name \|\| 'main' \}\}/,
    'de bron van het workflowbewijs is de ref van de releaserun zelf, met main als terugval voor een tag');
  assert.ok(afbouw >= 0 && afbouw < kandidaat, 'de volledige software-afbouw staat niet vóór het kandidaatimage');
  assert.ok(bootstrap >= 0 && bootstrap < afbouw,
    'de drie signingrollen worden niet vóór de bouw gecontroleerd');
  assert.ok(pg > afbouw && pg < kandidaat && /postgres:19-alpine/.test(bron) && /redis:7-alpine/.test(bron),
    'het kandidaatimage kan ontstaan zonder PostgreSQL/Redis-duurzaamheidsbewijs');
  assert.doesNotMatch(bron, /run: node scripts\/pgtoetsen\.js/,
    'een tweede PG-run vervangt de door de volledige suite gepinde bewijsbytes');
  const bewaar = bron.slice(bron.indexOf('- name: Softwarebewijs bewaren'), bron.indexOf('- name: Bevries CI-uitvoering'));
  assert.match(bewaar, /if: always\(\)/, 'mislukte ronden moeten hun bewijs behouden');
  for (const pad of ['SUITE.json', '.release/pg-bewijs.json', '.release/schermsuite-bewijs.json',
    '.release/release-gate-bewijs.json', '.release/staging-bewijs.json', '.release/afbouwoordeel.json',
    '.release/prerelease-workflows.json'])
    assert.ok(bewaar.includes(pad), 'ontbrekend overdraagbaar softwarebewijs: ' + pad);
  assert.doesNotMatch(bewaar, /\.release\/\*|path: \.release\s*$/, 'geen ongefilterde secretmap uploaden');
  assert.ok(sleutel > afbouw && sleutel < kandidaat,
    'de ondertekeningssleutel wordt niet vóór publicatie tegen het vertrouwensanker bewezen');
  assert.ok(teken > kandidaat, 'de kandidaatdigest wordt niet verplicht getekend');
  assert.ok(controle > teken, 'de verplichte handtekening wordt niet teruggecontroleerd');
  assert.doesNotMatch(bron, /docker (?:tag|push) "\$RTG_RELEASE_IMAGE"/,
    'CI kan nog een officiële releasetag maken zonder container-golive, rollback en READY');
  assert.doesNotMatch(bron, /RTG_RELEASE_IMAGE=/,
    'een kandidaatworkflow hoort geen officiële release-identiteit te claimen');
  assert.match(bron, /--image="\$RTG_CANDIDATE_IMAGE" --digest="\$digest"/,
    'de handtekening noemt niet het kandidaatimage dat werkelijk is gebouwd');
  assert.doesNotMatch(bron, /Zeg het hardop als de release ongetekend is/,
    'de oude waarschuwingsuitweg voor ongetekende releases bestaat nog');
  assert.match(bron, /ci-suite\.json[\s\S]*ci-schermsuite-bewijs\.json[\s\S]*ci-pg-bewijs\.json/,
    'CI-uitvoering wordt niet als vaste provenance-invoer bewaard');
  assert.match(bron, /name:\s*herkomst[\s\S]*\.release\/prerelease-workflows\.json[\s\S]*include-hidden-files:\s*true/,
    'het commitgebonden prereleasedossier verlaat de build niet met de herkomst');
  const herkomst = lees('scripts/imageherkomst.js');
  assert.match(herkomst, /vooraf:\s*'\.release\/prerelease-workflows\.json'/,
    'BUILD bindt het voorafgaande workflowbewijs niet');
  assert.match(herkomst, /uitvoeringHashes[\s\S]*CI-uitvoeringsbewijs/,
    'signed provenance bindt unit-, scherm- en PG-bewijs niet');
});

test('CodeQL levert een exact commitgebonden nul-resultatenartifact aan de releasepoort', () => {
  const workflow = lees('.github/workflows/codeql.yml');
  const prerelease = lees('scripts/release-workflow-bewijs.js');
  assert.match(workflow, /github\/codeql-action\/analyze@[a-f0-9]{40}[\s\S]*output:\s*codeql-results/,
    'de CodeQL-run bewaart zijn eigen SARIF niet voor beoordeling');
  assert.match(workflow, /node scripts\/codeql-verdict\.js --dir=codeql-results/,
    'workflow-success wordt niet van nul echte SARIF-resultaten onderscheiden');
  assert.match(workflow, /name:\s*codeql-verdict[\s\S]*\.release\/codeql-verdict\.json/,
    'het commitgebonden CodeQL-verdict wordt niet als bewijsartifact bewaard');
  assert.match(prerelease, /workflow:'codeql\.yml'[\s\S]*artifacts:Object\.freeze\(\['codeql-verdict'\]\)/,
    'release-image accepteert nog een CodeQL-run zonder nul-resultatenartifact');
});

test('live deploy vereist een aparte handmatig ondertekende productiepromotie', () => {
  const vrijgave = lees('scripts/live-vrijgave.js');
  const promotie = lees('scripts/lib/productie-promotie.js');
  assert.match(vrijgave, /productie-promotie.*controleer/);
  assert.match(promotie, /trust\.authorizedPrivate\(root, 'PROMOTION', env\)/);
  assert.equal(require('../server/config/release-trust').ROLES.PROMOTION.secret, 'RTG_PROMOTION_SIGN_KEY');
  assert.match(promotie, /trust\.verify\('PROMOTION', documentBytes, sigTekst, key\)/);
  assert.match(promotie, /deploy\/promotie-sleutel\.pub/);
  assert.match(promotie, /bewijskaart/);
  assert.match(promotie, /live-kandidaat.*controleer/);
  assert.doesNotMatch(lees('package.json').match(/"afbouw:alles"[^\n]*/)[0], /promotie:teken/,
    'de appcode mag zichzelf na afbouw automatisch autoriseren');
});

/* ---- PostgreSQL 16 -> 19 -------------------------------------------------- */

const dienst = (bron, naam) => {
  const begin = bron.indexOf('\n  ' + naam + ':\n');
  assert.ok(begin >= 0, 'dienst ' + naam + ' ontbreekt');
  const rest = bron.slice(begin + 1);
  const eind = rest.slice(1).search(/\n  (?:#[^\n]*\n  )*[a-z0-9-]+:\n/);
  return eind < 0 ? rest : rest.slice(0, eind + 1);
};

test('database, back-up en CI staan op dezelfde PostgreSQL-major, en de overgang is bedraad', () => {
  const basis = lees('docker-compose.yml');
  const pg = dienst(basis, 'postgres'), wacht = dienst(basis, 'pg-overgang'),
    oud = dienst(basis, 'postgres16'), over = dienst(basis, 'pg-migratie');
  const image = b => b.match(/\n    image: (\S+)\n/)[1];
  assert.match(image(pg), /^postgres:19-alpine@sha256:[a-f0-9]{64}$/);
  // De back-up dumpt en herstelt met de major van de server: een oudere pg_dump
  // weigert een nieuwere server, een nieuwere pg_restore stuurt wat een oudere
  // niet kent. De digest mag verschillen (een patchrelease), de major niet.
  const tag = ref => ref.split('@')[0];
  const backupBasis = lees('Dockerfile').match(/^FROM (\S+) AS backup-runtime$/m);
  assert.ok(backupBasis, 'de back-upbasis is niet gevonden');
  assert.equal(tag(backupBasis[1]), tag(image(pg)), 'het back-upimage volgt de PostgreSQL-major van de database in Compose niet meer');
  assert.equal(image(dienst(basis, 'keurpostgres')), image(pg), 'de keurdatabase test een andere versie dan er live draait');
  for (const rel of ['.github/workflows/ci.yml', '.github/workflows/release-image.yml'])
    assert.doesNotMatch(lees(rel), /image: postgres:(?!19-alpine)/, rel + ' toetst nog tegen een andere PostgreSQL');

  // De database start pas na de wacht, en staat op het nieuwe volume.
  assert.match(pg, /depends_on:\n      pg-overgang:\n        condition: service_completed_successfully/);
  assert.match(pg, /- rtg-pgdata:\/var\/lib\/postgresql\n/);
  assert.doesNotMatch(pg, /rtg-pg:|PGDATA/, 'PostgreSQL 19 mag het volume van 16 niet beschrijven');
  // De wacht leest alleen, en hangt niet aan het app- of back-upimage: een
  // rollback van die images mag de database niet onstartbaar maken.
  assert.equal(image(wacht), image(pg));
  assert.match(wacht, /- rtg-pg:\/oud:ro\n/); assert.match(wacht, /- rtg-pgdata:\/var\/lib\/postgresql:ro\n/);
  assert.match(wacht, /- \.\/scripts\/docker\/pg-overgang\.sh:\/usr\/local\/bin\/rtg-pg-overgang:ro\n/);
  assert.match(wacht, /read_only: true/); assert.match(wacht, /network_mode: none/); assert.match(wacht, /cap_drop:\n      - ALL/);
  // De oude server en het overzetten bestaan alleen in het migratieprofiel.
  assert.match(image(oud), /^postgres:16-alpine@sha256:[a-f0-9]{64}$/);
  for (const b of [oud, over]) assert.match(b, /profiles: \["pg-migratie"\]/);
  assert.match(oud, /- rtg-pg:\/var\/lib\/postgresql\/data\n/);
  assert.match(oud, /entrypoint: \["\/bin\/sh", "\/usr\/local\/bin\/rtg-pg16-start"\]/);
  assert.match(oud, /- \.\/scripts\/docker\/pg16-start\.sh:\/usr\/local\/bin\/rtg-pg16-start:ro\n/);
  assert.match(lees('scripts/docker/pg16-start.sh'),
    /if \[ -e "\$PGDATA\/postmaster\.pid" \] && \[ "\$\{RTG_PG16_SLOT_IS_VERLATEN:-\}" != "ja" \]; then\n[\s\S]*exit 78\nfi\nexec docker-entrypoint\.sh postgres\n$/,
    'een tweede PostgreSQL 16 kan weer opkomen naast een draaiende');
  assert.equal(image(over), image(pg));
  assert.match(over, /- \.\/scripts\/docker\/pg-migratie\.sh:\/usr\/local\/bin\/rtg-pg-migratie:ro\n/);
  assert.match(over, /- rtg-pgdata:\/var\/lib\/postgresql\n/);
  assert.doesNotMatch(over, /rtg-pg:/, 'het overzetten mag het oude volume niet koppelen: het leest de oude server over het netwerk');
  assert.match(over, /depends_on:\n      postgres16:\n        condition: service_healthy/);
  const volumes = basis.slice(basis.indexOf('\nvolumes:\n'));
  for (const v of ['rtg-pg', 'rtg-pgdata']) assert.match(volumes, new RegExp('\\n  ' + v + ':\\n'), v + ': het oude volume hoort als terugweg te blijven staan naast het nieuwe');
  assert.doesNotMatch(lees('docker-compose.live.yml'), /pg-overgang|pg-migratie|postgres16|rtg-pgdata/,
    'de live-overlay hoort de overgang niet te kunnen verbuigen');
  // De wacht schrijft nergens; het overzetten markeert pas na de vergelijking.
  const wachtcode = lees('scripts/docker/pg-overgang.sh').split('\n').filter(r => !/^\s*#/.test(r)).join('\n')
    .replace(/>&2|2>\/dev\/null/g, '');
  assert.doesNotMatch(wachtcode, /(?:^|[\s;&|])(?:rm|mv|cp|touch|mkdir|chmod|chown|tee|dd|ln)\s|>/m, 'de wacht hoort nergens te schrijven');
  const script = lees('scripts/docker/pg-migratie.sh');
  assert.ok(script.indexOf('diff "$werk/inhoud.oud" "$werk/inhoud.nieuw"') > 0 &&
    script.indexOf('diff "$werk/inhoud.oud" "$werk/inhoud.nieuw"') < script.indexOf('mv "$merk.tmp" "$merk"'));
  assert.match(lees('.github/workflows/ci.yml'), /run: node scripts\/pgmigratieproef\.js\n/, 'de echte overgangsproef draait niet meer in CI');
});

/* Het uitrolscript zelf, uitgevoerd. docker en node zijn hier opnemers die
   antwoorden wat een host zou antwoorden; zo is te zien WELKE opdrachten het
   script geeft en in welke volgorde, zonder dat er iets draait. */
function draaiLive(opdracht, { wacht, migratie = 0 }) {
  const { spawnSync } = require('node:child_process');
  const os = require('node:os');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-live-'));
  try {
    const bin = path.join(map, 'bin'), log = path.join(map, 'opdrachten.log');
    fs.mkdirSync(bin); fs.mkdirSync(path.join(map, 'scripts/docker'), { recursive: true }); fs.mkdirSync(path.join(map, 'deploy'));
    fs.copyFileSync(path.join(ROOT, 'scripts/docker/live.sh'), path.join(map, 'scripts/docker/live.sh'));
    fs.writeFileSync(path.join(map, 'deploy/live.env'), 'RTG_DOMEIN=voorbeeld.test\n');
    fs.writeFileSync(path.join(map, '.env.productie'), 'APP_URL=https://voorbeeld.test\n');
    const A = 'sha256:' + 'a'.repeat(64), B = 'sha256:' + 'b'.repeat(64), K = 'sha256:' + 'c'.repeat(64), L = 'sha256:' + 'd'.repeat(64), PIN = 'e'.repeat(64);
    fs.writeFileSync(path.join(bin, 'node'), `#!/bin/sh
echo "node $*" >> "${log}"
case "$1" in
  -e) exec "${process.execPath}" "$@" ;;
  scripts/live-vrijgave.js) printf '%s\\n' releasecommit kandidaat-app ${K} kandidaat-backup ${L} ${PIN} ;;
esac
exit 0
`, { mode: 0o755 });
    fs.writeFileSync(path.join(bin, 'docker'), `#!/bin/sh
echo "docker $*" >> "${log}"
case "$*" in
  *"run --rm --no-deps pg-overgang"*) echo "[pg-overgang] antwoord van de opnemer"; exit ${wacht} ;;
  *"--profile pg-migratie run --rm pg-migratie"*) exit ${migratie} ;;
  *"ps -q postgres"*) echo dbid ;;
  *"ps -q motor app sentinel backup"*) printf '%s\\n' motorid appid sentinelid backupid ;;
  *"ps -q app"*) echo appid ;;
  *"ps -q backup"*) echo backupid ;;
  "inspect --format={{.Image}} appid") echo ${A} ;;
  "inspect --format={{.Image}} backupid") echo ${B} ;;
  "inspect --format={{.State.Health.Status}} dbid") echo healthy ;;
  "image inspect --format={{.Id}} kandidaat-app") echo ${K} ;;
  "image inspect --format={{.Id}} kandidaat-backup") echo ${L} ;;
  *"--entrypoint sha256sum"*) echo "${PIN}  /app/release-bewijs.json" ;;
esac
exit 0
`, { mode: 0o755 });
    const r = spawnSync('sh', [path.join(map, 'scripts/docker/live.sh'), opdracht], {
      encoding: 'utf8', timeout: 60000,
      env: { PATH: bin + path.delimiter + process.env.PATH, HOME: map }
    });
    const opdrachten = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean) : [];
    return { code: r.status, fout: r.stderr + (r.error ? String(r.error) : ''), uit: r.stdout, opdrachten,
      plek: stuk => opdrachten.findIndex(o => o.includes(stuk)),
      gewisseld: fs.existsSync(path.join(map, '.rtg-live-release')) };
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
}
const STIL = 'stop app motor sentinel backup postgres', OVER = '--profile pg-migratie run --rm pg-migratie',
  WISSEL = 'up -d --no-build postgres redis motor app sentinel backup';

test('een gewone uitrol op een installatie met PostgreSQL 16-gegevens weigert voordat er iets stilligt', () => {
  const r = draaiLive('deploy', { wacht: 78 });
  assert.equal(r.code, 78, r.fout);
  assert.match(r.fout, /npm run live:backup[\s\S]*npm run live:pg-migratie/);
  assert.equal(JSON.parse(lees('package.json')).scripts['live:pg-migratie'], 'sh scripts/docker/live.sh pg-migratie');
  for (const stuk of [' stop ', ' up -d', OVER, 'docker start', 'promotieboek.js --archiveer'])
    assert.equal(r.plek(stuk), -1, 'er is al iets gedaan vóór de weigering: ' + stuk);
  assert.equal(r.gewisseld, false);
  // Kon de wacht zelf niet draaien, dan is dat geen "niets over te zetten".
  const stuk = draaiLive('deploy', { wacht: 125 });
  assert.equal(stuk.code, 70, stuk.fout);
  assert.match(stuk.fout, /antwoord van de opnemer/, 'wat de wacht zei gaat verloren');
  assert.equal(stuk.plek(' up -d'), -1);
});

test('een gewone uitrol op een overgezette of verse installatie loopt zoals voorheen', () => {
  const r = draaiLive('deploy', { wacht: 0 });
  assert.equal(r.code, 0, r.fout);
  assert.ok(r.plek('run --rm --no-deps pg-overgang') >= 0 && r.plek('run --rm --no-deps pg-overgang') < r.plek(WISSEL));
  for (const stuk of [' stop ', OVER, 'docker start']) assert.equal(r.plek(stuk), -1, stuk);
  assert.equal(r.gewisseld, true);
  // En pg-migratie waar niets over te zetten valt, doet niets.
  const niets = draaiLive('pg-migratie', { wacht: 0 });
  assert.equal(niets.code, 64, niets.fout);
  for (const stuk of [' stop ', ' up -d', OVER]) assert.equal(niets.plek(stuk), -1, stuk);
});

test('pg-migratie legt eerst stil, zet dan over en wisselt pas daarna naar de nieuwe release', () => {
  const r = draaiLive('pg-migratie', { wacht: 78 });
  assert.equal(r.code, 0, r.fout);
  const volgorde = ['promotieboek.js --rollback', 'promotieboek.js --archiveer', STIL, OVER, 'rm --stop --force postgres16', WISSEL].map(r.plek);
  assert.ok(volgorde.every(i => i >= 0), JSON.stringify(volgorde));
  assert.deepEqual(volgorde, [...volgorde].sort((a, b) => a - b), 'de volgorde klopt niet: ' + JSON.stringify(volgorde));
  assert.equal(r.plek('docker start'), -1);
  assert.equal(r.gewisseld, true);
});

test('mislukt het overzetten, dan gaan precies de oude containers weer aan en wordt er niets gewisseld', () => {
  const r = draaiLive('pg-migratie', { wacht: 78, migratie: 65 });
  assert.equal(r.code, 1, r.fout);
  assert.match(r.fout, /NIET overgezet \(code 65\)[\s\S]*draait weer op PostgreSQL 16/);
  const db = r.plek('docker start dbid'), rest = r.plek('docker start motorid appid sentinelid backupid');
  assert.ok(r.plek(OVER) < r.plek('rm --stop --force postgres16') && r.plek('rm --stop --force postgres16') < db && db < rest,
    'eerst de oude 16 uit het migratieprofiel weg, dan de database, dan de rest: ' + r.opdrachten.join(' | '));
  assert.equal(r.plek(' up -d'), -1, 'na een mislukte migratie mag de nieuwe release niet opkomen');
  assert.equal(r.plek('compose start'), -1);
  assert.equal(r.gewisseld, false);
});

test('live:backup leest de database die er draait en vervangt nooit een dienst', () => {
  const r = draaiLive('backup', { wacht: 78 });
  assert.equal(r.code, 0, r.fout);
  assert.equal(r.opdrachten.length, 1, r.opdrachten.join('\n'));
  assert.match(r.opdrachten[0], / run --rm --no-deps -e RTG_BACKUP_ONCE=1 backup$/);
});
