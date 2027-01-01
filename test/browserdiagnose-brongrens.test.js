/* Diagnoseprivacy geldt ook bij de bronhouder, zonder HTTP-filter ervoor.
   Historische leesprojectie is geen bewijs van opschoning van opslag/backups. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/service/foutsignaal');

function omgeving(signalen = {}) {
  const db = { data: { serviceFoutsignalen: signalen } }; let bewaard = 0;
  return { db, kern: maak({ db, save: () => { bewaard++; } }), bewaard: () => bewaard };
}
const geheim = 'PRIVE_PERSOON_ZONDER_DIAGNOSEDOEL';
const schoon = waarde => assert.ok(!JSON.stringify(waarde).includes(geheim), 'vrije persoonsgegevens blijven buiten de diagnoseprojectie');

test('directe diagnose-invoer bereikt opslag en groepering uitsluitend als categorie', () => {
  const o = omgeving();
  const invoer = naam => ({ soort: naam, melding: 'Kan ' + naam + ' niet openen',
    bestand: 'https://voorbeeld.invalid/uploads/' + naam + '.js',
    regel: -1, pad: '/privaat/' + naam });
  const eerste = o.kern.meld(invoer(geheim));
  const tweede = o.kern.meld(invoer('ANDERE_PRIVE_PERSOON'));
  assert.equal(eerste.soort, 'fout'); assert.equal(eerste.melding, 'Error');
  assert.equal(eerste.bestand, ''); assert.equal(eerste.regel, 0);
  assert.deepEqual(eerste.schermen, []);
  assert.equal(eerste.id, tweede.id, 'vrije tekst verandert ook de vingerafdruk niet');
  assert.equal(tweede.aantal, 2); assert.equal(Object.keys(o.db.data.serviceFoutsignalen).length, 1);
  schoon(o.db.data); schoon(o.kern.lijst()); assert.equal(o.bewaard(), 2);
});

test('bekende foutcategorieën en meegeleverde locaties blijven bruikbaar', () => {
  const o = omgeving();
  const b = { soort: 'belofte', melding: 'TypeError', regel: 12,
    bestand: 'https://voorbeeld.invalid/apps/app-main.js?token=' + geheim,
    pad: '/apps/app.html?naam=' + geheim };
  const a = o.kern.meld(b), herhaald = o.kern.meld({ ...b, pad: '/apps/app.html#ander' });
  const anders = o.kern.meld({ ...b, melding: 'RangeError' });
  assert.equal(a.melding, 'TypeError'); assert.equal(a.soort, 'belofte');
  assert.equal(a.bestand, 'app-main.js'); assert.equal(a.regel, 12);
  assert.equal(a.id, herhaald.id); assert.equal(herhaald.aantal, 2); assert.notEqual(a.id, anders.id);
  assert.deepEqual(herhaald.schermen, ['/apps/app.html']); schoon(o.db.data);
  assert.equal(o.kern.bijScherm('/apps/app.html?naam=' + geheim).length, 2);
});

test('historische diagnosevelden blijven afgeschermd op alle leesuitgangen', () => {
  const oud = { id: 'ERR-12345678', soort: geheim, melding: geheim,
    bestand: '/uploads/' + geheim + '.js', regel: -100,
    schermen: ['/apps/app.html?naam=' + geheim, '/privaat/' + geheim, '/apps/app.html'],
    aantal: 4, eerst: '2026-01-01T00:00:00.000Z', laatst: '2026-01-02T00:00:00.000Z', zaken: [] };
  const o = omgeving({ [oud.id]: structuredClone(oud) });
  const lijst = o.kern.lijst();
  assert.equal(lijst.length, 1); assert.equal(lijst[0].melding, 'Error');
  assert.equal(lijst[0].bestand, ''); assert.equal(lijst[0].regel, 0);
  assert.deepEqual(lijst[0].schermen, ['/apps/app.html']); schoon(lijst);
  schoon(o.kern.bijScherm('/apps/app.html'));
  const gekoppeld = o.kern.koppel(oud.id, 'ZAAK-1234');
  assert.equal(gekoppeld.ok, true); assert.deepEqual(gekoppeld.signaal.zaken, ['ZAAK-1234']); schoon(gekoppeld);
  assert.equal(o.db.data.serviceFoutsignalen[oud.id].melding, geheim,
    'deze proef kwalificeert uitsluitend leesprojectie, geen historische verwijdering');
});

test('de openbare vingerafdrukfunctie projecteert ook haar eigen invoer', () => {
  const { kern } = omgeving();
  assert.equal(kern.afdruk({ soort: geheim, melding: geheim, bestand: geheim, regel: -1 }),
    kern.afdruk({ soort: 'fout', melding: 'Error', bestand: '', regel: 0 }));
  assert.notEqual(kern.afdruk({ soort: 'fout', melding: 'TypeError', regel: 1 }),
    kern.afdruk({ soort: 'fout', melding: 'TypeError', regel: 2 }));
});
