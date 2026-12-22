/* TWEE TALEN, EEN BACK-UPKETEN.

   De sidecar en het herstel zijn sh, de app is Node en de motor is Rust. Een
   paar feiten staan daarom op twee plekken, en elk daarvan gaat stil fout als er
   een verandert: het formaat van de geldstand, de namen die niet in de back-up
   zitten, en welke sleutelbestanden bij een set horen. De volledige keten
   (echte database, echte sleutels, de geharde container) bewijst
   scripts/backupcontainerproef.js; die draait alleen waar Docker is. Dit bestand
   draait overal en vraagt geen OpenSSL 3.5.

   Draai los: node --test test/backupketen.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash, randomBytes } = require('node:crypto');

const root = path.join(__dirname, '..');
const tekst = p => fs.readFileSync(path.join(root, p), 'utf8');
const LIB = path.join(root, 'scripts/docker/backup-envelop.sh');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-backupketen-'));
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

/* Voert functies uit de bibliotheek uit zoals de scripts dat doen: ge-sourced,
   met set -eu en een strakke umask. */
function sh(script, ...args) {
  const r = spawnSync('sh', ['-c', 'set -eu\numask 077\n. "$0"\n' + script, LIB, ...args], { encoding: 'utf8' });
  assert.ifError(r.error);
  return r;
}
const regels = r => { assert.equal(r.status, 0, r.stderr); return r.stdout.split('\n').filter(Boolean); };

test('de back-up kent precies het formaat dat de motor voor zijn geldstand schrijft', () => {
  const rust = tekst('motor/src/snapshotkluis.rs').match(/const FORMAAT: &str = "([^"]+)"/)?.[1];
  assert.ok(rust, 'snapshotkluis.rs noemt zijn formaat');
  assert.equal(tekst('scripts/docker/backup-envelop.sh').match(/^ENVELOP_GELD_FORMAAT='([^']+)'$/m)?.[1], rust,
    'verandert het formaat van de motor, dan weigert elke back-up het grootboek tot deze regel mee verandert');
});

test('de velden van een geldstand komen uit de staart, hoe groot het grootboek ook is', () => {
  const stand = { ciphertext: randomBytes(200000).toString('hex'), formaat: 'rtg-motor-money-snapshot-v1',
    genesisId: 'g-' + 'a1'.repeat(16), keyId: 'k-0123456789abcdef', nonce: randomBytes(24).toString('hex') };
  const f = path.join(TMP, 'state.json');
  const veld = naam => regels(sh('envelop_geld_veld "$1" "$2"', f, naam));
  fs.writeFileSync(f, JSON.stringify(stand));
  for (const naam of ['formaat', 'genesisId', 'keyId']) assert.deepEqual(veld(naam), [stand[naam]]);
  // Een afgekapt bestand of iets anders levert niets op, en dat keurt de ronde af.
  fs.writeFileSync(f, JSON.stringify(stand).slice(0, 5000));
  assert.deepEqual(veld('genesisId'), []);
  fs.writeFileSync(f, '{"genesisId":"g-1 $(id)"}');
  assert.deepEqual(veld('genesisId'), [], 'een waarde met vreemde tekens telt niet');
});

test('sleutelbestanden: een ring mag groeien, maar geen sleutel kwijtraken', t => {
  const dir = fs.mkdtempSync(path.join(TMP, 'app-'));
  const zet = (naam, inhoud) => fs.writeFileSync(path.join(dir, naam), inhoud);
  const [a, b, c] = [1, 2, 3].map(() => randomBytes(32).toString('hex'));
  const nu = () => regels(sh('envelop_sleutelbestanden "$1"', dir));
  const mist = (nodig, aanwezig) => {
    fs.writeFileSync(path.join(TMP, 'nodig'), nodig.join('\n') + '\n');
    fs.writeFileSync(path.join(TMP, 'aanwezig'), aanwezig.join('\n') + '\n');
    return regels(sh('envelop_regels_missen "$1" "$2"', path.join(TMP, 'nodig'), path.join(TMP, 'aanwezig'))).map(r => r.split(/[= ]/)[1]);
  };
  const sleutel = randomBytes(32);
  zet('vault.key', sleutel); zet('vault.ring', a + '\n' + b); zet('db.json', '{}');
  zet('voor-herstel-20261222T120000Z.vault.key', 'oud');
  const set = nu();
  // Een regel per sleutelbestand en per sleutel in de ring; ook zonder laatste regeleinde.
  assert.deepEqual(set.map(r => r.replace(/ [0-9a-f]{64}$/, '')), ['sleutelbestand=vault.key', 'sleutelbestand=vault.ring', 'sleutelbestand=vault.ring']);
  assert.equal(set[0].split(' ')[1], createHash('sha256').update('rtg-sleutelbestand-v1 vault.key\n').update(sleutel).digest('hex'));
  assert.ok(!set.join().includes(a) && !set.join().includes(sleutel.toString('hex')), 'alleen controlegetallen, nooit de sleutel zelf');
  zet('vault.ring', c + '\n' + a + '\n' + b + '\n');
  assert.deepEqual(mist(set, nu()), [], 'na een rotatie staan de oude sleutels er nog');
  zet('vault.ring', c + '\n' + b + '\n');
  assert.deepEqual(mist(set, nu()), ['vault.ring'], 'een sleutel uit de ring gehaald: gegevens van toen gaan niet meer open');
  zet('vault.key', randomBytes(32));
  assert.deepEqual(mist(set, nu()), ['vault.key', 'vault.ring']);
  if (process.getuid() === 0) return t.diagnostic('als root is elk bestand leesbaar; de weigering is hier niet te proeven');
  fs.chmodSync(path.join(dir, 'vault.key'), 0);
  assert.notEqual(sh('envelop_sleutelbestanden "$1"', dir).status, 0, 'een onleesbare sleutel maakt de ronde niet stil goed');
});

test('een herstel laat staan wat bewust niet in de back-up zit, en niets anders', () => {
  const { BACKUP_BESTANDEN, BACKUP_MAPPEN, BACKUP_NIET } = require('../server/opzet/backup-lijst');
  const functie = tekst('scripts/docker/herstel.sh').match(/^blijft_staan\(\) \{\n[\s\S]*?\n\}/m)?.[0];
  assert.ok(functie, 'herstel.sh heeft de functie blijft_staan');
  const namen = functie.match(/^ {4}([a-z.|]+)\) return 0 ;;$/m)?.[1].split('|');
  assert.deepEqual(namen.sort(), Object.keys(BACKUP_NIET).sort(),
    'wist een herstel iets van de uitzonderingenlijst, dan is het weg: het zit in geen enkele set');
  const blijft = lijst => {
    const r = spawnSync('sh', ['-c', functie + '\nfor n in "$@"; do if blijft_staan "$n"; then echo "$n"; fi; done', 'sh', ...lijst], { encoding: 'utf8' });
    return regels(r);
  };
  const eigen = ['vault.key', 'vault.ring', 'zegel-master.key', 'voor-herstel-20261222T120000Z.db.json', '.rtg-herstel-nieuw'];
  assert.deepEqual(blijft(eigen), eigen);
  assert.deepEqual(blijft([...BACKUP_BESTANDEN, ...BACKUP_MAPPEN, '.complete', 'onbekend']), [], 'wat in de set zit wordt vervangen, wat onbekend is gaat opzij');
});
