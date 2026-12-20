/* DE MINIMALE ARTEFACTKETEN (stap 15): de weg van de werkruimte van een been
   naar de map van een download, zoals upload-artifact en download-artifact
   hem in de keten afleggen, en wat er niet mag.

   K1  elke upload die een download kan ophalen, komt van een job waar de
       downloadende job op wacht, en gebeurt altijd als die job slaagt;
   K3  wat een upload en een download doen, staat in een tabel, en een sleutel
       of waarde die er niet in staat, weigert;
   K5  ophalen leest alleen uit de ronde die het meekrijgt, schrijft alleen in
       een nieuwe map daarbinnen, en schrijft niets als er iets niet klopt.
   (K2 en K6, de benen van de Slotsuite als makers, staan in
   test/ketenlokaal.test.js, bij de testlaag.)

   Alles op nagemaakte werkstromen en mappen; er draait geen toets.
   Draai los: node --test test/artefactketen-lokaal.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const W = require('../scripts/lib/werkstroom');
const G = require('../scripts/lib/jobgraaf');

const PIN = 'a'.repeat(40);
const OP = '      - uses: actions/upload-artifact@' + PIN + '\n';
const AF = '      - uses: actions/download-artifact@' + PIN + '\n';
function werkstroom(o) {
  const x = Object.assign({ leesNeeds: '[maak]', leesIf: '', uploadIf: '        if: always()\n', maakExtra: '', matrix: '        deel: [1, 2]',
    losUpload: '', downloadMet: '' }, o);
  return ['name: proef', 'on:', '  push:', 'jobs:',
    '  maak:', '    runs-on: ubuntu-latest', x.maakExtra + '    strategy:', '      matrix:', x.matrix, '    steps:',
    OP + x.uploadIf + '        with:', '          name: dekking-deel-${{ matrix.deel }}', '          path: |', '            dekking/*.info',
    '            dekking/*.takken.json', '          if-no-files-found: error',
    '  tussen:', '    runs-on: ubuntu-latest', '    needs: [maak]', '    steps:', '      - run: echo tussen',
    '  los:', '    runs-on: ubuntu-latest', '    steps:', '      - run: echo los' + x.losUpload,
    '  lees:', '    runs-on: ubuntu-latest', '    needs: ' + x.leesNeeds + x.leesIf, '    steps:',
    AF + '        with:', '          pattern: dekking-*', '          path: scherven', '          merge-multiple: true' + x.downloadMet, ''].join('\n');
}
const makers = tekst => {
  const doc = W.ontleed(tekst);
  return G.makersVan(doc, 'lees', doc.jobs.lees.steps[0]);
};

test('K1: een download haalt de benen op van de job waar hij op wacht, met de naam van elk been', () => {
  const r = makers(werkstroom());
  assert.deepEqual([r.download.pattern, r.download.pad, r.download.samen], ['dekking-*', 'scherven', true]);
  assert.deepEqual(r.makers.map(m => [m.job, m.benen.map(b => b.naam)]), [['maak', ['dekking-deel-1', 'dekking-deel-2']]]);
  assert.deepEqual(r.makers[0].benen.map(b => b.been), [{ deel: '1' }, { deel: '2' }]);
  assert.deepEqual(r.makers[0].upload, { naam: 'dekking-deel-${{ matrix.deel }}', paden: ['dekking/*.info', 'dekking/*.takken.json'],
    geenBestanden: 'error', verborgen: false });
  // Ook verder terug in needs: wie op `tussen` wacht, wacht op `maak`.
  assert.equal(makers(werkstroom({ leesNeeds: '[tussen]' })).makers[0].job, 'maak');
  assert.deepEqual([...G.voorgangers(W.ontleed(werkstroom({ leesNeeds: '[tussen]' })).jobs, 'lees')].sort(), ['maak', 'tussen']);
});

test('K1: wat de download anders kan ophalen dan in elke run hetzelfde, weigert', () => {
  const losUpload = '\n' + OP + '        with:\n          name: dekking-los\n          path: x.info';
  for (const [naam, o, fout] of [
    ['een upload onder het patroon van een job waar hij niet op wacht', { losUpload }, /wacht niet op los/],
    ['een naam die hier niet uit te rekenen is', { losUpload: '\n' + OP + '        with:\n          name: dekking-${{ github.job }}\n          path: x.info' }, /wacht niet op los/],
    ['een downloadende job die ook na een zakker draait', { leesIf: '\n    if: always()' }, /ook als een job waar hij op wacht zakte/],
    ['idem met !cancelled()', { leesIf: '\n    if: ${{ !cancelled() }}' }, /ook als een job waar hij op wacht zakte/],
    ['een upload alleen na een fout', { uploadIf: '        if: failure()\n' }, /niet altijd/],
    ['een maker die mag zakken', { maakExtra: '    continue-on-error: true\n' }, /mag zakken/],
    ['een tweede matrixsleutel die de naam niet noemt', { matrix: '        os: [a, b]\n        deel: [1, 2]' }, /twee benen uploaden dekking-deel-1/],
    ['een matrix met include', { matrix: '        deel: [1, 2]\n        include:\n          - deel: 3' }, /include of exclude/],
    ['een download met een sleutel buiten de tabel', { downloadMet: '\n          run-id: 12' }, /run-id, en die sleutel staat niet in de tabel/],
    ['een download met een waarde buiten de tabel', { downloadMet: '\n          merge-multiple: misschien' }, /geen true of false/]
  ]) assert.throws(() => makers(werkstroom(o)), fout, naam);
  // Een naam met een expressie die WEL bij de downloadende job hoort, maar niet uit te rekenen is.
  const t = werkstroom().replace('name: dekking-deel-${{ matrix.deel }}', 'name: dekking-deel-${{ github.run_id }}');
  assert.throws(() => makers(t), /niet uit te rekenen/);
  // Niets onder het patroon: dan is er niets om af te leiden.
  assert.throws(() => makers(werkstroom().replace('pattern: dekking-*', 'pattern: anders-*')), /niets in deze werkstroom uploadt/);
});

test('K3: upload en download lezen hun with uit een tabel, en weigeren wat er niet in staat', () => {
  for (const [k, r] of [...Object.entries(G.UPLOAD), ...Object.entries(G.DOWNLOAD)])
    assert.ok(['naam', 'paden', 'keuze', 'vlag', 'geen invloed', 'patroon', 'map'].includes(r.soort), k + ' heeft een soort');
  assert.deepEqual(Object.keys(G.UPLOAD['if-no-files-found'].waarden).sort(), ['error', 'ignore', 'warn']);
  assert.equal(G.UPLOAD['if-no-files-found'].standaard, 'warn', 'zonder if-no-files-found waarschuwt de action alleen');
  assert.equal(G.UPLOAD['include-hidden-files'].standaard, false);
  assert.equal(G.DOWNLOAD['merge-multiple'].standaard, false);
  const op = met => ({ uses: 'actions/upload-artifact@' + PIN, with: met });
  assert.deepEqual(G.uploadVan(op({ name: 'x', path: 'a.info', 'retention-days': '3' }), 'u'),
    { naam: 'x', paden: ['a.info'], geenBestanden: 'warn', verborgen: false });
  for (const [met, fout] of [
    [{ name: 'x', path: 'a', overwrite: 'true' }, /overwrite, en die sleutel staat niet in de tabel/],
    [{ name: 'x', path: 'a', 'if-no-files-found': 'soms' }, /niet in de tabel staat/],
    [{ name: 'x', path: 'a', 'include-hidden-files': 'ja' }, /geen true of false/],
    [{ name: 'x', path: '!a' }, /zonder raden/],
    [{ name: 'x', path: 'a/**/b' }, /zonder raden/],
    [{ name: 'x', path: '../a' }, /buiten de werkruimte/],
    [{ name: 'x', path: '/tmp/a' }, /zonder raden/],
    [{ name: 'x' }, /geen pad/]
  ]) assert.throws(() => G.uploadVan(op(met), 'u'), fout, JSON.stringify(met));
  assert.throws(() => G.uploadVan({ uses: 'actions/upload-artifact@v4', with: { path: 'a' } }, 'u'), /vastgepinde/);
  const af = met => ({ uses: 'actions/download-artifact@' + PIN, with: met });
  for (const [met, fout] of [
    [{ name: 'x', path: 'a' }, /name, en die sleutel staat niet in de tabel/],
    [{ pattern: 'x-*', path: 'a', 'github-token': 't' }, /github-token/],
    [{ pattern: 'x-[ab]', path: 'a' }, /geen patroon/],
    [{ pattern: 'x-*' }, /niet waar het neerkomt/],
    [{ pattern: 'x-*', path: 'a/*' }, /doelmap met een patroon/]
  ]) assert.throws(() => G.downloadVan(af(met), 'd'), fout, JSON.stringify(met));
});

/* De bestanden en de wortel van een artefact, op een nagemaakte werkruimte. */
function werkruimte() {
  const w = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-artefactketen-'));
  for (const [p, t] of [['dekking/a.info', 'A'], ['dekking/a.takken.json', 'T'], ['dekking/.verborgen.info', 'V'],
    ['dekking/sub/b.info', 'B'], ['dekking/.weg/c.info', 'C'], ['x/y.txt', 'Y'], ['.toetsduur', 'D'], ['andere.txt', 'O']]) {
    fs.mkdirSync(path.dirname(path.join(w, p)), { recursive: true });
    fs.writeFileSync(path.join(w, p), t);
  }
  return w;
}

test('K3: de bestanden van een upload en de wortel van zijn artefact, zoals upload-artifact ze leest', () => {
  const w = werkruimte();
  try {
    const van = (paden, verborgen) => {
      const r = G.bestandenVan(w, paden, verborgen);
      return [path.relative(w, r.wortel) || '.', r.bestanden.map(b => b.pad)];
    };
    assert.deepEqual(van(['dekking/*.info', 'dekking/*.takken.json']), ['dekking', ['a.info', 'a.takken.json']],
      'een zoekpad: dat is de wortel, en een * neemt geen map en geen verborgen bestand mee');
    assert.deepEqual(van(['dekking/*.info'], true), ['dekking', ['.verborgen.info', 'a.info']], 'met include-hidden-files wel het verborgen bestand');
    assert.deepEqual(van(['dekking']), ['dekking', ['a.info', 'a.takken.json', 'sub/b.info']], 'een map: alles erin, zonder wat verborgen is');
    assert.deepEqual(van(['dekking'], true), ['dekking', ['.verborgen.info', '.weg/c.info', 'a.info', 'a.takken.json', 'sub/b.info']]);
    assert.deepEqual(van(['andere.txt']), ['.', ['andere.txt']], 'een los bestand: zijn map is de wortel');
    assert.deepEqual(van(['dekking/*.info', 'x/y.txt']), ['.', ['dekking/a.info', 'x/y.txt']], 'twee zoekpaden: hun gemeenschappelijke voorouder');
    assert.deepEqual(van(['dekking', 'dekking/sub/*.info']), ['dekking', ['a.info', 'a.takken.json', 'sub/b.info']], 'een zoekpad onder een ander telt niet');
    assert.deepEqual(van(['.toetsduur']), ['.toetsduur', []], 'zonder include-hidden-files valt een verborgen zoekpad zelf weg (zonder bestanden is het zoekpad de wortel)');
    assert.deepEqual(van(['.toetsduur'], true), ['.', ['.toetsduur']]);
    assert.deepEqual(van(['bestaat/niet/*.info']), ['bestaat/niet', []]);
  } finally { fs.rmSync(w, { recursive: true, force: true }); }
});

test('K5: ophalen schrijft alleen in een nieuwe map van de ronde, uit de ronde, en alles of niets', () => {
  const ronde = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-artefactronde-'));
  try {
    const been = (id, bestanden) => {
      const w = path.join(ronde, 'werkruimte', id);
      for (const [p, t] of Object.entries(bestanden)) {
        fs.mkdirSync(path.dirname(path.join(w, p)), { recursive: true });
        fs.writeFileSync(path.join(w, p), t);
      }
      return w;
    };
    const a = been('a', { 'dekking/deel-1-1-scherf-1.info': '1', 'dekking/deel-1-1-scherf-1.takken.json': '{}' });
    const b = been('b', { 'dekking/deel-2-1-scherf-2.info': '2', 'dekking/deel-2-1-scherf-2.takken.json': '{}' });
    const leeg = been('leeg', { 'iets.txt': 'x' });
    const art = (naam, wortel, extra) => Object.assign({ naam, wortel, paden: ['dekking/*.info', 'dekking/*.takken.json'], verborgen: false, geenBestanden: 'error' }, extra);
    const doel = path.join(ronde, 'scherven');
    const spec = (artefacten, o) => Object.assign({ ronde, doel, samen: true, artefacten }, o);
    const leegNa = r => { assert.equal(r.ok, false); assert.equal(fs.existsSync(doel), false, 'en er staat niets: ' + r.fout); return r.fout; };

    assert.match(leegNa(G.ophalen(spec([art('a', a), art('leeg', leeg)]))), /leeg: geen bestand/, 'een been zonder bestanden laat het geheel zakken, ook wat al klaarstond');
    assert.match(leegNa(G.ophalen(spec([art('a', a), art('a2', a)]))), /komt uit a en uit a2/, 'een bestand uit twee artefacten');
    assert.match(leegNa(G.ophalen(spec([art('a', a), art('a', b)]))), /twee artefacten heten a/);
    const buiten = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-andere-ronde-'));
    try {
      fs.mkdirSync(path.join(buiten, 'dekking'));
      fs.writeFileSync(path.join(buiten, 'dekking', 'oud-scherf-3.info'), 'oud');
      assert.match(leegNa(G.ophalen(spec([art('a', a), art('oud', buiten)]))), /komt niet uit deze ronde/, 'geen artefact uit een andere ronde');
    } finally { fs.rmSync(buiten, { recursive: true, force: true }); }
    assert.match(leegNa(G.ophalen(spec([art('a', a)], { doel: path.join(os.tmpdir(), 'rtg-ergens') }))), /ligt niet in de ronde/);
    assert.match(leegNa(G.ophalen(spec([art('a', a)], { ronde: 'relatief' }))), /geen absoluut pad/);
    assert.match(leegNa(G.ophalen(spec([art('a', a, { geenBestanden: 'soms' })]))), /staat niet in de tabel/);

    // Met warn komt er zonder bestanden geen artefact, en de rest wel.
    let r = G.ophalen(spec([art('a', a), art('b', b), art('leeg', leeg, { geenBestanden: 'warn' })]));
    assert.deepEqual([r.ok, r.artefacten, r.bestanden], [true, 2, 4]);
    assert.deepEqual(fs.readdirSync(doel).sort(), ['deel-1-1-scherf-1.info', 'deel-1-1-scherf-1.takken.json', 'deel-2-1-scherf-2.info', 'deel-2-1-scherf-2.takken.json'],
      'merge-multiple: alles plat in een map, vanaf de wortel van elk artefact');
    r = G.ophalen(spec([art('a', a)]));
    assert.equal(r.ok, false, 'een tweede keer naar dezelfde map');
    assert.match(r.fout, /bestaat al/, 'wat er staat, kwam niet uit deze ophaalbeurt');
    // Zonder merge-multiple elk artefact in een eigen map met zijn naam.
    r = G.ophalen(spec([art('a', a), art('b', b)], { doel: path.join(ronde, 'per-artefact'), samen: false }));
    assert.equal(r.ok, true, r.fout);
    assert.deepEqual(['a', 'b'].map(n => fs.readdirSync(path.join(ronde, 'per-artefact', n)).sort()),
      [['deel-1-1-scherf-1.info', 'deel-1-1-scherf-1.takken.json'], ['deel-2-1-scherf-2.info', 'deel-2-1-scherf-2.takken.json']]);
  } finally { fs.rmSync(ronde, { recursive: true, force: true }); }
});
