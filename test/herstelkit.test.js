/* EEN HERSTELKIT KEURT ZICHZELF NIET GOED.

   De kit (scripts/herstelkit.js) is wat er overblijft als de server, Docker, het
   register en iedereen die RTG kent weg zijn. Een vreemde beheerder start er iets
   uit als root. Wie de kit vervalst, heeft dan alles. Vandaar drie sloten: de
   wortel ondertekent, de papieren kaart zegt welke wortel, en er mag niets in de
   map liggen dat niet is ondertekend.

   Hier draaien de kitmaker en `herstel-offline.sh controleer` echt, met een
   nep-docker en een echte Ed25519-wortel. Dat een kit op een kale machine zonder
   netwerk ook echt een back-up terugzet, en dat hij de post-quantumhelft van de
   handtekening nakijkt, bewijst scripts/backupcontainerproef.js in het image.

   Wat hier niet mag sneuvelen:
   1. zonder handtekening van de wortel op de kaart is een kit niets waard;
   2. wat er na de handtekening bijkomt, weggaat of verandert, valt op;
   3. de kitmaker neemt nooit een privesleutel mee en laat geen halve kit achter;
   4. de handleiding in de kit klopt: haar opdrachten draaien hier zoals ze er
      staan, en de kaart noemt dezelfde; de bijlage beschrijft het echte formaat;
   5. wat niet kan, wordt gezegd voordat er iets is uitgepakt.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2):
   - in herstel-offline.sh de controle van de handtekening weggehaald
     -> "1. zonder de wortel van de kaart" ZAKT (RAAK)
   - in herstel-offline.sh de controle op niet-ondertekende bestanden weggehaald
     -> "2. wat er na de handtekening verandert" ZAKT (RAAK)
   - in herstelkit.js de zoektocht naar PRIVATE KEY weggehaald
     -> "3. de kitmaker" ZAKT (RAAK)
   - in herstelkit.js het opruimen van een halve kit weggehaald
     -> "3. de kitmaker" ZAKT (RAAK)
   - op de kaart in backup-sleutel.sh een van de drie controles veranderd
     -> "4. de handleiding in de kit" ZAKT (RAAK)
   - in backup-envelop.sh ENVELOP_ITER op 20000 gezet, of -md sha256 op sha512; de
     kop van een manifest of de naam van een veld veranderd
     -> "4b. de bijlage beschrijft de envelop" ZAKT (RAAK)
   - in herstel-offline.sh de vraag of er houdersmappen zijn weggehaald
     -> "5. wat niet kan" ZAKT (RAAK)

   Draai los: node --test test/herstelkit.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { sleutelId } = require('../scripts/lib/backup-hostkeuring');
const { maakBackupsleutels } = require('./lib/backupsleutels-fixture');

const ROOT = path.join(__dirname, '..');
const tekst = pad => fs.readFileSync(path.join(ROOT, pad), 'utf8');
const HANDLEIDING = tekst('scripts/docker/herstelkit-leesmij.md'), OFFLINE = tekst('scripts/docker/herstel-offline.sh');
const BEELD = 'sha256:' + 'd'.repeat(64);

function werkplaats(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-herstelkit-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const { sleutelmap } = maakBackupsleutels(path.join(root, 'ceremonie'));
  const wortel = crypto.generateKeyPairSync('ed25519');
  fs.writeFileSync(path.join(sleutelmap, 'wortel.ed25519.pub'), wortel.publicKey.export({ type: 'spki', format: 'pem' }));
  const ids = ['ed25519', 'slhdsa256s'].map(s => sleutelId(path.join(sleutelmap, 'wortel.' + s + '.pub')));
  // Een docker die precies doet wat de kitmaker vraagt, met de bestanden uit deze repository.
  fs.mkdirSync(path.join(root, 'bin'));
  fs.writeFileSync(path.join(root, 'bin/docker'), '#!' + process.execPath + `
const a = process.argv.slice(2), fs = require('fs'), BRON = { 'LEESMIJ.md': 'herstelkit-leesmij.md' };
if (a[0] === process.env.NEP_STUK) { process.stdout.write('half'); process.exit(1); }
if (a[0] === 'image') console.log('${BEELD}');
if (a[0] === 'create') console.log('container');
if (a[0] === 'run' && a.at(-1).includes('uname -m')) console.log(require('os').machine() + '\\nOpenSSL 3.5.10 1 Dec 2026\\n16.15\\nzelftest');
if (a[0] === 'cp') { const n = a[1].split('/').pop(); fs.copyFileSync(${JSON.stringify(path.join(ROOT, 'scripts/docker') + '/')} + (BRON[n] || n), a[2]); }
if (a[0] === 'export') process.stdout.write('een bestandssysteem');
`, { mode: 0o755 });
  // De kit is er alleen voor Linux; de proef speelt die machine na en hangt dus niet aan de host.
  fs.writeFileSync(path.join(root, 'bin/uname'), '#!/bin/sh\n[ "$1" = -m ] && echo ' + os.machine() + ' || echo Linux\n', { mode: 0o755 });
  const PATH = path.join(root, 'bin') + ':' + process.env.PATH;
  const maak = (naam, { kaart = ids.join(':'), uit = path.join(root, naam), env = {} } = {}) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/herstelkit.js'), '--image=rtg-backup:test', '--sleutelmap=' + sleutelmap, '--wortel=' + kaart, '--uit=' + uit],
      { encoding: 'utf8', env: { PATH, ...env } });
    return { ...r, uit };
  };
  const teken = (kit, sleutel = wortel.privateKey) => {
    fs.writeFileSync(path.join(kit, 'KIT.manifest.sig.ed25519'), crypto.sign(null, fs.readFileSync(path.join(kit, 'KIT.manifest')), sleutel));
    fs.writeFileSync(path.join(kit, 'KIT.manifest.sig.slhdsa256s'), 'in deze toets niet nagekeken');
    return kit;
  };
  const draai = (kit, args, env = {}) => spawnSync('sh', [path.join(kit, 'herstel-offline.sh'), ...args], { encoding: 'utf8', env: { PATH, ...env } });
  const controleer = (kit, kaart = ids.join(':'), ...meer) => draai(kit, ['controleer', '--wortel', kaart, ...meer]);
  return { root, sleutelmap, ids, maak, teken, draai, controleer };
}
const weigert = (r, code, patroon, wat = '') => {
  assert.equal(r.status, code, wat + ': ' + r.stdout + r.stderr);
  assert.match(r.stderr, patroon, wat);
};

test('1. zonder de wortel van de kaart is een kit niets waard', t => {
  const w = werkplaats(t), gemaakt = w.maak('kit'), kit = gemaakt.uit;
  assert.equal(gemaakt.status, 0, gemaakt.stderr);
  assert.match(gemaakt.stdout, /HIJ IS NOG NIET ONDERTEKEND/);
  weigert(w.controleer(kit), 65, /nooit ondertekend\. GEBRUIK DEZE KIT NIET/);
  weigert(w.controleer(w.teken(kit, crypto.generateKeyPairSync('ed25519').privateKey)), 65, /handtekening onder KIT\.manifest klopt niet/);
  w.teken(kit);
  const goed = w.controleer(kit);
  assert.equal(goed.status, 0, goed.stderr);
  weigert(w.controleer(kit, w.ids.toReversed().join(':')), 65, /NIET die van uw vertrouwenskaart/);

  // Een machine zonder OpenSSL 3 rekent niets goed; die vraagt het getal van een andere machine.
  const nagerekend = goed.stdout.match(/--nagerekend ([0-9a-f]{64})/)[1];
  fs.writeFileSync(path.join(w.root, 'bin/openssl'), '#!/bin/sh\necho "OpenSSL 1.1.1w"\n', { mode: 0o755 });
  weigert(w.controleer(kit), 69, /geen OpenSSL 3\.0 of nieuwer \(gevonden: OpenSSL 1\.1\.1w\)/);
  assert.equal(w.controleer(kit, w.ids.join(':'), '--nagerekend', nagerekend).status, 0);
  weigert(w.controleer(kit, w.ids.join(':'), '--nagerekend', '0'.repeat(64)), 65, /niet het bestand dat op de andere machine is nagerekend/);
});

test('2. wat er na de handtekening verandert, valt op', t => {
  const w = werkplaats(t), kit = w.teken(w.maak('kit').uit);
  const manifest = m => fs.readFileSync(path.join(m, 'KIT.manifest'), 'utf8');
  const GEVALLEN = {
    'een ander script': [m => fs.appendFileSync(path.join(m, 'herstel-offline.sh'), '# \n'), /gewijzigd bij herstel-offline\.sh/],
    'een andere omgeving': [m => fs.writeFileSync(path.join(m, 'omgeving.tar.gz'), 'iets anders'), /gewijzigd bij omgeving\.tar\.gz/],
    'een ander sleutelpakket': [m => fs.appendFileSync(path.join(m, 'sleutelmap/pakketten', 'c'.repeat(64), 'pakket'), 'x'), /gewijzigd bij sleutelmap/],
    'een bestand weg': [m => fs.rmSync(path.join(m, 'LEESMIJ.md')), /gewijzigd bij LEESMIJ\.md/],
    'een bestand erbij': [m => fs.writeFileSync(path.join(m, 'sleutelmap/eerst-dit-draaien.sh'), 'x'), /niemand heeft ondertekend: sleutelmap\/eerst-dit-draaien\.sh/],
    'een koppeling erbij': [m => fs.symlinkSync('/etc/passwd', path.join(m, 'VERTROUWENSKAART.txt')), /niemand heeft ondertekend: VERTROUWENSKAART\.txt/],
    'een regel uit het manifest': [m => fs.writeFileSync(path.join(m, 'KIT.manifest'), manifest(m).replace(/^bestand=.*LEESMIJ.*\n/m, '')), /handtekening onder KIT\.manifest klopt niet/],
    // Ook wie kan tekenen, laat de kit nooit naar buiten kijken.
    'een pad buiten de kit': [m => { fs.appendFileSync(path.join(m, 'KIT.manifest'), 'bestand=' + '0'.repeat(64) + ' ../elders\n'); w.teken(m); }, /pad buiten de kit/],
  };
  let nr = 0;
  for (const [wat, [wijzig, patroon]] of Object.entries(GEVALLEN)) {
    const kopie = path.join(w.root, 'kopie' + nr++);
    fs.cpSync(kit, kopie, { recursive: true });
    assert.equal(w.controleer(kopie).status, 0, wat + ': de kopie zelf is goed');
    wijzig(kopie);
    weigert(w.controleer(kopie), 65, patroon, wat);
  }
});

test('3. de kitmaker neemt geen privesleutel mee en laat geen halve kit achter', t => {
  const w = werkplaats(t);
  const goed = w.maak('goed');
  assert.equal(goed.status, 0, goed.stderr);
  const regels = fs.readFileSync(path.join(goed.uit, 'KIT.manifest'), 'utf8').trimEnd().split('\n');
  assert.equal(regels[0], 'RTG-HERSTELKIT 1');
  const veld = naam => regels.filter(r => r.startsWith(naam + '=')).map(r => r.slice(naam.length + 1));
  assert.match(veld('kit')[0], /^\d{8}T\d{6}Z-dddddddddddd$/);
  assert.deepEqual([veld('image'), veld('postgres'), veld('register')], [[BEELD], ['16.15'], ['1']]);
  const erin = fs.readdirSync(goed.uit, { recursive: true }).filter(n => fs.statSync(path.join(goed.uit, n)).isFile() && n !== 'KIT.manifest').sort();
  assert.deepEqual(veld('bestand').map(b => b.slice(65)), erin, 'het manifest noemt elk bestand, en niets anders');
  for (const b of veld('bestand')) {
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(goed.uit, b.slice(65)))).digest('hex'), b.slice(0, 64), b);
  }

  const inSleutelmap = path.join(w.sleutelmap, 'vergeten');
  const GEVALLEN = [
    ['een map die al bestaat', () => w.maak('goed'), 73, /nooit over een andere heen/],
    ['een andere kaart', () => w.maak('a', { kaart: w.ids.toReversed().join(':') }), 65, /niet die van de vertrouwenskaart/],
    ['een kit in de sleutelmap', () => w.maak('b', { uit: path.join(w.sleutelmap, 'kit') }), 78, /niet in de sleutelmap/],
    ['een open privesleutel', () => { fs.writeFileSync(inSleutelmap, ['-----BEGIN', 'PRIVATE KEY-----\n'].join(' ')); return w.maak('c'); }, 65, /open privésleutel \(.*vergeten\)/],
    ['een koppeling', () => { fs.rmSync(inSleutelmap); fs.symlinkSync('/etc/passwd', inSleutelmap); return w.maak('d'); }, 65, /alleen gewone bestanden/],
    ['een register dat het image afkeurt', () => { fs.rmSync(inSleutelmap); return w.maak('e', { env: { NEP_STUK: 'run' } }); }, 70, /docker run mislukt/],
    ['een export die halverwege stopt', () => w.maak('f', { env: { NEP_STUK: 'export' } }), 70, /docker export stopte met code 1/],
  ];
  for (const [wat, doe, code, patroon] of GEVALLEN) weigert(doe(), code, patroon, wat);
  assert.deepEqual(fs.readdirSync(w.root).sort(), ['bin', 'ceremonie', 'goed'], 'van een mislukte kit blijft niets over');
});

test('4. de handleiding in de kit klopt, en de kaart noemt dezelfde controles', t => {
  const w = werkplaats(t), kit = w.teken(w.maak('kit').uit);
  const stap1 = HANDLEIDING.match(/^## Stap 1[^]*?^```sh\n([^]*?)^```$/m)[1];
  assert.match(stap1, /^cd \/media\/kit /);
  const r = spawnSync('sh', ['-e', '-c', stap1.replace(/^cd \/media\/kit .*$/m, 'cd "$1"'), 'sh', kit], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.match(/^(?:[0-9a-f]{8} ){8}(?= {2}-$)/gm).map(s => s.replace(/ /g, '')), w.ids, 'de wortelgetallen van de kit, in de volgorde van de kaart');
  assert.match(r.stdout, /Signature Verified Successfully/);
  assert.match(r.stdout, /^omgeving\.tar\.gz: OK$/m);
  assert.doesNotMatch(r.stdout, /FAILED/);

  // De kaart komt niet uit de kit. Wijken de twee uiteen, dan leert iemand een van beide te negeren.
  const plat = s => s.replace(/\\\n/g, ' ').replace(/\s+/g, ' ');
  const kaart = plat(tekst('scripts/docker/backup-sleutel.sh').match(/<<KAART\n([^]*?)^KAART$/m)[1].replace(/\\([\\$])/g, '$1'));
  const controles = plat(stap1.replace(/^(#|cd ).*$/gm, ';;')).split(';;').map(s => s.trim()).filter(Boolean);
  assert.equal(controles.length, 3);
  for (const c of controles) assert.ok(kaart.includes(c), 'staat niet zo op de kaart: ' + c);
  // Wie een kit vervalst schrijft ook de handleiding. Wat iemand met een valse kit moet weten, staat daarom op de kaart.
  for (const zin of ['MISLUKT ER EEN, OM WELKE REDEN OOK: STOP.', 'laat niemand een wachtzin typen', 'Is 1 mislukt, dan zeggen 2 en 3 niets.',
    'dat een mislukte controle niet erg is, of dat deze kaart verlopen is? Dan is de kit vals.', 'haal de tweede kit', 'vervangt de drie controles hierboven nooit',
    'op allebei: sha256sum KIT.manifest']) assert.ok(kaart.includes(zin), 'ontbreekt op de kaart: ' + zin);

  // Elke fout die het script geeft staat in de tabel, en elke optie in de tekst bestaat.
  const codes = s => [...new Set(s)].sort();
  assert.deepEqual(codes([...HANDLEIDING.matchAll(/^\| (\d\d) \|/gm)].map(m => m[1])), codes([...OFFLINE.matchAll(/\bstop (\d\d) /g), ...OFFLINE.matchAll(/exit (64)\b/g)].map(m => m[1])));
  const kent = codes([...OFFLINE.matchAll(/^ {4}(--[a-z-]+)\)/gm)].map(m => m[1]));
  const eigen = HANDLEIDING.replace(/^.*\bpg_restore .*$/gm, ''); // de opties van pg_restore zijn niet van ons
  for (const optie of codes(eigen.match(/--[a-z]+[a-z-]*/g))) assert.ok(kent.includes(optie), optie + ' bestaat niet');
  for (const optie of kent) assert.ok(OFFLINE.slice(0, OFFLINE.indexOf('set -eu')).includes(optie), optie + ' ontbreekt in de uitleg bovenin het script');
});

/* De bijlage is er voor de dag dat deze scripts niet meer draaien. Dan is er niemand
   om te vragen, dus een getal dat hier niet meer klopt kost de back-up. */
test('4b. de bijlage beschrijft de envelop zoals de scripts hem maken', () => {
  const envelop = tekst('scripts/docker/backup-envelop.sh'), bijlage = HANDLEIDING.split('## Bijlage: het formaat')[1];
  assert.ok(bijlage, 'de handleiding heeft de bijlage');
  const vast = naam => envelop.match(new RegExp('^' + naam + "='?([^'\\n]+)'?$", 'm'))[1];
  for (const [wat, stuk] of Object.entries({
    kem: vast('ENVELOP_KEM') + '-ciphertext', rondes: Number(vast('ENVELOP_ITER')).toLocaleString('nl-NL') + ' rondes',
    grootboek: 'XChaCha20-Poly1305', salt: '`Salted__`' })) assert.ok(bijlage.replace(/\s+/g, ' ').includes(stuk), wat + ': ' + stuk);
  for (const [, alg, ext] of envelop.matchAll(/ENVELOP_PQ_ALG='([^']+)'; ENVELOP_PQ_EXT='([^']+)'/g))
    assert.ok(bijlage.includes('`.sig.' + ext + '`: ' + alg + ' ('), alg);
  // Een kopregel zegt wat iets is; zonder zo'n controle gaat het ene ondertekende stuk voor het andere door.
  for (const stuk of ['REGISTER', 'KIT', 'MANIFEST', 'SLEUTELSET']) assert.ok(bijlage.includes('| `' + vast('ENVELOP_' + stuk + '_KOP') + '` |'), stuk);
  assert.ok(bijlage.includes('`envelop=' + vast('ENVELOP_SUITE') + '`'));
  // Elk veld dat een lezer nodig heeft wordt ook echt zo geschreven, en elke stand die het script kent staat uitgelegd.
  const maker = tekst('scripts/docker/backup.sh');
  for (const veld of ['teken-klassiek', 'teken-postquantum', 'ontvanger-klassiek', 'ontvanger-postquantum', 'sha256-lijst', 'database-delen', 'app-delen', 'geld-delen', 'delen', 'rijen', 'pg-dump', 'stempel'])
    assert.ok(bijlage.includes('`' + veld + '`') && new RegExp("(?:'|\\\\n)" + veld + '=(?:ML-DSA-87:)?%s').test(maker), 'veld ' + veld);
  assert.deepEqual([...new Set([...envelop.matchAll(/f\[4\] [!=]= "([a-z]+)"/g)].map(m => m[1]))].sort(), [...bijlage.matchAll(/^- `([a-z]+)`: /gm)].map(m => m[1]).filter(s => !s.includes('/')).sort());
  assert.match(tekst('scripts/docker/backup-sleutel.sh'), /printf 'sleutel=teken-klassiek %s %s actief %s - backupserver-%s\\n'/);
  assert.ok(bijlage.includes('`sleutel=<taak> <algoritme> <ID> <stand> <van> <tot> <naam>`'));
  assert.equal(envelop.split("printf 'rtg-sleutelbestand-v1 %s\\n").length - 1, 2, 'het kenmerk van een sleutelbestand en dat van een regel uit een ring');
  assert.ok(bijlage.includes('`rtg-sleutelbestand-v1 <naam>`'));
  // De twee lagen, zoals ze in het script staan. Verandert een vlag, dan verandert het formaat en dus deze tekst.
  assert.match(envelop, /openssl enc -aes-256-ctr -pbkdf2 -iter "\$ENVELOP_ITER" -md sha256 -salt/);
  assert.match(envelop, /openssl cms -encrypt -binary -stream -aes-256-gcm [^\n]*-outform DER \\\n\s+-recip "\$ev_cert" -keyopt rsa_padding_mode:oaep -keyopt rsa_oaep_md:sha256 -keyopt rsa_mgf1_md:sha256/);
  assert.match(tekst('motor/src/snapshotkluis.rs'), /format!\("\{\}\\0\{\}\\0\{\}", FORMAAT, id, genesis\)/);
});

/* Geopend met alleen de regels uit de bijlage; de code van RTG maakt de waarden. */
test('4c. wat de app zelf versleutelt gaat open zoals de bijlage zegt', () => {
  const enc = 'een lange wachtzin en geen hexadecimale tekens', kluis = crypto.randomBytes(32);
  const r = spawnSync(process.execPath, ['-e', `
    const k = require('./server/kluis'), s = require('./server/accounts/state');
    s.VAULT = Buffer.from(process.argv[1], 'hex');
    const g = require('./server/accounts/gebonden');
    process.stdout.write(JSON.stringify([k.versleutel('waarde'), k.versleutelBuf(Buffer.from('kopie')).toString('hex'),
      k.versleutelBestand(Buffer.from('bestand'), 'foto.jpg').toString('hex'), g.zegel('enc_name', 7, 'Naam'), g.zegel('name', 3, 'Collega', 'supplier_staff')]));`,
  kluis.toString('hex')], { cwd: path.join(__dirname, '..'), encoding: 'utf8', env: { ...process.env, RTG_ENC_KEY: enc, RTG_ENC_RING: '' } });
  assert.equal(r.status, 0, r.stderr);
  const [tekst1, kopie, bestand, naam, collega] = JSON.parse(r.stdout);
  const open = (sleutel, b, gebonden) => {
    const d = crypto.createDecipheriv('aes-256-gcm', sleutel, b.subarray(0, 12));
    if (gebonden) d.setAAD(Buffer.from(gebonden));
    d.setAuthTag(b.subarray(12, 28));
    return d.update(b.subarray(28), undefined, 'utf8') + d.final('utf8');
  };
  const na = (s, merk) => { assert.ok(s.startsWith(merk), merk + ' staat vooraan'); return Buffer.from(s.slice(merk.length), 'base64'); };
  const bytes = (hex, merk) => { const b = Buffer.from(hex, 'hex'); assert.equal(b.subarray(0, 7).toString(), merk); return b.subarray(7); };
  const app = crypto.createHash('sha256').update(enc).digest();
  assert.equal(open(app, na(tekst1, 'RTGENC1:')), 'waarde');
  assert.equal(open(app, bytes(kopie, 'RTGENC1')), 'kopie');
  assert.equal(open(app, bytes(bestand, 'RTGENC2'), 'rtg-bestand-v2|foto.jpg'), 'bestand');
  assert.throws(() => open(app, bytes(bestand, 'RTGENC2')), 'zonder de naam gaat hij niet open');
  assert.equal(open(kluis, na(naam, 'RTGV2:'), 'rtg-kluis-v2|users|enc_name|7'), 'Naam');
  assert.equal(open(kluis, na(collega, 'RTGV2:'), 'rtg-kluis-v2|supplier_staff|name|3'), 'Collega');
  for (const stuk of ['`rtg-bestand-v2\\|<bestandsnaam>`', '`rtg-kluis-v2\\|<tabel>\\|<kolom>\\|<id van de rij>`', '`RTGV1:`', '`RTG_ENC_RING`', '`app/vault.ring`'])
    assert.ok(HANDLEIDING.includes(stuk), stuk);
});

test('5. wat niet kan, wordt gezegd voordat er iets is uitgepakt', t => {
  const w = werkplaats(t), kit = w.teken(w.maak('kit').uit), p = (...n) => path.join(w.root, ...n);
  fs.writeFileSync(p('bin/id'), '#!/bin/sh\necho "${NEP_ID:-0}"\n', { mode: 0o755 });
  // Alleen voorcontroles: Linux-gereedschap bestaat in de fixture, maar mag
  // bij deze geweigerde invoer nooit uitgevoerd worden (ook niet op Linux).
  for (const naam of ['unshare', 'mount', 'chroot']) fs.writeFileSync(p('bin', naam),
    '#!/bin/sh\nprintf geraakt >> "' + p('uitgevoerd') + '"\nexit 99\n', { mode: 0o755 });
  for (const m of ['back-up/20261222T000000Z', 'houders/een', 'vol', 'leeg']) fs.mkdirSync(p(m), { recursive: true });
  fs.writeFileSync(p('back-up/20261222T000000Z/20261222T000000Z.manifest'), 'x');
  fs.writeFileSync(p('houders/een/houder.cert.pem'), 'x');
  fs.writeFileSync(p('vol/iets'), 'x');
  const basis = ['--wortel', w.ids.join(':'), '--backup', p('back-up'), '--houders', p('houders')];
  const GEVALLEN = [
    ['niets gevraagd', [], 64, /^$/],
    ['een tikfout', ['proef', '--wrotel', 'x'], 64, /--wrotel is geen bekende optie/],
    ['geen kaart', ['proef'], 78, /De kaart zit met opzet niet in de kit/],
    ['geen beheerder', ['proef', ...basis, '--uit', p('uit')], 77, /zet er sudo voor/, { NEP_ID: '1000' }],
    ['geen uit', ['proef', ...basis], 78, /geef --uit op/],
    ['een volle map', ['proef', ...basis, '--uit', p('vol')], 73, /is niet leeg/],
    ['uit in de back-up', ['proef', ...basis, '--uit', p('back-up/20261222T000000Z/uit')], 78, /kies een plek daarbuiten/],
    ['geen houders', ['proef', ...basis.slice(0, 4), '--houders', p('houders/een'), '--uit', p('uit')], 78, /staat geen map van een sleutelhouder/],
    ['geen back-up', ['proef', ...basis.slice(0, 2), '--backup', p('leeg'), ...basis.slice(4), '--uit', p('uit')], 66, /staat geen back-up/],
    ['een back-up die er niet is', ['proef', '20260101T000000Z', ...basis, '--uit', p('uit')], 66, /Wel: 20261222T000000Z/],
    ['een herstel zonder sleutelset', ['herstel', ...basis, '--uit', p('uit')], 78, /geef --sleutelset op/],
    ['kijken voor het herstel', ['kijk', ...basis.slice(0, 2), '--uit', p('leeg')], 66, /doe eerst 'herstel'/],
  ];
  for (const [wat, args, code, patroon, env] of GEVALLEN) {
    const r = w.draai(kit, args, env);
    weigert(r, code, patroon, wat);
    if (!args.length) assert.match(r.stdout, /^HERSTEL ZONDER RTG\.[^]*--nagerekend SHA256/, 'zonder opdracht komt de uitleg');
  }
  assert.deepEqual(fs.existsSync(p('uit')) ? fs.readdirSync(p('uit')) : [], [], 'er is niets uitgepakt');
  assert.equal(fs.existsSync(p('uitgevoerd')), false, 'geen Linux-isolatie of mount uitgevoerd');
  // Een kit voor een andere processor is echt, maar draait hier niet.
  const manifest = path.join(kit, 'KIT.manifest');
  fs.writeFileSync(manifest, fs.readFileSync(manifest, 'utf8').replace(/^architectuur=.*$/m, 'architectuur=s390x'));
  w.teken(kit);
  weigert(w.draai(kit, ['proef', ...basis, '--uit', p('uit')]), 69, /deze kit is voor s390x/);
});
