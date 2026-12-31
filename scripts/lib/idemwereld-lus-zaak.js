/* Zaken onder elkaar en met hun mensen: inkoop bij de groothandel met akkoord en
   keuring (supplier/groothandel.js), de handelsketen (supplier/handel.js), een zending
   met haar ontvanger (vracht.js), het contract (supplier/contract.js) en de vergeten
   klok (staff/klok-herstel.js). */
'use strict';
const { keten, eens, moet } = require('./idemlus');
const KOPER = 'zaak:KIKUNOI', GROOT = 'zaak:MERCABIZA', TAXI = 'zaak:MKKX', VRACHT = 'zaak:TERRAMAR', MENS = 'werker:KIKUNOI';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);

  /* ---- groothandel ---- */
  const product = ({ doe, w }) => eens(w, 'groothandelsproduct', async () => {
    const d = await doe(GROOT, '/api/supplier/groothandel/product', { naam: 'Proefzout', categorie: 'Droog & houdbaar',
      eenheid: 'kg', inkoopPrijs: 3.2, voorraad: 9000, minBestel: 1, btw: 9 });
    return moet(d.product && d.product.id, 'het product van de groothandel');
  });
  async function inkoop(c, stap, wie = KOPER) {
    const d = await c.doe(wie, '/api/supplier/inkoop/bestel', { groothandelCode: 'MERCABIZA', regels: [{ productId: await product(c), aantal: 3 }] });
    const ref = moet(d.order && d.order.ref, 'de ref van de inkooporder');
    if (stap === 'open') return ref;
    for (let i = 0; i < 3; i++) await c.doe(GROOT, '/api/supplier/groothandel/order/status', { ref, actie: 'verder' });
    if (stap === 'afgekeurd') await c.doe(KOPER, '/api/supplier/inkoop/keur', { ref, reden: 'De zak was open' });
    return ref;
  }

  /* ---- de handelsketen: een restaurant vraagt vervoer, de taxi biedt ---- */
  const HANDEL = ['offreren', 'gunnen', 'plannen', 'leveren', 'factureren'];
  async function handel(c, tot) {
    const d = await c.doe(KOPER, '/api/supplier/handel/aanvraag', { genre: 'taxi', titel: 'Vervoer voor een groep ' + versSleutel('h').slice(-5),
      regels: [{ wat: 'ritten', aantal: 4, eenheid: 'stuk' }], ophalen: 'dinsdag 09:00', retour: 'dinsdag 23:00' });
    const id = moet(d.handel && d.handel.id, 'de handelsaanvraag');
    const stap = {
      offreren: () => c.doe(TAXI, '/api/supplier/handel/offreren', { id, prijs: 240, opmerking: 'Vier ritten' }),
      gunnen: async () => {
        const h = ((await c.doe(KOPER, '/api/supplier/handel/mijn')).alsKoper || []).find(x => x.id === id);
        return c.doe(KOPER, '/api/supplier/handel/gunnen', { id, offerteId: moet(h && h.offertes[0] && h.offertes[0].id, 'de offerte') });
      },
      plannen: () => c.doe(TAXI, '/api/supplier/handel/plannen', { id, ophaalMoment: 'dinsdag 09:00', retourMoment: 'dinsdag 23:00' }),
      leveren: () => c.doe(TAXI, '/api/supplier/handel/leveren', { id, bewijs: 'Marta, bedrijfsleider' }),
      factureren: () => c.doe(TAXI, '/api/supplier/handel/factureren', { id, bedrag: 240 })
    };
    for (const naam of HANDEL) { if (!tot) break; await stap[naam](); if (naam === tot) break; }
    return id;
  }

  /* ---- een zending met een ontvanger ---- */
  const sleutel = () => versSleutel('vracht').replace(/[^a-zA-Z0-9_-]/g, '-');
  async function zending(c, stappen = []) {
    const v = (pad, lijf) => c.doe(VRACHT, '/api/supplier/vracht/' + pad, { idem: sleutel(), ...lijf });
    const z = (await v('maak', { klant: 'Atelier', inhoud: 'Zijden stoffen', gewichtKg: 12, colli: 2, van: { plaats: 'Madrid', land: 'Spanje' },
      naar: { plaats: 'Ibiza', land: 'Spanje' }, etappes: [{ modaliteit: 'weg', van: 'Madrid', naar: 'Ibiza' }] })).zending;
    moet(z && z.volgcode, 'de volgcode van de zending');
    for (const s of stappen) {
      if (s === 'koppel') await c.doe('proefklant', '/api/vracht/koppel', { code: z.volgcode });
      else if (s === 'weiger') await c.doe('proefklant', '/api/vracht/weiger', { ref: z.ref, reden: 'Verkeerde kleur' });
      else await v(s, { id: z.id });
    }
    return z;
  }
  const vracht = (lijf) => ({ als: VRACHT, ...lijf });

  /* ---- het contract en de klok, met een medewerker op naam ---- */
  const staffId = (c) => moet(c.w.staf && c.w.staf.KIKUNOI, 'de medewerker van KIKUNOI');
  async function contract(c) {
    const d = await c.doe(KOPER, '/api/supplier/contract/maak', { soort: 'personeel', titel: 'Proefcontract ' + versSleutel('c').slice(-5),
      tekst: 'De afspraken staan hieronder en gelden voor allebei.', staffId: staffId(c) });
    return moet(d.contract && d.contract.ref, 'de ref van het contract');
  }
  async function openDienst(c) {
    const mijn = async () => (await c.doe(MENS, '/api/staff/mine')).herstel || [];
    let open = (await mijn()).find(e => e.stand === 'open');
    if (!open) { await c.doe(MENS, '/api/staff/clock', { action: 'in' }); open = (await mijn()).find(e => e.stand === 'open'); }
    // een dienst duurt minstens een seconde, anders weigert de server de eindtijd
    await new Promise(klaar => setTimeout(klaar, 1200));
    return { id: moet(open && open.id, 'de open dienst'), uit: new Date().toISOString() };
  }

  return {
    '/api/supplier/groothandel/product': maak(async () => ({ strikt: true, als: GROOT, naam: 'Proefpeper', eenheid: 'kg', inkoopPrijs: 4, voorraad: 10, btw: 9 })),
    '/api/supplier/groothandel/voorraad': maak(async c => ({ als: GROOT, id: await product(c), voorraad: 8000 })),
    '/api/supplier/groothandel/order/status': maak(async c => ({ strikt: true, als: GROOT, ref: await inkoop(c, 'open'), actie: 'verder' })),
    '/api/supplier/groothandel/keuring': maak(async c => ({ als: GROOT, ref: await inkoop(c, 'afgekeurd'), erkend: true, antwoord: 'U heeft gelijk.' })),
    '/api/supplier/inkoop/bestel': maak(async c => ({ als: KOPER, groothandelCode: 'MERCABIZA', regels: [{ productId: await product(c), aantal: 2 }] })),
    '/api/supplier/inkoop/annuleer': maak(async c => ({ als: KOPER, ref: await inkoop(c, 'open') })),
    '/api/supplier/inkoop/keur': maak(async c => ({ als: KOPER, ref: await inkoop(c, 'geleverd'), reden: 'De zak was open' })),
    '/api/supplier/inkoop/grens': maak(async () => ({ als: KOPER, centen: 50000 })),
    '/api/supplier/inkoop/akkoord': maak(async c => {
      await c.doe(KOPER, '/api/supplier/inkoop/grens', { centen: 100 });
      return { als: KOPER, ref: await inkoop(c, 'open', MENS), akkoord: true };
    }),
    '/api/supplier/handel/aanvraag': maak(async () => ({ als: KOPER, genre: 'taxi', titel: 'Vervoer voor een groep', regels: [{ wat: 'ritten', aantal: 4, eenheid: 'stuk' }] })),
    '/api/supplier/handel/offreren': maak(async c => ({ als: TAXI, id: await handel(c), prijs: 240, opmerking: 'Vier ritten' })),
    '/api/supplier/handel/intrekken': maak(async c => ({ als: KOPER, id: await handel(c) })),
    '/api/supplier/handel/plannen': maak(async c => ({ als: TAXI, id: await handel(c, 'gunnen'), ophaalMoment: 'dinsdag 09:00', retourMoment: 'dinsdag 23:00' })),
    '/api/supplier/handel/leveren': maak(async c => ({ als: TAXI, id: await handel(c, 'plannen'), bewijs: 'Marta, bedrijfsleider' })),
    '/api/supplier/handel/factureren': maak(async c => ({ als: TAXI, id: await handel(c, 'leveren'), bedrag: 240 })),
    '/api/supplier/handel/betalen': maak(async c => ({ als: KOPER, id: await handel(c, 'factureren') })),
    '/api/supplier/handel/afkeuren': maak(async c => ({ als: KOPER, id: await handel(c, 'leveren'), watMis: 'Er kwamen drie wagens in plaats van vier' })),
    '/api/supplier/handel/erkennen': maak(async c => {
      const id = await handel(c, 'leveren');
      await c.doe(KOPER, '/api/supplier/handel/afkeuren', { id, watMis: 'Er kwamen drie wagens in plaats van vier' });
      return { als: TAXI, id };
    }),
    '/api/supplier/handel/betwisten': maak(async c => {
      const id = await handel(c, 'leveren');
      await c.doe(KOPER, '/api/supplier/handel/afkeuren', { id, watMis: 'Er kwamen drie wagens in plaats van vier' });
      return { als: TAXI, id, antwoord: 'Alle vier de wagens stonden er om negen uur' };
    }),
    '/api/supplier/vracht/etappe': maak(async c => vracht({ id: (await zending(c)).id })),
    '/api/supplier/vracht/afleveren': maak(async c => vracht({ id: (await zending(c, ['etappe'])).id })),
    '/api/supplier/vracht/melding': maak(async c => vracht({ id: (await zending(c)).id, tekst: 'De chauffeur staat stil' })),
    '/api/supplier/vracht/antwoord': maak(async c => vracht({ id: (await zending(c, ['koppel', 'weiger'])).id, wat: 'opnieuw', tekst: 'De kleur klopt met uw bestelling.' })),
    '/api/vracht/koppel': maak(async c => ({ als: 'proefklant', code: (await zending(c)).volgcode })),
    '/api/vracht/los': maak(async c => ({ als: 'proefklant', ref: (await zending(c, ['koppel'])).ref })),
    '/api/vracht/weiger': maak(async c => ({ als: 'proefklant', ref: (await zending(c, ['koppel'])).ref, reden: 'Verkeerde kleur' })),
    '/api/vracht/schade': maak(async c => ({ als: 'proefklant', ref: (await zending(c, ['koppel', 'etappe', 'afleveren'])).ref, tekst: 'Een rol is nat geworden' })),
    '/api/supplier/contract/intrek': maak(async c => ({ als: KOPER, ref: await contract(c) })),
    '/api/supplier/contract/weiger': maak(async c => ({ als: MENS, ref: await contract(c), reden: 'Te weinig uren.' })),
    '/api/supplier/contract/teken': maak(async c => ({ als: MENS, ref: await contract(c), naam: 'Proeflid Werker', akkoord: true })),
    '/api/staff/klok/voorstel': maak(async c => ({ als: MENS, ...(await openDienst(c)) })),
    '/api/staff/klok/beoordeel': maak(async c => {
      const d = await openDienst(c);
      await c.doe(MENS, '/api/staff/klok/voorstel', d);
      return { als: KOPER, id: d.id, besluit: 'goed', gezien: d.uit };
    })
  };
};
