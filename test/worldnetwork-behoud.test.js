/* Echte maker en offertebron op geheugenopslag. Geen database-/HTTP-bewijs. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

test('website 20.001 weigert zonder een bestaande online site te verliezen', () => {
  const lijst = Array.from({ length: 20000 }, (_, i) => ({ id: 's' + i, eigenaar: 'lid:' + i, online: true, titel: 'Bewaard', blokken: [] }));
  const db = { data: { ledenSites: { lijst, fotos: {} } } };
  let saves = 0;
  const web = require('../server/kern/webmaker')({ db, crypto, save() { saves++; } });
  const voor = structuredClone(db.data);
  assert.equal(web.bewaar('nieuw', { titel: 'Nieuwe site', idem: 'eerste' }).status, 503);
  assert.deepEqual(db.data, voor); assert.equal(saves, 0);
  assert.equal(web.bewaar('lid:0', { id: 's0', titel: 'Bewerkt', blokken: [] }).ok, true);
  assert.equal(db.data.ledenSites.lijst.length, 20000);
});

test('winkelbron overleeft bewaren, publiceren en herladen', () => {
  const db = { data: {} };
  const maak = () => require('../server/kern/webmaker')({ db, crypto, save() {} });
  const web = maak();
  const r = web.bewaar('zaak:B', { titel: 'Winkel', blokken: [{ type: 'zaakdata', bron: 'winkel' }] }, { zaakCode: 'B' });
  assert.equal(web.publiceer('zaak:B', r.design.id, 'winkel').ok, true);
  db.data = JSON.parse(JSON.stringify(db.data));
  assert.equal(maak().publiekeStand(maak().haal('zaak:B', r.design.id)).blokken[0].bron, 'winkel');
});

test('offerte 5.001 weigert zonder oude verplichtingen te verdringen', async () => {
  const lijst = Array.from({ length: 5000 }, (_, i) => ({ id: 'OF-' + i, customerKey: 'oud:' + i, status: 'akkoord', boekingRef: 'B-' + i }));
  const db = { data: { vakOffertes: lijst } };
  let effecten = 0;
  const vak = require('../server/kern/vakwerk/pro')({ db, crypto, save() { effecten++; },
    findSupplier: () => ({ code: 'BOUW', name: 'Vakman' }), isVak: () => true,
    scho: (v, n) => String(v || '').slice(0, n), notifySupplier() { effecten++; }, sseToSupplier() { effecten++; } });
  const voor = structuredClone(db.data);
  const r = await vak.offerteVraag({ key: 'nieuw', tier: 'rtg', codename: 'NIEUW' }, { supplierCode: 'BOUW', omschrijving: 'Mijn woning isoleren' });
  assert.equal(r.status, 503); assert.deepEqual(db.data, voor); assert.equal(effecten, 0);
});
