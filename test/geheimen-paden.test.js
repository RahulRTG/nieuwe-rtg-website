'use strict';
// Alleen synthetische patronen in wegwerprepositories; geen echte geheimen.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process');
const { gevolgdePaden } = require('../scripts/lib/basis');
const sleutel = 'AK' + 'IA' + 'A'.repeat(16);
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-geheimen-paden-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'scripts/lib'), { recursive: true });
  for (const p of ['scripts/geheimen.js', 'scripts/lib/basis.js']) fs.copyFileSync(path.join(__dirname, '..', p), path.join(root, p));
  const git = (...args) => cp.execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  git('init', '--quiet');
  const schrijf = (p, inhoud) => { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), inhoud); };
  const scan = (...args) => cp.spawnSync(process.execPath, ['scripts/geheimen.js', ...args], { cwd: root, encoding: 'utf8' });
  return { root, git, schrijf, scan };
}
const namen = ['regel\nbreuk.txt', 'tab\tnaam.txt', 'quote"naam.txt', '漢字.txt', ' voor.txt', 'na.txt ', '[pad]*.txt', 'gewoon.txt'];
for (const quotePath of ['true', 'false']) for (const naam of namen) test(`secret-scan leest letterlijk ${JSON.stringify(naam)}, quotePath=${quotePath}`, t => {
  const f = fixture(t); f.git('config', 'core.quotePath', quotePath);
  f.schrijf(naam, sleutel); f.git('add', '--all');
  const r = f.scan();
  assert.equal(r.status, 1, 'Gevolgd synthetisch geheim mag geen schone scan geven');
  assert.ok(r.stderr.includes(naam)); assert.ok(!r.stderr.includes(sleutel), 'Geheimwaarde hoort niet in uitvoer');
  f.schrijf(naam, 'gewone tekst zonder sleutel');
  assert.equal(f.scan().status, 0, 'Veilige inhoud blijft toegestaan');
});
test('indexselectie blijft gevolgd; expliciete CLI-bestanden blijven mogelijk', t => {
  const f = fixture(t); f.git('add', '--all'); f.schrijf('los\n.txt', sleutel);
  assert.equal(f.scan().status, 0);
  assert.equal(f.scan('los\n.txt').status, 1);
  f.git('add', '--all'); assert.equal(f.scan().status, 1);
});
test('bestaande lockfile- en binaire uitsluitingen blijven dezelfde', t => {
  const f = fixture(t); f.schrijf('package-lock.json', sleutel); f.schrijf('beeld.png', sleutel); f.git('add', '--all');
  assert.equal(f.scan().status, 0);
});
test('gevolgde padselectie gebruikt letterlijke mappen en behoudt UTF-8 en randspaties', t => {
  const f = fixture(t); f.schrijf('[set]/ a\n.txt ', 'een'); f.schrijf('s/ander.txt', 'twee'); f.git('add', '--all');
  assert.deepEqual(gevolgdePaden(f.root, ['[set]']), ['[set]/ a\n.txt ']);
  assert.deepEqual(gevolgdePaden(f.root, ['s']), ['s/ander.txt']);
  assert.deepEqual(gevolgdePaden(f.root, ['ontbreekt']), []);
  assert.throws(() => gevolgdePaden(f.root, [null]), /scope/);
});
test('gevolgde padselectie weigert onvolledige records en onleesbare UTF-8', () => {
  const nativeExec = cp.execFileSync;
  try {
    for (const bytes of [Buffer.from('naam'), Buffer.from('\0'), Buffer.from([255, 0])]) {
      cp.execFileSync = () => bytes;
      assert.throws(() => gevolgdePaden('.', []), /Git-pad|encoded data|UTF-8/i);
    }
  } finally { cp.execFileSync = nativeExec; }
});

function onvolledig(r) {
  assert.equal(r.status, 2, 'Ongelezen geselecteerde bron mag geen schone scan geven');
  assert.match(r.stderr, /ONVOLLEDIG/);
  assert.doesNotMatch(r.stdout, /schoon/);
  assert.ok(!r.stderr.includes(sleutel), 'Ook leesfouten mogen geen geheimwaarde tonen');
}
test('ontbrekende expliciete invoer wordt zichtbaar geweigerd', t => {
  const f = fixture(t); onvolledig(f.scan('mist.txt'));
});
test('werkboomverwijdering blijft ongelezen tot de index de verwijdering bevat', t => {
  const f = fixture(t); f.schrijf('weg.txt', 'veilig'); f.git('add', '--all');
  fs.unlinkSync(path.join(f.root, 'weg.txt')); onvolledig(f.scan());
  f.git('add', '--all'); assert.equal(f.scan().status, 0);
});
for (const doel of ['veilig.txt', 'ontbreekt.txt']) test(`symlink ${doel} wordt niet als gelezen bron aanvaard`, t => {
  const f = fixture(t); f.schrijf('veilig.txt', 'veilig');
  fs.symlinkSync(doel, path.join(f.root, 'link.txt')); f.git('add', '--all');
  onvolledig(f.scan());
});
test('een directory in plaats van de geselecteerde bron wordt geweigerd', t => {
  const f = fixture(t); fs.mkdirSync(path.join(f.root, 'map.txt')); onvolledig(f.scan('map.txt'));
});
test('een FIFO wordt zonder blokkeren als onleesbare bron geweigerd', t => {
  const f = fixture(t); cp.execFileSync('mkfifo', [path.join(f.root, 'pijp.txt')]);
  const r = cp.spawnSync(process.execPath, ['scripts/geheimen.js', 'pijp.txt'], { cwd: f.root, encoding: 'utf8', timeout: 5000 });
  assert.equal(r.error, undefined, 'Scanner mag niet op een niet-reguliere bron blijven wachten');
  onvolledig(r);
});
test('gedeeltelijke scan meldt zowel gevonden patroon als ontbrekende bron', t => {
  const f = fixture(t); f.schrijf('bron.txt', sleutel);
  const r = f.scan('bron.txt', 'mist.txt'); onvolledig(r); assert.match(r.stderr, /LEK/);
});
test('leesfout na openen geeft geen succes en lekt geen foutberichtinhoud', t => {
  const f = fixture(t); f.schrijf('bron.txt', 'veilig');
  f.schrijf('leesfout.cjs', `const fs=require('node:fs');const read=fs.readFileSync;fs.readFileSync=function(p,...args){if(typeof p==='number'||String(p).endsWith('bron.txt')){const e=new Error(${JSON.stringify(sleutel)});e.code='EIO';throw e;}return read.call(this,p,...args);};`);
  const r = cp.spawnSync(process.execPath, ['--require', './leesfout.cjs', 'scripts/geheimen.js', 'bron.txt'], { cwd: f.root, encoding: 'utf8' });
  onvolledig(r);
});
