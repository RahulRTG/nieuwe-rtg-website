/* Screenshot-herkomst volgt lokale CSS-imports, beelden en fonts tot binnen
   de echte public-root. Tempfixtures bewijzen wijzigingsgevoeligheid en cycli;
   dit is geen volledige JavaScript-loadergraaf. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { schermBronHash } = require('../scripts/websitewaarheid');

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-schermbron-'));
  const root = path.join(dir, 'public');
  fs.mkdirSync(root);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const zet = (naam, tekst) => {
    const bestand = path.join(dir, naam);
    fs.mkdirSync(path.dirname(bestand), { recursive: true });
    fs.writeFileSync(bestand, tekst);
    return bestand;
  };
  zet('public/apps/app.html', '<link href="/ds/entry.css?v=1"><script src="./app.js"></script>');
  zet('public/apps/app.js', 'window.fixture = true;');
  zet('public/ds/entry.css', '@import "nested/first.css" screen;');
  zet('public/ds/nested/first.css', '@import url(\'second.css?v=2#style\');');
  zet('public/ds/nested/second.css', '.dock { background: url("../../images/paint.jpg?v=1#image"); }');
  zet('public/images/paint.jpg', Buffer.from([0xff, 0xd8, 0x80, 0xff]));
  return { dir, root, zet, hash: () => schermBronHash('/apps/app.html', root) };
}

test('schermbron volgt geneste CSS-imports en lokale binaire url-assets', t => {
  const f = fixture(t), begin = f.hash();
  assert.equal(f.hash(), begin, 'gelijke bronnen geven een stabiele hash');
  f.zet('public/ds/nested/second.css', '.dock { color: white; background: url("../../images/paint.jpg?v=1#image"); }');
  const cssWijziging = f.hash();
  assert.notEqual(cssWijziging, begin, 'een wijziging twee imports diep maakt het beeld verouderd');
  f.zet('public/images/paint.jpg', Buffer.from([0xff, 0xd8, 0x81, 0xff]));
  assert.notEqual(f.hash(), cssWijziging, 'verschillende ongeldige UTF-8 bytes tellen afzonderlijk mee');
});

test('CSS-cycli eindigen en gedeelde bronnen blijven wijzigingsgevoelig', t => {
  const f = fixture(t);
  fs.symlinkSync(path.join(f.root, 'ds', 'entry.css'), path.join(f.root, 'ds', 'alias.css'));
  f.zet('public/ds/nested/first.css', '@import url(second.css); @import url(../entry.css); @import url(../alias.css);');
  const begin = f.hash();
  assert.equal(f.hash(), begin);
  f.zet('public/images/paint.jpg', Buffer.from([0, 1, 2]));
  assert.notEqual(f.hash(), begin);
});

test('lokale relatieve en gecodeerde URLs behouden hun bestandsafhankelijkheid', t => {
  const f = fixture(t);
  f.zet('public/apps/app.html', '<link href = "../ds/space%20sheet.css?v=3#sheet">');
  f.zet('public/ds/space sheet.css', '@font-face { src: url(/fonts/local%20font.woff2?v=2); }');
  f.zet('public/fonts/local font.woff2', Buffer.from([1, 2, 3]));
  const begin = f.hash();
  f.zet('public/fonts/local font.woff2', Buffer.from([1, 2, 4]));
  assert.notEqual(f.hash(), begin);
});

test('interne CSS-aliases gebruiken elk hun eigen relatieve URL-basis', t => {
  const f = fixture(t);
  f.zet('public/apps/app.html', '<link href="theme.css"><link href="/ds/theme.css">');
  const bron = f.zet('public/shared/theme.css', '.dock { background: url(photo.png); }');
  fs.symlinkSync(bron, path.join(f.root, 'apps', 'theme.css'));
  fs.symlinkSync(bron, path.join(f.root, 'ds', 'theme.css'));
  f.zet('public/apps/photo.png', Buffer.from([1]));
  f.zet('public/ds/photo.png', Buffer.from([2]));
  f.zet('public/shared/photo.png', Buffer.from([3]));
  const begin = f.hash();
  f.zet('public/shared/photo.png', Buffer.from([4]));
  assert.equal(f.hash(), begin, 'de echte CSS-locatie is niet de browser-URL');
  f.zet('public/apps/photo.png', Buffer.from([5]));
  const eerste = f.hash();
  assert.notEqual(eerste, begin);
  f.zet('public/ds/photo.png', Buffer.from([6]));
  assert.notEqual(f.hash(), eerste, 'de tweede alias mag niet uit de graaf verdwijnen');
});

test('schermbron leest geen externe URLs of bestanden buiten de echte public-root', t => {
  const f = fixture(t);
  const buiten = f.zet('public-neighbor/private.css', '.private { color: red; }');
  fs.symlinkSync(buiten, path.join(f.root, 'ds', 'escape.css'));
  f.zet('public/ds/entry.css', [
    '@import "nested/first.css";',
    '@import "../../public-neighbor/private.css";',
    '@import "%2e%2e/%2e%2e/public-neighbor/private.css";',
    '@import "escape.css";',
    '@import "https://example.invalid/private.css";',
    '@import "//example.invalid/private.css";',
    '@import "file://' + buiten + '";',
    '.local { background: url(data:image/png;base64,AA); mask: url(#local); }'
  ].join('\n'));
  const begin = f.hash();
  f.zet('public-neighbor/private.css', '.private { color: blue; }');
  assert.equal(f.hash(), begin, 'traversal, siblingprefix en symlink dragen geen buitenbytes bij');
  assert.throws(() => schermBronHash('../public-neighbor/private.css', f.root), /buiten public/);
});
