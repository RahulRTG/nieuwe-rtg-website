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
  /* Een host heeft er hooguit tien. Boekingen verderop delen dus een huis en krijgen elk
     eigen nachten; alleen wie vandaag intrekt heeft een leeg huis nodig, en die huizen
     liggen verdeeld over twee andere mensen. */
  const vast = (c, instant, wie) => eens(c.w, 'huis-' + wie + instant, () => huis(c, instant, wie));
  const nacht = (c) => { const n = c.w.lusNacht = (c.w.lusNacht || 40) + 3; return { van: dag(n), tot: dag(n + 2) }; };
  const VERHUURT = ['proefwerker', 'proefburger'];
  async function boeking(c, { instant = true, vandaag = false, wie = HOST, betaald = true } = {}) {
    const d = await c.doe(GAST, '/api/thuis/boek', vandaag ? { id: await huis(c, instant, wie), van: dag(0), tot: dag(1), gasten: 1 }
      : { id: await vast(c, instant, wie), ...nacht(c), gasten: 1 });
    const b = d.boeking || {}, ref = moet(b.ref, 'de boeking op Thuis');
    const geld = { ref, totaal: moet((b.prijsopbouw || {}).totaal, 'de prijs van het verblijf') };
    if (!instant || !betaald) return geld;
    // na het ja betaalt de gast; pas dan staat de boeking vast
    await eens(c.w, 'thuissaldo', () => c.doe(GAST, '/api/pay/oplaad', { centen: 250000 }));
    await c.doe(GAST, '/api/thuis/betaal', geld);
    return geld;
  }
  async function verblijf(c, wie, stap) {
    const n = c.w.lusVerblijf = (c.w.lusVerblijf || 0) + 1;
    const { ref } = await boeking(c, { vandaag: true, wie: wie === HOST ? VERHUURT[n % 2] : wie });
    if (stap === 'niets') return ref;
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
    if (stap === 'verzet') await c.doe(ZAAK, '/api/supplier/reservering/tegenvoorstel', { id, tijd: '20:00', geldigMin: 60 });
    return id;
  }
  /* Een tafel met geld vooraf. De zaak zet het bedrag aan voor deze ene aanvraag en
     daarna weer uit: een lopende tafel houdt zijn afspraak, en de andere aanvragen in
     de proef vragen dan niet opeens om geld. */
  async function voorafTafel(c) {
    const t = await tafel(c); t.n++;
    await eens(c.w, 'tafelsaldo', () => c.doe(GAST, '/api/pay/oplaad', { centen: 90000 }));
    const stel = aanbetaling => c.doe(ZAAK, '/api/supplier/settings', { aanbetaling });
    await stel({ perPersoon: 10, aan: true });
    try {
      const d = await c.doe(GAST, '/api/reserveer', { supplierCode: 'KIKUNOI', datum: dag(t.n), tijd: '18:00', personen: 2, aanbetalingCenten: 2000 });
      return { id: moet((d.reservering || {}).id, 'de tafel met geld vooraf'), centen: 2000 };
    } finally { await stel({ aan: false }); }
  }

  return {
    '/api/thuis/huis': maak(async () => ({ strikt: true, als: HOST, huis: { ...HUIS, instant: true } })),
    '/api/thuis/boek': maak(async c => ({ als: GAST, id: await vast(c, true, HOST), ...nacht(c), gasten: 1 })),
    '/api/thuis/beslis': maak(async c => ({ als: HOST, ref: (await boeking(c, { instant: false })).ref, akkoord: true })),
    '/api/thuis/betaal': maak(async c => { const g = await boeking(c, { betaald: false });
      await eens(c.w, 'thuissaldo', () => c.doe(GAST, '/api/pay/oplaad', { centen: 250000 })); return { als: GAST, ...g }; }),
    '/api/thuis/annuleer': maak(async c => { const g = await boeking(c); return { als: GAST, ref: g.ref, terug: g.totaal }; }),
    '/api/office/service/klacht/geld': maak(async c => {
      const ref = await verblijf(c, HOST, 'in');
      const k = await c.doe(GAST, '/api/service/klacht', { soort: 'verblijf', ref, tekst: 'De douche was kapot en niemand kwam.' });
      return { als: 'kantoor-op-naam', klachtId: moet(k.klacht && k.klacht.id, 'de klacht over het verblijf'), terug: 25, uitleg: 'De douche deed het niet; een deel terug.' };
    }),
    '/api/thuis/host/annuleer': maak(async c => ({ als: HOST, ref: (await boeking(c)).ref, reden: 'De ketel is stuk' })),
    '/api/thuis/bericht': maak(async c => ({ als: GAST, ref: (await boeking(c)).ref, tekst: 'Hoe laat kunnen we komen?' })),
    '/api/thuis/checkin': maak(async c => ({ als: GAST, ref: await verblijf(c, HOST, 'niets') })),
    '/api/thuis/checkuit': maak(async c => ({ als: GAST, ref: await verblijf(c, HOST, 'in') })),
    '/api/thuis/review': maak(async c => ({ als: GAST, ref: await verblijf(c, HOST, 'uit'), sterren: 4, tekst: 'Fijn huis.' })),
    '/api/thuis/blokkeer': maak(async c => ({ als: HOST, id: await vast(c, true, HOST), ...nacht(c) })),
    '/api/supplier/thuis/huis': maak(async () => ({ strikt: true, als: ZAAK, huis: { ...HUIS, instant: true } })),
    '/api/supplier/thuis/beslis': maak(async c => ({ als: ZAAK, ref: (await boeking(c, { instant: false, wie: ZAAK })).ref, akkoord: true })),
    '/api/supplier/thuis/annuleer': maak(async c => ({ als: ZAAK, ref: (await boeking(c, { wie: ZAAK })).ref, reden: 'De verwarming is stuk' })),
    '/api/supplier/thuis/bericht': maak(async c => ({ als: ZAAK, ref: (await boeking(c, { wie: ZAAK })).ref, tekst: 'De sleutel ligt klaar.' })),
    '/api/supplier/thuis/checkuit': maak(async c => ({ als: ZAAK, ref: await verblijf(c, ZAAK, 'in') })),
    '/api/supplier/thuis/review': maak(async c => ({ als: ZAAK, ref: await verblijf(c, ZAAK, 'uit'), sterren: 4, tekst: 'Prettige gast.' })),
    '/api/supplier/thuis/blokkeer': maak(async c => ({ als: ZAAK, id: await vast(c, true, ZAAK), ...nacht(c) })),
    '/api/reservering/annuleer': maak(async c => ({ als: GAST, id: await reservering(c) })),
    '/api/reservering/betaal': maak(async c => ({ als: GAST, ...(await voorafTafel(c)) })),
    '/api/supplier/reservering/tegenvoorstel': maak(async c => ({ als: ZAAK, id: await reservering(c), tijd: '20:00', geldigMin: 60 })),
    '/api/reservering/tegenvoorstel': maak(async c => ({ als: GAST, id: await reservering(c, 'verzet'), akkoord: true })),
    '/api/supplier/reservering/beslis': maak(async c => ({ als: ZAAK, id: await reservering(c), action: 'bevestig' })),
    '/api/supplier/reservering/annuleer': maak(async c => ({ als: ZAAK, id: await reservering(c, 'bevestigd'), reden: 'De keuken is dicht' }))
  };
};
