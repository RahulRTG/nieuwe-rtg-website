/* TWEE TALEN, EEN BACK-UPKETEN.

   De sidecar en het herstel zijn sh, de app is Node en de motor is Rust. Een
   paar feiten staan daarom op twee plekken, en elk daarvan gaat stil fout als er
   een verandert: het formaat van de geldstand, de namen die niet in de back-up
   zitten, en welke sleutelbestanden bij een set horen. De volledige keten
   (echte database, echte sleutels, de geharde container) bewijst
   scripts/backupcontainerproef.js; die draait alleen waar Docker is. Dit bestand
   draait overal en vraagt geen OpenSSL 3.5.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2):
   - in slot_los() de accolades om de exec weggehaald
     -> "na het loslaten van het slot" ZAKT (RAAK)
   - in envelop_uitvoering() de keuring met envelop_stuk_echt weggehaald
     -> "een bewijsstuk dat straks niet klopt" ZAKT (RAAK)
   - in envelop_uitvoering() de tijd van de voorganger niet meer als ondergrens
     -> "een klok die terugloopt" ZAKT (RAAK)
   - in envelop_open_bron() de vergelijking met de gekeurde lijst weggehaald
     -> "een deel dat na de keuring is verwisseld" ZAKT (RAAK)
   - in envelop_pakket_maak() de weigering van een dubbele sleutel weggehaald
     -> "een sleutelpakket telt elke houder een keer" ZAKT (RAAK)
   - het label in controlegetallen() (server/lib/sleutelbestand.js) veranderd
     -> "sleutels uit env.productie" ZAKT (RAAK)
   - in beslis_omgeving() weer de nieuwste sleutelset genomen in plaats van die van voor de set
     -> "het herstel vergelijkt env.productie" ZAKT (RAAK)
   - in beslis_omgeving() RTG_SECRET weer bij de sleutels met een ring gezet
     -> "voor RTG_SECRET_KEY wijst het herstel geen ring aan" ZAKT (RAAK)
   - in envelop_keten_lus() het tweede tijdstip niet meer meegegeven
     -> "een klok die voorliep breekt de keten niet" ZAKT (RAAK)
   - in envelop_keten_momenten() de regel over een opgevolgde sleutel (terug) weggehaald
     -> "een opgevolgde sleutel komt er met een teruggezette klok niet meer in" ZAKT (RAAK)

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
  const klopt = (voor = '') => regels(sh(voor + 'ENVELOP_WERK="$2"; if envelop_som_klopt "$1" lijst; then echo goed; else echo "$ENVELOP_REDEN"; fi', dir, TMP));
  assert.deepEqual(klopt(), ['goed']);
  zet(delen[1], 'iets anders');
  // sommige versies van sha256sum zetten een naam met een spatie tussen aanhalingstekens
  const citeert = "sha256sum() { command sha256sum \"$@\" > \"$ENVELOP_WERK/ruw\"; s=$?; sed \"s/^\\(.* .*\\): /'\\1': /\" \"$ENVELOP_WERK/ruw\"; return $s; }; ";
  for (const voor of ['', citeert]) assert.deepEqual(klopt(voor), [delen[1] + ' is beschadigd of veranderd; de controlesom klopt niet']);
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

/* Een kale `exec 9>&- 2>/dev/null` sluit niet alleen het slot maar ook stderr van de
   sidecar zelf. Elke waarschuwing na de eerste ronde was dan weg. */
test('na het loslaten van het slot komt een waarschuwing nog steeds aan', () => {
  const functie = tekst('scripts/docker/backup.sh').match(/^slot_los\(\) .*$/m)?.[0];
  assert.ok(functie, 'backup.sh heeft de functie slot_los');
  const r = sh('eval "$1"; for n in 1 2 3; do exec 9>"$2"; echo "[backup] MISLUKT: ronde $n" >&2; slot_los; done; if { true >&9; } 2>/dev/null; then echo "het slot is nog open"; fi', functie, path.join(TMP, 'slot'));
  assert.deepEqual(regels(r), []);
  assert.equal(r.stderr, '[backup] MISLUKT: ronde 1\n[backup] MISLUKT: ronde 2\n[backup] MISLUKT: ronde 3\n');
  for (const f of ['backup', 'herstel', 'herstel-offline', 'backup-envelop', 'backup-controle', 'backup-sleutel', 'live'])
    assert.doesNotMatch(tekst('scripts/docker/' + f + '.sh'), /^(?!\s*#).*(?<!\{ )\bexec [0-9]*[<>][^;|}]*2>/m, f + '.sh: een kale exec met 2> maakt de rest van het script stil');
});

/* De handtekeningen zelf vragen OpenSSL 3.5; die rekent de containerproef na. Hier gaat het
   om wat er met een stuk gebeurt dat de keuring niet haalt. Het register is echt. */
const KETEN = `ENVELOP_WERK="$1"; ENVELOP_REGISTER="$1/register"; ENVELOP_SLEUTELMAP="$1"
envelop_teken() { true > "$2.sig.ed25519"; true > "$2.sig.mldsa87"; }
envelop_getekend() { true; }
envelop_id_publiek() { basename "$1" .pub; }
envelop_nu() { echo "$KLOK"; }
stuk() { KLOK="$1"; envelop_uitvoering "$ENVELOP_WERK" backup "$1" geslaagd toelichting - - "$2" "$2"; }
`;
const ID = { goed: 'a'.repeat(64), later: 'b'.repeat(64), onbekend: 'c'.repeat(64) };
function ketenmap() {
  const dir = fs.mkdtempSync(path.join(TMP, 'keten-'));
  const regel = (rol, alg, id, tot) => `sleutel=teken-${rol} ${alg} ${id} ${tot === '-' ? 'actief' : 'uitgefaseerd'} 20260101T000000Z ${tot} server\n`;
  fs.writeFileSync(path.join(dir, 'register'), 'RTG-SLEUTELREGISTER 1\nvolgnummer=2\n' + regel('klassiek', 'ED25519', ID.goed, '-') + regel('postquantum', 'ML-DSA-87', ID.goed, '-') +
    regel('klassiek', 'ED25519', ID.later, '20260601T000000Z') + regel('postquantum', 'ML-DSA-87', ID.later, '20260601T000000Z'));
  fs.mkdirSync(path.join(dir, 'sleutels'));
  for (const id of Object.values(ID)) fs.writeFileSync(path.join(dir, 'sleutels', id + '.pub'), '');
  return { dir, stukken: () => fs.readdirSync(path.join(dir, 'uitvoeringen')).filter(n => n.endsWith('.uitvoering')).sort() };
}

test('een bewijsstuk dat straks niet klopt, komt de keten niet in', () => {
  for (const [wat, id, reden] of [['een sleutel die het register niet kent', ID.onbekend, /staat niet in het sleutelregister/], ['een sleutel die net is vervangen', ID.later, /al uitgefaseerd/]]) {
    const k = ketenmap();
    const r = sh(KETEN + 'stuk 20260701T000000Z "$2"; if stuk 20260701T000100Z "$3"; then echo gemaakt; else echo geweigerd; fi; envelop_controleer_keten "$1" || echo "$ENVELOP_REDEN"; echo "$ENVELOP_STUKKEN"', k.dir, ID.goed, id);
    assert.deepEqual(regels(r), ['geweigerd', '1'], wat);
    assert.match(r.stderr, reden, wat);
    assert.deepEqual(fs.readdirSync(path.join(k.dir, 'uitvoeringen')).length, 3, 'er blijft ook geen half stuk liggen');
  }
});

test('een klok die terugloopt zet geen stuk voor zijn voorganger', () => {
  const k = ketenmap();
  const r = sh(KETEN + 'for t in 20260701T000000Z 20260701T000000Z 20260630T235000Z 20260701T000500Z; do stuk "$t" "$2"; done; envelop_controleer_keten "$1" || echo "$ENVELOP_REDEN"; echo "$ENVELOP_STUKKEN"', k.dir, ID.goed);
  assert.deepEqual(regels(r), ['4']);
  assert.deepEqual(k.stukken().map(n => n.slice(0, 20)), ['20260701T000000Z-000', '20260701T000000Z-001', '20260701T000001Z-000', '20260701T000500Z-000']);
  assert.match(fs.readFileSync(path.join(k.dir, 'uitvoeringen', k.stukken()[2]), 'utf8'), /^tijd=20260701T000001Z\nklok=20260630T235000Z$/m, 'het stuk zegt zelf dat de klok achterliep');
});

/* De tijd van een stuk is nooit eerder dan die van zijn voorganger. Na een klok die voorliep
   ligt hij dus in de toekomst, en dan lijkt de oude sleutel na een nette wissel te laat gebruikt. */
const WISSEL = '20261010T090000Z', NIEUW = 'd'.repeat(64);
function wisselmap() {
  const k = ketenmap(), regel = (rol, alg, id, stand, van, tot) => `sleutel=teken-${rol} ${alg} ${id} ${stand} ${van} ${tot} server\n`;
  k.wissel = path.join(k.dir, 'register-na');
  fs.writeFileSync(k.wissel, 'RTG-SLEUTELREGISTER 1\nvolgnummer=3\n' + [['klassiek', 'ED25519'], ['postquantum', 'ML-DSA-87']].map(([rol, alg]) =>
    regel(rol, alg, ID.goed, 'uitgefaseerd', '20260101T000000Z', WISSEL) + regel(rol, alg, NIEUW, 'actief', WISSEL, '-')).join(''));
  fs.writeFileSync(path.join(k.dir, 'sleutels', NIEUW + '.pub'), '');
  return k;
}
const WISSELKETEN = KETEN + 'voor() { for t in "$@"; do stuk "$t" "$OUD"; done; }\nkeur() { if envelop_controleer_keten "$ENVELOP_WERK"; then echo "goed $ENVELOP_STUKKEN"; else echo "$ENVELOP_REDEN"; fi; }\nOUD="$2"; NIEUW="$3"\n';
const wisselproef = (k, script) => sh(WISSELKETEN + script, k.dir, ID.goed, NIEUW, k.wissel);

test('een klok die voorliep breekt de keten niet bij de volgende wissel van ondertekensleutels', () => {
  const k = wisselmap();
  // Twee rondes met een klok op november, dan staat hij weer goed; daarna een nette wissel.
  const r = wisselproef(k, 'voor 20261001T010000Z 20261102T010000Z 20261102T070000Z 20261002T010000Z 20261002T070000Z; keur; cp "$4" "$ENVELOP_REGISTER"; stuk 20261010T100000Z "$NIEUW"; stuk 20261010T160000Z "$NIEUW"; keur');
  assert.deepEqual(regels(r), ['goed 5', 'goed 7']);
  assert.match(r.stderr, /waarschuwing: het vorige bewijsstuk is van 20261102T070000Z en volgens de klok is het nu 20261002T010000Z: [^\n]*wissel de ondertekensleutels pas als er daarna een ronde is geweest/);
  // Zonder een ronde met de goede klok voor de wissel is niet te zien wanneer dat ene stuk is getekend.
  const zonder = wisselproef(wisselmap(), 'voor 20261001T010000Z 20261102T010000Z; cp "$4" "$ENVELOP_REGISTER"; stuk 20261010T100000Z "$NIEUW"; keur');
  assert.match(regels(zonder)[0], /was op 20261102T010000Z al uitgefaseerd/);
});

test('een opgevolgde sleutel komt er met een teruggezette klok niet meer in', () => {
  // Wie een oude ondertekensleutel vindt, zet er zelf een klok= van voor de wissel in.
  const vals = 'cp "$ENVELOP_REGISTER" "$ENVELOP_WERK/oud"; cp "$4" "$ENVELOP_REGISTER"; stuk 20261010T100000Z "$NIEUW"; cp "$ENVELOP_WERK/oud" "$ENVELOP_REGISTER"; voor 20261009T000000Z; cp "$4" "$ENVELOP_REGISTER"; keur';
  const r = wisselproef(wisselmap(), 'voor 20261001T010000Z; ' + vals);
  assert.match(regels(r)[0], /was op 20261010T100001Z al uitgefaseerd/);
});

/* Tussen het keuren en het openen typen de houders hun wachtzin. De nep-openssl hieronder
   geeft door wat erin gaat en verwisselt een deel zodra de kapsel opengaat. */
test('een deel dat na de keuring is verwisseld, wordt niet geopend', () => {
  const dir = fs.mkdtempSync(path.join(TMP, 'open-')), bin = path.join(dir, 'bin'), basis = path.join(dir, 'x.pq');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'openssl'), `#!/bin/sh
wat="$1"; in=''; uit=''; geheim=''
while [ "$#" -gt 0 ]; do case "$1" in -in) in="$2" ;; -out) uit="$2" ;; -secret) geheim="$2" ;; esac; shift; done
case "$wat" in
  pkeyutl) head -c 32 /dev/zero > "$geheim"; if [ -n "$WISSEL" ]; then printf vals > "$WISSEL"; fi ;;
  enc) cat "$in" ;;
  cms) cat > "$uit" ;;
esac
`, { mode: 0o755 });
  const open = wissel => {
    const inhoud = { kem: Buffer.alloc(1568, 7), '0001': 'een ', '0002': 'twee' };
    for (const [n, b] of Object.entries(inhoud)) fs.writeFileSync(basis + '.' + n, b);
    fs.writeFileSync(path.join(dir, 'lijst'), Object.entries(inhoud).map(([n, b]) => createHash('sha256').update(b).digest('hex') + '  postgres/x.pq.' + n + '\n').join(''));
    const r = sh('PATH="$2:$PATH"; WISSEL="$3"; export WISSEL; ENVELOP_WERK="$1"; if envelop_open_delen "$1/x.pq" 2 - - "$1/uit" "" "$1/lijst" postgres/x.pq; then cat "$1/uit"; else echo "$ENVELOP_REDEN"; fi', dir, bin, wissel);
    assert.deepEqual(fs.readdirSync(dir).filter(n => /\.(bron|deel)$/.test(n)), [], 'er blijft geen tussenbestand achter');
    return regels(r);
  };
  assert.deepEqual(open(''), ['een twee']);
  assert.deepEqual(open(basis + '.0002'), ['postgres/x.pq.0002 is veranderd nadat de set was gekeurd']);
  assert.ok(!fs.existsSync(path.join(dir, 'uit')), 'van een half geopende set blijft niets over');
});

test('een sleutelpakket telt elke houder een keer', () => {
  const maak = ids => {
    const dir = fs.mkdtempSync(path.join(TMP, 'pakket-'));
    ids.forEach(([naam, k, q], i) => {
      fs.mkdirSync(path.join(dir, 'h' + i));
      for (const [f, t] of [['naam', naam], ['houder.cert.pem', k], ['houder.kem.pub', q]]) fs.writeFileSync(path.join(dir, 'h' + i, f), t + '\n');
    });
    // Alleen het lezen van een sleutel-ID en het verzegelen zelf zijn nagebootst.
    return sh(`ENVELOP_WERK="$1"; envelop_cert_soort() { echo RSA-3072; }; envelop_id_cert() { cat "$1"; }; envelop_id_publiek() { cat "$1"; }
envelop_soort_publiek() { echo 'ML-KEM-1024 Public-Key:'; }; envelop_verzegel_stroom() { cat > /dev/null; true > "$1.0001"; true > "$1.kem"; echo 1 > "$ENVELOP_WERK/delen"; }; envelop_publiceer() { true; }
true > "$1/k"; true > "$1/q"; if envelop_pakket_maak "$1/uit" 2 "$1/k" "$1/q" RSA-3072:x y "$1"/h*; then echo gemaakt; else echo "geweigerd: $ENVELOP_REDEN"; fi`, dir);
  };
  assert.deepEqual(regels(maak([['anna', 'k1', 'q1'], ['bob', 'k2', 'q2'], ['carla', 'k3', 'q3']])), ['gemaakt']);
  for (const dubbel of [['anna2', 'k1', 'q1'], ['anna2', 'k1', 'q9'], ['anna2', 'k9', 'q1']])
    assert.match(regels(maak([['anna', 'k1', 'q1'], ['bob', 'k2', 'q2'], dubbel]))[0], /^geweigerd: houder 3 \(anna2\) heeft dezelfde sleutel als een eerdere houder/);
  const naamgenoot = maak([['anna', 'k1', 'q1'], ['anna', 'k2', 'q2'], ['bob', 'k3', 'q3']]);
  assert.deepEqual(regels(naamgenoot), ['gemaakt'], 'twee mensen mogen hetzelfde heten');
  assert.match(naamgenoot.stderr, /twee houders heten anna/);
});

/* De sidecar rekent met OpenSSL uit een bestand, de app met HMAC uit zijn omgeving. Lopen
   de twee uiteen, dan heet elke sleutelset verouderd, of erger: geen enkele. */
test('sleutels uit env.productie: sidecar en app komen op hetzelfde controlegetal', () => {
  const { controlegetallen } = require('../server/lib/sleutelbestand');
  const { leesEnv } = require('../scripts/docker/start');
  const hex = () => randomBytes(32).toString('hex'), f = path.join(TMP, 'env.productie');
  const [enc, oud, vault, ring, geheim] = [hex(), 'een oude wachtzin met spaties en = tekens', hex().toUpperCase(), hex(), "wachtzin zonder hex: $(id) `x` \\ ' é"];
  const inhoud = ['# opmerking', 'RTG_ENC_KEY=verlopen-regel-die-later-wordt-overschreven', 'export RTG_ENC_KEY="' + enc + '"', '  RTG_ENC_RING = ' + oud + ' ,kort,' + hex(), "RTG_VAULT_KEY='" + vault + "'",
    'RTG_VAULT_RING=' + ring, 'RTG_SECRET_KEY=' + geheim, 'RTG_SECRET_KEY_ANDERS=x', 'APP_URL=https://rtg.example'].join('\r\n');
  fs.writeFileSync(f, inhoud);
  const uit = regels(sh('ENVELOP_WERK="$2"; envelop_omgevingssleutels "$1"', f, TMP));
  const app = controlegetallen(leesEnv(inhoud));
  assert.deepEqual(app.map(s => s.naam), ['RTG_ENC_KEY', 'RTG_ENC_RING', 'RTG_ENC_RING', 'RTG_ENC_RING', 'RTG_VAULT_KEY', 'RTG_VAULT_RING', 'RTG_SECRET_KEY']);
  assert.deepEqual(uit, app.map(s => 'omgevingssleutel=' + s.soort + ' ' + (s.getal || 'te-kort')).sort());
  assert.equal(uit.filter(r => r.endsWith('te-kort')).length, 1, 'wat te raden is krijgt geen getal');
  for (const w of [enc, oud, vault, ring, geheim]) assert.ok(!uit.join().toLowerCase().includes(w.toLowerCase()));
  assert.deepEqual(fs.readdirSync(TMP).filter(n => /^omgeving\.(lijst|hex)$/.test(n)), [], 'de sleutels blijven niet in de werkmap liggen');
  // Zoals de bijlage in de herstelkit het beschrijft, zodat iemand zonder RTG het kan narekenen.
  assert.match(tekst('scripts/docker/herstelkit-leesmij.md'), /HMAC-SHA-256 van\s+de tekst `rtg-omgevingssleutel-v1 <soort>` en een byte 01, met die sleutel als sleutel/);
  assert.equal(app[0].getal, require('node:crypto').createHmac('sha256', Buffer.from(enc, 'hex')).update('rtg-omgevingssleutel-v1 RTG_ENC\x01').digest('hex'));
  // Na een wissel verhuist de oude sleutel naar de ring; het getal verhuist mee.
  const [voor, na] = [{ RTG_ENC_KEY: enc }, { RTG_ENC_KEY: hex(), RTG_ENC_RING: enc }].map(e => controlegetallen(e).map(s => s.getal));
  assert.equal(na[1], voor[0]);
  fs.writeFileSync(path.join(TMP, 'stuk'), uit.join('\n') + '\n');
  assert.equal(regels(sh('envelop_omgeving_veld "$1"', path.join(TMP, 'stuk')))[0].split(',').length, 6);
  fs.writeFileSync(path.join(TMP, 'stuk'), 'uitslag=geslaagd\nomgevingssleutel=RTG_ENC te-kort\n');
  assert.deepEqual(regels(sh('envelop_omgeving_veld "$1"', path.join(TMP, 'stuk'))), ['-']);
});

/* herstel.sh zelf vraagt een database; alleen deze beslissing draait hier, met de echte
   vergelijking. Nagebootst zijn de handtekeningen en het register. */
const geheim = () => randomBytes(32).toString('hex');
function omgeving({ stempel, sets, env, opgegeven }) {
  const { controlegetallen } = require('../server/lib/sleutelbestand');
  const dir = fs.mkdtempSync(path.join(TMP, 'omgeving-')), bron = tekst('scripts/docker/herstel.sh');
  const functies = bron.slice(bron.indexOf('\nweeg_sleutelset() {'), bron.indexOf("\nhouders='-'")).replaceAll('/backups/', dir + '/');
  assert.match(functies, /^beslis_omgeving\(\) \{$/m);
  const stuk = (s, e) => ['RTG-UITVOERING 1', 'stempel=' + s, 'uitslag=geslaagd', ...controlegetallen(e).map(c => 'omgevingssleutel=' + c.soort + ' ' + c.getal), ''].join('\n');
  fs.mkdirSync(path.join(dir, 'uitvoeringen')); fs.mkdirSync(path.join(dir, 'werk')); fs.mkdirSync(path.join(dir, 'gegeven'));
  for (const [s, e] of sets) fs.writeFileSync(path.join(dir, 'uitvoeringen', s + '-000-sleutelset.uitvoering'), stuk(s, e));
  if (opgegeven) fs.writeFileSync(path.join(dir, 'gegeven', 'sleutelset.manifest'), stuk(...opgegeven));
  fs.writeFileSync(path.join(dir, 'env'), Object.entries(env).map(([k, v]) => k + '=' + v + '\n').join(''));
  const r = sh(`ENVELOP_WERK="$1/werk"; ENVELOP_ROL=herstel; RTG_RESTORE_ENV_FILE="$1/env"; RTG_RESTORE_STAMP="$2"; RTG_RESTORE_SLEUTELSET_DIR="$3"
envelop_register_laad() { true; }; envelop_stuk_echt() { true; }
envelop_eigen_kopie() { ENVELOP_KOPIE="$ENVELOP_WERK/gekeurd"; mkdir -p "$ENVELOP_KOPIE"; cp "$1" "$ENVELOP_KOPIE/"; }
envelop_controleer_sleutelset() { ENVELOP_SLEUTELSET_MANIFEST="$1/sleutelset.manifest"; }
eval "$4"; beslis_omgeving; echo "verslag=$omgeving_verslag"`, dir, stempel, opgegeven ? path.join(dir, 'gegeven') : '', functies);
  assert.equal(r.status, 0, r.stderr);
  return { verslag: r.stdout.match(/^verslag=(.*)$/m)[1], tekst: r.stdout + r.stderr };
}

test('het herstel vergelijkt env.productie met de sleutelset die bij de back-up hoort, niet met de nieuwste', () => {
  const [K1, K2, K3] = [geheim(), geheim(), geheim()];
  const [aug, sep, okt] = [['20260801T000000Z', { RTG_ENC_KEY: K1 }], ['20260901T000000Z', { RTG_ENC_KEY: K2 }], ['20261001T000000Z', { RTG_ENC_KEY: K3 }]];
  const nu = { RTG_ENC_KEY: K2, RTG_ENC_RING: '' };
  // De back-up is van onder K1, en K1 is na het hersleutelen uit de ring gehaald.
  const oud = omgeving({ stempel: '20260815T000000Z', sets: [aug, sep], env: nu });
  assert.equal(oud.verslag, 'afwijkend');
  assert.match(oud.tekst, /mist een sleutel die wel in de sleutelset van 20260801T000000Z zit: RTG_ENC \(/);
  assert.equal(omgeving({ stempel: '20260815T000000Z', sets: [aug, sep], env: { ...nu, RTG_ENC_RING: K1 } }).verslag, 'gelijk');
  const laatste = omgeving({ stempel: '20260915T000000Z', sets: [aug, sep], env: nu });
  assert.equal(laatste.verslag, 'gelijk');
  assert.match(laatste.tekst, /sleutelset van 20260901T000000Z zitten, de laatste van voor deze back-up\. Een sleutel die tussen die twee is gewisseld/);
  // Ook een opgegeven sleutelset van na de back-up verdringt het goede bewijsstuk niet.
  assert.equal(omgeving({ stempel: '20260815T000000Z', sets: [aug], env: nu, opgegeven: sep }).verslag, 'afwijkend');
  // Is er alleen een van erna, dan heet het nooit gelijk. De eerste erna telt.
  for (const keus of [{ sets: [sep, okt] }, { sets: [], opgegeven: sep }]) {
    const erna = omgeving({ stempel: '20260815T000000Z', env: nu, ...keus });
    assert.equal(erna.verslag, 'niet-vergeleken');
    assert.match(erna.tekst, /NIET vergeleken: er is alleen een sleutelset van NA deze back-up \(20260901T000000Z\)/);
  }
  const mist = omgeving({ stempel: '20260815T000000Z', sets: [okt], env: nu });
  assert.equal(mist.verslag, 'afwijkend');
  assert.match(mist.tekst, /Die sleutelset is van NA deze back-up/);
  assert.equal(omgeving({ stempel: '20260815T000000Z', sets: [], env: nu }).verslag, 'niet-vergeleken');
});

test('voor RTG_SECRET_KEY wijst het herstel geen ring aan, want die is er niet', () => {
  const toen = { RTG_ENC_KEY: geheim(), RTG_VAULT_KEY: geheim(), RTG_SECRET_KEY: geheim() }, sets = [['20260801T000000Z', toen]], stempel = '20260815T000000Z';
  const alleen = omgeving({ stempel, sets, env: { ...toen, RTG_SECRET_KEY: geheim() } });
  assert.equal(alleen.verslag, 'afwijkend');
  assert.match(alleen.tekst, /RTG_SECRET_KEY in env\.productie is een andere [^\n]*geen ring\. [^\n]*sessiesleutel -- --afronden' met de oude waarde in RTG_SECRET_KEY_OUD/);
  assert.doesNotMatch(alleen.tekst, /zet hem in de ring|_RING/);
  const kluis = omgeving({ stempel, sets, env: { ...toen, RTG_VAULT_KEY: geheim() } });
  assert.match(kluis.tekst, /: RTG_VAULT \(de waarde van _KEY of een uit _RING\)/);
  assert.doesNotMatch(kluis.tekst, /RTG_SECRET/);
  const alles = omgeving({ stempel, sets, env: { RTG_ENC_KEY: geheim(), RTG_VAULT_KEY: geheim(), RTG_SECRET_KEY: geheim() } });
  assert.match(alles.tekst, /: RTG_ENC RTG_VAULT \(/);
  assert.match(alles.tekst, /RTG_SECRET_KEY in env\.productie is een andere/);
  // De opdracht die hier wordt aangeraden bestaat ook echt.
  assert.match(tekst('scripts/sessiesleutel.js'), /RTG_SECRET_KEY_OUD/);
  assert.equal(typeof JSON.parse(tekst('package.json')).scripts.sessiesleutel, 'string');
});


test('veldsleutels hebben hetzelfde backupcontrolegetal en adviseren geen fictieve ring', () => {
  const { controlegetallen } = require('../server/lib/sleutelbestand');
  for (const soort of ['RTG_FOUNDATION', 'RTG_LIFESTYLE', 'RTG_CARE_INTAKE']) {
    const naam = soort + '_KEY', sleutel = geheim(), env = { [naam]: sleutel };
    const getallen = controlegetallen({ ...env, [soort + '_RING']: geheim() });
    assert.equal(getallen.length, 1, soort + ' heeft precies een sleutel en geen ring');
    assert.equal(getallen[0].naam, naam);
    const f = path.join(TMP, soort + '.env');
    fs.writeFileSync(f, naam + '=' + sleutel + '\n');
    assert.deepEqual(regels(sh('ENVELOP_WERK="$2"; envelop_omgevingssleutels "$1"', f, TMP)),
      ['omgevingssleutel=' + soort + ' ' + getallen[0].getal]);
    const stempel = '20260815T000000Z', sets = [['20260801T000000Z', env]];
    assert.equal(omgeving({ stempel, sets, env }).verslag, 'gelijk');
    for (const huidig of [{}, { [naam]: geheim() }]) {
      const uit = omgeving({ stempel, sets, env: huidig });
      assert.equal(uit.verslag, 'afwijkend', naam + ' ontbreekt of verschilt');
      assert.ok(uit.tekst.includes(naam));
      assert.match(uit.tekst, /geen ring/);
      assert.doesNotMatch(uit.tekst, /zet hem in de ring|_RING|sessiesleutel --/);
    }
  }
});
