/* HET CRYPTOREGISTER EN ZIJN POORT (scripts/cryptografie.js en keuringsregel 79).

   De poort hoort een nieuw gebruik van RSA, ECDSA of SHA-1 en een nieuwe
   TLS-verbinding tegen te houden. Dat de keuring groen is, zegt daar niets over:
   een poort die niets ziet is ook groen. Daarom gaat dit huis in kopie naar een
   tijdelijke map, komt daar een bestand bij, en draait er het echte script als
   eigen proces en de echte tekst van regel 79 uit scripts/check.js.

   Wat de lezers in een bron ZIEN, toetst test/crypto-inventaris.test.js. Hier
   gaat het om het oordeel dat erop ligt (scripts/lib/cryptografie-indeling.js).
   Wat dit NIET bewijst: dat de indeling inhoudelijk klopt, en dat de scan alles
   vindt.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2), op een
   kopie van de boom:
   - regel 79 geeft de fouten niet door, of sorteert
     op de taal van de machine                      -> 'regel 79 van de keuring is groen op dit huis'
   - regel 79 slikt een crash                       -> 'regel 79 zakt als het register niet te bouwen is'
   - een gebruik zonder regel is geen fout, en een
     achterlopend register ook niet                 -> 'een nieuw gebruik is niet weg te genereren'
   - een ontbrekend register is geen fout           -> 'het oordeel woont in de indeling'
   - een half gelezen bron wordt niet gemeld of
     maakt toch een register                        -> 'een half gelezen bron of een kapotte indeling'
   - een onbekende vlag schrijft                    -> 'een onbekende vlag schrijft niets'
   - een pad dekt ook zijn buurman                  -> 'een pad dekt het bestand'
   - een regel dekt alles in zijn bestand, en een
     onbekend sleuteltype telt niet                 -> 'een regel dekt alleen wat hij noemt'
   - eindpunten tellen niet, of elke fetch zakt     -> 'elke soort eindpunt vraagt een regel'
   - treffers geteld in plaats van regels           -> 'symmetrisch, een gewone hash en post-kwantum'
   - iets of een pad dat er niet meer is mag blijven -> 'een regel voor iets dat er niet meer is'
   - uitgefaseerd: terugkomen mag, een onbekende
     naam mag, een verdwenen pad mag                -> 'uitgefaseerd: een treffer zakt'
   - hybride zonder post-kwantumhelft in de bron,
     zonder proef, of met een klassieke `naast`     -> 'hybride heet het alleen met'
   - de vervanger staat er al en niemand hoort het  -> 'gepland terwijl de vervanger er al staat'
   - een hele map als pad                           -> 'een map vol bronnen is geen gebruik'
   - een regel zonder doel, dreiging, fase, protocol
     of met een dubbele id                          -> 'een regel zonder volledig oordeel telt niet'
   - het losse document beweert volledig te zijn, of
     geeft een parameterset de verkeerde klasse     -> de twee toetsen over CycloneDX 1.6 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const { bundels } = require('../scripts/bundel');
const { inventariseer } = require('../scripts/lib/crypto-inventaris');
const { beoordeel, registertekst, cyclonedx, NAAM, MAX_PER_PAD } = require('../scripts/cryptografie');
const { INDELING, DREIGINGEN, FASEN, ONBEKEND } = require('../scripts/lib/cryptografie-indeling');

const ROOT = path.join(__dirname, '..');
const lees = (dir, p) => fs.readFileSync(path.join(dir, p), 'utf8');
const REGISTER = JSON.parse(lees(ROOT, NAAM));
const gebruik = (register, id) => register.gebruik.find(g => g.id === id);

function map(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-cryptoregister-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function zet(dir, bestand, tekst) {
  fs.mkdirSync(path.dirname(path.join(dir, bestand)), { recursive: true });
  fs.writeFileSync(path.join(dir, bestand), tekst);
}

/* Echte kopieen: de scan volgt met opzet geen koppeling. Beeld en gegevens
   leest hij niet en blijven dus weg. */
const NIET = new Set(['data', 'node_modules', '.git', 'target', 'dist']);
const BRON = /\.(?:js|rs|html|sh|command|ya?ml|pub)$/;
function kopieer(dir, paden) {
  for (const p of paden) if (fs.existsSync(path.join(ROOT, p))) fs.cpSync(path.join(ROOT, p), path.join(dir, p), {
    recursive: true, filter: bron => { const n = path.basename(bron); return !NIET.has(n) && (!/\.[a-z0-9]+$/i.test(n) || BRON.test(n)); }
  });
  fs.copyFileSync(path.join(ROOT, NAAM), path.join(dir, NAAM));
  // de proeven waar de indeling naar verwijst horen te bestaan; test/ gaat verder niet mee
  for (const { bewijs } of INDELING) if (bewijs) zet(dir, bewijs, lees(ROOT, bewijs));
}

/* ------------------------------------------ de echte regel, op een echt huis */

/* Op zijn titel gezocht en niet op zijn nummer; hij loopt tot het commentaar van
   de volgende regel. */
const CHECK = lees(ROOT, 'scripts/check.js');
const van = CHECK.search(/^console\.log\('\\n\d+\) cryptografie die vervangen moet worden/m), tot = CHECK.indexOf('\n/* ', van);
assert.ok(van > 0 && tot > van, 'regel 79 heeft herkenbare grenzen in scripts/check.js');
function regel79(dir) {
  const fouten = [], goed = [];
  vm.runInNewContext(CHECK.slice(van, tot), {
    ROOT: dir, console: { log() {} }, fout: m => fouten.push(m), ok: m => goed.push(m),
    require: naam => { assert.equal(naam, './cryptografie'); return require(path.join(dir, 'scripts/cryptografie.js')); }
  }, { filename: 'scripts/check.js:regel79' });
  return { fouten, goed };
}

test('regel 79 van de keuring is groen op dit huis en rood zodra er een RSA-sleutel bijkomt', { timeout: 300000 }, t => {
  const dir = map(t);
  kopieer(dir, ['server', 'scripts', 'motor/src', 'public', 'bin', 'infra', 'deploy', '.github/workflows', '.claude/hooks',
    ...fs.readdirSync(ROOT).filter(n => /^(?:index\.html|Dockerfile|docker-compose.*|.*\.(?:sh|command))$/.test(n))]);
  // Een andere map op schijf en toch letterlijk hetzelfde register: er staat geen pad, tijd of machine in.
  const voor = regel79(dir);
  assert.deepEqual(voor.fouten, []);
  assert.equal(voor.goed.length, 1);
  assert.match(voor.goed[0], new RegExp('^' + INDELING.length + ' soorten gebruik in CRYPTOGRAFIE\\.json: ' + INDELING.filter(e => e.fase === 'hybride').length + ' hybride'));

  zet(dir, 'server/kern/nieuwe-sleutel.js',
    "'use strict';\nconst crypto = require('node:crypto');\nmodule.exports = () => crypto.generateKeyPairSync('rsa', { modulusLength: 3072 });\n");
  const na = regel79(dir);
  assert.deepEqual(na.goed, []);
  assert.equal(na.fouten.length, 2, na.fouten.join('\n'));
  assert.match(na.fouten[0], /^server\/kern\/nieuwe-sleutel\.js:3 gebruikt RSA en geen regel in scripts\/lib\/cryptografie-indeling\.js dekt dat\./);
  assert.match(na.fouten[1], /^CRYPTOGRAFIE\.json loopt achter op de code -- draai: npm run cryptografie/);
});

test('regel 79 zakt als het register niet te bouwen is, in plaats van niets te melden', t => {
  const dir = map(t);
  zet(dir, 'scripts/cryptografie.js', "module.exports = { NAAM: 'x', keur() { throw new Error('stuk'); } };\n");
  const r = regel79(dir);
  assert.deepEqual(r.goed, []);
  assert.match(r.fouten.join(), /stuk\); dan stelt deze regel niets vast/);
});

/* ------------------------------------ het echte script, als eigen proces */

/* Alleen de bestanden uit het register (met de delen als het een bundel is) en
   het gereedschap: dezelfde indeling en dezelfde bronnen, in een seconde of twee
   gelezen. Het register van dit kleine huis wordt een keer gemaakt; elke toets
   krijgt er een eigen kopie van. */
const draaiIn = dir => (...vlaggen) => spawnSync(process.execPath, [path.join(dir, 'scripts/cryptografie.js'), ...vlaggen],
  { cwd: os.tmpdir(), encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
let voorbeeld = null;
test.after(() => { if (voorbeeld) fs.rmSync(voorbeeld, { recursive: true, force: true }); });
function kleinHuis(t) {
  if (!voorbeeld) {
    voorbeeld = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-cryptoregister-'));
    const bestanden = REGISTER.gebruik.flatMap(g => g.bestanden ? Object.keys(g.bestanden) : []);
    const delen = Object.entries(bundels).filter(([uit]) => bestanden.includes('public/' + uit)).map(([, bron]) => 'public/' + bron);
    kopieer(voorbeeld, [...new Set([...bestanden, ...delen, 'server/sso/saml', 'scripts/cryptografie.js', 'scripts/bundel.js', 'scripts/ast', 'scripts/lib/bron.js',
      ...['cryptolabels', 'crypto-scanjs', 'crypto-scantekst', 'crypto-inventaris', 'cryptografie-indeling'].map(n => 'scripts/lib/' + n + '.js')])]);
    fs.mkdirSync(path.join(voorbeeld, 'motor/src'), { recursive: true });
    const eerst = draaiIn(voorbeeld)();
    assert.equal(eerst.status, 0, eerst.stdout + eerst.stderr);
  }
  const dir = map(t);
  fs.cpSync(voorbeeld, dir, { recursive: true });
  return { dir, draai: draaiIn(dir) };
}

test('een nieuw gebruik is niet weg te genereren: het register opnieuw maken houdt de poort rood', { timeout: 300000 }, t => {
  const { dir, draai } = kleinHuis(t), schoon = lees(dir, NAAM), smtp = lees(dir, 'server/smtp.js');
  zet(dir, 'server/kern/tekenaar.js', "const c = require('crypto');\nmodule.exports = (d, k) => c.createSign('RSA-SHA256').update(d).sign(k);\n");
  zet(dir, 'server/smtp.js', smtp + "\nmodule.exports.extra = () => require('node:crypto').generateKeyPairSync('x448');\n");
  zet(dir, 'server/kern/merk.js', "module.exports = d => require('node:crypto').createHash('md5').update(d).digest('hex');\n");
  zet(dir, 'server/kern/lijn.js', "module.exports = o => require('node:tls').connect(o);\n");
  zet(dir, 'server/kern/zegelaar.js', "module.exports = (d, k) => require('node:crypto').sign(null, d, k);\n");
  zet(dir, 'scripts/docker/nieuw.sh', '#!/bin/sh\nopenssl req -x509 -newkey rsa:2048 -nodes -keyout k.pem -out c.pem\n');

  const rood = draai('--controle');
  assert.equal(rood.status, 1);
  for (const plek of ['server/kern/tekenaar.js:2 gebruikt RSA-SHA256', 'server/kern/merk.js:1 gebruikt MD5', 'server/kern/lijn.js:1 gebruikt TLS-client',
    'server/kern/zegelaar.js:1 gebruikt ' + ONBEKEND, 'scripts/docker/nieuw.sh:2 gebruikt RSA'])
    assert.ok(rood.stderr.includes(plek + ' en geen regel'), plek + '\n' + rood.stderr);
  // Een bestand dat al een regel heeft voor zijn TLS, heeft daarmee geen vrijbrief voor een nieuwe sleutel.
  assert.match(rood.stderr, /server\/smtp\.js:\d+ gebruikt X448 en geen regel[\s\S]*?Op dit bestand staat al: post-versturen/);
  assert.match(rood.stderr, /loopt achter/);

  const gemaakt = draai();
  assert.equal(gemaakt.status, 1, 'ook het schrijven meldt het');
  const met = JSON.parse(lees(dir, NAAM));
  assert.ok(met.zonderIndeling.some(z => z.bestand === 'server/kern/merk.js' && z.wat === 'MD5'));
  const weer = draai('--controle');
  assert.equal(weer.status, 1);
  assert.ok(!/loopt achter/.test(weer.stderr), 'het register klopt nu, en toch is de poort rood');
  assert.match(weer.stderr, /tekenaar\.js/);

  // Terug naar de oude bron. Het register noemt het nieuwe gebruik nog: dat is de verouderde stand.
  for (const p of ['server/kern/tekenaar.js', 'server/kern/merk.js', 'server/kern/lijn.js', 'server/kern/zegelaar.js', 'scripts/docker/nieuw.sh']) fs.rmSync(path.join(dir, p));
  zet(dir, 'server/smtp.js', smtp);
  const oud = draai('--controle');
  assert.equal(oud.status, 1);
  assert.match(oud.stderr, /^ {2}- CRYPTOGRAFIE\.json loopt achter[\s\S]*?regel \d+: er staat/);
  assert.equal(draai().status, 0);
  assert.equal(lees(dir, NAAM), schoon, 'dezelfde bron geeft byte voor byte hetzelfde register');
});

test('het oordeel woont in de indeling: wie het register wijzigt, is die wijziging bij de volgende ronde kwijt', { timeout: 120000 }, t => {
  const { dir, draai } = kleinHuis(t), schoon = lees(dir, NAAM), indeling = lees(dir, 'scripts/lib/cryptografie-indeling.js');
  assert.ok(schoon.includes('"fase": "gepland"'));
  zet(dir, NAAM, schoon.replace('"fase": "gepland"', '"fase": "gebonden"'));
  const rood = draai('--controle');
  assert.equal(rood.status, 1);
  assert.match(rood.stderr, /er staat `"fase": "gebonden",`, de bron geeft `"fase": "gepland",`/);
  assert.equal(draai().status, 0);
  assert.equal(lees(dir, NAAM), schoon);
  assert.equal(lees(dir, 'scripts/lib/cryptografie-indeling.js'), indeling, 'het script raakt de indeling niet aan');
  fs.rmSync(path.join(dir, NAAM));
  assert.match(draai('--controle').stderr, /CRYPTOGRAFIE\.json bestaat niet/);
});

test('een half gelezen bron of een kapotte indeling overschrijft het goede register niet', { timeout: 120000 }, t => {
  const { dir, draai } = kleinHuis(t), schoon = lees(dir, NAAM);
  const geweigerd = (patroon, ...vlaggen) => {
    const r = draai(...vlaggen);
    assert.equal(r.status, 1);
    assert.equal(r.stdout, '', 'ook geen halve uitkomst');
    assert.match(r.stderr, patroon);
    assert.match(r.stderr, /CRYPTOGRAFIE\.json blijft zoals het was/);
    assert.equal(lees(dir, NAAM), schoon);
  };
  zet(dir, 'server/kern/half.js', "require('node:crypto').createHash('sha256'); /* nooit gesloten");
  for (const vlaggen of [[], ['--cyclonedx']]) geweigerd(/de scan is niet compleet: server\/kern\/half\.js \(niet_ontleed\)/, ...vlaggen);
  fs.rmSync(path.join(dir, 'server/kern/half.js'));

  const p = 'scripts/lib/cryptografie-indeling.js', goed = lees(dir, p), kapot = goed.replace("id: 'totp', fase: 'gebonden'", "id: 'totp', fase: 'klaar'");
  assert.notEqual(goed, kapot);
  zet(dir, p, kapot);
  geweigerd(/`totp`: fase is een van hybride, gepland, gebonden, uitgefaseerd/, '--controle');
});

test('een onbekende vlag schrijft niets, en het rapport noemt elke klasse en wat niet op te lossen was', { timeout: 120000 }, t => {
  const { dir, draai } = kleinHuis(t);
  fs.rmSync(path.join(dir, NAAM));
  for (const vlaggen of [['--check'], ['--controle', '--cyclonedx']]) {
    const r = draai(...vlaggen);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /onbekende aanroep/);
  }
  assert.ok(!fs.existsSync(path.join(dir, NAAM)));
  zet(dir, 'scripts/proef-bel.js', 'module.exports = adres => fetch(adres);\n');
  const r = draai('--rapport'), n = inventariseer(dir).nietOpgelost;
  assert.equal(r.status, 0, r.stderr);
  for (const klasse of ['kwantumkwetsbaar', 'post-kwantum', 'hybride', 'symmetrisch', 'hash', 'verouderd'])
    assert.match(r.stdout, new RegExp('^  ' + klasse + ' +\\d+ in \\d+ bestanden', 'm'), klasse);
  assert.ok(n.asymmetrisch > 0 && n.doelVanFetch > 0);
  assert.ok(r.stdout.includes('niet opgelost: ' + n.asymmetrisch + ' asymmetrisch, ' + n.symmetrisch + ' symmetrisch, ' + n.doelVanFetch + ' keer fetch zonder vast adres'), r.stdout);
  assert.ok(!fs.existsSync(path.join(dir, NAAM)), 'het rapport schrijft niet');
});

/* ------------------------------------------------ het oordeel, per bewaking */

const RSA = "require('node:crypto').generateKeyPairSync('rsa', { modulusLength: 3072 });\n";
const EC = "require('node:crypto').generateKeyPairSync('ec', { namedCurve: 'P-256' });\n";
const regel = extra => ({ id: 'proef', doel: 'een proef', actie: 'niets', dreiging: ['VERVALSING'], fase: 'gepland', paden: ['server/a'], dekt: ['RSA'], ...extra });
function wereld(t, bestanden) {
  const dir = map(t);
  for (const p of ['server', 'scripts', 'motor/src', 'public']) fs.mkdirSync(path.join(dir, p), { recursive: true });
  zet(dir, 'server/leeg.js', 'const x = 1;\n');
  for (const [p, tekst] of Object.entries(bestanden)) zet(dir, p, tekst);
  return inventariseer(dir);
}
const keur = (inventaris, ...regels) => beoordeel(inventaris, regels, p => p === 'test/bestaat.test.js');

test('een pad dekt het bestand, wat ervan is afgesplitst en een map met die naam, en niets ernaast', t => {
  const inv = wereld(t, { 'server/a.js': RSA, 'server/a-beleid.js': RSA, 'server/a/deel.js': RSA, 'server/ab.js': RSA, 'server/b/a.js': RSA });
  const r = keur(inv, regel());
  assert.deepEqual([...r.gebruik[0].bestanden.keys()], ['server/a-beleid.js', 'server/a.js', 'server/a/deel.js']);
  assert.deepEqual(r.zonderIndeling.map(z => z.bestand), ['server/ab.js', 'server/b/a.js']);
  assert.equal(r.fouten.length, 2);
  // Met extensie is het alleen dat ene bestand.
  assert.deepEqual(keur(inv, regel({ paden: ['server/a.js'] })).zonderIndeling.map(z => z.bestand),
    ['server/a-beleid.js', 'server/a/deel.js', 'server/ab.js', 'server/b/a.js']);
});

test('een regel dekt alleen wat hij noemt: een ander algoritme, een andere rol en een onbekende sleutel zakken', t => {
  const inv = wereld(t, { 'server/a.js': RSA + EC + "require('node:crypto').sign(null, d, k);\nrequire('node:https').createServer(o);\n" });
  assert.deepEqual(keur(inv, regel()).zonderIndeling.map(z => z.wat), ['EC', 'P-256', ONBEKEND, 'TLS-server']);
  const alles = keur(inv, regel({ dekt: ['RSA', 'EC', 'P-256', ONBEKEND, 'TLS-server'] }));
  assert.deepEqual(alles.fouten, []);
  assert.deepEqual(alles.gebruik[0].bestanden.get('server/a.js'), { EC: 1, 'P-256': 1, RSA: 1, 'TLS-server': 1, [ONBEKEND]: 1 });
});

test('elke soort eindpunt vraagt een regel; een fetch in gereedschap telt alleen mee, in de server zakt hij', t => {
  const inv = wereld(t, { 'server/bel.js': 'module.exports = a => fetch(a);\n', 'scripts/proef.js': 'module.exports = a => fetch(a);\n',
    'scripts/vast.js': "fetch('https://voorbeeld.invalid/x');\n", 'public/beeld.js': 'new RTCPeerConnection(c);\n',
    'public/pas.js': 'navigator.credentials.get(o);\n', 'public/melding.js': 'reg.pushManager.subscribe(o);\n',
    'scripts/weg.sh': 'ssh a@b ls\n' });
  assert.deepEqual(keur(inv).zonderIndeling.map(z => z.bestand + ' ' + z.wat), ['public/beeld.js WebRTC', 'public/melding.js Web Push',
    'public/pas.js WebAuthn', 'scripts/vast.js TLS-client', 'scripts/weg.sh SSH', 'server/bel.js TLS-client']);
  assert.equal(inv.nietOpgelost.doelVanFetch, 2);
});

test('symmetrisch, een gewone hash en post-kwantum vragen geen regel', t => {
  const inv = wereld(t, { 'server/a.js': "const c = require('node:crypto');\nc.createHash('sha256');\nc.createHmac('sha512', k);\n" +
    "c.createCipheriv('aes-256-gcm', k, i);\nc.generateKeyPairSync('ml-dsa-87');\n" });
  assert.deepEqual(keur(inv).fouten, []);
  const r = JSON.parse(registertekst(inv, keur(inv)));
  assert.deepEqual(r.klassen['post-kwantum'].regels, { 'ML-DSA-87': 1 }, 'de naam en de aanroep staan op een regel');
  assert.deepEqual(r.klassen.hash.namen, ['SHA-256', 'SHA-512'], 'van een hash alleen de naam, anders veroudert het register bij elke createHash');
});

test('een regel voor iets dat er niet meer is, moet weg', t => {
  const inv = wereld(t, { 'server/a.js': RSA, 'server/b.js': 'const y = 1;\n' });
  assert.match(keur(inv, regel({ dekt: ['RSA', 'MD5'] })).fouten.join(), /`proef`: `MD5` komt in deze bestanden niet \(meer\) voor/);
  assert.match(keur(inv, regel({ paden: ['server/a', 'server/b'] })).fouten.join(), /`proef`: het pad `server\/b` raakt geen bestand \(meer\)/);
});

test('uitgefaseerd: een treffer zakt, een onbekende naam en een verdwenen pad ook', t => {
  const uit = extra => regel({ fase: 'uitgefaseerd', dekt: ['SHA-1'], ...extra });
  const schoon = wereld(t, { 'server/a.js': "require('node:crypto').createHash('sha256');\n" });
  assert.deepEqual(keur(schoon, uit()).fouten, []);
  assert.match(keur(schoon, uit({ dekt: ['SHA1'] })).fouten.join(), /een onbekende naam wordt nooit gevonden/);
  assert.match(keur(schoon, uit({ paden: ['server/weg'] })).fouten.join(), /dan bewaakt deze regel niets/);
  const terug = keur(wereld(t, { 'server/a/x.js': "require('node:crypto').createHash('sha1');\n" }), uit());
  assert.match(terug.fouten.join(), /SHA-1 is uitgefaseerd en staat weer in server\/a\/x\.js:1/);
  const r = JSON.parse(registertekst(schoon, keur(schoon, uit())));
  assert.deepEqual([r.gebruik[0].magNietTerugkomen, r.gebruik[0].in, r.gebruik[0].bestanden], [['SHA-1'], ['server/a'], undefined]);
});

test('hybride heet het alleen met de post-kwantumhelft in de bron en een proef dat beide verplicht zijn', t => {
  const hybride = extra => regel({ fase: 'hybride', naast: ['ML-DSA-87'], bewijs: 'test/bestaat.test.js', ...extra });
  const beide = wereld(t, { 'server/a.js': RSA + "require('node:crypto').generateKeyPairSync('ml-dsa-87');\n" });
  const goed = keur(beide, hybride());
  assert.deepEqual(goed.fouten, []);
  assert.deepEqual(JSON.parse(registertekst(beide, goed)).gebruik[0].naast, { 'server/a.js': { 'ML-DSA-87': 1 } });
  assert.match(keur(wereld(t, { 'server/a.js': RSA }), hybride()).fouten.join(), /heet hybride, maar ML-DSA-87 staat in geen van de bestanden/);
  assert.match(keur(beide, hybride({ naast: ['ML-DSA-87', 'ML-KEM-1024'] })).fouten.join(), /ML-KEM-1024 staat in geen/);
  assert.match(keur(beide, hybride({ naast: ['EC'] })).fouten.join(), /welke post-kwantumhelft/);
  assert.match(keur(beide, hybride({ naast: undefined })).fouten.join(), /welke post-kwantumhelft/);
  assert.match(keur(beide, hybride({ bewijs: 'test/bestaat-niet.test.js' })).fouten.join(), /een bestaande proef dat beide helften verplicht zijn/);
  assert.match(keur(beide, hybride({ bewijs: undefined })).fouten.join(), /een bestaande proef/);
});

test('gepland terwijl de vervanger er al staat, wordt gemeld en houdt niets tegen', t => {
  const inv = wereld(t, { 'server/a.js': RSA + "const groepen = 'X25519MLKEM768';\n" });
  const r = keur(inv, regel());
  assert.deepEqual(r.fouten, []);
  assert.deepEqual(r.opvallend, [{ id: 'proef', bestand: 'server/a.js', gevonden: ['X25519MLKEM768'] }]);
  // Dezelfde bron met ernaast een hybride regel: dan is de vervanger al verantwoord.
  const samen = keur(inv, regel(), regel({ id: 'nieuw', fase: 'hybride', naast: ['X25519MLKEM768'], bewijs: 'test/bestaat.test.js' }));
  assert.deepEqual([samen.fouten, samen.opvallend], [[], []]);
});

test('een map vol bronnen is geen gebruik', t => {
  const maak = n => wereld(t, Object.fromEntries(Array.from({ length: n }, (_, i) => ['server/veel/b' + i + '.js', i ? 'const x = 1;\n' : RSA])));
  assert.deepEqual(keur(maak(MAX_PER_PAD), regel({ paden: ['server/veel'] })).fouten, []);
  assert.match(keur(maak(MAX_PER_PAD + 1), regel({ paden: ['server/veel'] })).fouten.join(), /raakt 13 bronbestanden; dat is een map en geen gebruik/);
  assert.match(keur(maak(MAX_PER_PAD + 1), regel({ paden: ['server'] })).fouten.join(), /dat is een map/);
});

test('een regel zonder volledig oordeel telt niet, en maakt ook geen register', t => {
  const inv = wereld(t, { 'server/a.js': RSA });
  for (const [wat, extra, patroon] of [
    ['geen doel', { doel: ' ' }, /doel en actie zijn verplicht/],
    ['geen actie', { actie: undefined }, /doel en actie zijn verplicht/],
    ['geen dreiging', { dreiging: [] }, /dreiging is een lijst uit HNDL, VERVALSING, GEBONDEN, GEEN/],
    ['verzonnen dreiging', { dreiging: ['VERVALSING', 'MEE'] }, /dreiging is een lijst uit/],
    ['geen dreiging naast een dreiging', { dreiging: ['GEEN', 'HNDL'] }, /GEEN gaat niet samen/],
    ['verzonnen fase', { fase: 'klaar' }, /fase is een van/],
    ['gebonden zonder protocol', { fase: 'gebonden', dreiging: ['GEBONDEN'] }, /noem het protocol dat het vastlegt/],
    ['een protocol zonder dreiging GEBONDEN', { gebondenAan: 'RFC 1' }, /horen bij elkaar/],
    ['fase gebonden zonder dreiging GEBONDEN', { fase: 'gebonden' }, /fase gebonden vraagt dreiging GEBONDEN/],
    ['naast bij gepland', { naast: ['ML-DSA-87'] }, /`naast` hoort alleen bij fase hybride/],
    ['dekt niets', { dekt: [] }, /`dekt` noemt precies wat er gedekt is/],
    ['geen pad', { paden: [] }, /`paden` ontbreekt/],
    ['kromme id', { id: 'Proef 1' }, /de id ontbreekt, is ongeldig of bestaat al/]
  ]) {
    const r = keur(inv, regel(extra));
    assert.match(r.fouten.join('\n'), patroon, wat);
    assert.equal(r.bruikbaar, false, wat);
  }
  assert.match(keur(inv, regel(), regel()).fouten.join(), /bestaat al/);
  assert.equal(keur(inv, regel()).bruikbaar, true);
});

/* ------------------------------------------------------- wat er in het huis ligt */

test('het register noemt zijn grenzen en draagt geen tijd, pad of stand', () => {
  assert.equal(REGISTER.cryptografischeDekkingBewezen, false);
  assert.equal(REGISTER.bronScanCompleet, true);
  assert.ok(REGISTER.nietGemeten.length > 5);
  assert.match(REGISTER.grens, /Geen CycloneDX-CBOM en geen beveiligingsbewijs/);
  assert.deepEqual(REGISTER.zonderIndeling, []);
  const sleutels = new Set();
  (function loop(o) { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (!Array.isArray(o)) sleutels.add(k); loop(v); } })(REGISTER);
  for (const k of ['stand', 'status', 'staat']) assert.ok(!sleutels.has(k), k);
  const tekst = JSON.stringify(REGISTER);
  assert.ok(!/\d{4}-\d{2}-\d{2}/.test(tekst) && !tekst.includes(ROOT) && !tekst.includes(os.homedir() + '/'));
  assert.deepEqual(Object.keys(REGISTER.fasen), Object.keys(FASEN));
  assert.deepEqual(REGISTER.dreigingen, { ...DREIGINGEN });
  assert.deepEqual(REGISTER.gebruik.map(g => g.id), INDELING.map(e => e.id).sort((a, b) => a < b ? -1 : 1));
});

test('van de back-up staan beide helften van de envelop en van de handtekening in het register', () => {
  const envelop = 'scripts/docker/backup-envelop.sh', e = gebruik(REGISTER, 'backup-envelop'), h = gebruik(REGISTER, 'backup-handtekening');
  assert.equal(e.fase, 'hybride');
  assert.ok(e.bestanden[envelop]['RSA-OAEP'] && e.naast[envelop]['ML-KEM-1024'], 'RSA-OAEP en ML-KEM-1024');
  assert.equal(h.fase, 'hybride');
  assert.ok(h.bestanden[envelop].Ed25519 && h.naast[envelop]['ML-DSA-87'] && h.naast[envelop]['SLH-DSA-SHA2-256s']);
  assert.ok(gebruik(REGISTER, 'backup-klassiek').fase === 'gepland', 'de oude envelop staat er apart in');
});

/* De woorden uit de standaard (CycloneDX 1.6, cryptoProperties). Het schema zelf
   zit niet in dit huis; dit houdt vast dat er geen eigen woord tussen staat. */
const PRIMITIEF = new Set(['drbg', 'mac', 'block-cipher', 'stream-cipher', 'signature', 'hash', 'pke', 'xof', 'kdf', 'key-agree', 'kem', 'ae', 'combiner', 'other', 'unknown']);
test('CycloneDX 1.6: een los document uit dezelfde vondsten, met beide helften en zonder volledigheid te beweren', { timeout: 120000 }, t => {
  const { dir, draai } = kleinHuis(t), naar = path.join(dir, 'uit.json');
  const r = draai('--cyclonedx=' + naar);
  assert.equal(r.status, 0, r.stderr);
  const doc = JSON.parse(fs.readFileSync(naar, 'utf8'));
  assert.equal(draai('--cyclonedx').stdout, fs.readFileSync(naar, 'utf8'), 'twee keer draaien geeft hetzelfde');
  assert.deepEqual([doc.bomFormat, doc.specVersion, doc.version], ['CycloneDX', '1.6', 1]);
  assert.ok(!('serialNumber' in doc) && !('timestamp' in doc.metadata));
  assert.equal(doc.compositions[0].aggregate, 'incomplete');
  assert.ok(doc.metadata.properties.some(p => p.name === 'rtg:cryptografischeDekkingBewezen' && p.value === 'false'));
  assert.equal(new Set(doc.components.map(c => c['bom-ref'])).size, doc.components.length);
  for (const c of doc.components) {
    assert.equal(c.type, 'cryptographic-asset');
    const p = c.cryptoProperties;
    if (p.assetType === 'protocol') assert.ok(['tls', 'ssh', 'other', 'unknown'].includes(p.protocolProperties.type), c.name);
    else { assert.equal(p.assetType, 'algorithm'); assert.ok(PRIMITIEF.has(p.algorithmProperties.primitive), c.name); }
    assert.ok(c.evidence.occurrences.length && c.evidence.occurrences.every(o => fs.existsSync(path.join(dir, o.location)) && Number.isInteger(o.line) && o.line > 0), c.name);
  }
  const deel = naam => doc.components.find(c => c.name === naam);
  const alg = naam => deel(naam).cryptoProperties.algorithmProperties;
  assert.deepEqual(alg('ML-KEM-1024'), { primitive: 'kem', parameterSetIdentifier: '1024', nistQuantumSecurityLevel: 5 });
  assert.deepEqual(alg('ML-DSA-87'), { primitive: 'signature', parameterSetIdentifier: '87', nistQuantumSecurityLevel: 5 });
  assert.deepEqual(alg('SLH-DSA-SHA2-256s'), { primitive: 'signature', parameterSetIdentifier: 'SHA2-256s', nistQuantumSecurityLevel: 5 });
  assert.deepEqual(alg('RSA-OAEP'), { primitive: 'pke', nistQuantumSecurityLevel: 0 });
  assert.deepEqual(alg('SHA-1'), { primitive: 'hash' }, 'over de rest zegt het document geen sterkte');
  for (const naam of ['ML-KEM-1024', 'RSA-OAEP', 'Ed25519', 'ML-DSA-87', 'SLH-DSA-SHA2-256s'])
    assert.ok(deel(naam).evidence.occurrences.some(o => o.location === 'scripts/docker/backup-envelop.sh'), naam);
});

test('CycloneDX 1.6: een eindpunt krijgt de protocolsoort die de bron zegt, en anders onbekend', t => {
  const doc = cyclonedx(wereld(t, { 'scripts/a.sh': 'ssh a@b ls\ngit fetch origin\ncertbot certonly\n', 'public/a.js': 'new RTCPeerConnection(c);\n' }));
  assert.deepEqual(doc.components.map(c => c.name + ' ' + c.cryptoProperties.protocolProperties.type),
    ['SSH ssh', 'TLS door certbot tls', 'TLS of SSH door git unknown', 'WebRTC other']);
});

test('CycloneDX 1.6: de sterkteklasse volgt uit de naam van de parameterset (FIPS 203, 204 en 205)', t => {
  const namen = { 'ML-KEM-512': 1, 'ML-KEM-768': 3, 'ML-KEM-1024': 5, 'ML-DSA-44': 2, 'ML-DSA-65': 3, 'ML-DSA-87': 5,
    'SLH-DSA-SHA2-128s': 1, 'SLH-DSA-SHAKE-192f': 3, 'SLH-DSA-SHA2-256f': 5, X25519MLKEM768: undefined, 'P-256': 0 };
  const doc = cyclonedx(wereld(t, { 'server/a.js': 'const n = ' + JSON.stringify(Object.keys(namen)) + ';\n' }));
  assert.deepEqual(Object.fromEntries(doc.components.map(c => [c.name, c.cryptoProperties.algorithmProperties.nistQuantumSecurityLevel])),
    Object.fromEntries(Object.entries(namen).sort(([a], [b]) => a < b ? -1 : 1)));
});
