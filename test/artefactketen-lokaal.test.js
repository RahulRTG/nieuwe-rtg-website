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

/* ==========================================================================
   DE DEKKINGSVLOER IN DE SLOTSUITE (stap 15). De testlaag draait elk been van
   de scherven en de ijkingen in de vorm van ci.yml; daarna hernoemt zij hun
   lcov zoals het run-blok in de keten, haalt ze op zoals de download van
   test-volledig (dekking-*, merge-multiple) en draait de vloer met de
   argumenten van ci.yml (--scherven 4), op de map van die download.

   K2  de vloer krijgt precies de benen die de keten ophaalt: per job het
       aantal benen van zijn matrix, en ontbreekt er een, dan weigert de
       afleiding (en laadt de Slotsuite niet);
   K6  een maker is een been, nooit een volle ronde: een samengevoegde
       ronde of een been met een andere opdracht dan in ci.yml weigert.
   ========================================================================== */
const CI = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'ci.yml'), 'utf8');
const slot = () => require('../scripts/slotsuite');
const RONDE = path.join(os.tmpdir(), 'rtg-vloer-proef');
function vervang(van, naar, tekst) {
  const t = tekst || CI;
  assert.equal(t.split(van).length, 2, 'precies een keer in ci.yml: ' + van);
  return t.replace(van, () => naar);
}
function vloer(tekst, toetsen) {
  const s = slot();
  return s.vloerVanKeten(tekst || CI, RONDE, toetsen || s.toetsenVanKeten(tekst || CI, RONDE));
}

test('K2: de vloer van de Slotsuite haalt precies de benen op die ci.yml ophaalt, en draait de stap van ci.yml', () => {
  assert.equal(typeof slot().vloerVanKeten, 'function', 'de Slotsuite leidt de dekkingsvloer niet af uit ci.yml');
  const v = vloer();
  const doel = path.join(RONDE, 'dekking-scherven');
  assert.deepEqual(v.vers, [doel]);
  const namen = v.stappen.map(s => s[0]);
  const benen = ['toetsscherf-1', 'toetsscherf-2', 'toetsscherf-3', 'toetsscherf-4',
    'ijkingen-boot-smoke', 'ijkingen-grens-sweep', 'ijkingen-keuring', 'ijkingen-klok', 'ijkingen-meterijk', 'ijkingen-zaakdoos'];
  assert.deepEqual(namen, [...benen.map(b => 'dekking hernoemen ' + b), 'dekking ophalen', 'dekkingsvloer']);

  /* Het hernoemen: letterlijk de lussen uit het run-blok, met het been ingevuld,
     in de werkruimte van dat been. */
  for (const [i, b] of benen.entries()) {
    const [, [cmd, args, env, werkmap]] = v.stappen[i];
    const [soort, waarde] = b.startsWith('toetsscherf-') ? ['scherf', b.slice(12)] : ['ijking', b.slice(9)];
    assert.deepEqual([cmd, args.slice(0, 2), env, werkmap], ['bash', ['-e', '-c'], {}, path.join(RONDE, 'werkruimte', b)]);
    assert.equal(args[2], ['for bestand in dekking/*.info; do', 'mv "$bestand" "${bestand%.info}-' + soort + '-' + waarde + '.info"', 'done',
      'for bestand in dekking/*.takken.json; do', 'mv "$bestand" "${bestand%.takken.json}-' + soort + '-' + waarde + '.takken.json"', 'done'].join('\n'));
  }

  /* Ophalen: de tien artefacten van de keten, elk uit de werkruimte van zijn been. */
  const [, [cmd, args, env]] = v.stappen[benen.length];
  assert.equal(cmd, process.execPath);
  assert.equal(args[0], '-e');
  assert.ok(!args.some(a => a.endsWith('.js')), 'ophalen is geen mechanisme van de keten, en telt in de ladder ook niet zo');
  assert.deepEqual(env, {});
  const spec = JSON.parse(args[2]);
  assert.deepEqual([spec.ronde, spec.doel, spec.samen], [RONDE, doel, true], 'merge-multiple, naar de map van de download in deze ronde');
  assert.deepEqual(spec.artefacten.map(a => [a.naam, a.wortel]), benen.map(b => [
    'dekking-' + (b.startsWith('toetsscherf-') ? 'scherf-' + b.slice(12) : 'ijking-' + b.slice(9)), path.join(RONDE, 'werkruimte', b)]));
  for (const a of spec.artefacten) assert.deepEqual([a.paden, a.verborgen, a.geenBestanden], [['dekking/*.info', 'dekking/*.takken.json'], false, 'error']);

  /* De vloer: de argumenten van ci.yml, en alleen de map erbij. */
  const [naam, [vcmd, vargs, venv], merk] = v.stappen[v.stappen.length - 1];
  assert.equal(naam, 'dekkingsvloer');
  assert.deepEqual([vcmd, vargs, venv], [process.execPath, ['scripts/dekkingsvloer.js', '--scherven', '4', '--map', doel], {}]);
  assert.ok(CI.includes('\n        run: node scripts/dekkingsvloer.js --scherven 4\n'), 'ci.yml draait de vloer met --scherven 4 en zonder map');
  assert.equal(require('../scripts/dekkingsvloer').STANDAARDMAP, 'dekking-scherven', 'zonder map leest de vloer dekking-scherven');
  assert.ok(CI.includes('          pattern: dekking-*\n          path: dekking-scherven\n          merge-multiple: true\n      - name: De dekkingsvloer'),
    'en daar legt de download van test-volledig de lcov neer, vlak voor de vloer');
  assert.deepEqual(merk, { keten: { werkstroom: 'ci.yml', regel: CI.split('\n').indexOf('      - name: De dekkingsvloer, over alle scherven opgeteld') + 1,
    doel: 'scripts/dekkingsvloer.js' } });

  /* In de Slotsuite zelf: in de testlaag, na alle benen en voor het samenvoegen van de journalen, zoals in test-volledig. */
  const laag = slot().LAGEN.find(l => l.id === 'tests');
  const plek = n => laag.stappen.findIndex(s => s[0] === n);
  const laatsteBeen = laag.stappen.reduce((m, s, i) => s[1][1][0] === 'scripts/test-runner.js' ? i : m, -1);
  assert.ok(laatsteBeen < plek('dekking hernoemen toetsscherf-1') && plek('dekkingsvloer') < plek('routejournaal samenvoegen'));
  assert.ok(laag.vers.some(p => /dekking-scherven$/.test(p)), 'de map van de download is vers');
});

test('K2 en K5: de ronde zelf, met nagemaakte lcov; een been zonder lcov laat ophalen zakken en de vloer meet niets', async () => {
  const s = slot();
  const ronde = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vloerronde-'));
  try { await require('../scripts/lib/voorbereidingsslot').metHost(ronde, async () => {
    const toetsen = s.toetsenVanKeten(CI, ronde);
    const v = s.vloerVanKeten(CI, ronde, toetsen);
    const DEKKING = ['TN:', 'SF:/rtg/server/z.js', 'DA:1,1', 'LF:1', 'LH:1', 'FN:1,module', 'FNDA:1,module', 'FNF:1', 'FNH:1', 'end_of_record'].join('\n') + '\n';
    const TAKKEN = JSON.stringify({ versie: 2, bestanden: { 'server/z.js': { functies: ['0-10'], gedekteFuncties: ['0-10'], blokken: [], uitgevoerd: [[0, 10]] } }, onleesbaar: 0 });
    /* Wat een been met --deel=k/4 of --bestanden=x.test.js schrijft (scripts/test-runner.js: <merk>-<batch>.info). */
    for (const b of toetsen.benen.filter(x => x.dekking)) {
      const map = path.join(b.werkruimte, b.dekking);
      fs.mkdirSync(map, { recursive: true });
      const merk = b.been.scherf ? 'deel-' + b.been.scherf : b.been.ijking;
      fs.writeFileSync(path.join(map, merk + '-1.info'), DEKKING);
      fs.writeFileSync(path.join(map, merk + '-1.takken.json'), TAKKEN);
    }
    const stap = n => v.stappen.find(x => x[0] === n)[1];
    for (const [n, [cmd, args, env, werkmap]] of v.stappen.filter(x => x[0].startsWith('dekking hernoemen '))) {
      const r = await s.draai(cmd, args, env, werkmap);
      assert.equal(r.ok, true, n + ': ' + r.uit);
    }
    assert.ok(fs.existsSync(path.join(ronde, 'werkruimte', 'toetsscherf-3', 'dekking', 'deel-3-1-scherf-3.info')), 'hernoemd zoals in de keten');
    let r = await s.draai(...stap('dekking ophalen'));
    assert.equal(r.ok, true, r.uit);
    assert.match(r.uit, /10 artefact\(en\), 20 bestand\(en\) opgehaald/);
    r = await s.draai(...stap('dekkingsvloer'));
    assert.equal(r.ok, true, r.uit);
    /* De vloer telt de lcov (een per been) en leest het takkenbestand ernaast. */
    assert.match(r.uit, /10 dekkingsbestand\(en\) gevonden/);
    assert.match(r.uit, /scherven met dekking: 1, 2, 3, 4/);
    assert.match(r.uit, /De vloer is gehaald/);

    /* Een tweede ophaalbeurt in dezelfde ronde: de map is er al. */
    r = await s.draai(...stap('dekking ophalen'));
    assert.equal(r.ok, false);
    assert.match(r.uit, /bestaat al/);

    /* Een ijking zonder lcov: in de keten zakt haar upload (if-no-files-found:
       error), en test-volledig draait niet. Hier haalt ophalen niets op, en
       de vloer heeft dan niets om te meten. */
    fs.rmSync(path.join(ronde, 'dekking-scherven'), { recursive: true });
    fs.rmSync(path.join(ronde, 'werkruimte', 'ijkingen-klok', 'dekking'), { recursive: true });
    r = await s.draai(...stap('dekking ophalen'));
    assert.equal(r.ok, false);
    assert.match(r.uit, /dekking-ijking-klok: geen bestand/);
    assert.equal(fs.existsSync(path.join(ronde, 'dekking-scherven')), false, 'alles of niets');
    r = await s.draai(...stap('dekkingsvloer'));
    assert.equal(r.code, 2, 'de vloer leest geen map: ' + r.uit);
  }, { hostslot: path.join(ronde, 'fixture-host.lock') });
  } finally { fs.rmSync(ronde, { recursive: true, force: true }); }
});

test('K6 en de vorm: wat de vloer niet als de keten kan draaien, weigert', () => {
  const s = slot();
  const ronde = RONDE;
  const echt = s.toetsenVanKeten(CI, ronde);
  /* K6: een volle ronde als maker in plaats van de benen. */
  const vol = Object.assign({}, echt, { benen: echt.benen.filter(b => b.job !== 'toetsscherf').concat([Object.assign({}, echt.benen[0],
    { been: null, id: 'toetsscherf', opdracht: 'npm run test:deel -- --zonder-ijkingen --zonder-zware --dekking=dekking 2>&1' })]) });
  assert.throws(() => s.vloerVanKeten(CI, ronde, vol), /toetsscherf/, 'een volle ronde in plaats van vier benen');
  const samen = Object.assign({}, echt, { benen: echt.benen.map(b => b.job === 'toetsscherf'
    ? Object.assign({}, b, { opdracht: b.opdracht.replace(/--deel=\d\/4/, '--deel=1/1') }) : b) });
  assert.throws(() => s.vloerVanKeten(CI, ronde, samen), /andere opdracht dan in ci\.yml/, 'vier keer de samengevoegde ronde');
  /* K2: een been te weinig. */
  const mist = Object.assign({}, echt, { benen: echt.benen.filter(b => b.id !== 'ijkingen-klok') });
  assert.throws(() => s.vloerVanKeten(CI, ronde, mist), /ijkingen/, 'een ijking te weinig');
  const extra = Object.assign({}, echt, { benen: echt.benen.concat([Object.assign({}, echt.benen.find(b => b.id === 'ijkingen-klok'),
    { been: { ijking: 'nog-een' }, id: 'ijkingen-nog-een' })]) });
  assert.throws(() => s.vloerVanKeten(CI, ronde, extra), /de testlaag heeft daar .*ijkingen-nog-een/, 'een been dat de keten niet ophaalt');
  const geenDekking = Object.assign({}, echt, { benen: echt.benen.map(b => b.id === 'toetsscherf-2' ? Object.assign({}, b, { dekking: null }) : b) });
  assert.throws(() => s.vloerVanKeten(CI, ronde, geenDekking), /dekking/, 'een been zonder eigen dekking');

  const lus = '          for bestand in dekking/*.info; do\n            mv "$bestand" "${bestand%.info}-scherf-${{ matrix.scherf }}.info"\n          done\n';
  for (const [naam, tekst, fout] of [
    ['twee vloeren', vervang('      - name: Het dekkingsgat naast de vloer (rapport, geen poort)\n',
      '      - run: node scripts/dekkingsvloer.js --scherven 4\n      - name: Het dekkingsgat naast de vloer (rapport, geen poort)\n'), /2 stappen scripts\/dekkingsvloer\.js/],
    ['een eigen map', vervang('run: node scripts/dekkingsvloer.js --scherven 4', 'run: node scripts/dekkingsvloer.js dekking-scherven --scherven 4'), /alleen --scherven/],
    ['een inventaris in de werkboom', vervang('run: node scripts/dekkingsvloer.js --scherven 4', 'run: node scripts/dekkingsvloer.js --scherven 4 --per-bestand x.json'), /alleen --scherven/],
    ['een vloer onder een voorwaarde', vervang('        run: node scripts/dekkingsvloer.js --scherven 4\n', '        if: always()\n        run: node scripts/dekkingsvloer.js --scherven 4\n'), /zonder voorwaarde/],
    ['een vloer zonder download', vervang('      - name: De dekking van alle vier de scherven ophalen\n        uses: actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333 # v8.0.2\n        with:\n          pattern: dekking-*\n          path: dekking-scherven\n          merge-multiple: true\n', ''), /artefact/],
    ['een stap tussen download en vloer', vervang('      - name: De dekkingsvloer, over alle scherven opgeteld\n', '      - run: echo tussendoor\n      - name: De dekkingsvloer, over alle scherven opgeteld\n'), /vlak voor de vloer/],
    ['een download naar een andere map', vervang('          path: dekking-scherven\n', '          path: elders\n'), /dekking-scherven/],
    ['een upload buiten de dekking van het been', vervang('          name: dekking-scherf-${{ matrix.scherf }}\n          path: |\n            dekking/*.info\n',
      '          name: dekking-scherf-${{ matrix.scherf }}\n          path: |\n            routejournaal.log\n            dekking/*.info\n'), /buiten de dekking/],
    ['een stap tussen de toetsen en de upload', vervang('      - name: De dekking van deze scherf bewaren\n', '      - run: rm -rf dekking\n      - name: De dekking van deze scherf bewaren\n'), /alleen andere uploads/],
    ['de dekking aanraken voor de toetsen', vervang('          uitslag=0\n          npm run test:deel -- --deel=', '          uitslag=0\n          rm -rf dekking\n          npm run test:deel -- --deel='), /iets anders dan/],
    ['de dekking anders aanraken na de toetsen', vervang(lus, lus + '          rm -f dekking/oud.info\n'), /iets anders dan/],
    ['een lus die buiten de map hernoemt', vervang(lus, lus.replace('"${bestand%.info}-scherf-', '"elders/${bestand%.info}-scherf-')), /iets anders dan/],
    ['een lus voor de toetsen', vervang('          uitslag=0\n          npm run test:deel -- --deel=', '          uitslag=0\n' + lus + '          npm run test:deel -- --deel='), /na de toetsen/],
    ['een lus met een matrixwaarde die het been niet heeft', vervang(lus, lus.replace('${{ matrix.scherf }}.info"', '${{ matrix.os }}.info"')), /niet uit te rekenen/],
    ['een lus met een andere ketenwaarde', vervang(lus, lus.replace('${{ matrix.scherf }}.info"', '${{ github.sha }}.info"')), /iets anders dan|niet uit te rekenen/]
  ]) assert.throws(() => vloer(tekst), e => /^de dekkingsvloer van de Slotsuite volgt niet uit ci\.yml: /.test(e.message) && fout.test(e.message), naam);

  /* K1: een maker waar test-volledig niet op wacht. Dan weigert de testlaag
     al (de journalen); hier met de benen van de echte ci.yml, zodat de
     weigering van de vloer zelf te zien is. */
  const wachtNiet = vervang('    needs: [preflight, toetsscherf, ijkingen, keuringen, zware]\n    if: needs.preflight.outputs.mode == \'full\'\n',
    '    needs: [preflight, toetsscherf, keuringen, zware]\n    if: needs.preflight.outputs.mode == \'full\'\n');
  assert.throws(() => s.vloerVanKeten(wachtNiet, ronde, echt), /^Error: de dekkingsvloer van de Slotsuite volgt niet uit ci\.yml: .*wacht niet op ijkingen/,
    'K1: een maker waar test-volledig niet op wacht');
  /* Het journaalpad van de scherven in een andere vorm dan de werkmap van de
     runner: dan splitst ci.yml de benen niet meer, en weigert de vergelijking. */
  const anderJournaal = CI.split('          RTG_ROUTELOG: ${{ github.workspace }}/routejournaal.log\n').length === 3 &&
    CI.replace('          RTG_ROUTELOG: ${{ github.workspace }}/routejournaal.log\n', () => '          RTG_ROUTELOG: ${{ runner.temp }}/routejournaal.log\n');
  assert.ok(anderJournaal, 'twee stappen met dit journaalpad in ci.yml, de eerste is die van de scherven');
  assert.throws(() => s.vloerVanKeten(anderJournaal, ronde, echt), /toetsscherf-1 draait een andere opdracht/, 'een journaalpad met een andere ketenwaarde');
});

test('de ladder: de dekkingsvloer telt als lokaal, zonder iets van de keten te missen, en de lokale keten draait hem nog steeds niet zelf', () => {
  const ci = require('../scripts/ci-lokaal');
  const ladder = require('../scripts/bewijsladder');
  const LAGEN = slot().LAGEN;
  const rijen = ci.plan({ alle: true, register: false, voorziening: () => ({ er: true }) });
  assert.deepEqual(rijen.filter(r => r.doel === 'scripts/dekkingsvloer.js').map(r => [r.gat.werkstroom, r.stand, r.oordeel.soortReden]),
    [['ci.yml', 'niet-lokaal', 'artefact']], 'de lokale keten haalt geen artefact op; de vloer draait in de Slotsuite');
  const uit = ladder.meet();
  const m = uit.sporten.flatMap(x => x.mechanismen).find(x => x.doel === 'scripts/dekkingsvloer.js');
  assert.equal(m.lokaal, true, 'de vloer draait in de Slotsuite');
  assert.deepEqual((m.lokaalNiet || []).map(x => [x.rij.split(':')[0], x.soortReden]), [['ci.yml', 'checkout']],
    'en mist daar niets van de keten, behalve dat test-volledig ondiep uitcheckt (herstelronde 4)');
  const zonder = ladder.meet({ lagen: LAGEN.map(l => l.id !== 'tests' ? l : Object.assign({}, l, { stappen: l.stappen.filter(x => x[0] !== 'dekkingsvloer') })) });
  assert.equal(zonder.telling.alleenKeten, uit.telling.alleenKeten + 1, 'zonder de stap is de vloer weer van de keten, en alleen hij');
  assert.equal(zonder.telling.deelsLokaalRijen, uit.telling.deelsLokaalRijen - 1, 'zonder de stap ook geen rij met een ondiepe checkout');
  assert.equal(uit.telling.zonderTrede, zonder.telling.zonderTrede, 'ophalen en hernoemen zijn geen mechanisme');
  const merkloos = ladder.meet({ lagen: LAGEN.map(l => l.id !== 'tests' ? l : Object.assign({}, l, { stappen: l.stappen.map(x => x[0] === 'dekkingsvloer' ? x.slice(0, 2) : x) })) });
  const mm = merkloos.sporten.flatMap(x => x.mechanismen).find(x => x.doel === 'scripts/dekkingsvloer.js');
  /* Zonder het merk van ci.yml is de stap er een met de hand, en draait er
     hier geen rij van de keten: de vloer is dan van de keten, met die rij in
     `andereVorm` (herstelronde 5; eerst telde hij lokaal met de rij in
     lokaalNiet). */
  assert.equal(mm.lokaal, false, 'zonder het merk draait hier geen rij van de keten');
  assert.equal(mm.lokaalNiet, undefined);
  assert.deepEqual((mm.andereVorm || []).map(x => [x.rij.split(':')[0], x.soortReden]), [['ci.yml', 'artefact']],
    'zonder het merk van ci.yml telt de stap als een met de hand, en de rij van de keten staat erbij');
  assert.equal(merkloos.telling.alleenKeten, uit.telling.alleenKeten + 1, 'en alleen de vloer verandert');
});
