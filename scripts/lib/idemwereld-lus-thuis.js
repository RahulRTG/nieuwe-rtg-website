/* RTG Thuis (thuis.js, supplier/thuis.js) en de gereserveerde tafel
   (member/handel/uitjes.js, supplier/reserveringen.js): twee mensen en een zaak die een
   aanvraag doen, beslissen en weer afzeggen. Elke meting krijgt een eigen huis, zodat
   de dagen nooit bezet zijn. */
'use strict';
const { keten, eens, moet, dag } = require('./idemlus');
const GAST = 'proefklant', HOST = 'proefander', ZAAK = 'zaak:KIKUNOI';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const HUIS = { titel: 'Proefhuis', plaats: 'Haarlem', type: 'appartement', prijs: 90, maxGasten: 2 };
  async function huis(c, instant, wie = HOST) {
    const d = await c.doe(wie, wie === ZAAK ? '/api/supplier/thuis/huis' : '/api/thuis/huis', { huis: { ...HUIS, instant } });
    return moet(d.huis && d.huis.id, 'het huis op Thuis');
  }
  async function boeking(c, { instant = true, van = 40, tot = 42, wie = HOST } = {}) {
    const d = await c.doe(GAST, '/api/thuis/boek', { id: await huis(c, instant, wie), van: dag(van), tot: dag(tot), gasten: 1 });
    return moet(d.boeking && d.boeking.ref, 'de boeking op Thuis');
  }
  async function verblijf(c, wie, stap) {
    const ref = await boeking(c, { van: 0, tot: 1, wie });
    await c.doe(GAST, '/api/thuis/checkin', { ref });
    if (stap === 'uit') await c.doe(GAST, '/api/thuis/checkuit', { ref });
    return ref;
  }
  const tafel = (c) => eens(c.w, 'tafeldatum', async () => ({ n: 5 }));
  async function reservering(c, stap) {
    const t = await tafel(c); t.n++;
    const d = await c.doe(GAST, '/api/reserveer', { supplierCode: 'KIKUNOI', datum: dag(t.n), tijd: '19:00', personen: 2 });
    const id = moet((d.reservering || {}).id, 'de reservering');
    if (stap === 'bevestigd') await c.doe(ZAAK, '/api/supplier/reservering/beslis', { id, action: 'bevestig' });
    return id;
  }

  return {
    '/api/thuis/huis': maak(async () => ({ strikt: true, als: HOST, huis: { ...HUIS, instant: true } })),
    '/api/thuis/boek': maak(async c => ({ als: GAST, id: await huis(c, true), van: dag(40), tot: dag(42), gasten: 1 })),
    '/api/thuis/beslis': maak(async c => ({ als: HOST, ref: await boeking(c, { instant: false }), akkoord: true })),
    '/api/thuis/annuleer': maak(async c => ({ als: GAST, ref: await boeking(c) })),
    '/api/thuis/host/annuleer': maak(async c => ({ als: HOST, ref: await boeking(c), reden: 'De ketel is stuk' })),
    '/api/thuis/bericht': maak(async c => ({ als: GAST, ref: await boeking(c), tekst: 'Hoe laat kunnen we komen?' })),
    '/api/thuis/checkin': maak(async c => ({ als: GAST, ref: await boeking(c, { van: 0, tot: 1 }) })),
    '/api/thuis/checkuit': maak(async c => ({ als: GAST, ref: await verblijf(c, HOST, 'in') })),
    '/api/thuis/review': maak(async c => ({ als: GAST, ref: await verblijf(c, HOST, 'uit'), sterren: 4, tekst: 'Fijn huis.' })),
    '/api/thuis/blokkeer': maak(async c => ({ als: HOST, id: await huis(c, true), van: dag(10), tot: dag(20) })),
    '/api/supplier/thuis/huis': maak(async () => ({ strikt: true, als: ZAAK, huis: { ...HUIS, instant: true } })),
    '/api/supplier/thuis/beslis': maak(async c => ({ als: ZAAK, ref: await boeking(c, { instant: false, wie: ZAAK }), akkoord: true })),
    '/api/supplier/thuis/annuleer': maak(async c => ({ als: ZAAK, ref: await boeking(c, { wie: ZAAK }), reden: 'De verwarming is stuk' })),
    '/api/supplier/thuis/bericht': maak(async c => ({ als: ZAAK, ref: await boeking(c, { wie: ZAAK }), tekst: 'De sleutel ligt klaar.' })),
    '/api/supplier/thuis/checkuit': maak(async c => ({ als: ZAAK, ref: await verblijf(c, ZAAK, 'in') })),
    '/api/supplier/thuis/review': maak(async c => ({ als: ZAAK, ref: await verblijf(c, ZAAK, 'uit'), sterren: 4, tekst: 'Prettige gast.' })),
    '/api/supplier/thuis/blokkeer': maak(async c => ({ als: ZAAK, id: await huis(c, true, ZAAK), van: dag(10), tot: dag(20) })),
    '/api/reservering/annuleer': maak(async c => ({ als: GAST, id: await reservering(c) })),
    '/api/supplier/reservering/beslis': maak(async c => ({ als: ZAAK, id: await reservering(c), action: 'bevestig' })),
    '/api/supplier/reservering/annuleer': maak(async c => ({ als: ZAAK, id: await reservering(c, 'bevestigd'), reden: 'De keuken is dicht' }))
  };
};
