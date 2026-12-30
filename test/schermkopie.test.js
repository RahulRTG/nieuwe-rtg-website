/* Gekopieerde schermcode komt niet terug (scripts/lib/schermkopie.js), en een knop in
   gedeelde schermcode blijft in het actieregister staan.
   Draai los: node --test test/schermkopie.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { kopieparen, schermen, VANAF } = require('../scripts/lib/schermkopie');
const { handelingenVan } = require('../scripts/lib/schermwoorden');
const { keur } = require('../scripts/lib/handelingcontract');

const regels = (n, woord) => Array.from({ length: n }, (_, i) => 'const ' + woord + i + " = maak('een regel eigen schermcode die lang genoeg is');").join('\n');
const scherm = (js) => '<main></main><script>\n' + js + '\n</script>';

test('hetzelfde stuk code in twee schermen valt op, een huisgewoonte en een losse regel niet', () => {
  const kopie = regels(20, 'k');
  assert.deepEqual(kopieparen({ a: scherm(kopie), b: scherm(regels(3, 'x') + '\n  ' + kopie), c: scherm(regels(20, 'c')) }).map((p) => p.paar), ['a + b']);
  assert.ok(kopieparen({ a: scherm(kopie), b: scherm(kopie) })[0].tekens >= VANAF);
  assert.deepEqual(kopieparen({ a: scherm(regels(3, 'k')), b: scherm(regels(3, 'k')) }), [], 'een paar regels is geen gekopieerd stuk');
  assert.deepEqual(kopieparen({ a: scherm(kopie), b: scherm(kopie), c: scherm(kopie), d: scherm(kopie) }), [], 'op vier schermen is het een gewoonte');
  assert.deepEqual(kopieparen({ a: '<script src="/x.js"></script>', b: '<script src="/x.js"></script>' }), [], 'gedeeld laden is juist goed');
});

test('de samengevoegde schermen kopiëren elkaar niet meer', () => {
  const paren = kopieparen(schermen()).map((p) => p.paar);
  for (const p of ['kantoor + sociaal', 'gemeenteloket + rijksloket', 'passkeys + rtgid', 'leverancier-rtmail + rtmail', 'rendezvous + vonk',
    'foundation/arena + foundation/societeit', 'foundation/bieb + foundation/geloofbieb', 'foundation/kantoor + foundation/partner', 'sitemaker + websitestudio']) {
    assert.ok(!paren.includes(p), p + ' draagt weer dezelfde code');
  }
});

test('een knop uit gedeelde schermcode hoort bij elk scherm dat hem laadt', () => {
  const w = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kopie-'));
  try {
    for (const d of ['public/apps', 'public/shared']) fs.mkdirSync(path.join(w, d), { recursive: true });
    fs.writeFileSync(path.join(w, 'public/shared/deel.js'), "x.innerHTML = '<button id=\"dSluit\">Sluit besluit</button>';");
    fs.writeFileSync(path.join(w, 'public/apps/een.html'), '<main></main><script src="/shared/deel.js" data-handelingen></script>');
    fs.writeFileSync(path.join(w, 'public/apps/twee.html'), '<main></main><script src="/shared/deel.js"></script>');
    assert.deepEqual(handelingenVan(w, '/apps/een.html').map((h) => [h.label, h.knop]), [['Sluit besluit', 'dSluit']]);
    assert.deepEqual(handelingenVan(w, '/apps/twee.html'), [], 'zonder verklaring op de scriptregel telt hij niet mee');
    const rij = (n) => ({ id: n + '.dSluit', label: 'Sluit besluit', app: n, wereld: 'W', url: '/apps/' + n + '.html' });
    assert.deepEqual(keur({ items: [rij('een')], aliassen: {} }, w), []);
    assert.match(keur({ items: [rij('twee')], aliassen: {} }, w).join(), /staat niet op het scherm/);
  } finally { fs.rmSync(w, { recursive: true, force: true }); }
});
