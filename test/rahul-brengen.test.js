/* RAHUL BRENGT U NAAR DE ACTIE (public/shared/rahul-tab/brengen.js).
   Bewaakt: hij vindt een handeling in de bestaande indexen, gaat alleen meteen als
   het zeker is, kiest nooit een adres buiten het huis, en drukt nergens op.
   Draai los: node --test test/rahul-brengen.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const B = require('../public/shared/rahul-tab/brengen.js');
const lees = n => JSON.parse(fs.readFileSync(path.join(__dirname, '../public/shared', n), 'utf8')).items;
const waar = lees('sprongindex.json'), doen = lees('handelingindex.json');
const zoek = q => B.zoek(q, waar, doen);

test('een opdracht vindt de app en de handeling, ook in een andere woordvorm', () => {
  assert.deepEqual(zoek('Open RTG Pay').map(x => [x.href, x.zeker]), [['/apps/pay.html', true]]);
  const t = zoek('Breng me naar tegoed klaarzetten');
  assert.deepEqual(t.map(x => [x.href, x.doel, x.zeker]), [['/apps/pay.html', 'Zet tegoed klaar', true]]);
  assert.equal(zoek('ga naar de salon')[0].href, '/apps/app.html#tab=salon');
});
test('een gewone vraag noemt de plek alleen bij het hele etiket, en gaat nooit vanzelf', () => {
  assert.equal(zoek('Hoe werkt zet tegoed klaar?')[0].doel, 'Zet tegoed klaar');
  assert.equal(B.opdracht('Hoe werkt zet tegoed klaar?'), false);
  for (const q of ['hoe laat is het', 'boek een taxi naar huis', 'open de deur', 'open', '']) assert.deepEqual(zoek(q), [], q);
});
test('half genoemd is een voorstel en geen sprong', () => {
  const r = B.zoek('toon mijn bestanden', [], [{ label: 'Bestand kiezen', app: 'Theater', url: '/apps/theater.html' }]);
  assert.equal(r.length, 1); assert.equal(!!r[0].zeker, false);
});
test('een adres buiten het huis komt er niet door', () => {
  for (const h of ['javascript:alert(1)', 'https://kwaad.nl/apps/x.html', '//kwaad.nl', '/apps/../x.html', '/api/office/doe', '/apps/x.html#"><b>', null])
    assert.equal(B.veilig(h), null, String(h));
  assert.equal(B.veilig('/apps/kantoren.html?kamer=bank'), '/apps/kantoren.html?kamer=bank');
  assert.equal(B.naar({ location: {} }, { href: 'https://kwaad.nl' }), false);
});
test('op een ander scherm reist het doel mee: kort, eenmalig en alleen voor dat scherm', () => {
  const kluis = new Map(), w = pad => ({ location: { pathname: pad, hash: '', search: '', assign(h) { this.naar = h; } }, document: { querySelectorAll: () => { w.keek = pad; return []; }, body: {} },
    sessionStorage: { getItem: k => kluis.get(k) || null, setItem: (k, v) => kluis.set(k, v), removeItem: k => kluis.delete(k) } });
  const van = w('/apps/a.html'), plek = { label: 'X', doel: 'Doe iets', href: '/apps/b.html' };
  assert.equal(B.naar(van, plek), true); assert.equal(van.location.naar, '/apps/b.html');
  B.start(w('/apps/c.html')); assert.equal(w.keek, undefined, 'een ander scherm doet er niets mee'); assert.equal(kluis.size, 0, 'en het doel is weg');
  B.naar(van, plek); B.start(w('/apps/b.html')); assert.equal(w.keek, '/apps/b.html');
});
test('hij drukt nooit op een knop en vult niets in', () => {
  const bron = fs.readFileSync(path.join(__dirname, '../public/shared/rahul-tab/brengen.js'), 'utf8');
  assert.doesNotMatch(bron, /\.submit\(|requestSubmit|\.value\s*=[^=]/);
  /* Klikken mag alleen op wat een dicht deel opent: de kop van een inklapkaart of een echte tab. */
  assert.deepEqual([...bron.matchAll(/(\w+)\.click\(/g)].map(m => m[1]), ['tab', 'tab']);
  assert.deepEqual([...bron.matchAll(/\btab = [^;]*?querySelector\('([^']*)'/g)].map(m => m[1]), ['[aria-controls="', 'button[data-t="', 'button[data-paneel="', '.fx-kop']);
});
test('elke handeling heeft een vaste, unieke naam', () => {
  const namen = new Map();
  for (const h of doen) {
    assert.match(h.id, /^[\w\/-]+(?:\.[A-Za-z][\w-]*|:[a-z0-9-]+)$/, h.id);
    const plek = h.url.split(/[?#]/)[0] + ' ' + h.label;
    assert.equal(namen.get(h.id) || plek, plek, 'twee handelingen heten ' + h.id); namen.set(h.id, plek);
  }
  assert.ok(namen.has('pay.gZet'));
});
test('een app buiten de sprong is ook een bestemming', () => {
  for (const [q, url] of [['Ga naar notities', '/apps/notities.html'], ['Open agenda', '/apps/agenda.html']]) {
    const p = B.zoek(q, waar, doen); assert.equal(p.length, 1, q); assert.equal(p[0].href, url); assert.equal(p[0].zeker, true); assert.equal(p[0].doel, undefined);
  }
});
