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

/* Het pakket van de opdracht en dat van de bibliotheek kunnen uit elkaar lopen. Wie
   dan de opdracht op zijn woord gelooft, ondertekent een versie die niet rekende. */
test('de versie die telt is die van de OpenSSL-bibliotheek', () => {
  const bin = fs.mkdtempSync(path.join(TMP, 'bin-'));
  const poort = (stand, regel) => {
    fs.writeFileSync(path.join(bin, 'openssl'), `#!/bin/sh
case "$1" in version) echo '${regel}' ;; list) echo 'ML-KEM-1024 ML-DSA-87 SLH-DSA-SHA2-256s' ;; esac
`, { mode: 0o755 });
    return sh('PATH="$1:$PATH"; envelop_openssl_poort "$2"; echo "$ENVELOP_OPENSSL"', bin, stand);
  };
  const versie = (cli, lib) => `OpenSSL ${cli} 1 Dec 2026 (Library: OpenSSL ${lib} 1 Dec 2026)`;
  assert.deepEqual(regels(poort('strikt', versie('3.5.10', '3.5.7'))), ['3.5.7']);
  const oud = poort('strikt', versie('3.5.10', '3.3.2'));
  assert.equal(oud.status, 69);
  assert.match(oud.stderr, /OpenSSL 3\.3\.2 is niet gevalideerd/);
  assert.deepEqual(regels(poort('soepel', versie('3.6.1', '3.6.1'))), ['3.6.1'], 'herstel strandt niet op een nieuwere versie');
  assert.equal(poort('soepel', 'LibreSSL 4.2.0').status, 69, 'wat zijn bibliotheek niet noemt, is geen OpenSSL');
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

/* Wie herstelt moet weten of er een schijf kapot is of een bestand weg. "Er klopt iets
   niet" stuurt hem de verkeerde kant op. */
test('een kapot of verdwenen bestand wordt met naam genoemd', () => {
  const dir = fs.mkdtempSync(path.join(TMP, 'set-')), delen = ['postgres/een deel.0001', 'postgres/een deel.0002'];
  const zet = (naam, inhoud) => fs.writeFileSync(path.join(dir, naam), inhoud);
  fs.mkdirSync(path.join(dir, 'postgres'));
  delen.forEach(d => zet(d, d));
  zet('lijst', delen.map(d => createHash('sha256').update(d).digest('hex') + '  ' + d + '\n').join(''));
  const klopt = () => regels(sh('ENVELOP_WERK="$2"; if envelop_som_klopt "$1" lijst; then echo goed; else echo "$ENVELOP_REDEN"; fi', dir, TMP));
  assert.deepEqual(klopt(), ['goed']);
  zet(delen[1], 'iets anders');
  assert.deepEqual(klopt(), [delen[1] + ' is beschadigd of veranderd; de controlesom klopt niet']);
  fs.rmSync(path.join(dir, delen[1]));
  assert.deepEqual(klopt(), [delen[1] + ' ontbreekt']);
});

/* Wie bij de opslag kan, kan er een nieuwere set neerzetten. Een handtekening kan hij
   niet maken; dat er geen is, moet dan opvallen. */
test('een set zonder handtekening is verdacht zodra hij van na de sleutelceremonie is', () => {
  const register = path.join(TMP, 'sleutelregister'), eerste = '20261222T142148Z';
  const regel = (id, stand, van, tot) => `sleutel=teken-klassiek ED25519 ${id.repeat(64)} ${stand} ${van} ${tot} server`;
  // De nieuwste sleutel staat voorop: het gaat om de vroegste, niet om de eerste regel.
  fs.writeFileSync(register, ['RTG-SLEUTELREGISTER 1', 'volgnummer=3', regel('b', 'actief', '20270301T000000Z', '-'),
    regel('a', 'uitgefaseerd', eerste, '20270301T000000Z'), ''].join('\n'));
  const verdacht = (stempel, map = register) => regels(sh('ENVELOP_REGISTER="$2"; if envelop_ongetekend_verdacht "$1"; then echo "ja $ENVELOP_CEREMONIE"; else echo nee; fi', stempel, map))[0];
  assert.equal(verdacht('20261222T142147Z'), 'nee');
  assert.equal(verdacht(eerste), 'ja ' + eerste);
  assert.equal(verdacht('20270115T000000Z'), 'ja ' + eerste);
  assert.equal(verdacht('20270115T000000Z', ''), 'nee', 'zonder register valt er niets te zeggen');
});

test('de rijen van alle tabellen samen, ook als een tabel een vreemde naam heeft', () => {
  const f = path.join(TMP, 'rijen'), som = inhoud => { fs.writeFileSync(f, inhoud); return regels(sh('envelop_rijen_som "$1"', f)); };
  assert.deepEqual(som('public.bewijs|1\npublic.met | en 7 spaties|60000\n'), ['60001']);
  assert.deepEqual(som('public.groot|2147483647\npublic.nog groter|9007100000000000\n'), ['9007102147483647']);
  assert.deepEqual(som(''), ['0']);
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
