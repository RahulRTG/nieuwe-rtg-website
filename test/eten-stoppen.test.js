/* RTG ETEN STOPPEN, DE KERN: eerst het geld, dan de stand (kern/eten/stoppen.js).
   De bank hapert, of betaalt pas na de annulering. Draai los:
   node --test test/eten-stoppen.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

function opzet({ stuk = 0 } = {}) {
  const b = { orders: [], roep: 0 };
  const horecaKern = require('../server/kern/horeca')({ db: { data: { horeca: {} } }, save() {}, crypto: require('node:crypto'), schoon: x => x,
    horecaTerugbetaling: { van: () => ({ terugbetaalOpdrachten: b.orders }), terugLoopt: () => false, terugVrij: () => false,
      async terugbetalen(id, { centen, idem, reden }) {
        b.roep++;
        let op = b.orders.find(x => x.idem === idem);
        if (!op) b.orders.push(op = { idem, centen, reden, status: 'VASTGELEGD' });
        if (b.roep <= stuk) throw new Error('de bank antwoordt niet');
        op.status = 'BEVESTIGD';
      } } });
  const s = { slot: 0, voorraad: 0 };
  const lus = require('../server/kern/eten/stoppen')({ horeca: horecaKern, save() {}, zaakVan: () => ({}),
    bezorglaag: { geefSlotTerug() { s.slot++; } }, voorraad: { zetRekeningTerug() { s.voorraad++; } } });
  const rek = { id: 'r1', kanaal: 'bezorging', status: 'betaald', fooiCenten: 100, slot: { tijd: '18:00' }, audit: [], correcties: [],
    regels: [{ id: 'a', naam: 'Soep', aantal: 1, centen: 900, stand: 'besteld', vrijAt: 'x' }],
    kortingen: [], betalingen: [{ id: 'bw:1', waarheidId: 'w1', wijze: 'Stripe', centen: 1000 }], bezorg: { lat: 1, lng: 2 } };
  return { lus, rek, b, s, horeca: horecaKern };
}

test('hapert de bank, dan heet de bestelling niet geannuleerd; dezelfde knop maakt dezelfde teruggave af', async () => {
  const { lus, rek, b, s, horeca } = opzet({ stuk: 1 });
  const een = await lus.stopBestelling('X', rek, { door: 'gast', wie: 'gast', reden: 'Geannuleerd door de gast' });
  assert.equal(een.code, 'teruggave-mislukt');
  assert.equal(rek.status, 'betaald', 'eerst het geld, dan de stand'); assert.ok(rek.stopt);
  assert.equal(rek.regels[0].vrijAt, null, 'de keuken ziet haar niet meer');
  assert.equal(s.slot, 0);
  const twee = await lus.stopBestelling('X', rek, { door: 'zaak', wie: 'Manager', reden: 'anders' });
  assert.equal(twee.ok, true, JSON.stringify(twee));
  assert.equal(rek.status, 'geannuleerd'); assert.equal(rek.geannuleerd.door, 'gast', 'wie begon, blijft staan');
  assert.equal(b.orders.length, 1, 'een opdracht bij de bank'); assert.equal(b.orders[0].centen, 1000, 'inclusief de fooi');
  assert.equal(horeca.openstaand(rek), 0); assert.equal(s.slot, 1); assert.equal(s.voorraad, 1);
  assert.equal(rek.bezorg.lat, null);
});

test('geld dat na de annulering binnenkomt gaat helemaal terug, een keer', async () => {
  const { lus, rek, b, horeca } = opzet();
  const geld = rek.betalingen.pop(); rek.status = 'open';
  assert.equal((await lus.stopBestelling('X', rek, { door: 'verlopen', wie: 'systeem', reden: 'Niet betaald' })).ok, true);
  rek.betalingen.push(geld); lus.laatGeld(rek, geld);
  assert.equal(lus.terugOpen(rek), true);
  await lus.maakTerugAf('X', rek); await lus.maakTerugAf('X', rek);
  assert.equal(b.orders.length, 1); assert.equal(horeca.openstaand(rek), 0); assert.equal(lus.terugOpen(rek), false);
});

test('begonnen eten geeft geen slot of voorraad terug', async () => {
  const { lus, rek, s } = opzet();
  rek.regels[0].stand = 'gestart';
  assert.equal((await lus.stopBestelling('X', rek, { door: 'gast', wie: 'gast', reden: 'x' })).code, 'keuken-begonnen');
  assert.equal((await lus.stopBestelling('X', rek, { door: 'zaak', wie: 'M', reden: 'Aangebrand' })).ok, true);
  assert.deepEqual(s, { slot: 0, voorraad: 0 });
});
