/* Een herhaalbare releasepoort: bouw, Rust, statische beveiligingsregels,
   dependency-audit, echte herstelproef en ten slotte het hashmanifest. Met
   --productie komt de omgevings-/papierwerkpoort erbij. */
'use strict';

const fs = require('fs');
const path = require('path');
const { pak, kindOmgeving } = require('./afbouw-slot');
const afloop = require('./lib/afbouw-afloop');
const P = require('./lib/pr-voorbereiding');
const slots = require('./lib/voorbereidingsslot');
const { schrijf } = require('./lib/voorbereidingsrapport');
const ROOT = path.join(__dirname, '..');
function stappenVoor(productie) {
const stappen = [
  ['SecurityOS-inventaris', process.execPath, ['scripts/securityos.js', '--controle']],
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
if (productie) {
  // Een broninventaris of lokale regressie is geen onafhankelijke RS-5-vrijgave.
  stappen.unshift(['SecurityOS-vrijgave', process.execPath, ['scripts/securityos.js', '--vrijgave']]);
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

return stappen;
}

function archiveer(root) {
  const map = path.join(root, '.release');
  const namen = ['release-gate-bewijs.json', 'release-bewijs.json'];
  const aanwezig = namen.filter(naam => fs.existsSync(path.join(map, naam)));
  if (!aanwezig.length) return;
  const historie = path.join(map, 'release-gate-historie');
  fs.mkdirSync(historie, { recursive: true, mode: 0o700 });
  const oud = fs.mkdtempSync(path.join(historie, 'ronde-'));
  for (const naam of aanwezig) fs.renameSync(path.join(map, naam), path.join(oud, naam));
}

async function hoofd(args, opties = {}) {
  if (args.length > 1 || args.some(a => a !== '--productie'))
    throw new Error('Gebruik release-gate.js [--productie].');
  const root = opties.root || ROOT, productie = args.includes('--productie');
  const rapport = path.join(root, '.release', 'release-gate-bewijs.json');
  let begonnen = false, vrij;
  try {
    const bewijs = await slots.metHost(root, async () => {
      try {
        const vooraf = afloop.magStarten();
        if (!vooraf.mag) throw new Error(afloop.diagnose(vooraf, afloop.lees()));
        archiveer(root);
        begonnen = true;
        const gestart = new Date().toISOString();
        const vroeg = await P.bronpoort(root, { release: true,
          stappen: opties.bronstappen, signaal: opties.signaal });
        const bron = vroeg.kandidaat;
        P.zelfde(root, bron);
        // De hostlease bezit signalen en wacht op de kindgroepen. De oudere
        // afbouwgetuige mag die opruiming niet met process.exit onderbreken.
        vrij = pak(productie ? 'productiereleasepoort' : 'releasepoort', { signalen: false });
        const kindBasis = { ...process.env, RTG_AFBOUW_RUN_ID: afloop.lees().runId };
        const controles = [];
        for (const [naam, commando, argv] of opties.stappen || stappenVoor(productie)) {
          P.zelfde(root, bron);
          console.log('\n=== ' + naam + ' ===');
          const r = await slots.proces(commando, argv, { cwd: root, env: kindOmgeving(kindBasis),
            stdio: 'inherit', timeout: opties.timeoutMs || 30 * 60 * 1000, signaal: opties.signaal });
          if (r.error) throw r.error;
          if (r.status !== 0 || r.signal) {
            const fout = new Error('[release-gate] gestopt bij: ' + naam);
            fout.exitCode = r.status || 1; throw fout;
          }
          // Ook de getrackte bouwuitvoer moet vooraf vastgelegd zijn. Een
          // gewijzigde bouwstempel vraagt een nieuwe kandidaat vóór Rust/test.
          P.zelfde(root, bron);
          controles.push({ naam, geslaagd: true });
        }
        const bewijs = { formaat: 'rtg-release-gate-v1', begonnen: gestart,
          afgerond: new Date().toISOString(), geslaagd: true, productie,
          bron: require('./lib/stempel').exactStempel(null, { wortel: root }), kandidaat: bron,
          voorbereiding: { ronde: vroeg.ronde, rapportHash: vroeg.rapportHash,
            pad: path.relative(root, vroeg.rapportPad) }, controles };
        return bewijs;
      } catch (e) {
        if (begonnen) archiveer(root);
        throw e;
      }
    }, { hostslot: opties.hostslot, signaal: opties.signaal });
    // Publiceer pas wanneer ook de procesopruiming aantoonbaar klaar is.
    P.zelfde(root, bewijs.kandidaat);
    fs.mkdirSync(path.dirname(rapport), { recursive: true, mode: 0o700 });
    schrijf(rapport, bewijs);
    return bewijs;
  } catch (e) {
    // Ook falende/onderbroken opruiming mag geen nieuw groen bewijs achterlaten.
    if (vrij) archiveer(root);
    throw e;
  } finally {
    // De bestaande afbouwgrendel blijft ook tijdens publicatie of archivering
    // van ons bewijs bezet. Een opvolger mag onze bestanden niet overnemen.
    if (vrij) vrij();
  }
}

// De injecteerbare paden zijn uitsluitend voor lokale procesfixtures. De CLI
// biedt geen alternatieve controles, bronpoort, timeout of slotovername.
if (require.main === module) hoofd(process.argv.slice(2)).then(() => {
  console.log('\nRELEASEPOORT GROEN: bron, bouw, Rust, security, audit, herstel en inhoudsbewijs zijn geslaagd.');
}).catch(e => { console.error(e.message); process.exitCode = e.exitCode || 1; });
module.exports = { hoofd };
