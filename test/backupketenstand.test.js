/* EEN MISLUKTE BACK-UP DIE NIEMAND ZIET, IS DE DUURSTE SOORT.

   De sidecar (scripts/docker/backup.sh) maakt de versleutelde set buiten deze
   server en schrijft na elke ronde zijn stand weg. De healthcheck van de
   container leest die stand, en de app doet dat ook: BAK-02 op het techniekbord
   en het alarm van RTG Command (server/backupketenstand.js).

   Wat hier niet mag sneuvelen:
   1. de ECHTE schrijver en de twee ECHTE lezers spreken dezelfde taal en vellen
      hetzelfde oordeel: rood is op beide plekken rood;
   2. geen stand, een halve stand of een klok die niet klopt is nooit groen, en
      een sidecar die nooit iets van zich laat horen wordt vanzelf rood;
   3. wat er wel lukt maar zwakker is dan afgesproken (niet versleuteld, alleen
      klassiek, geen sleutelset, een image zonder de laatste beveiligingsupdates)
      staat er met zoveel woorden bij;
   4. rood gaat een keer de deur uit, en het herstel ook.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2):
   - in oordeel() de vergelijking met de grens weggehaald
     -> "1. schrijver en lezers" ZAKT (RAAK)
   - in schrijf_stand() de regel met grens= weggehaald
     -> "1. schrijver en lezers" ZAKT (RAAK)
   - in ontleed() dubbele velden toegestaan
     -> "2. alles wat geen heldere stand is" ZAKT (RAAK)
   - in alarm-aanvullend de voorwaarde b.status === 'fout' vervangen door true
     -> "4. rood gaat een keer de deur uit" ZAKT (RAAK)
   - in oordeel() de waarschuwing over de herstelkit weggehaald
     -> "3. zwakker dan afgesproken" ZAKT (RAAK)
   - in schrijf_stand() de regel met pakketten-van= weggehaald
     -> "1. schrijver en lezers" ZAKT (RAAK)
   - in oordeel() de vergelijking met BEELD_MAX_DAGEN weggehaald
     -> "3. zwakker dan afgesproken" ZAKT (RAAK)

   - in oordeel() de vergelijking met de sleutels uit de omgeving weggehaald
     -> "5. de sleutels van de app" ZAKT (RAAK)
   - een sleutelset zonder controlegetallen als gedekt laten gelden
     -> "5. de sleutels van de app" ZAKT (RAAK)

   Draai los: node --test test/backupketenstand.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const { oordeel, KOP } = require('../server/backupketenstand');

const root = path.join(__dirname, '..');
const tekst = p => fs.readFileSync(path.join(root, p), 'utf8');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ketenstand-'));
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const UUR = 3600;
const stempel = secondenGeleden => new Date(Date.now() - secondenGeleden * 1000).toISOString().replace(/[-:]|\.\d+/g, '');
let teller = 0;
const { controlegetallen } = require('../server/lib/sleutelbestand');
const hex = c => c.repeat(64);
const SLEUTELS = { RTG_ENC_KEY: hex('1'), RTG_VAULT_KEY: hex('2'), RTG_VAULT_RING: hex('3'), RTG_SECRET_KEY: hex('4'), RTG_FOUNDATION_KEY: hex('5'), RTG_LIFESTYLE_KEY: hex('6'), RTG_CARE_INTAKE_KEY: hex('7') };
const dekking = env => controlegetallen(env).filter(s => s.getal).map(s => s.soort + ':' + s.getal).join(',');
const DEKKING = dekking(SLEUTELS);

/* De echte functie uit de sidecar, met de echte bibliotheek eronder. */
const SCHRIJF = tekst('scripts/docker/backup.sh').match(/^schrijf_stand\(\) \{\n[\s\S]*?\n\}/m)?.[0];
function schrijf({ uitslag = 'geslaagd', oud = 60, envelop = 'hybride', grens = 4 * UUR, appVan = 45 * 60, sleutelset = 'gedekt', omgeving = DEKKING, reden = 'set gemaakt en gecontroleerd', beeldDagen = 3 } = {}) {
  assert.ok(SCHRIJF, 'backup.sh heeft de functie schrijf_stand');
  const pad = path.join(TMP, 'stand' + (++teller));
  const werk = fs.mkdtempSync(path.join(TMP, 'werk-'));
  if (sleutelset) fs.writeFileSync(path.join(werk, 'sleutelset.stand'), sleutelset + ' ' + (sleutelset === 'ontbreekt' ? '-' : stempel(99 * UUR)) + '\n');
  if (sleutelset === 'gedekt' && omgeving !== null) fs.writeFileSync(path.join(werk, 'sleutelset.omgeving'), omgeving + '\n');
  // Op het image is dit het register van apk; hier een bestand met dezelfde leeftijd.
  if (appVan !== null) fs.writeFileSync(path.join(werk, 'app.van'), (appVan === '-' ? '-' : stempel(oud + appVan)) + '\n');
  const register = path.join(werk, 'pakketregister');
  if (beeldDagen !== null) { fs.writeFileSync(register, ''); fs.utimesSync(register, 0, Date.now() / 1000 - beeldDagen * 24 * UUR); }
  const r = spawnSync('sh', ['-c', `set -eu
umask 077
. "$0"
PAKKETREGISTER="$9"
ENVELOP_WERK="$1" RTG_BACKUP_STATUS_FILE="$2" RTG_BACKUP_ENVELOP="$3" RTG_BACKUP_RPO_SECONDS="$4"
RTG_BACKUP_INTERVAL=10800 LAATSTE_GESLAAGD="$7" STAND_GESCHREVEN=0
${SCHRIJF}
schrijf_stand "$5" "$6" "$8"`, path.join(root, 'scripts/docker/backup-envelop.sh'), werk, pad, envelop, String(grens),
  uitslag, stempel(oud), uitslag === 'geslaagd' ? '-' : stempel(oud + UUR), reden, register], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.statSync(pad).mode & 0o777, 0o644, 'de app draait als een andere gebruiker en moet de stand kunnen lezen');
  return pad;
}
const healthcheck = pad => spawnSync('sh', [path.join(root, 'scripts/docker/backup-controle.sh'), 'stand'],
  { encoding: 'utf8', env: { PATH: process.env.PATH, TMPDIR: TMP, RTG_BACKUP_STATUS_FILE: pad } });
const proefregel = dagen => stempel(dagen * 24 * UUR) + ' stempel=20261209T000000Z wijze=proef envelop=hybride duur-seconden=9 database-bytes=1 sleutelhouders=anna,carla\n';
const metKit = dagen => proefregel(dagen).trimEnd() + ' kit=20261222T144117Z-96feeef4befe\n';
const proeven = (...dagen) => { const pad = path.join(TMP, 'proeven' + (++teller)); fs.writeFileSync(pad, dagen.map(d => (typeof d === 'string' ? d : proefregel(d))).join('')); return pad; };
const PROEF_GEDAAN = proeven(metKit(300), 200, 3);
const lees = (pad, meer = {}) => oordeel({ pad, proefPad: PROEF_GEDAAN, productie: true, env: SLEUTELS, ...meer });

test('1. schrijver en lezers: rood is in de healthcheck en in de app hetzelfde rood', () => {
  const GEVALLEN = [
    [{}, true, /Hybride versleuteld en ondertekend.* Laatste herstelproef: 3 dagen geleden, in 9 seconden terug/],
    [{ uitslag: 'mislukt', reden: 'pg_dump: verbinding geweigerd' }, false, /MISLUKT\. pg_dump: verbinding geweigerd\. Laatste geslaagde/],
    [{ uitslag: 'afwijking', reden: 'set wijkt af' }, false, /AFWIJKING/],
    [{ oud: 3 * UUR }, true, /3 uur geleden/],
    [{ oud: 4 * UUR + 60 }, false, /hoogstens 4 uur gegevensverlies/],
    // Een verse set met oude bestanden van de app erin houdt de afspraak ook niet.
    [{ oud: 60, appVan: 5 * UUR }, false, /van de app .*zijn van 5 uur geleden|bestanden van de app in de laatste set/],
    [{ oud: 3 * UUR + 1800, appVan: 45 * 60 }, false, /De bestanden van de app daarin zijn van 4 uur geleden/],
    [{ oud: 2 * UUR, grens: UUR }, false, /hoogstens 1 uur gegevensverlies/],
  ];
  for (const [invoer, goed, patroon] of GEVALLEN) {
    const pad = schrijf(invoer);
    const app = lees(pad), container = healthcheck(pad);
    assert.equal(app.status, goed ? 'ok' : 'fout', JSON.stringify(invoer) + ' ' + app.detail);
    assert.match(app.detail, patroon);
    assert.equal(container.status, goed ? 0 : 1, JSON.stringify(invoer) + ' ' + container.stdout + container.stderr);
  }
});

test('2. alles wat geen heldere stand is, is niet groen', () => {
  const goed = fs.readFileSync(schrijf(), 'utf8');
  const zet = inhoud => { const pad = path.join(TMP, 'los' + (++teller)); fs.writeFileSync(pad, inhoud); return pad; };
  assert.equal(lees(zet(goed)).status, 'ok');
  for (const [wat, inhoud] of Object.entries({
    leeg: '', afgekapt: goed.slice(0, -20), 'een andere kop': goed.replace(KOP, 'RTG-BACKUP-STAND 2'),
    'een veld dubbel': goed + 'laatste-uitslag=geslaagd\n', 'vreemde tekens': goed.replace(/^reden=.*$/m, 'reden=<script>'),
    'geen grens': goed.replace(/^grens=.*\n/m, ''), 'geen uitslag': goed.replace(/^laatste-uitslag=.*\n/m, ''),
    'nog nooit gelukt': goed.replace(/^laatste-geslaagd=.*$/m, 'laatste-geslaagd=-'),
    'te groot': goed + 'x='.padEnd(9000, 'y') + '\n',
  })) assert.equal(lees(zet(inhoud)).status, 'waarschuwing', wat);
  // Loopt de klok van de app een dag achter, dan lijkt elke oude set jong.
  const vroeger = lees(zet(goed), { nu: Date.now() - 86400000 });
  assert.equal(vroeger.status, 'waarschuwing');
  assert.match(vroeger.detail, /klokken/);

  const nergens = path.join(TMP, 'bestaat-niet');
  assert.equal(lees(nergens, { draaitMs: UUR * 1000 }).status, 'waarschuwing', 'kort na een eerste uitrol klopt dat');
  const nooit = lees(nergens, { draaitMs: 7 * UUR * 1000 });
  assert.equal(nooit.status, 'fout');
  assert.match(nooit.detail, /7 uur na de start .* nog nooit iets gemeld/);
  assert.equal(oordeel({ pad: '', productie: true }).status, 'waarschuwing', 'in productie zonder aansluiting is onbekend');
  assert.equal(oordeel({ pad: '', productie: false }).status, 'ok', 'op een ontwikkelmachine is er geen sidecar');
});

test('3. zwakker dan afgesproken staat er met zoveel woorden bij', () => {
  for (const [invoer, patroon] of [
    [{ grens: 25 * UUR }, /ingesteld op 25 uur gegevensverlies; het besluit is hooguit 4 uur\. Zet in deploy\/live\.env RTG_BACKUP_INTERVAL=10800/],
    [{ appVan: '-' }, /bestanden van de app .* zitten nog niet in de sets/],
    [{ appVan: null }, /bestanden van de app .* zitten nog niet in de sets/],
    [{ envelop: 'geen', sleutelset: '' }, /NIET versleuteld en bevatten het grootboek .* niet/],
    [{ envelop: 'klassiek', sleutelset: '' }, /alleen klassiek versleuteld, dus zonder post-quantumbescherming/],
    [{ sleutelset: 'ontbreekt' }, /geen sleutelset; zonder is een nieuwe server niet te herstellen/],
    [{ sleutelset: 'verouderd' }, /dekt de sleutels van nu niet meer/],
    [{ beeldDagen: 46 }, /back-upimage is 46 dagen oud en mist de beveiligingsupdates van daarna/],
    [{ beeldDagen: null }, /Hoe oud OpenSSL en PostgreSQL in het back-upimage zijn, is niet bekend/],
  ]) {
    const uit = lees(schrijf(invoer));
    assert.equal(uit.status, 'waarschuwing', uit.detail);
    assert.match(uit.detail, patroon);
  }
  // Een back-up die nog nooit is teruggezet is een aanname, en een oude proef zegt weinig over nu.
  const goed = schrijf();
  for (const [proefPad, patroon] of [['', /nog geen herstelproef/], [path.join(TMP, 'geen-proef'), /nog geen herstelproef/],
    [proeven(metKit(3), 101), /herstelproef op de eigen gegevens is 101 dagen oud/],
    // Een proef op deze server zegt niet dat het ook zonder deze server gaat.
    [proeven(200, 3), /Met de herstelkit is nog nooit geoefend/]]) {
    const uit = lees(goed, { proefPad });
    assert.equal(uit.status, 'waarschuwing', uit.detail);
    assert.match(uit.detail, patroon);
  }
  assert.equal(lees(goed, { proefPad: proeven(metKit(5)) }).status, 'ok', 'een proef met de kit telt ook als proef');
});

test('4. rood gaat een keer de deur uit, en het herstel ook', t => {
  const { maakAlarm } = require('../server/kern/command/alarm');
  const maakCmdOpslag = require('../server/kern/command/opslag');
  const wacht = require('../server/lib/auditwacht');
  t.mock.method(wacht, 'bevinding', () => null);
  const buiten = [], regels = [];
  const alarm = maakAlarm({
    opslag: maakCmdOpslag({ db: { data: {} } }), save: () => {},
    journaal: { noteer: r => regels.push(r), controleer: () => ({ heel: true }) },
    slo: { stand: () => ({ doelen: [], capabilities: [] }) },
    sonde: { buitenkort: () => ({ gemeten: true }), stand: () => ({ buiten: { pogingen: 1, mislukt: 0 } }) },
    canary: { lopende: () => [] }, kwaliteit: { meet: () => ({ tel: { defecten: 0, soorten: 0 } }) },
    norm: () => ({ alarmen: {} }), sein: () => {},
    foutmelder: () => ({ actief: true, stand: () => ({ onafhankelijk: true }), melden: e => buiten.push(e.message) })
  });
  const oud = process.env.RTG_BACKUP_STAND_FILE;
  t.after(() => { if (oud === undefined) delete process.env.RTG_BACKUP_STAND_FILE; else process.env.RTG_BACKUP_STAND_FILE = oud; });
  const weeg = pad => { process.env.RTG_BACKUP_STAND_FILE = pad; const r = alarm.weeg(); return [r.nieuw, r.opgelost].map(l => l.map(a => a.id)); };

  assert.deepEqual(weeg(schrijf()), [[], []]);
  assert.deepEqual(weeg(schrijf({ envelop: 'klassiek', sleutelset: '' })), [[], []], 'een waarschuwing hoort op het bord en niet in de piketmelding');
  assert.deepEqual(weeg(schrijf({ uitslag: 'mislukt', reden: 'schijf vol' })), [['backup-mislukt'], []]);
  assert.deepEqual(weeg(schrijf({ uitslag: 'mislukt', reden: 'schijf vol' })), [[], []], 'de volgende mislukking is hetzelfde alarm');
  assert.equal(buiten.length, 1);
  assert.match(buiten[0], /schijf vol/);
  assert.deepEqual(weeg(schrijf()), [[], ['backup-mislukt']]);
  assert.equal(regels.length, 2, 'ontstaan en opgelost staan allebei in het journaal');
});

/* De sidecar kent de sleutels uit env.productie niet en noemt een sleutelset dus "gedekt" ook
   als een van die sleutels net is vervangen. Alleen de app kan dat zien. */
test('5. de sleutels van de app: een wissel in env.productie maakt de sleutelset verouderd', () => {
  const pad = schrijf(), met = env => lees(pad, { env });
  assert.equal(met(SLEUTELS).status, 'ok', met(SLEUTELS).detail);
  assert.equal(met({ ...SLEUTELS, RTG_VAULT_RING: '' }).status, 'ok', 'een sleutel minder is nog steeds gedekt');
  for (const [env, naam] of [[{ RTG_ENC_KEY: hex('9'), RTG_ENC_RING: hex('1') }, 'RTG_ENC_KEY'], [{ RTG_VAULT_KEY: hex('9') }, 'RTG_VAULT_KEY'],
    [{ RTG_VAULT_RING: hex('9') + ',' + hex('3') }, 'RTG_VAULT_RING'], [{ RTG_SECRET_KEY: hex('9') }, 'RTG_SECRET_KEY'],
    [{ RTG_FOUNDATION_KEY: hex('9') }, 'RTG_FOUNDATION_KEY'], [{ RTG_LIFESTYLE_KEY: hex('9') }, 'RTG_LIFESTYLE_KEY'],
    [{ RTG_CARE_INTAKE_KEY: hex('9') }, 'RTG_CARE_INTAKE_KEY'],
    // Dezelfde waarde op de plek van een andere sleutel dekt niets.
    [{ RTG_ENC_KEY: hex('2') }, 'RTG_ENC_KEY']]) {
    const uit = met({ ...SLEUTELS, ...env });
    assert.equal(uit.status, 'waarschuwing', uit.detail);
    assert.match(uit.detail, new RegExp('sleutelset is verouderd: hij kent de waarde van nu niet van ' + naam + '\\.'));
    assert.doesNotMatch(uit.detail, /[0-9a-f]{32}/, 'geen sleutel en geen controlegetal op het bord');
  }
  // Een set van voor deze controle, of een sidecar die het veld nog niet schrijft: niet vergeleken is niet gedekt.
  const oud = path.join(TMP, 'oude-sidecar');
  fs.writeFileSync(oud, fs.readFileSync(pad, 'utf8').replace(/^sleutelset-omgeving=.*\n/m, ''));
  for (const p of [schrijf({ omgeving: null }), schrijf({ omgeving: '-' }), oud]) {
    const uit = lees(p);
    assert.equal(uit.status, 'waarschuwing', uit.detail);
    assert.match(uit.detail, /env\.productie van nu dekt, is NIET vergeleken/);
  }
  const kort = met({ ...SLEUTELS, RTG_ENC_RING: 'oude korte sleutel' });
  assert.equal(kort.status, 'waarschuwing');
  assert.match(kort.detail, /korter dan 32 tekens: RTG_ENC_RING/);
});

test('BAK-02 staat op het techniekbord en leest dezelfde stand', async t => {
  const { CHECKS } = require('../server/techniek');
  const check = CHECKS.find(c => c.code === 'BAK-02');
  assert.equal(CHECKS.filter(c => c.code === 'BAK-02').length, 1);
  const oud = process.env.RTG_BACKUP_STAND_FILE;
  t.after(() => { if (oud === undefined) delete process.env.RTG_BACKUP_STAND_FILE; else process.env.RTG_BACKUP_STAND_FILE = oud; });
  process.env.RTG_BACKUP_STAND_FILE = schrijf({ uitslag: 'afwijking', reden: 'een off-site kopie wijkt af' });
  const uit = await check.run({});
  assert.equal(uit.status, 'fout');
  assert.match(uit.detail, /een off-site kopie wijkt af/);
});
