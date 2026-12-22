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
  // Hij leest de markering op het nieuwe volume, en schrijft daar nooit. Zonder
  // deze koppeling start een herhaling 16 na de overgang gewoon weer, en zet zij
  // daarmee de wacht op 79 (scripts/docker/pg16-start.sh, geval 2).
  assert.match(oud, /- rtg-pgdata:\/nieuw:ro\n/, 'de oude server ziet niet of de overgang al is afgerond');
  assert.match(lees('scripts/docker/pg16-start.sh'), /\$\{RTG_PG_NIEUW_DIR:-\/nieuw\}\/\.rtg-pg16-naar-19/);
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
   script geeft en in welke volgorde, zonder dat er iets draait.

   De opnemer heeft een TOESTAND: een bestand per container met zijn dienst,
   stand, volume en image. Na een stop geeft `ps -q` hem niet meer en `ps -aq` nog wel,
   na `docker start` weer allebei. Zonder die toestand bleef de terugweg groen
   terwijl hij in werkelijkheid niets meer had om te starten.

   Knoppen (alles heeft een gewone stand):
     wacht     exitcodes van de overgangswacht, per vraag; de laatste blijft gelden
     migratie  exitcode van het overzetten, stop die van `compose stop`
     up        exitcodes van `up -d`, per keer; de laatste blijft gelden
     klaar     vanaf de hoeveelste `up` de site antwoordt (0 altijd, 99 nooit)
     gezond    de hoeveelste vraag naar de database "healthy" krijgt
     startFout ID dat niet wil starten; stand: { dienst: stand } vooraf
     signaal   { bij: 'stop' | 'migratie', naam } aan live.sh, midden in die stap
     wees      het overzetten loopt door nadat zijn client weg is
     nogeens   Ctrl-C terwijl de wacht voor de tweede keer wordt gevraagd: die
               raakt docker als hij in de procesgroep van live.sh zit, en de
               container als docker de terminal als invoer heeft
     live      wat .rtg-live-release als draaiend image noemt (gewoon: het oude)
     dump      major van pg_dump in het oude en het nieuwe back-upimage */
const A = 'sha256:' + 'a'.repeat(64), B = 'sha256:' + 'b'.repeat(64), K = 'sha256:' + 'c'.repeat(64), L = 'sha256:' + 'd'.repeat(64), PIN = 'e'.repeat(64);
const DOEL = 'sha256:' + 'f'.repeat(64), STEMPEL = '20261222T030000Z';
const NEP_DOCKER = `#!/bin/sh
S="@S@"
case "$*" in
  *" up -d"*) echo "docker $* [app=$RTG_IMAGE backup=$RTG_BACKUP_IMAGE]" >> "$S/opdrachten.log" ;;
  *) echo "docker $*" >> "$S/opdrachten.log" ;;
esac
# Een container is een bestand: dienst stand eenmalig volume image.
lees() { read -r dienst stand eenmalig volume image < "$S/c/$1" 2>/dev/null; }
schrijf() { echo "$dienst $stand $eenmalig $volume $image" > "$S/c/$1"; }
knop() { read -r antwoord < "$S/$1"; }
# De N-de keer dat er om "$1" wordt gevraagd: het N-de woord, daarna het laatste.
beurt() {
  n=0; [ ! -e "$S/n.$1" ] || read -r n < "$S/n.$1"; n=$((n + 1)); echo "$n" > "$S/n.$1"
  i=0; while read -r antwoord; do i=$((i + 1)); [ "$i" -lt "$n" ] || break; laatste="$antwoord"; done < "$S/$1"
  antwoord="\${antwoord:-$laatste}"
}
seinen() {
  knop signaal.bij
  if [ "$antwoord" = "$1" ] && [ ! -e "$S/geseind" ]; then
    : > "$S/geseind"
    # Zegt de toets dat de uitvoer wegvalt, wacht dan tot dat ook zo is.
    while [ -e "$S/wacht-op-dichte-uitvoer" ]; do /bin/sleep 0.02; done
    knop signaal.naam; kill -s "$antwoord" "$PPID"
  fi
}
lijst() { # draait | alles | draait-ook-eenmalig, dan de diensten
  welke="$1"; shift
  for d in "$@"; do for c in "$S"/c/*; do
    lees "\${c##*/}"; [ "$dienst" = "$d" ] || continue
    case "$welke:$stand:$eenmalig" in alles:*|draait:running:False|draait-ook-eenmalig:running:*) echo "\${c##*/}" ;; esac
  done; done
}
case "$*" in
  *"run --rm --no-deps pg-overgang") echo "[pg-overgang] antwoord van de opnemer"; beurt wacht
    if [ -e "$S/nogeens" ] && [ "$n" -ge 2 ]; then
      if [ "$(ps -o pgid= -p "$$")" = "$(ps -o pgid= -p "$PPID")" ] || read -r toets; then exit 130; fi
    fi
    exit "$antwoord" ;;
  *"--entrypoint postgres pg-overgang --version") echo "postgres (PostgreSQL) 19.0" ;;
  *"--entrypoint pg_dump ${B} --version") knop dump.oud; echo "pg_dump (PostgreSQL) $antwoord.15" ;;
  *"--entrypoint pg_dump kandidaat-backup --version") knop dump.nieuw; echo "pg_dump (PostgreSQL) $antwoord.0" ;;
  *"--profile pg-migratie run --rm pg-migratie")
    echo "postgres16 running False oudvolume pg16" > "$S/c/hulpid"
    if [ -e "$S/wees" ]; then echo "pg-migratie running True nieuwvolume pg19" > "$S/c/weesid"; fi
    seinen migratie; knop migratie; exit "$antwoord" ;;
  *"--profile pg-migratie logs "*" postgres16") [ ! -e "$S/c/hulpid" ] || echo "[postgres16] GEWEIGERD: antwoord van de opnemer" ;;
  *"--profile pg-migratie rm --stop --force postgres16") if [ ! -e "$S/hulp-blijft" ]; then rm -f "$S/c/hulpid"; fi ;;
  *" ps -aq --status running "*) lijst draait-ook-eenmalig \${*#* --status running } ;;
  *" ps -aq "*) lijst alles \${*#* ps -aq } ;;
  *"compose "*" ps -q "*) lijst draait \${*#* ps -q } ;;
  "ps -q --no-trunc --filter volume="*) for c in "$S"/c/*; do lees "\${c##*/}"; if [ "$volume $stand" = "\${5#volume=} running" ]; then echo "\${c##*/}"; fi; done ;;
  *" stop "*)
    knop stop; code="$antwoord"
    # Mislukt de stop, dan is hij halverwege: de database draait nog.
    for d in \${*#* stop }; do if [ "$code" != 0 ] && [ "$d" = postgres ]; then continue; fi
      for c in $(lijst draait-ook-eenmalig "$d"); do lees "$c"; stand=exited; schrijf "$c"; done; done
    seinen stop; exit "$code" ;;
  "start "*) shift; knop startfout; for c in "$@"; do
      if [ "$c" = "$antwoord" ]; then echo "start weigert" >&2; exit 1; fi
      lees "$c" || exit 1; stand=running; schrijf "$c"; done ;;
  "rm --force "*) shift 2; for c in "$@"; do rm -f "$S/c/$c"; done ;;
  *" up -d"*) beurt up; exit "$antwoord" ;;
  "inspect "*"{{.Image}}"*) lees "$3" && echo "$image" ;;
  "inspect "*"{{.State.Status}}"*) lees "$3" && echo "$stand $eenmalig" ;;
  "inspect "*"{{range .Mounts}}"*) lees "$3" && [ "$volume" = oudvolume ] && echo oudvolume ;;
  "inspect "*"{{.State.Health.Status}}"*) lees "$3"; if [ "$stand" = running ]; then beurt gezondvraag; echo "$antwoord"; fi ;;
  "image inspect --format={{.Id}} kandidaat-app"|"image inspect --format={{.Id}} bootstrap-app") echo ${K} ;;
  "image inspect --format={{.Id}} kandidaat-backup") echo ${L} ;;
  "image inspect"*"RepoDigests"*) shift 3; echo "$1 [\\"ghcr.io/rtg/x@${DOEL}\\"]" ;;
  *"--entrypoint sha256sum"*) echo "${PIN}  /app/release-bewijs.json" ;;
  *" ownerproof") echo 'RTG_OWNER_READBACK_JSON={}' ;;
esac
exit 0
`;
const NEP_NODE = `#!/bin/sh
S="@S@"
echo "node $*" >> "$S/opdrachten.log"
case "$1" in
  -e) exec "${process.execPath}" "$@" ;;
  scripts/live-vrijgave.js) printf '%s\\n' releasecommit kandidaat-app ${K} kandidaat-backup ${L} ${PIN} ;;
  scripts/artefactketen.js) if [ "$2" = eis-rollback ]; then printf '%s\\n' ${DOEL} ${DOEL} ${A} ${B}; fi ;;
  scripts/live-kandidaat.js) if [ "$2" = --controle-bootstrap ]; then printf '%s\\n' bootstrap-app ${K} x y ${PIN}; fi ;;
  */publieke-tls-proef.js) n=0; [ ! -e "$S/n.up" ] || read -r n < "$S/n.up"; read -r klaar < "$S/klaar"; [ "$n" -ge "$klaar" ] || exit 1 ;;
esac
exit 0
`;
function bereid(knoppen) {
  const { wacht = 0, migratie = 0, stop = 0, up = 0, klaar = 0, gezond = 1, startFout = '-', signaal, wees = false, nogeens = false,
    stand = {}, live = A, dump = [16, 19], extra = [], hulpBlijft = false, eersteUitrol = false } = knoppen;
  const map = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'rtg-live-'));
  const bin = path.join(map, 'bin'), S = path.join(map, 'toestand');
  for (const m of [bin, S, path.join(S, 'c'), path.join(map, 'scripts/docker'), path.join(map, 'deploy'), path.join(map, '.release')]) fs.mkdirSync(m, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'scripts/docker/live.sh'), path.join(map, 'scripts/docker/live.sh'));
  fs.writeFileSync(path.join(map, 'deploy/live.env'), 'RTG_DOMEIN=voorbeeld.test\n' + (eersteUitrol ? 'RTG_EERSTE_UITROL=BEVESTIGD-ZONDER-ROLLBACK\n' : ''));
  fs.writeFileSync(path.join(map, '.env.productie'), 'APP_URL=https://voorbeeld.test\n');
  fs.writeFileSync(path.join(map, 'sleutel.pem'), 'x');
  if (live) fs.writeFileSync(path.join(map, '.rtg-live-release'), [live, B, PIN, ''].join('\n'));
  const zet = (naam, w) => fs.writeFileSync(path.join(S, naam), [].concat(w).join('\n') + '\n');
  zet('wacht', wacht); zet('migratie', migratie); zet('stop', stop); zet('up', up); zet('klaar', klaar); zet('startfout', startFout); zet('dump.oud', dump[0]); zet('dump.nieuw', dump[1]);
  zet('gezondvraag', [...Array(gezond - 1).fill('starting'), 'healthy']);
  zet('signaal.bij', signaal ? signaal.bij : '-'); zet('signaal.naam', signaal ? signaal.naam : '-');
  if (signaal && signaal.uitvoerDicht) zet('wacht-op-dichte-uitvoer', '');
  if (nogeens) zet('nogeens', ''); if (wees) zet('wees', ''); if (hulpBlijft) zet('hulp-blijft', '');
  const maak = (id, dienst, { image = A, volume = '-', eenmalig = 'False', in: s = stand[dienst] || 'running' } = {}) => {
    zet('c/' + id, [dienst, s, eenmalig, volume, image].join(' '));
  };
  maak('dbid', 'postgres', { image: 'pg16', volume: 'oudvolume' });
  maak('motorid', 'motor'); maak('appid', 'app'); maak('sentinelid', 'sentinel'); maak('backupid', 'backup', { image: B });
  for (const [id, dienst, o] of extra) maak(id, dienst, o);
  // sleep is hier een lege opdracht: de wachtlussen tellen, ze hoeven niet te duren.
  for (const [naam, tekst] of [['docker', NEP_DOCKER], ['node', NEP_NODE], ['sleep', '#!/bin/sh\n'], ['git', '#!/bin/sh\necho releasecommit\n']])
    fs.writeFileSync(path.join(bin, naam), tekst.replaceAll('@S@', S), { mode: 0o755 });
  return { map, S, env: { PATH: bin + path.delimiter + process.env.PATH, HOME: map, RTG_BACKUP_PRIVATE_KEY_FILE: path.join(map, 'sleutel.pem') } };
}
function oogst({ map, S }, code, uit, fout) {
  const bestand = p => fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
  const opdrachten = bestand(path.join(S, 'opdrachten.log')).split('\n').filter(Boolean);
  const standen = Object.fromEntries(fs.readdirSync(path.join(S, 'c')).map(id => [id, bestand(path.join(S, 'c', id)).split(' ')[1]]));
  return { code, fout, uit, opdrachten, plek: stuk => opdrachten.findIndex(o => o.includes(stuk)),
    stand: id => standen[id], live: bestand(path.join(map, '.rtg-live-release')).split('\n')[0] };
}
function draaiLive(opdracht, knoppen = {}) {
  const opstelling = bereid(knoppen);
  try {
    const r = require('node:child_process').spawnSync('sh', [path.join(opstelling.map, 'scripts/docker/live.sh'), ...opdracht.split(' ')],
      { encoding: 'utf8', timeout: 60000, env: opstelling.env, input: knoppen.nogeens ? '\x03\n' : '' });
    return oogst(opstelling, r.status, r.stdout, r.stderr + (r.error ? String(r.error) : ''));
  } finally { fs.rmSync(opstelling.map, { recursive: true, force: true }); }
}
const STIL = 'stop app motor sentinel backup postgres', OVER = '--profile pg-migratie run --rm pg-migratie',
  WISSEL = 'up -d --no-build postgres redis motor app sentinel backup', HULP_WEG = 'rm --stop --force postgres16',
  DB_TERUG = 'docker start dbid', REST_TERUG = 'docker start motorid appid sentinelid backupid';
const NIETS = [' stop ', ' up -d', OVER, 'docker start', ' rm --', '--archiveer', 'run --rm herstel', 'owner-init'];
const nietsGedaan = (r, wat) => { for (const stuk of NIETS) assert.equal(r.plek(stuk), -1, wat + ': er is al iets gedaan vóór de weigering: ' + stuk + '\n' + r.opdrachten.join('\n')); };
const opVolgorde = (r, ...stukken) => {
  const p = stukken.map(r.plek);
  assert.ok(p.every((n, i) => n >= 0 && (i === 0 || n > p[i - 1])), 'volgorde ' + JSON.stringify(stukken) + ' is ' + JSON.stringify(p) + '\n' + r.opdrachten.join('\n') + '\n' + r.fout);
};
const allesTerug = r => { for (const id of ['dbid', 'motorid', 'appid', 'sentinelid', 'backupid']) assert.equal(r.stand(id), 'running', id + '\n' + r.opdrachten.join('\n')); };

test('elke opdracht die iets stopt of wisselt vraagt eerst de overgangswacht, en weigert op zijn antwoord', () => {
  for (const opdracht of ['deploy', 'pg-migratie', 'rollback ' + DOEL, 'restore ' + STEMPEL, 'owner'])
    for (const wacht of [78, 79, 1, 125, 137]) {
      if (opdracht === 'pg-migratie' && wacht === 78) continue;   // dat is juist zijn werk
      const r = draaiLive(opdracht, { wacht, dump: [19, 19] }), wat = opdracht + ' bij wachtcode ' + wacht;
      assert.equal(r.code, [78, 79].includes(wacht) ? wacht : 70, wat + '\n' + r.fout);
      nietsGedaan(r, wat);
      assert.equal(r.live, A, wat);
      if (wacht === 78) assert.match(r.fout, /npm run live:backup[\s\S]*npm run live:pg-migratie/, wat);
      else if (wacht === 79) assert.match(r.fout, /PostgreSQL 16 heeft daarna nog gedraaid[\s\S]*PRODUCTION\.md/, wat);
      else assert.match(r.fout, /antwoord van de opnemer[\s\S]*kon niet draaien \(code/, wat + ': wat de wacht zei gaat verloren');
    }
  assert.equal(JSON.parse(lees('package.json')).scripts['live:pg-migratie'], 'sh scripts/docker/live.sh pg-migratie');
});

test('een gewone uitrol op een overgezette of verse installatie loopt zoals voorheen', () => {
  const r = draaiLive('deploy');
  assert.equal(r.code, 0, r.fout);
  // Een overzetting die zichzelf afmaakte nadat live.sh hard was afgebroken, liet de oude 16 aan staan.
  opVolgorde(r, 'run --rm --no-deps pg-overgang', HULP_WEG, WISSEL + ' [app=kandidaat-app backup=kandidaat-backup]');
  for (const stuk of [' stop ', OVER, 'docker start']) assert.equal(r.plek(stuk), -1, stuk);
  assert.equal(r.live, K);
  assert.doesNotMatch(r.fout, /LET OP/);
  // En pg-migratie waar niets over te zetten valt, doet niets.
  const niets = draaiLive('pg-migratie');
  assert.equal(niets.code, 64, niets.fout);
  nietsGedaan(niets, 'pg-migratie zonder 16-gegevens');
  // rollback, restore en owner lopen door als de wacht vrij geeft.
  for (const [opdracht, stuk] of [['rollback ' + DOEL, 'up -d --no-build motor app sentinel backup'], ['restore ' + STEMPEL, 'run --rm herstel'], ['owner', 'up -d --no-build --wait postgres']]) {
    const door = draaiLive(opdracht, { dump: [19, 19] });
    assert.equal(door.code, 0, opdracht + '\n' + door.fout);
    opVolgorde(door, 'run --rm --no-deps pg-overgang', stuk);
  }
});

test('een nieuwe release die niet klaar wordt, gaat terug naar de vorige set, en alleen dan heet dat gelukt', () => {
  const TERUG = 'up -d --no-build motor app sentinel backup [app=' + A + ' backup=' + B + ']';
  for (const [wat, knoppen] of [['de site antwoordt niet', { klaar: 2 }], ['compose up mislukt', { up: [1, 0] }]]) {
    const r = draaiLive('deploy', { ...knoppen, dump: [19, 19] });
    assert.equal(r.code, 1, wat + '\n' + r.fout);
    opVolgorde(r, WISSEL, TERUG);
    assert.match(r.fout, /automatisch naar de volledige immutable rollbackset teruggezet/, wat);
    assert.equal(r.live, A, wat);
  }
  // Komt ook de vorige niet op, of mislukt zijn eigen up, dan is dat geen geslaagde rollback.
  for (const [wat, knoppen] of [['ook de vorige antwoordt niet', { klaar: 99 }], ['de up van de rollback mislukt', { up: [1, 1] }]]) {
    const r = draaiLive('deploy', { ...knoppen, live: B, dump: [19, 19] });
    assert.equal(r.code, 1, wat);
    assert.match(r.fout, /ook de rollback werd niet ready/, wat);
    assert.doesNotMatch(r.fout, /rollbackset teruggezet/, wat);
    assert.equal(r.live, B, wat + ': er mag geen nieuwe stand zijn vastgelegd');
  }
});

test('pg-migratie legt eerst stil, zet dan over en wisselt pas daarna naar de nieuwe release', () => {
  const r = draaiLive('pg-migratie', { wacht: 78 });
  assert.equal(r.code, 0, r.fout);
  opVolgorde(r, 'promotieboek.js --rollback', 'promotieboek.js --archiveer', STIL, OVER, HULP_WEG, WISSEL);
  assert.equal(r.plek('docker start'), -1);
  assert.equal(r.live, K);
});

test('mislukt het overzetten, dan gaan precies de oude containers weer aan en wordt er niets gewisseld', () => {
  const r = draaiLive('pg-migratie', { wacht: 78, migratie: 65, gezond: 4 });
  assert.equal(r.code, 1, r.fout);
  assert.match(r.fout, /NIET overgezet \(code 65\)[\s\S]*draait weer op PostgreSQL 16/);
  // Weigerde de oude server zelf, dan staat de reden alleen in zijn log, en dat gaat met de container weg.
  assert.match(r.fout, /\[postgres16\] GEWEIGERD: antwoord van de opnemer/);
  // Eerst de oude 16 uit het migratieprofiel weg, dan de database, dan de rest.
  opVolgorde(r, OVER, HULP_WEG, DB_TERUG, REST_TERUG);
  allesTerug(r);
  // De rest wacht tot de database gezond is: hier pas bij de vierde vraag.
  assert.equal(r.opdrachten.slice(0, r.plek(REST_TERUG)).filter(o => o.includes('State.Health.Status')).length, 4, r.opdrachten.join('\n'));
  assert.equal(r.plek(' up -d'), -1, 'na een mislukte migratie mag de nieuwe release niet opkomen');
  assert.equal(r.plek('compose start'), -1);
  assert.equal(r.live, A);
});

test('mislukt het stilleggen, dan wordt er niet overgezet en komt de oude site terug', () => {
  const r = draaiLive('pg-migratie', { wacht: 78, stop: 1 });
  assert.equal(r.code, 1, r.fout);
  assert.equal(r.plek(OVER), -1, 'overzetten terwijl er nog iets kan schrijven');
  assert.match(r.fout, /NIET overgezet \(code 1\)[\s\S]*draait weer op PostgreSQL 16/);
  allesTerug(r);
  assert.equal(r.plek(' up -d'), -1);
});

test('de terugweg meldt alleen succes als alles echt terug is', () => {
  const basis = { wacht: 78, migratie: 65 };
  const zonder = (wat, knoppen, reden) => {
    const r = draaiLive('pg-migratie', { ...basis, ...knoppen });
    assert.equal(r.code, 1, wat + '\n' + r.fout);
    assert.doesNotMatch(r.fout, /draait weer op PostgreSQL 16/, wat);
    assert.match(r.fout, reden, wat);
    assert.match(r.fout, /incidentingreep vereist: PRODUCTION\.md/, wat);
    assert.equal(r.plek(' up -d'), -1, wat); assert.equal(r.live, A, wat);
    return r;
  };
  const db = zonder('de database start niet', { startFout: 'dbid' }, /de oude database start niet/);
  assert.equal(db.plek(REST_TERUG), -1, 'de app hoort niet op te komen zonder zijn database');
  zonder('de rest start niet', { startFout: 'appid' }, /de site werd niet klaar/);
  zonder('de site antwoordt niet', { klaar: 99 }, /de site werd niet klaar/);
  // Een tweede server op dezelfde gegevensmap beschadigt haar: dan liever niets aan.
  for (const [wat, knoppen, reden] of [
    ['er draait nog een container op het oude volume', { extra: [['vreemdid', 'elders', { volume: 'oudvolume' }]] }, /nog een andere container op het oude volume \(vreemdid\)/],
    ['de hulpserver wil niet weg', { hulpBlijft: true }, /hulpdiensten postgres16 en pg-migratie zijn niet gestopt/],
    ['er is geen databasecontainer die ooit draaide', { stand: { postgres: 'created' } }, /geen container van PostgreSQL 16 gevonden/]
  ]) assert.equal(zonder(wat, knoppen, reden).plek('docker start'), -1, wat);
});

test('staat de database al op 19 terwijl er nog een 16 ligt, dan legt pg-migratie de site niet stil', () => {
  // Het overzetten wist die 19 niet en weigert dus altijd. Daarna is er geen 16
  // om weer aan te zetten, en bleef een draaiende site uit.
  for (const stand of ['running', 'exited']) {
    const r = draaiLive('pg-migratie', { wacht: 78, stand: { postgres: 'created' }, extra: [['db19', 'postgres', { volume: 'nieuwvolume', in: stand }]] });
    assert.equal(r.code, 78, r.fout);
    nietsGedaan(r, 'database op 19, ' + stand);
    assert.match(r.fout, /twee databases[\s\S]*niets stilgelegd[\s\S]*PRODUCTION\.md/);
  }
});

test('na een mislukte overzetting beslist de wacht en niet de exitcode of 16 weer aan mag', () => {
  const over = draaiLive('pg-migratie', { wacht: [78, 0], migratie: 130 });
  assert.equal(over.code, 1, over.fout);
  assert.match(over.fout, /IS overgezet[\s\S]*npm run live:deploy/);
  assert.doesNotMatch(over.fout, /NIET overgezet|draait weer/);
  for (const wacht of [79, 1, 125]) {
    const r = draaiLive('pg-migratie', { wacht: [78, wacht], migratie: 1 });
    assert.equal(r.code, 1, r.fout);
    assert.match(r.fout, /niet vast te stellen[\s\S]*incidentingreep vereist/);
    assert.equal(r.plek('docker start'), -1, 'bij twijfel gaat 16 niet aan');
  }
  for (const stuk of ['docker start', ' up -d']) assert.equal(over.plek(stuk), -1, stuk);
  assert.equal(over.live, A);
});

test('een onderbreking ruimt de hulpdiensten op en zet de oude site terug', () => {
  for (const [naam, code] of [['INT', 130], ['HUP', 129], ['TERM', 143]]) for (const bij of ['stop', 'migratie']) {
    const r = draaiLive('pg-migratie', { wacht: 78, signaal: { bij, naam }, wees: true }), wat = naam + ' tijdens ' + bij;
    assert.equal(r.code, code, wat + '\n' + r.fout);
    opVolgorde(r, STIL, HULP_WEG, DB_TERUG, REST_TERUG);
    allesTerug(r);
    for (const id of ['hulpid', 'weesid']) assert.equal(r.stand(id), undefined, wat + ': ' + id + ' is blijven staan');
    // Een onderbroken stop kan nog lopen. Zonder herhaling valt een net aangezette container alsnog uit.
    assert.equal(r.opdrachten.slice(0, r.plek(DB_TERUG)).filter(o => o.includes(STIL)).length, 2, wat);
    if (bij === 'stop') assert.equal(r.plek(OVER), -1, wat);
    else opVolgorde(r, OVER, 'docker rm --force weesid', DB_TERUG);
    assert.match(r.fout, /NIET overgezet[\s\S]*draait weer op PostgreSQL 16/, wat);
    assert.equal(r.plek(' up -d'), -1, wat); assert.equal(r.live, A, wat);
  }
  // Een ongeduldige tweede Ctrl-C mag de terugweg niet halverwege laten stranden.
  const nogeens = draaiLive('pg-migratie', { wacht: 78, signaal: { bij: 'migratie', naam: 'INT' }, nogeens: true });
  assert.equal(nogeens.code, 130, nogeens.fout);
  assert.match(nogeens.fout, /draait weer op PostgreSQL 16/);
  allesTerug(nogeens);
  // Viel het signaal na de markering, dan gaat 16 niet meer aan.
  const laat = draaiLive('pg-migratie', { wacht: [78, 0], signaal: { bij: 'migratie', naam: 'INT' } });
  assert.equal(laat.code, 130, laat.fout);
  assert.match(laat.fout, /IS overgezet[\s\S]*npm run live:deploy/);
  assert.equal(laat.plek('docker start'), -1);
});

test('valt met de terminal ook de uitvoer weg, dan loopt de terugweg toch af', async () => {
  const opstelling = bereid({ wacht: 78, signaal: { bij: 'migratie', naam: 'HUP', uitvoerDicht: true }, wees: true });
  try {
    const kind = require('node:child_process').spawn('sh', [path.join(opstelling.map, 'scripts/docker/live.sh'), 'pg-migratie'], { env: opstelling.env, stdio: ['ignore', 'pipe', 'pipe'] });
    const klaar = new Promise(los => kind.on('exit', (code, sein) => los({ code, sein })));
    const log = path.join(opstelling.S, 'opdrachten.log');
    while (!(fs.existsSync(log) && fs.readFileSync(log, 'utf8').includes(OVER)) && kind.exitCode === null) await new Promise(los => setTimeout(los, 10));
    kind.stdout.destroy(); kind.stderr.destroy();
    fs.rmSync(path.join(opstelling.S, 'wacht-op-dichte-uitvoer'), { force: true });
    assert.deepEqual(await klaar, { code: 129, sein: null });
    const r = oogst(opstelling, 129, '', '');
    opVolgorde(r, OVER, HULP_WEG, DB_TERUG, REST_TERUG);
    allesTerug(r);
  } finally { fs.rmSync(opstelling.map, { recursive: true, force: true }); }
});

test('loopt er al een overzetting, dan laat pg-migratie die met rust', () => {
  const r = draaiLive('pg-migratie', { wacht: 78, migratie: 75 });
  assert.equal(r.code, 75, r.fout);
  assert.match(r.fout, /er loopt al een overzetting/);
  for (const stuk of [HULP_WEG, 'rm --force', 'docker start', ' up -d']) assert.equal(r.plek(stuk), -1, stuk);
});

test('na een onderbreking of herstart staat alles stil, en kan de overgang opnieuw met hetzelfde rollbackdoel', () => {
  const plat = { postgres: 'exited', motor: 'exited', app: 'exited', sentinel: 'exited', backup: 'exited' };
  const eenmalig = [['runid', 'app', { image: K, eenmalig: 'True', in: 'exited' }], ['nieuwid', 'app', { image: K, in: 'created' }]];
  const door = draaiLive('pg-migratie', { wacht: 78, stand: plat, extra: eenmalig });
  assert.equal(door.code, 0, door.fout);
  opVolgorde(door, 'promotieboek.js --rollback --image-id=' + A + ' --backup-id=' + B, STIL, OVER, WISSEL);
  const mis = draaiLive('pg-migratie', { wacht: 78, stand: plat, extra: eenmalig, migratie: 65 });
  assert.equal(mis.code, 1, mis.fout);
  opVolgorde(mis, DB_TERUG, REST_TERUG);
  assert.match(mis.fout, /draait weer op PostgreSQL 16/);
  // Een gewone uitrol daarna (de overgang was al af) houdt zijn terugweg ook.
  opVolgorde(draaiLive('deploy', { stand: plat }), 'promotieboek.js --rollback --image-id=' + A, WISSEL);
  // Een gestopte kandidaat die nooit live was, of een container die nooit is gestart, is geen terugweg.
  for (const [wat, knoppen] of [['nooit live', { stand: plat, live: K }], ['zonder stand', { stand: plat, live: null }], ['nooit gestart', { stand: { ...plat, app: 'created' } }]]) {
    const r = draaiLive('pg-migratie', { wacht: 78, ...knoppen });
    assert.equal(r.code, 78, wat + '\n' + r.fout);
    assert.match(r.fout, /geen rollbackdoel/, wat);
    nietsGedaan(r, wat);
  }
});

test('live:backup leest de database die er draait en vervangt nooit een dienst', () => {
  const r = draaiLive('backup', { wacht: 78 });
  assert.equal(r.code, 0, r.fout);
  assert.equal(r.opdrachten.length, 1, r.opdrachten.join('\n'));
  assert.match(r.opdrachten[0], / run --rm --no-deps -e RTG_BACKUP_ONCE=1 backup$/);
});

test('past het back-upimage niet bij de database, dan zegt elke wissel dat, en zet restore niets stil', () => {
  const luid = /LET OP: het back-upimage heeft pg_dump 16 en de database is PostgreSQL 19[\s\S]*GEEN nieuwe back-ups[\s\S]*live:restore/;
  for (const [wat, opdracht, knoppen, code] of [
    ['overgang geslaagd, release niet klaar', 'pg-migratie', { wacht: 78, klaar: 2 }, 1],
    ['een latere mislukte uitrol', 'deploy', { klaar: 2 }, 1],
    ['een handmatige rollback', 'rollback ' + DOEL, {}, 0],
    ['een uitrol met een oud back-upimage', 'deploy', { dump: [16, 16] }, 0]
  ]) {
    const r = draaiLive(opdracht, knoppen);
    assert.equal(r.code, code, wat + '\n' + r.fout);
    assert.match(r.fout, luid, wat);
  }
  // Niet vast te stellen is geen "in orde".
  assert.match(draaiLive('rollback ' + DOEL, { dump: ['', 19] }).fout, /pg_dump onbekend/);
  for (const [wat, knoppen] of [['rollback', { dump: [19, 19] }]]) assert.doesNotMatch(draaiLive('rollback ' + DOEL, knoppen).fout, /LET OP/, wat);
  for (const dump of [[16, 19], ['', 19]]) {
    const r = draaiLive('restore ' + STEMPEL, { dump });
    assert.equal(r.code, 78, r.fout);
    assert.match(r.fout, /Er is niets stilgelegd[\s\S]*PRODUCTION\.md/);
    nietsGedaan(r, 'restore met pg_restore ' + (dump[0] || 'onbekend'));
  }
});
