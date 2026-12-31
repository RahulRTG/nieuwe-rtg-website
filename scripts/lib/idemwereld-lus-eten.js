/* RTG Eten en de bezorgdienst van de zaak, tot en met "niemand thuis" en geld terug
   (gast/eten-lus.js, supplier/eten-lus.js, supplier/bezorg-mislukt.js), plus kopen op
   rekening van de werkgever (aankoop.js). Restaurant: KIKUNOI. Werkgever: MKKX. */
'use strict';
const { keten, eens, moet } = require('./idemlus');
const ZAAK = 'KIKUNOI', KEUKEN = 'zaak:KIKUNOI', BAAS = 'zaak:MKKX';
const FASEN = ['geaccepteerd', 'in-bereiding', 'klaar', 'overgedragen', 'onderweg', 'geleverd'];

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const zone = ({ doe, w }) => eens(w, 'bezorgzone', () => doe(KEUKEN, '/api/supplier/horeca/bezorg/zone', { open: true,
    zones: [{ id: 'z1', naam: 'Centrum', postcodes: ['1011'], kosten: 3.5, minimum: 1, gratisVanaf: 4000, minuten: 30 }] }));
  // wie laat bezorgen geeft zijn adres op langs de gewone gegevensvraag
  const adres = ({ doe, w }, wie) => eens(w, 'adres:' + wie, async () => {
    const g = await doe(wie, '/api/gegevens/start', { soort: 'bezorging' });
    if (g.id) await doe(wie, '/api/gegevens/zeg', { id: g.id, tekst: 'Damstraat 1, 1011AB Amsterdam' });
    return true;
  });
  const gerecht = ({ doe, w }, wie) => eens(w, 'gerecht', async () => {
    const kaart = (await doe(wie, '/api/gast/bezorg/kaart', { zaak: ZAAK })).kaart || [];
    const k = kaart.filter(x => !x.alcohol && !x.uitverkocht && x.centen > 0).sort((a, b) => a.centen - b.centen)[0];
    return moet(k && k.id, 'een gerecht op de kaart');
  });
  /* Zolang een prive rekening OPEN staat, komt een volgende bestelling van dezelfde
     gast erop, ook als het eten al geleverd is (kern/gast/buitenshuis.js). Wat een
     vorige meting liet liggen wordt dus eerst afgeleverd en afgerekend. */
  async function leegBord(c, wie) {
    const lopend = ((await c.doe(wie, '/api/gast/bezorg/mijn')).bestellingen || []).filter(b => b.status === 'open' && !(b.order && b.order.zakelijk));
    const keuken = (pad, lijf) => c.post('/api/supplier/' + pad, { idem: versSleutel('leeg'), ...lijf }, c.tokenVoor(KEUKEN));
    for (const { rekeningId } of lopend) {
      for (const status of FASEN) await keuken('eten/status', { rekeningId, status });
      await keuken('horeca/betaal', { rekeningId, wijze: 'pin' });
    }
  }
  async function bestel(c, wie, extra) {
    await zone(c); await adres(c, wie); await leegBord(c, wie);
    const d = await c.doe(wie, '/api/gast/bezorg/bestel', { zaak: ZAAK, postcode: '1011AB', adres: 'Damstraat 1',
      items: [{ itemId: await gerecht(c, wie), aantal: 2 }], ...extra });
    return moet(d.rekening && d.rekening.rekeningId, 'het rekeningnummer van de bestelling');
  }
  async function tot(c, rekeningId, fase) {
    for (const status of FASEN) { await c.doe(KEUKEN, '/api/supplier/eten/status', { rekeningId, status }); if (status === fase) return; }
  }
  const klaar = async (c, fase) => { const id = await bestel(c, 'proefklant'); await tot(c, id, fase); return id; };

  /* ---- de eigen bezorgdienst van de zaak ---- */
  const winkel = ({ doe, w }) => eens(w, 'bezorgwinkel', async () => {
    await doe(KEUKEN, '/api/supplier/bezorg/product', { name: 'Proefpaella', price: 24 });
    await doe(KEUKEN, '/api/supplier/bezorg/instellingen', { aan: true, ophalen: true, bezorgen: true });
    await doe('proefklant', '/api/pay/oplaad', { centen: 90000 });
    const p = ((await doe('proefklant', '/api/bezorg/partners')).partners || []).find(x => x.code === ZAAK);
    return moet(p && p.producten[0] && p.producten[0].id, 'een product in de bezorgdienst');
  });
  async function levering(c, stap) {
    const p = await winkel(c);
    const d = await c.doe('proefklant', '/api/bezorg/bestel', { supplierCode: ZAAK, levering: 'bezorgen', adres: 'Mar 12',
      lat: 38.9, lng: 1.42, items: [{ id: p, qty: 1 }] });
    const ref = moet(d.order && d.order.ref, 'de ref van de levering'), z = (pad, meer) => c.doe(KEUKEN, '/api/supplier/bezorg/' + pad, { ref, ...meer });
    await c.doe('proefklant', '/api/order/pay', { ref });
    await z('inpak', { bon: ref, tas: 'tas 1', items: [p] });
    await z('neem'); await z('pakcheck');
    if (stap === 'gepakt') return ref;
    await z('status', { status: 'onderweg' });
    if (stap === 'niet-thuis') await z('niet-thuis', { notitie: 'De bel deed het niet' });
    return ref;
  }

  /* ---- kopen op rekening ---- */
  const mag = (c) => eens(c.w, 'op-rekening', async () => {
    await c.doe('proefwerker', '/api/aankoop/toestemming', { org: 'MKKX', zaak: ZAAK });
    return c.doe(KEUKEN, '/api/supplier/aankoop/rekening', { org: 'MKKX', ja: true });
  });
  async function zakelijk(c, stap) {
    await mag(c);
    const id = await bestel(c, 'proefwerker', { zakelijk: { org: 'MKKX', reden: 'Lunch met klanten' } });
    if (stap === 'wacht') return { soort: 'eten', id };
    await c.doe(BAAS, '/api/supplier/aankoop/besluit', { soort: 'eten', id, akkoord: true });
    if (stap === 'factuur') await tot(c, id, 'geleverd');
    return { soort: 'eten', id };
  }
  const rest = async (c, id) => {
    const r = ((await c.doe(KEUKEN, '/api/supplier/aankoop/verkocht')).verkocht || []).find(x => x.id === id);
    return moet(r && r.restCenten, 'het openstaande bedrag van de factuur');
  };

  return {
    '/api/gast/eten/annuleer': maak(async c => ({ als: 'proefklant', zaak: ZAAK, rekeningId: await bestel(c, 'proefklant') })),
    '/api/gast/eten/probleem': maak(async c => ({ als: 'proefklant', zaak: ZAAK, rekeningId: await klaar(c, 'geleverd'), tekst: 'Er ontbrak een gerecht' })),
    '/api/supplier/eten/status': maak(async c => ({ als: KEUKEN, rekeningId: await bestel(c, 'proefklant'), status: 'geaccepteerd' })),
    '/api/supplier/eten/weiger': maak(async c => ({ als: KEUKEN, rekeningId: await bestel(c, 'proefklant'), reden: 'De vis is op' })),
    '/api/supplier/eten/niet-thuis': maak(async c => ({ als: KEUKEN, rekeningId: await klaar(c, 'onderweg') })),
    '/api/supplier/eten/niet-thuis/besluit': maak(async c => {
      const rekeningId = await klaar(c, 'onderweg');
      await c.doe(KEUKEN, '/api/supplier/eten/niet-thuis', { rekeningId });
      return { als: KEUKEN, rekeningId, besluit: 'opnieuw' };
    }),
    '/api/supplier/eten/klacht': maak(async c => {
      const rekeningId = await klaar(c, 'geleverd');
      await c.doe('proefklant', '/api/gast/eten/probleem', { zaak: ZAAK, rekeningId, tekst: 'Er ontbrak een gerecht' });
      return { als: KEUKEN, rekeningId, uitkomst: 'uitleg', antwoord: 'Het gerecht was op; dat hadden wij moeten zeggen.' };
    }),
    '/api/supplier/bezorg/teruggeef': maak(async c => ({ als: KEUKEN, ref: await levering(c, 'gepakt') })),
    '/api/supplier/bezorg/niet-thuis': maak(async c => ({ als: KEUKEN, ref: await levering(c, 'onderweg'), notitie: 'De bel deed het niet' })),
    '/api/supplier/bezorg/niet-thuis/besluit': maak(async c => ({ als: KEUKEN, ref: await levering(c, 'niet-thuis'), besluit: 'opnieuw' })),
    '/api/bezorg/volg': maak(async c => ({ als: 'proefklant', ref: await levering(c, 'gepakt') })),

    /* Elke meting een andere verkoper: na een vraag staat hij open en is de volgende een herhaling. */
    '/api/aankoop/toestemming': maak(async c => {
      const zaken = ((await c.doe('proefwerker', '/api/suppliers')).suppliers || []).filter(s => !['MKKX', ZAAK].includes(s.code));
      const n = c.w.lusVerkoper = (c.w.lusVerkoper || 0) + 1;
      return { als: 'proefwerker', org: 'MKKX', zaak: moet(zaken[n % zaken.length], 'een andere verkoper').code };
    }),
    '/api/supplier/aankoop/rekening': maak(async c => { await mag(c); return { als: KEUKEN, org: 'MKKX', ja: true }; }),
    '/api/supplier/aankoop/besluit': maak(async c => ({ als: BAAS, ...(await zakelijk(c, 'wacht')), akkoord: true })),
    '/api/supplier/aankoop/intrekken': maak(async c => ({ als: BAAS, ...(await zakelijk(c, 'akkoord')), reden: 'De bijeenkomst gaat niet door' })),
    '/api/supplier/aankoop/bezwaar': maak(async c => ({ als: BAAS, ...(await zakelijk(c, 'factuur')), reden: 'Er staat een gerecht te veel op' })),
    '/api/supplier/aankoop/voldaan': maak(async c => ({ als: BAAS, ...(await zakelijk(c, 'factuur')) })),
    '/api/supplier/aankoop/antwoord': maak(async c => {
      const f = await zakelijk(c, 'factuur');
      await c.doe(BAAS, '/api/supplier/aankoop/bezwaar', { ...f, reden: 'Er staat een gerecht te veel op' });
      return { als: KEUKEN, ...f, antwoord: 'Het klopt: er waren drie borden.' };
    }),
    '/api/supplier/aankoop/credit': maak(async c => {
      const f = await zakelijk(c, 'factuur');
      return { als: KEUKEN, ...f, rest: await rest(c, f.id), centen: 100, reden: 'Een gerecht ontbrak' };
    }),
    '/api/supplier/aankoop/afboeken': maak(async c => ({ als: KEUKEN, ...(await zakelijk(c, 'factuur')), wat: 'ontvangst' }))
  };
};
