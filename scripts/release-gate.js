/* Een herhaalbare releasepoort: bouw, Rust, statische beveiligingsregels,
   dependency-audit, echte herstelproef en ten slotte het hashmanifest. Met
   --productie komt de omgevings-/papierwerkpoort erbij. */
'use strict';

const cp = require('child_process');
const fs = require('fs');
const path = require('path');
const { pak, kindOmgeving } = require('./afbouw-slot');
const afloop = require('./lib/afbouw-afloop');
const ROOT = path.join(__dirname, '..');
const RAPPORT = path.join(ROOT, '.release', 'release-gate-bewijs.json');
// Beoordeel de vorige ronde voordat pak() het nieuwe RUNNING-journal schrijft.
const vooraf = afloop.magStarten();
if (!vooraf.mag) throw new Error(afloop.diagnose(vooraf, afloop.lees()));
const geefAfbouwSlotVrij = pak(process.argv.includes('--productie') ? 'productiereleasepoort' : 'releasepoort');
// Alleen onze eigen, seriële controles erven het succesvol verkregen slot.
const kindBasis = { ...process.env, RTG_AFBOUW_RUN_ID: afloop.lees().runId };
const begonnen = new Date().toISOString();
try { fs.rmSync(RAPPORT, { force: true }); } catch (e) {}

const stappen = [
  ['Frontend bouwen', process.execPath, ['scripts/build.js']],
  ['Rust toetsen', 'cargo', ['test', '--release', '--manifest-path', 'motor/Cargo.toml', '--locked']],
  ['Rust bouwen', 'cargo', ['build', '--release', '--manifest-path', 'motor/Cargo.toml', '--locked']],
  ['Sentinel-procesgrens', process.execPath, ['--test', 'test/sentinel.test.js']],
  ['Rust-migratieregister', process.execPath, ['scripts/rust-migraties.js', '--controle']],
  ['Bron- en securityregels', process.execPath, ['scripts/check.js']],
  // Een sluitende planning is een bouwvoorwaarde; deze stap claimt geen
  // productkwalificatie. Hetzelfde bestaande programma levert de projectie.
  ['RTG NEXT-planning', process.execPath, ['scripts/rtg-next-programma.js', '--check']],
  /* De tijdelijke accountsgrendel is alleen betrouwbaar als iedere lokale
     users/staff-write aantoonbaar door die gevel loopt. */
  ['Accountschrijfgrens', process.execPath, ['scripts/accountschrijvers.js']],
  /* Een toestemming zonder echte lezer is geen beveiliging. Dit stond tot nu
     toe alleen als losse controle naast de releaseketen, waardoor een image
     groen kon worden terwijl het lid rechten bevestigde die nergens werden
     afgedwongen. */
  ['Servicebevoegdheden', process.execPath, ['scripts/servicecaps.js', '--controle']],
  // Zorgvereisten sluiten aan op de bestaande releasepoort. Een groene
  // totaalsuite kan ontbrekend of rood bewijs van deze grens niet vervangen.
  ['Zorggrenzen', process.execPath, ['--test',
    'test/care-quality-boundaries.test.js', 'test/care-consent-http.test.js',
    'test/care-bevoegdheid.test.js', 'test/care-casusgrens.test.js', 'test/care-vault.test.js', 'test/care-vault-intrekking.test.js', 'test/care-vault-herstelgrens.test.js', 'test/care-aanbodgrens.test.js',
    'test/carebetaal.test.js', 'test/carepakket.test.js',
    'test/vergeten-account-grens.test.js', 'test/sw-private-response.test.js']],
  /* Een nieuwe bearer-/deelcode-route mag niet buiten de inventaris om stil
     groen worden. Deze poort scant de actuele serverbron, eist classificatie
     en blijft rood zolang een echte credential nog `remaining` is. */
  ['Codecredentialregister', process.execPath, ['scripts/codecredentials.js', '--bewijs']],
  /* DE MUTATIEPOORT. Besluit van de eigenaar, 30 augustus 2026: geen release
     zolang er een schrijfroute is waarvan dit huis niet weet wat een tweede
     aanroep doet. Hij staat NA check.js, want die controleert of het register
     nog klopt met de code -- een poort op een verouderd register is geen poort. */
  ['Mutatiecontracten', process.execPath, ['scripts/mutatiepoort.js']],
  /* DE VERSHEID VAN APPWERKT (BETROUWBAARHEID.md par. 4i). Een app die als 8/8
     geldt terwijl een bestand in het raakvlak van een van zijn bewijzen sinds de
     meting veranderde, is geen 8/8 meer. Hier en niet in check.js: check draait
     bij elke commit en zou na elke kernwijziging rood staan tot de volgende
     meetronde; een release mag die stand niet erven. */
  ['APPWERKT-versheid', process.execPath, ['scripts/appwerkt-vers.js', '--controle']],
  ['Dependency-audit', 'npm', ['audit', '--audit-level=high']],
  ['Backup en herstel', process.execPath, ['--test', 'test/herstelproef.test.js', 'test/backupvolledig.test.js', 'test/backup-brongrens.test.js']],
  ['Releasebewijs maken', process.execPath, ['scripts/release-bewijs.js']],
  ['Releasebewijs terugverifiëren', process.execPath, ['scripts/release-bewijs.js', '--controle']]
];
/* DE V1-BASELINE VAN DE VRIJGAVEPOORT staat als eigen stap NAAST de go-live-
   keuring (die hem ook draagt), zodat een gezakte baseline in de releasepoort
   met haar eigen naam zakt en niet verdwijnt tussen twintig andere blokkades.
   In de releaseconfiguratie (NODE_ENV=production): de lokale sandbox bestaat
   daar niet, en een stand die niemand zette is dicht. */
if (process.argv.includes('--productie')) {
  stappen.splice(stappen.findIndex(([naam]) => naam === 'Mutatiecontracten'), 0,
    ['Vrijgavebaseline V1', process.execPath, ['scripts/vrijgave-stand.js', '--controle']],
    ['Productieconfiguratie en papierwerk', process.execPath, ['scripts/golive.js']]);
  // G3 controleert G1 en G2 met de originele procesreceipts van --prove;
  // een losse --gate-lezer bezit die niet. De bestaande lokale wikkel houdt
  // productieopslag uit de proeven. Menselijke/externe bewijseisen blijven staan.
  // G4 hoort bij daadwerkelijke activatie: deze poort kan haar eigen nog te
  // maken productie-/promotiebewijs niet als voorwaarde consumeren.
  stappen.splice(stappen.findIndex(([naam]) => naam === 'Releasebewijs maken'), 0,
    ['RTG NEXT-onafhankelijke kwalificatie', process.execPath, ['scripts/lokale-toetsomgeving.js',
      process.execPath, 'scripts/experience.js', '--prove', '--next-gate=G3']]);
}

const controles = [];
for (const [naam, commando, args] of stappen) {
  console.log('\n=== ' + naam + ' ===');
  const r = cp.spawnSync(commando, args, { cwd: ROOT, env: kindOmgeving(kindBasis), stdio: 'inherit' });
  if (r.error) { console.error('[release-gate] ' + naam + ': ' + r.error.message); process.exit(r.error.code || 1); }
  if (r.status !== 0) { console.error('[release-gate] gestopt bij: ' + naam); process.exit(r.status || 1); }
  controles.push({ naam, geslaagd: true });
}
fs.mkdirSync(path.dirname(RAPPORT), { recursive: true, mode: 0o700 });
const bewijs = { formaat: 'rtg-release-gate-v1', begonnen, afgerond: new Date().toISOString(),
  geslaagd: true, productie: process.argv.includes('--productie'),
  bron: require('./lib/stempel').exactStempel(), controles };
const tijdelijk = RAPPORT + '.tmp-' + process.pid;
fs.writeFileSync(tijdelijk, JSON.stringify(bewijs, null, 2) + '\n', { mode: 0o600 });
fs.renameSync(tijdelijk, RAPPORT);
geefAfbouwSlotVrij();
console.log('\nRELEASEPOORT GROEN: bouw, Rust, security, audit, herstel en inhoudsbewijs zijn geslaagd.');
