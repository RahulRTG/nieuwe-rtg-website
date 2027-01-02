/* De gevolgcontracten van de websites (kern/stuur/gevolgcontract/register-site.js) beweren dingen
   over wat een BEZOEKER merkt. De keuring toetst alleen de collectie; hier staan die beweringen
   tegenover de echte websitekern. Zakt er een, dan klopt de uitleg niet meer met de code. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { CONTRACTEN } = require('../server/kern/stuur/gevolgcontract/register');
const { stand } = require('../server/kern/stuur/gevolgcontract');

const IK = 'user-1', ANDER = 'user-2';
function wereld() {
  const w = require('../server/kern/webmaker')({ db: { data: {} }, save() {}, crypto: require('node:crypto') });
  const site = (key, titel) => w.bewaar(key, { titel, blokken: [{ type: 'tekst', tekst: titel }] }).design.id;
  const ziet = adres => { const r = w.open(adres); return r.ok ? r.site.titel : null; };
  const tekst = (id, titel) => w.bewaar(IK, { id, titel, blokken: [{ type: 'tekst', tekst: titel }] });
  return { w, site, ziet, tekst };
}
const zegt = (naam, soort) => CONTRACTEN['/api/site/' + naam].gevolgen.find(g => g.soort === soort).wat;

test('beide deuren dragen hetzelfde gevolg, en elk contract is volledig', () => {
  const namen = ['bewaar', 'herstel', 'publiceer', 'live', 'offline', 'plan'];
  for (const n of namen) {
    const lid = CONTRACTEN['/api/site/' + n], zaak = CONTRACTEN['/api/supplier/site/' + n];
    assert.equal(lid.gevolgen, zaak.gevolgen, n);
    assert.notDeepEqual(lid.voorwaarden, zaak.voorwaarden, n + ': wie het mag verschilt wel');
  }
  for (const pad of [...namen.flatMap(n => ['/api/site/' + n, '/api/supplier/site/' + n]), '/api/supplier/site/team/zet'])
    assert.equal(stand(CONTRACTEN[pad], pad).stand, 'VOLLEDIG', pad);
});

test('bewaren en herstellen ziet de bezoeker niet; live zetten wel', () => {
  const { w, site, ziet, tekst } = wereld(), id = site(IK, 'Eerste');
  w.publiceer(IK, id, 'mijn-zaak');
  tekst(id, 'Tweede');
  assert.match(zegt('bewaar', 'buiten'), /zien hier niets van/);
  assert.equal(ziet('mijn-zaak'), 'Eerste');
  assert.ok(w.herstel(IK, id, 0).ok);
  assert.deepEqual([w.haal(IK, id).titel, w.haal(IK, id).adres, w.haal(IK, id).online], ['Eerste', 'mijn-zaak', true]);
  tekst(id, 'Derde');
  w.zetLive(IK, id);
  assert.equal(ziet('mijn-zaak'), 'Derde');
});

test('een ander adres laat het oude vrij, en dat staat vooraf in de uitleg', () => {
  const { w, site, ziet } = wereld(), id = site(IK, 'Mijn zaak'), van = site(ANDER, 'Een ander');
  w.publiceer(IK, id, 'oud-adres');
  assert.equal(w.publiceer(ANDER, van, 'oud-adres').status, 409);
  w.publiceer(IK, id, 'nieuw-adres');
  assert.match(zegt('publiceer', 'afgeleid'), /oude vrij/);
  assert.equal(ziet('oud-adres'), null);
  assert.ok(w.publiceer(ANDER, van, 'oud-adres').ok);
});

test('offline laat adres en planning staan; een planning publiceert wat er dan klaarstaat', () => {
  const { w, site, ziet, tekst } = wereld(), id = site(IK, 'Eerste');
  w.publiceer(IK, id, 'mijn-zaak');
  assert.ok(w.plan(IK, id, new Date(Date.now() + 60000).toISOString()).ok);
  tekst(id, 'Na het plannen gewijzigd');
  assert.ok(w.haal(IK, id).plan, 'bewaren laat de planning staan');
  w.offline(IK, id);
  assert.match(zegt('offline', 'afgeleid'), /adres blijft/);
  assert.deepEqual([ziet('mijn-zaak'), w.haal(IK, id).adres, !!w.haal(IK, id).plan], [null, 'mijn-zaak', true]);
  w.haal(IK, id).online = true;
  assert.equal(ziet('mijn-zaak'), 'Eerste');
  w.haal(IK, id).plan = new Date(Date.now() - 1000).toISOString(); // het moment is aangebroken
  assert.equal(ziet('mijn-zaak'), 'Na het plannen gewijzigd');
});

test('er blijven tien oude versies bewaard', () => {
  const { w, site, tekst } = wereld(), id = site(IK, 'v0');
  for (let i = 1; i <= 12; i++) tekst(id, 'v' + i);
  assert.match(zegt('bewaar', 'afgeleid'), /tien/);
  assert.equal(w.versies(IK, id).lijst.length, 10);
});
