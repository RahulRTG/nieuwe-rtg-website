/* DE POORT DIE NIETS MAG VINDEN -- scripts/registerklopt.js

   Deze poort leidt zijn lijst AF uit de toetsbestanden (op de zin die hun
   foutmelding draagt) in plaats van hem te typen. Dat is de juiste keuze -- twee
   lijsten van dezelfde toetsen lopen uiteen zodra er een bij komt, en dan mist
   juist de nieuwe zijn poort -- maar het verplaatst het risico: een afleiding
   die NIETS vindt, meldt succes over een poort die niets bewaakt.

   Dat is geen hypothetisch risico. `scripts/pgtoetsen.js` draagt dezelfde
   grendel met dezelfde kop ("NUL TOETSEN IS GEEN GROEN"), en die staat er omdat
   het een keer is misgegaan.

   Draai los: node --test test/registerklopt.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const poort = require('../scripts/registerklopt.js');

test('de afleiding vindt de toetsen die registers tegen een verse meting houden', () => {
  const namen = poort.vind();
  assert.ok(namen.length >= 15,
    'maar ' + namen.length + ' toetsbestand(en) gevonden met "' + poort.MERK + '" -- ' +
    'een poort die niets vindt, laat alles door. Is de melding hernoemd, pas dan MERK aan.');
  /* De twee die deze poort hebben opgeleverd horen er sowieso in te zitten:
     zij zakten in CI terwijl `npm run check` lokaal groen stond. */
  for (const n of ['magnaatlab.test.js', 'capabilities.test.js', 'sprongindex.test.js', 'executionmap.test.js',
    'bewijsladder.test.js', 'handelingsklasse.test.js', 'routedekking.test.js', 'geldeenheid.test.js',
    'experience-coverage.test.js', 'widget-afbouw.test.js']) {
    assert.ok(namen.includes(n), n + ' zit niet in de afleiding, terwijl juist die toets deze poort opleverde');
  }
});

test('expliciet verklaarde registercontroles zijn onafhankelijk van hun foutmelding', t => {
  const map = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'rtg-registerselectie-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  fs.writeFileSync(path.join(map, 'nieuw.test.js'), '// @rtg-registercontrole\n' +
    'require("node:test")("Een anders geformuleerde controle", () => {});');
  fs.writeFileSync(path.join(map, 'ander.test.js'), 'require("node:test")("Gedrag", () => {});');
  fs.writeFileSync(path.join(map, 'scherm.e2e.js'), 'assert.doesNotMatch(tekst, /je loopt achter/);');
  assert.deepEqual(poort.vind(map), ['nieuw.test.js']);
});

test('nul, overgeslagen, geannuleerde of onvolledig gerapporteerde registertests zijn geen groen', () => {
  const tap = '# tests 2\n# pass 2\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n';
  assert.equal(poort.volledig({ status: 0, stdout: tap }), true);
  for (const stdout of ['', tap.replace('# skipped 0', '# skipped 1'),
    tap.replace('# cancelled 0', '# cancelled 1'), tap.replace('# tests 2', '# tests 0'),
    tap.replace('# todo 0\n', ''), tap + '# tests 2\n'])
    assert.equal(poort.volledig({ status: 0, stdout }), false);
  assert.equal(poort.volledig({ status: null, signal: 'SIGKILL', stdout: tap }), false);
});

/* De poort draaide haar rondes door een pijp, met --test-force-exit erbij. Wat
   bij die stop nog onderweg was, viel weg: status 0 en geen samenvatting, en
   dus "geen bewijs" bij registers die klopten. Een kind dat veel schrijft en
   dan meteen stopt, is precies die vorm. */
test('wat een ronde vlak voor haar stop schrijft, komt volledig aan en laat niets achter', () => {
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'rtg-registerpijp-'));
  try {
    const kind = "process.stdout.write('x'.repeat(1e6) + '\\n# tests 1\\n');" +
      "process.stderr.write('y'.repeat(3e5)); process.exit(3);";
    const r = poort.draaiVolledig(['-e', kind], { tmp });
    assert.equal(r.status, 3);
    assert.equal(r.stdout.length, 1e6 + 11);
    assert.ok(r.stdout.endsWith('\n# tests 1\n'));
    assert.equal(r.stderr.length, 3e5);
    assert.deepEqual(fs.readdirSync(tmp), [], 'de map van de ronde is opgeruimd');
    // En de poort zelf gebruikt hem: geen eigen pijp naast deze leiding.
    const bron = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'registerklopt.js'), 'utf8');
    assert.match(bron, /const draai = \(lijst\) => draaiVolledig\(/);
    assert.equal((bron.match(/spawnSync\(/g) || []).length, 1, 'een aanroep van spawnSync, in draaiVolledig');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

/* HOE DE RONDE EINDIGDE, KOMT OOK DOOR (naherstel van de slotkeuring, vondst
   6). De toets hierboven pint alleen een exitcode. Een ronde die door een
   signaal stopt of niet start, heeft geen exitcode: viel het signaal of de
   fout onderweg weg en werd de lege status een 0 (mutanten DV6 en DV7), dan
   las volledig() een afgebroken ronde met een hele samenvatting als bewijs. */
test('een ronde die door een signaal stopt of niet start, komt zo door en is geen bewijs', () => {
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'rtg-registereinde-'));
  try {
    const tap = '# tests 1\\n# pass 1\\n# fail 0\\n# cancelled 0\\n# skipped 0\\n# todo 0\\n';
    const heel = poort.draaiVolledig(['-e', "process.stdout.write('" + tap + "');"], { tmp });
    assert.deepEqual([heel.status, heel.signal, heel.error], [0, null, undefined]);
    assert.equal(poort.volledig(heel), true, 'dezelfde samenvatting, gewoon geeindigd: dat is bewijs');
    /* Het kind schrijft zijn hele samenvatting naar het bestand en stopt
       zichzelf dan met SIGKILL; de wachter houdt het in leven tot het signaal
       aankomt en is zelf geen einde. */
    const gestopt = poort.draaiVolledig(['-e', "require('fs').writeSync(1, '" + tap + "'); process.kill(process.pid, 'SIGKILL'); setTimeout(() => {}, 60000);"], { tmp });
    assert.deepEqual([gestopt.status, gestopt.signal], [null, 'SIGKILL']);
    assert.equal(gestopt.stdout, heel.stdout, 'de samenvatting stond er helemaal');
    assert.equal(poort.volledig(gestopt), false, 'een ronde die door een signaal stopt, is geen bewijs');
    const start = poort.draaiVolledig(['-e', 'process.exit(0)'], { tmp, cwd: path.join(tmp, 'bestaat-niet') });
    assert.equal(start.status, null);
    assert.equal(start.error && start.error.code, 'ENOENT', 'de fout van het starten komt door');
    assert.equal(poort.volledig(Object.assign({}, start, { stdout: heel.stdout })), false, 'een ronde die niet startte, is geen bewijs');
    assert.deepEqual(fs.readdirSync(tmp), [], 'geen van de drie laat een map achter');
    /* En volledig() weegt de drie elk apart: een exitcode, een signaal of
       een fout is er elk een, ook naast een hele samenvatting. */
    for (const [naam, einde] of [['exitcode 1', { status: 1 }], ['een signaal', { status: 0, signal: 'SIGTERM' }], ['een fout', { status: 0, error: new Error('x') }]])
      assert.equal(poort.volledig(Object.assign({ stdout: heel.stdout }, einde)), false, naam);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('het script weigert bij een te dunne afleiding in plaats van groen te melden', () => {
  const bron = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'registerklopt.js'), 'utf8');
  assert.match(bron, /namen\.length < \d+/,
    'er staat geen ondergrens in het script; zonder die grendel meldt een lege afleiding succes');
  assert.match(bron, /process\.exit\(2\)/,
    'een te dunne afleiding hoort een EIGEN exitcode te geven, niet dezelfde als een echt achterlopend register -- ' +
    'anders is een kapotte poort niet van een echte bevinding te onderscheiden');
});

test('de poort staat in package.json en is dus lokaal te draaien', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.ok(pkg.scripts && pkg.scripts.registerklopt,
    'zonder npm-script is de poort er wel maar draait niemand hem -- en dat was precies het probleem');
});
