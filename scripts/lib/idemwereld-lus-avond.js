/* Een avond in de zaak: het event, de eventkeuken, het draaiboek en de gast aan de
   deur. De gast meldt zich zelf aan; de zaak ziet alleen zijn codenaam. */
'use strict';
const { keten, moet, dag } = require('./idemlus');
const BAAS = 'zaak:KIKUNOI', GAST = 'proefander', E = '/api/supplier/event';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const uit = {};
  const zet = (pad, fn) => { uit[E + pad] = maak(async c => ({ als: BAAS, ...(await fn(c)) })); };
  const avond = () => ({ action: 'add', event: { name: 'Proeverij ' + versSleutel('e').slice(-6), date: dag(40), time: '20:00', capacity: 20, price: 0 } });
  const event = async (c) => {
    const lijf = avond(), d = await c.doe(BAAS, E, lijf);
    return moet((d.events || []).find(x => x.name === lijf.event.name), 'het event').id;
  };
  const allergie = { action: 'add', allergen: 'Noten', count: 3 };
  const regel = { action: 'add', item: { time: '18:00', station: 'keuken', text: 'Amuses klaarzetten' } };
  zet('', async () => avond());
  zet('/catering', async c => ({ id: await event(c), mode: 'menu', itemIds: [], note: 'Vier gangen.' }));
  zet('/mep', async (c) => {
    const id = await event(c);
    await c.doe(BAAS, E + '/catering', { id, mode: 'alacarte' });
    return { id };
  });
  zet('/allergy', async c => ({ id: await event(c), ...allergie }));
  zet('/allergy/alt', async (c) => {
    const id = await event(c), d = await c.doe(BAAS, E + '/allergy', { id, ...allergie });
    return { id, allergyId: moet((d.event.allergies || [])[0], 'de allergie').id };
  });
  zet('/runsheet', async c => ({ id: await event(c), ...regel }));
  zet('/runsheet/ai', async c => ({ id: await event(c), mode: 'suggest' }));
  zet('/runsheet/done', async (c) => {
    const id = await event(c), d = await c.doe(BAAS, E + '/runsheet', { id, ...regel });
    return { id, itemId: moet((d.event.runsheet || [])[0], 'de regel').id };
  });
  zet('/checkin', async (c) => {
    const id = await event(c);
    await c.doe(BAAS, E, { action: 'publish', id });
    await c.doe(GAST, '/api/event/rsvp', { supplierCode: 'KIKUNOI', eventId: id, qty: 1 });
    const d = await c.doe(BAAS, E, avond());
    const ev = d.events.find(x => x.id === id);
    return { eventId: id, key: moet((ev.guests || [])[0], 'de gast').key };
  });
  return uit;
};
