/* ============================================================================
   HET INVOERSPOOR EN DE VERSHEID PER REGISTER (ARCHITECTOPDRACHT.md, fase 2)

   Elke regel van de versheid wordt hier beproefd met een kleine generator in
   een eigen, tijdelijke git-repository: hij leest a.txt, somt d/ op, vraagt of
   c.txt bestaat, en schrijft uit.json met de gemeten invoer in zijn stempel.
   De echte generators zijn te groot voor een toets; dit bewijst het mechanisme
   en de ijking op de echte generators staat in de PR.

   Toets 8 is de zelfijking: met een te smalle invoerlijst moet de versheid
   ten onrechte "actueel" zeggen -- anders hangt de uitslag niet aan de lijst
   en bewijst deze toets niets.
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { invoerVersheid } = require('../scripts/lib/invoerspoor');
const { gewijzigdePaden } = require('../scripts/lib/basis');

const PRELOAD = path.join(__dirname, '..', 'scripts', 'lib', 'invoerspoor-preload.js');

test('CURE één Git-lezer behoudt verschillende oordelen over hernoeming en verwijdering', () => {
  const r = repo();
  try {
    const oud = 'café\toud.txt', nieuw = 'regel\nnieuw.txt';
    r.schrijf(oud, 'unieke inhoud voor hernoeming'); r.commit('oude bron');
    const basis = r.git('rev-parse', 'HEAD');
    r.git('mv', '--', oud, nieuw);
    assert.deepStrictEqual(gewijzigdePaden(r.d, basis), [{ status: 'R', oudPad: oud, pad: nieuw }]);
    const gescheiden = gewijzigdePaden(r.d, basis, 'werkboom', { hernoemingen: false });
    assert.ok(gescheiden.some(x => x.status === 'D' && x.pad === oud));
    assert.ok(gescheiden.some(x => x.status === 'A' && x.pad === nieuw));
    r.commit('hernoemd');
    assert.deepStrictEqual(gewijzigdePaden(r.d, basis, 'HEAD'), [{ status: 'R', oudPad: oud, pad: nieuw }]);
    assert.throws(() => gewijzigdePaden(r.d, basis, 'HEAD', { ongevolgd: true }));
    assert.throws(() => gewijzigdePaden(r.d, '--output=onverwacht.txt'), /Ongeldige Git-referentie/);
    assert.ok(!fs.existsSync(path.join(r.d, 'onverwacht.txt')));
    assert.throws(() => gewijzigdePaden(r.d, 'geen-bestaande-commit'), /git|Command failed/);
    fs.unlinkSync(path.join(r.d, nieuw));
    assert.deepStrictEqual(gewijzigdePaden(r.d, 'HEAD'), [{ status: 'D', oudPad: nieuw, pad: nieuw }]);
  } finally { fs.rmSync(r.d, { recursive: true }); }
});

for (const naam of ['café.txt', 'tab\tnaam.txt', 'regel\nnaam.txt', 'quote"naam.txt', 'slotspatie ']) {
  test('CURE versheid ziet gewijzigde invoer ' + JSON.stringify(naam), () => {
    const r = repo();
    try {
      r.schrijf(naam, 'voor'); r.commit('invoer');
      const stempel = { commit: r.git('rev-parse', 'HEAD'), boomVuil: false,
        invoer: { meting: 'invoerspoor', boomVuil: false, ongecommitteInvoer: [],
          bestanden: [naam], bestaat: [], mappen: [], omgeving: [], onwaarneembaar: [] } };
      assert.strictEqual(r.versheid(stempel).stand, 'actueel');
      r.schrijf(naam, 'na'); r.commit('gewijzigde invoer');
      const uit = r.versheid(stempel);
      assert.strictEqual(uit.stand, 'mogelijk-verouderd', JSON.stringify(uit));
      assert.ok(uit.geraakt.includes(naam));
    } finally { fs.rmSync(r.d, { recursive: true }); }
  });
}

function repo() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-invoer-'));
  const git = (...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  git('init', '-q');
  git('config', 'user.email', 'toets@rtg.invalid');
  git('config', 'user.name', 'toets');
  git('config', 'commit.gpgsign', 'false');
  fs.writeFileSync(path.join(d, 'a.txt'), 'a\n');
  fs.writeFileSync(path.join(d, 'b.txt'), 'b\n');
  fs.mkdirSync(path.join(d, 'd'));
  fs.writeFileSync(path.join(d, 'd', 'x.txt'), 'x\n');
  fs.writeFileSync(path.join(d, 'gen.js'), [
    "'use strict';",
    "const fs = require('fs');",
    "const { execSync } = require('child_process');",
    "const blok = (u) => (global.__rtgInvoerspoor ? global.__rtgInvoerspoor.blok(u) : undefined);",
    "const a = fs.readFileSync('a.txt', 'utf8');",
    "const lijst = fs.readdirSync('d');",
    "const c = fs.existsSync('c.txt');",
    "const vlag = process.env.RTG_FIXTURE_VLAG || '';",
    "if (process.argv.includes('--git-log')) execSync('git log -1 --format=%H');",
    "if (process.argv.includes('--kopie')) execSync('git log -1', { env: { ...process.env, X: '1' } });",
    "const commit = execSync('git rev-parse --short HEAD').toString().trim();",
    "fs.writeFileSync('uit.json', JSON.stringify({ stempel: { commit, invoer: blok(['uit.json']) }, a, lijst, c, vlag }));",
  ].join('\n'));
  git('add', '-A');
  git('commit', '-q', '-m', 'begin');
  const draai = (opties) => {
    const o = opties || {};
    const env = Object.assign({}, process.env, { RTG_INVOER_WORTEL: d });
    delete env.RTG_FIXTURE_VLAG;
    if (o.vlag) env.RTG_FIXTURE_VLAG = '1';
    const args = (o.zonderSpoor ? [] : ['-r', PRELOAD]).concat(['gen.js'], o.gitLog ? ['--git-log'] : [], o.kopie ? ['--kopie'] : []);
    const r = spawnSync(process.execPath, args, { cwd: d, env, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, r.stderr);
    return JSON.parse(fs.readFileSync(path.join(d, 'uit.json'), 'utf8')).stempel;
  };
  const commit = (bericht) => { git('add', '-A'); git('commit', '-q', '-m', bericht); };
  const schrijf = (p, t) => { fs.mkdirSync(path.dirname(path.join(d, p)), { recursive: true }); fs.writeFileSync(path.join(d, p), t); };
  const versheid = (s) => invoerVersheid(s, { wortel: d });
  return { d, git, draai, commit, schrijf, versheid };
}

/* Meet op een schone boom en commit de uitvoer, zoals een generator hoort te
   draaien. */
function gemeten() {
  const r = repo();
  const s = r.draai();
  r.commit('meting');
  return Object.assign(r, { s });
}

test('1. het spoor ziet wat de generator las, en niet wat hij schreef', () => {
  const { s } = gemeten();
  assert.ok(s.invoer.bestanden.includes('a.txt'), JSON.stringify(s.invoer));
  assert.ok(s.invoer.bestanden.includes('gen.js'));
  assert.ok(!s.invoer.bestanden.includes('b.txt'));
  assert.ok(!s.invoer.bestanden.includes('uit.json'));
  assert.deepStrictEqual(s.invoer.mappen, [{ pad: 'd' }]);
  assert.ok(s.invoer.bestaat.includes('c.txt'));
  assert.deepStrictEqual(s.invoer.onwaarneembaar, [], 'git rev-parse hoort bij het stempel en niet bij de invoer');
  assert.strictEqual(s.invoer.boomVuil, false);
  assert.deepStrictEqual(s.invoer.ongecommitteInvoer, []);
});

test('2. na het committen van de uitvoer is de meting actueel', () => {
  const r = gemeten();
  assert.strictEqual(r.versheid(r.s).stand, 'actueel');
});

test('3. een bestand dat niet gelezen werd, maakt niets verouderd', () => {
  const r = gemeten();
  r.schrijf('b.txt', 'b2\n');
  r.commit('b');
  assert.strictEqual(r.versheid(r.s).stand, 'actueel');
});

test('4. een gelezen bestand, een nieuw bestand in een opgesomde map, en een nieuw bestaand pad: elk mogelijk-verouderd', () => {
  for (const [wat, p] of [['gelezen', 'a.txt'], ['map', 'd/y.txt'], ['bestaat', 'c.txt']]) {
    const r = gemeten();
    r.schrijf(p, 'nieuw\n');
    r.commit(wat);
    const v = r.versheid(r.s);
    assert.strictEqual(v.stand, 'mogelijk-verouderd', wat + ': ' + JSON.stringify(v));
    assert.ok(v.geraakt.some((g) => g.startsWith(p)), wat + ': ' + JSON.stringify(v.geraakt));
  }
});

test('5. een subproces dat buiten het spoor leest, maakt de versheid onbekend', () => {
  const r = repo();
  const s = r.draai({ gitLog: true });
  r.commit('meting');
  const v = r.versheid(s);
  assert.strictEqual(v.stand, 'onbekend');
  assert.match(v.reden, /git log/);
});

test('6. een gezette omgevingsvariabele is achteraf niet na te lopen: onbekend, en de waarde staat nergens', () => {
  const r = repo();
  const s = r.draai({ vlag: true });
  r.commit('meting');
  assert.ok(s.invoer.omgeving.includes('RTG_FIXTURE_VLAG'));
  assert.ok(!JSON.stringify(s.invoer).includes('"1"'), 'alleen de naam hoort in het stempel');
  assert.strictEqual(r.versheid(s).stand, 'onbekend');
  /* Gelezen maar niet gezet telt niet: dan draaide de generator op zijn standaard. */
  const r2 = gemeten();
  assert.deepStrictEqual(r2.s.invoer.omgeving, []);
});

test('7. ongecommitte invoer, geen spoor of geen stempel: onbekend, met de reden', () => {
  const r = repo();
  r.schrijf('a.txt', 'nog niet gecommit\n');
  const s = r.draai();
  assert.deepStrictEqual(s.invoer.ongecommitteInvoer, ['a.txt']);
  assert.strictEqual(r.versheid(s).stand, 'onbekend');

  const r2 = repo();
  const zonder = r2.draai({ zonderSpoor: true });
  assert.strictEqual(zonder.invoer, undefined, 'zonder preload verandert het stempel niet');
  assert.strictEqual(r2.versheid(zonder).stand, 'onbekend');
  assert.strictEqual(r2.versheid(null).stand, 'onbekend');
});

test('8. zelfijking: met een te smalle invoerlijst zegt de versheid ten onrechte actueel', () => {
  const r = gemeten();
  r.schrijf('a.txt', 'a2\n');
  r.commit('a');
  assert.strictEqual(r.versheid(r.s).stand, 'mogelijk-verouderd');
  const smal = JSON.parse(JSON.stringify(r.s));
  smal.invoer.bestanden = smal.invoer.bestanden.filter((p) => p !== 'a.txt');
  assert.strictEqual(r.versheid(smal).stand, 'actueel',
    'de uitslag moet aan de gemeten lijst hangen; anders bewijst deze toets niets');
});

test('9. wie de hele omgeving kopieert, krijgt een feit in het stempel en geen lijst namen', () => {
  const r = repo();
  const s = r.draai({ kopie: true });
  r.commit('meting');
  assert.strictEqual(s.invoer.omgevingGekopieerd, true);
  assert.ok(!s.invoer.omgeving.includes('PATH'), 'de namen van de machine horen niet in het stempel: ' + s.invoer.omgeving.slice(0, 5));
  assert.match(r.versheid(s).reden, /subproces|buiten het spoor|kopieerde/);
  assert.strictEqual(r.versheid(s).stand, 'onbekend');
});

// Een alias van de wortel mag geen gelezen invoer laten verdwijnen. Dit
// reproduceert /var versus /private/var ook op systemen zonder die alias.
test('10. wortelalias, ontbrekende paden en ontsnappende symlinks blijven zichtbaar', (t) => {
  const huis = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-invoer-alias-'));
  t.after(() => fs.rmSync(huis, { recursive: true, force: true }));
  const echt = path.join(huis, 'bron');
  const alias = path.join(huis, 'alias');
  const buiten = path.join(huis, 'buiten');
  fs.mkdirSync(echt); fs.mkdirSync(buiten);
  fs.symlinkSync(echt, alias, 'dir');
  fs.writeFileSync(path.join(echt, 'a.txt'), 'binnen');
  fs.writeFileSync(path.join(echt, 'met spatie.txt'), 'url');
  fs.symlinkSync('lus', path.join(echt, 'lus'));
  fs.symlinkSync(buiten, path.join(echt, 'node_modules'), 'dir');
  fs.writeFileSync(path.join(buiten, 'geheim.txt'), 'NOOIT-IN-SPOOR');
  fs.symlinkSync(buiten, path.join(echt, 'uitgang'), 'dir');
  fs.symlinkSync(path.join(echt, 'a.txt'), path.join(echt, 'link.txt'));
  const code = `
    const fs=require('fs');
    const {pathToFileURL}=require('url');
    fs.readFileSync('a.txt');
    fs.readFileSync(pathToFileURL(require('path').resolve('met spatie.txt')));
    fs.existsSync('lus');
    fs.readFileSync('node_modules/geheim.txt');
    fs.readFileSync('link.txt');
    fs.existsSync('nog/niet/bestaand.txt');
    fs.readFileSync('uitgang/geheim.txt');
    fs.existsSync('uitgang/nog-niet.txt');
    const s=global.__rtgInvoerspoor;
    console.log(JSON.stringify({lees:[...s.lees], bestaat:[...s.bestaat], onbekend:[...s.onwaarneembaar]}));`;
  const r = spawnSync(process.execPath, ['-r', PRELOAD, '-e', code], {
    cwd: alias, env: { ...process.env, RTG_INVOER_WORTEL: alias }, encoding: 'utf8'
  });
  assert.equal(r.status, 0, r.stderr);
  const s = JSON.parse(r.stdout);
  assert.ok(s.lees.includes('a.txt'), 'canoniek cwd en aliaswortel duiden dezelfde bron aan');
  assert.ok(s.lees.includes('met spatie.txt'), 'file URL wordt gedecodeerd');
  assert.ok(s.lees.includes('package-lock.json'), 'gekoppelde node_modules blijft pakketbewijs');
  assert.ok(s.onbekend.includes('invoerpad niet canoniek te bepalen'), 'een symlinklus mag niet stil verdwijnen');
  assert.ok(s.lees.includes('link.txt'), 'het veranderen van een interne symlink is ook invoer');
  assert.ok(s.bestaat.includes('nog/niet/bestaand.txt'), 'ontbrekende ouders verdwijnen niet uit het spoor');
  assert.ok(s.onbekend.includes('symlink buiten de invoerwortel'), 'een externe afhankelijkheid mag niet stil actueel zijn');
  assert.ok(!s.lees.some(p => p.includes('geheim.txt')), 'externe inhoud is geen bronpad binnen de boom');
  assert.ok(!r.stdout.includes('NOOIT-IN-SPOOR') && !r.stdout.includes(buiten), 'geen inhoud of buitenpad in het spoor');
});


test('11. een interne symlink opnieuw richten maakt de eerdere meting verouderd', (t) => {
  const r = repo();
  t.after(() => fs.rmSync(r.d, { recursive: true, force: true }));
  fs.symlinkSync('a.txt', path.join(r.d, 'bron.txt'));
  // De lezing moet vóór het vastleggen van het stempel plaatsvinden.
  const gen = fs.readFileSync(path.join(r.d, 'gen.js'), 'utf8');
  fs.writeFileSync(path.join(r.d, 'gen.js'), gen.replace("const a =", "fs.readFileSync('bron.txt');\nconst a ="));
  r.commit('symlinkbron');
  const s = r.draai();
  r.commit('meting');
  assert.ok(s.invoer.bestanden.includes('bron.txt'), 'de binding is invoer');
  fs.unlinkSync(path.join(r.d, 'bron.txt'));
  fs.symlinkSync('b.txt', path.join(r.d, 'bron.txt'));
  r.commit('andere bron');
  const v = r.versheid(s);
  assert.equal(v.stand, 'mogelijk-verouderd');
  assert.ok(v.geraakt.includes('bron.txt'));
});


test('12. directorysymlink die opnieuw wordt gericht kan geen vals actueel bewijs geven', (t) => {
  const r = repo();
  t.after(() => fs.rmSync(r.d, { recursive: true, force: true }));
  r.schrijf('een/bron.txt', 'een');
  r.schrijf('twee/bron.txt', 'twee');
  fs.symlinkSync('een', path.join(r.d, 'map'), 'dir');
  const gen = fs.readFileSync(path.join(r.d, 'gen.js'), 'utf8');
  fs.writeFileSync(path.join(r.d, 'gen.js'), gen.replace('const a =', "fs.readFileSync('map/bron.txt');\nconst a ="));
  r.commit('mapalias');
  const s = r.draai();
  r.commit('meting');
  assert.ok(s.invoer.onwaarneembaar.includes('invoer via een directorysymlink'));
  fs.unlinkSync(path.join(r.d, 'map'));
  fs.symlinkSync('twee', path.join(r.d, 'map'), 'dir');
  r.commit('andere map');
  assert.equal(r.versheid(s).stand, 'onbekend', 'geen actueel bewijs als alleen de mapbinding wijzigde');
});


/* DE STAND VAN DE BOOM IS GEEN INVOER, EEN OPSOMMING WEL (P4 na de proefdraai).
   Sinds 13da6fa6 vraagt het stempel de stand van de boom ook met `git ls-files
   -z --others --exclude-per-directory=.gitignore` en `git ls-files -z -v`: wat
   ongevolgd is, en welk gevolgd bestand de vlag skip-worktree of
   assume-unchanged draagt. Dat is wat `git status` ook vraagt, en die draait
   stil; de twee ls-files kwamen in `onwaarneembaar`, en toetsen 1 tot 4, 8 en
   11 zakten op `onbekend`. Een generator die met ls-files ZIJN INVOER opsomt
   (een kale lijst, of een pad erachter), leest wel buiten het spoor om: dan
   maakt een nieuw gevolgd bestand de meting verouderd, en dat ziet de versheid
   alleen als die aanroep blijft staan. */
/* ALLEEN HET STEMPEL ZELF (naherstel 2, tegenkeuring, code). Hier was elke
   ls-files in de twee vormen van het stempel stil, wie hem ook aanriep. Maar
   ls-files -v -z somt elk gevolgd bestand op: een generator die zijn invoer zo
   opsomt, stond niet in `onwaarneembaar`, en een nieuw gevolgd bestand maakte
   zijn meting niet verouderd. Nu zijn ze alleen stil binnen stempel.boomStatus;
   dezelfde vorm van de generator zelf is een opsomming, ook met een kopie van
   de omgeving (die maakt het spoor even stil voor de omgeving, en dat mag de
   aanroep niet stil maken). */
test('13. de twee ls-files van het stempel zijn alleen in boomStatus stil, ls-files van de generator is een opsomming', (t) => {
  const STEMPEL = path.join(__dirname, '..', 'scripts', 'lib', 'stempel.js');
  const ls = (args, env) => "require('child_process').execFileSync('git', " + JSON.stringify(['ls-files'].concat(args)) + (env ? ', { env: { ...process.env } }' : '') + ');';
  const boom = `require(${JSON.stringify(STEMPEL)}).boomStatus();`;
  /* Na boomStatus is de generator weer zichtbaar: de teller telt terug. */
  for (const [regel, stil] of [[boom, true], [boom + '\n' + ls(['-v', '-z']), false],
    [ls(['-z', '--others', '--exclude-per-directory=.gitignore']), false], [ls(['-v', '-z']), false], [ls(['-z', '-v'], true), false],
    [ls([]), false], [ls(['-z']), false], [ls(['-z', '-v', 'd']), false], [ls(['--others', 'd']), false], [ls(['-z', '--', 'd']), false]]) {
    const r = repo();
    t.after(() => fs.rmSync(r.d, { recursive: true, force: true }));
    const gen = fs.readFileSync(path.join(r.d, 'gen.js'), 'utf8');
    fs.writeFileSync(path.join(r.d, 'gen.js'), gen.replace('const a =', regel + '\nconst a ='));
    r.commit('ls-files');
    const s = r.draai();
    r.commit('meting');
    const naam = regel;
    if (stil) {
      assert.deepStrictEqual(s.invoer.onwaarneembaar, [], naam + ' vraagt de stand van de boom, zoals git status');
      assert.strictEqual(r.versheid(s).stand, 'actueel', naam);
    } else {
      assert.ok(s.invoer.onwaarneembaar.some((x) => x.startsWith('git ls-files')), naam + ' somt invoer op: ' + JSON.stringify(s.invoer.onwaarneembaar));
      assert.strictEqual(r.versheid(s).stand, 'onbekend', naam);
    }
  }
});

/* DE STILTE VAN gitOmgeving GELDT VOOR ELKE AANROEPER (naherstel 1,
   tegenkeuring). Onder het spoor is de kopie van de omgeving die
   stempel.gitOmgeving() maakt stil, niet alleen voor het stempel: wie een
   waarde uit die kopie ZELF zou lezen, las een variabele die het spoor niet
   ziet. Dat is alleen eerlijk zolang elke aanroeper de kopie direct als `env:`
   aan een subproces geeft (git; een ander subproces staat al in
   `onwaarneembaar`). Een aanroep in een andere vorm laat dit zakken. */
test('14. elke aanroep van gitOmgeving geeft de kopie direct als env aan een subproces', () => {
  const wortel = path.join(__dirname, '..');
  const bestanden = execFileSync('git', ['ls-files', '-z', '--', 'scripts'], { cwd: wortel, encoding: 'utf8' }).split('\0').filter((b) => b.endsWith('.js'));
  const vormen = [];
  for (const b of bestanden) {
    const tekst = fs.readFileSync(path.join(wortel, b), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const m of tekst.matchAll(/[^\n]{0,60}gitOmgeving\(\)[^\n]{0,4}/g)) vormen.push([b, m[0].trim()]);
  }
  assert.ok(vormen.length >= 5, 'de aanroepen zijn er: ' + vormen.length);
  const verkeerd = vormen.filter(([b, v]) => !(b === 'scripts/lib/stempel.js' && /^function gitOmgeving\(\)/.test(v)) &&
    !/\benv: (?:require\('\.{1,2}\/(?:lib\/)?stempel'\)\.)?gitOmgeving\(\)(?:\s*[,}]|\s*\)|$)/.test(v));
  assert.deepStrictEqual(verkeerd, []);
});

/* NA gitOmgeving() IS HET SPOOR WEER WAKKER (naherstel 2, tegenkeuring, code,
   mutant I6). gitOmgeving() maakt het spoor stil terwijl hij de omgeving
   kopieert, en telt daarna terug. Liet hij dat terugtellen weg, dan bleef het
   spoor na de eerste aanroep voorgoed stil: elke latere lezing van een
   omgevingsvariabele verdween uit het stempel, en de meting heette actueel.
   Geen toets zag het. */
test('15. na een aanroep van gitOmgeving ziet het spoor een gelezen omgevingsvariabele weer', (t) => {
  const STEMPEL = path.join(__dirname, '..', 'scripts', 'lib', 'stempel.js');
  const r = repo();
  t.after(() => fs.rmSync(r.d, { recursive: true, force: true }));
  const gen = fs.readFileSync(path.join(r.d, 'gen.js'), 'utf8');
  fs.writeFileSync(path.join(r.d, 'gen.js'), gen.replace('const vlag =', `require(${JSON.stringify(STEMPEL)}).gitOmgeving();\nconst vlag =`));
  r.commit('gitOmgeving');
  const s = r.draai({ vlag: true });
  r.commit('meting');
  assert.ok(s.invoer.omgeving.includes('RTG_FIXTURE_VLAG'), JSON.stringify(s.invoer));
  assert.strictEqual(r.versheid(s).stand, 'onbekend');
});
