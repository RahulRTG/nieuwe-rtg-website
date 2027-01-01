/* DE GARANTIES VAN DE HANDELINGINDEX (EDGE.md par. 16): uniek, blijvend, gegenereerd,
   gekeurd, en voor elke ingang dezelfde weg. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { verzoen, keur, schuld, identiteit } = require('../scripts/lib/handelingcontract');
const Breng = require('../public/shared/rahul-tab/brengen');
const WORTEL = path.join(__dirname, '..');
const index = require('../public/shared/handelingindex.json');
const h = (id, label, scherm = 'pay') => ({ id, label, app: 'RTG Pay', wereld: 'Living', url: '/apps/' + scherm + '.html' });

test('een redesign breekt geen koppeling: nieuwe tekst, zelfde naam', () => {
  assert.equal(identiteit('/apps/pay.html?x=1', { label: 'Zet tegoed klaar', knop: 'gZet' }), 'pay.gZet');
  assert.equal(identiteit('/apps/pay.html', { label: 'Iets heel anders', knop: 'gZet' }), 'pay.gZet');
  assert.equal(identiteit('/apps/pay.html', { label: 'Één klompje', knop: '' }), 'pay:een-klompje');
});
test('een nieuw knop-id met dezelfde tekst krijgt vanzelf een verwijzing', () => {
  const r = verzoen([h('pay.nieuw', 'Zet klaar')], { items: [h('pay.oud', 'Zet klaar')] });
  assert.deepEqual(r, { aliassen: { 'pay.oud': 'pay.nieuw' }, vervallen: [], fouten: [] });
  const weer = verzoen([h('pay.nieuwer', 'Zet klaar')], { items: [h('pay.nieuw', 'Zet klaar')], ...r });
  assert.deepEqual(weer.aliassen, { 'pay.nieuw': 'pay.nieuwer', 'pay.oud': 'pay.nieuwer' }, 'oude namen wijzen rechtstreeks naar nu');
});
test('een handeling verdwijnt nooit stil', () => {
  const oud = { items: [h('pay.weg', 'Zet klaar'), h('pay.b', 'Stuur')] }, nu = [h('pay.b', 'Stuur')];
  assert.match(verzoen(nu, oud).fouten.join(), /pay\.weg .* is verdwenen/);
  assert.deepEqual(verzoen(nu, oud, { vervallen: ['pay.weg'] }), { aliassen: {}, vervallen: ['pay.weg'], fouten: [] });
  assert.deepEqual(verzoen(nu, oud, { hernoemd: { 'pay.weg': 'pay.b' } }).aliassen, { 'pay.weg': 'pay.b' });
  const kapot = verzoen(nu, oud, { hernoemd: { 'pay.weg': 'pay.nergens' } });
  assert.match(keur({ items: nu, ...kapot }, WORTEL).join(), /wijst naar niets/);
});
test('de keuring ziet dubbel, weg, extern en zonder eigenaar', () => {
  const zeg = (items, eig) => keur({ items }, WORTEL, eig).join(' | ');
  assert.equal(zeg([h('pay.gZet', 'Zet tegoed klaar')], new Set(['public/apps/pay.html'])), '');
  assert.match(zeg([h('pay.gZet', 'a'), h('pay.gZet', 'b')]), /dubbele handeling/);
  assert.match(zeg([h('pay.bestaatNiet', 'a')]), /staat niet op het scherm/);
  assert.match(zeg([h('x.y', 'a', 'bestaat-niet')]), /scherm bestaat niet/);
  assert.match(zeg([{ ...h('pay.gZet', 'a'), url: 'https://example.test/' }]), /geen intern scherm/);
  assert.match(zeg([h('pay.gZet', 'a')], new Set()), /geen eigenaar/);
});
test('de index zelf haalt het contract', () => {
  const eigenaren = new Set(Object.keys(require('../SCHERMEIGENAAR.json').schermen).map((x) => 'public/' + x));
  assert.deepEqual(keur(index, WORTEL, eigenaren), []);
  assert.equal(index.versie, 1);
  assert.equal(schuld(index).totaal, index.items.length);
});
test('een oude naam komt bij de nieuwe knop, een vervallen naam nergens', () => {
  const i = { items: [h('pay.nu', 'Zet klaar')], aliassen: { 'pay.oud': 'pay.nu' }, vervallen: ['pay.weg'] };
  assert.equal(Breng.opNaam(i, 'pay.oud').id, 'pay.nu');
  assert.equal(Breng.opNaam(i, 'pay.nu').id, 'pay.nu');
  for (const n of ['pay.weg', 'constructor', '__proto__']) assert.equal(Breng.opNaam(i, n), null);
});
test('kantoor- en zaakhandelingen staan alleen bij wie daar is ingelogd', () => {
  const w = (sleutel) => ({ localStorage: { getItem: (k) => (k === sleutel ? 't' : null) } });
  assert.equal(Breng.mag(w(), { voor: 'kantoor' }), false);
  assert.equal(Breng.mag(w('rtg_member_token'), { voor: 'zaak' }), false);
  assert.equal(Breng.mag(w('rtg_office_token'), { voor: 'kantoor' }), true);
  assert.equal(Breng.mag(w('rtg_office_token'), { voor: 'iets-nieuws' }), false, 'een onbekende soort blijft dicht');
  assert.equal(Breng.mag(w(), {}), true);
  assert.ok(index.items.some((x) => x.voor === 'kantoor') && index.items.some((x) => x.voor === 'zaak'));
});
test('kantoorhandelingen behouden hun doelgroep na verhuizing naar een eigen schermscript', () => {
  const { voorWie } = require('../scripts/lib/handelingcontract');
  const routes = require('../SCHERMROUTES.json').perScherm;
  assert.equal(voorWie('/apps/rtgkantoor.html', routes), 'kantoor');
  const eigen = { bestand: 'public/apps/rtgkantoor-scherm.js', exact: ['/api/office/rtgai'], voorvoegsels: [] };
  const vreemd = { bestand: 'public/apps/ander-scherm.js', exact: ['/api/member/profiel'], voorvoegsels: [] };
  const gedeeld = { bestand: 'public/shared/kantoorgesprek.js', exact: ['/api/member/profiel'], voorvoegsels: [] };
  assert.equal(voorWie('/apps/rtgkantoor.html?bron=sprong', [eigen, vreemd, gedeeld]), 'kantoor');
  assert.equal(voorWie('/apps/rtgkantoor.html', [vreemd, gedeeld]), '');
  assert.equal(voorWie('/apps/rtgkantoor.html', [{ ...eigen, exact: [...eigen.exact, '/api/member/profiel'] }]), '');
  const handelingen = index.items.filter(x => x.url === '/apps/rtgkantoor.html');
  assert.ok(handelingen.length > 0);
  for (const handeling of handelingen) {
    assert.equal(handeling.voor, 'kantoor');
    assert.equal(Breng.mag({ localStorage: { getItem: () => null } }, handeling), false);
  }
});
test('wat pas na een keuze bestaat, is gemerkt', () => {
  const zoek = (id) => index.items.find((x) => x.id === id);
  assert.equal(zoek('agenda.afJa').later, 1); assert.equal(zoek('agenda.wDag').later, undefined); assert.equal(zoek('pay.gZet').later, undefined);
});
test('het hele huis doet mee: ook de schermen buiten de sprong', () => {
  const schermen = new Set(index.items.map((x) => x.url.split(/[?#]/)[0]));
  for (const s of ['agenda', 'notities', 'bestanden', 'pay', 'kantoor-geld', 'kantoor-stad']) assert.ok(schermen.has('/apps/' + s + '.html'), s);
  assert.ok(schermen.size > 200, 'schermen in de index: ' + schermen.size);
});
test('wat kan ik doen in ...: de handelingen van die app, en anders niets', () => {
  const lijst = [h('pay.a', 'Zet klaar'), h('agenda.b', 'Nodig uit', 'agenda')]; lijst[1].app = 'Agenda';
  assert.deepEqual(Breng.ontdek('Wat kan ik doen in Agenda?', lijst, '/apps/pay.html').map((x) => x.id), ['agenda.b']);
  assert.deepEqual(Breng.ontdek('Wat kan ik hier doen?', lijst, '/apps/pay.html').map((x) => x.id), ['pay.a']);
  assert.equal(Breng.ontdek('Wat kan ik doen in Bestaatniet?', lijst, '/'), null);
  assert.equal(Breng.ontdek('Wat kan ik eten?', lijst, '/'), null);
});
/* Een ingang erbij is prima, maar alleen langs dezelfde weg: brengen.js, die nooit
   uitvoert. Uitvoeren blijft bij het scherm en de server, met de rechten van de mens. */
test('elke ingang gaat dezelfde weg, en een rij draagt geen uitvoering', () => {
  const ingangen = [];
  (function loop(map) {
    for (const x of fs.readdirSync(map, { withFileTypes: true })) {
      const p = path.join(map, x.name);
      /* public/dist is bouwresultaat van dezelfde bronnen. */
      if (x.isDirectory()) { if (x.name !== 'dist') loop(p); }
      else if (/\.(js|html)$/.test(x.name) && /fetch\(\s*(?:'\/shared\/handelingindex\.json'|HANDELINGEN)/.test(fs.readFileSync(p, 'utf8'))) ingangen.push(p);
    }
  }(path.join(WORTEL, 'public')));
  assert.ok(ingangen.length >= 3, 'de ingangen worden gevonden');
  const bundels = ingangen.filter((p) => /RTGRahulBrengen\.handeling\(/.test(fs.readFileSync(p, 'utf8')));
  const delen = ingangen.filter((p) => !bundels.includes(p)).map((p) => path.relative(WORTEL, p));
  for (const p of delen) {
    const map = path.dirname(path.join(WORTEL, p));
    assert.ok(fs.readdirSync(map).some((f) => f.endsWith('.js') && /RTGRahulBrengen\.handeling\(/.test(fs.readFileSync(path.join(map, f), 'utf8'))),
      p + ' leest de handelingindex maar brengt de mens niet langs RTGRahulBrengen.handeling');
  }
  for (const rij of index.items) assert.deepEqual(Object.keys(rij).filter((k) => !['voor', 'later'].includes(k)).sort(), ['app', 'id', 'label', 'url', 'wereld']);
});
