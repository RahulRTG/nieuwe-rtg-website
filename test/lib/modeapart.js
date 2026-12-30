/* Een stuk APART LEGGEN voor een lid, zodat het bezorgd kan worden.

   Sinds 29 december 2026 bestaat een modebezorging uitsluitend uit stukken die
   de winkel voor dat lid apart heeft gelegd: prijs en voorraad komen daar
   vandaan en niet uit het verzoek (server/kern/modebezorg/winkel.js). Toetsen
   die een bezorging nodig hebben, maken er hier een: een eigen artikel met de
   gevraagde prijs, apart gelegd op de sleutel van het lid. */
'use strict';
const assert = require('node:assert/strict');

let volg = 0;
module.exports = function maakModeApart({ post, winkelToken, lidToken }) {
  let sleutel = null;
  return async function legApart(naam, prijs) {
    if (!sleutel) sleutel = 'user-' + (await post('/api/state', {}, lidToken)).body.state.user.id;
    const rt = (await post('/api/supplier/retail', {}, winkelToken)).body.retail;
    const add = await post('/api/supplier/retail/artikel', { action: 'add', artikel: {
      naam, sku: 'MB-' + process.pid + '-' + (++volg), collectieId: rt.collecties[0].id, categorie: 'Proef', publiekePrijs: prijs,
      varianten: [{ kleur: 'ecru', maat: 'M', voorraad: 3 }] } }, winkelToken);
    assert.equal(add.status, 200, 'artikel: ' + JSON.stringify(add.body).slice(0, 200));
    const vsku = add.body.artikel.varianten[0].vsku;
    const ap = await post('/api/supplier/retail/apart', { key: sleutel, vsku }, winkelToken);
    assert.equal(ap.status, 200, 'apart: ' + JSON.stringify(ap.body).slice(0, 200));
    return { apartId: ap.body.apart.id, vsku, prijs: ap.body.apart.price };
  };
};
