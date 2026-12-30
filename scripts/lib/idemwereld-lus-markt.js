/* De Mall-bestelling met haar terugweg (member/winkel-bieb.js, office/mall.js,
   supplier/boerderij.js), RTG Podium (podium.js) en de zorgafspraak met teruggave
   (supplier/care.js). */
'use strict';
const { keten, eens, moet, dag } = require('./idemlus');
const BOER = 'zaak:CANFERRER', ZORG = 'zaak:ZENITH', KANTOOR = 'kantoor-op-naam';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const product = ({ doe, w }) => eens(w, 'boerproduct', async () => {
    const naam = 'Proefjam ' + versSleutel('jam').slice(-6);
    await doe(BOER, '/api/supplier/boerderij/product', { naam, eenheid: 'pot', voorraad: 900, prijs: 7.5 });
    const p = ((await doe('proefklant', '/api/mall/land', { code: 'CANFERRER' })).producten || []).find(x => x.naam === naam);
    return moet(p && p.id, 'het product op het land');
  });
  /* Een Mall-bestelling is vooraf betaald, en het lid bevestigt het bedrag dat de server
     noemt: eerst vragen (409 met het totaal), dan precies dat bedrag. */
  async function vraagOm(c, pad, lijf) {
    await eens(c.w, 'mallsaldo', () => c.doe('proefklant', '/api/pay/oplaad', { centen: 90000 }));
    const prijs = await c.post(pad, lijf, c.tokenVoor('proefklant'));
    return { ...lijf, totaal: moet(prijs && prijs.data && prijs.data.totaal, 'het totaal van ' + pad) };
  }
  const landvraag = async c => vraagOm(c, '/api/mall/land-bestel', { code: 'CANFERRER', productId: await product(c), aantal: 1, sleutel: versSleutel('mall') });
  async function bestelling(c, acties) {
    const d = await c.doe('proefklant', '/api/mall/land-bestel', await landvraag(c));
    const id = moet(d.bestelling && d.bestelling.id, 'de Mall-bestelling');
    for (const actie of acties || []) await c.doe(BOER, '/api/supplier/boerderij/bestelling', { id, actie });
    return id;
  }
  /* Het eigen merk: daar is RTG zelf de verkoper en zet het kantoor de stappen. */
  async function merkvraag(c) {
    const slug = await eens(c.w, 'eigenmerk', async () => {
      const p = (await c.doe('proefklant', '/api/mall/eigen')).producten || [];
      return moet(p[0] && p[0].slug, 'een product van het eigen merk');
    });
    // van een eigen product loopt er een bestelling tegelijk: eerst de vorige afmaken
    for (const b of (await c.doe('proefklant', '/api/mall/bestellingen')).bestellingen || [])
      for (const actie of ['aanvaard', 'klaar', 'afrond']) if ((b.koopbaarIds || []).some(k => String(k).endsWith(slug))) await c.post('/api/office/mall/bestelling', { id: b.id, actie, idem: versSleutel('rond') }, c.tokenVoor('office'));
    return vraagOm(c, '/api/mall/bestel', { slug, aantal: 1, sleutel: versSleutel('merk') });
  }
  async function eigenMerk(c, acties) {
    const d = await c.doe('proefklant', '/api/mall/bestel', await merkvraag(c));
    const id = moet(d.bestelling && d.bestelling.id, 'de bestelling bij het eigen merk');
    for (const actie of acties || []) await c.doe('office', '/api/office/mall/bestelling', { id, actie });
    return id;
  }
  async function retour(c) {
    const ref = await eigenMerk(c, ['aanvaard', 'klaar', 'afrond']);
    const k = ((await c.doe('proefklant', '/api/commerce/retour/bestellingen')).bestellingen || []).find(x => x.orderRef === ref);
    await c.doe('proefklant', '/api/commerce/retour/vraag', { orderRef: ref, koopbaarId: moet(k && k.koopbaarId, 'de bestelling bij de retouren'), grond: 'defect', centen: 750 });
    const r = ((await c.doe('office', '/api/office/mall/bestellingen')).retouren || []).find(x => x.orderRef === ref);
    return moet(r && r.id, 'de retour bij het kantoor');
  }

  /* ---- podium: het proeflid is maker, het tweede proeflid koopt ---- */
  const kanaal = ({ doe, w }) => eens(w, 'podiumkanaal', async () => {
    const d = await doe('proefklant', '/api/podium/kanaal/aanmeld', { naam: 'Proefavond', bio: 'Een pianoconcert', zone: 'evenement' });
    const id = moet(d.kanaal && d.kanaal.id, 'het podiumkanaal');
    await doe(KANTOOR, '/api/office/podium/beslis', { id, besluit: 'goedgekeurd' });
    for (const wie of ['proefklant', 'proefander']) await doe(wie, '/api/pay/oplaad', { centen: 90000 });
    return id;
  });
  const over = (uren) => new Date(Date.now() + uren * 3600000).toISOString();
  async function avond(c, kaartje) {
    const id = await kanaal(c);
    // een avond met verkochte kaartjes verschuift niet: eerst afgelasten wat er nog stond
    await c.post('/api/podium/evenement/af', { idem: versSleutel('af') }, c.tokenVoor('proefklant'));
    await c.doe('proefklant', '/api/podium/evenement/zet', { titel: 'Proefavond ' + versSleutel('av').slice(-5), start: over(72), kaartCenten: 750 });
    if (kaartje) await c.doe('proefander', '/api/podium/kaartje', { id });
    return id;
  }

  /* ---- zorg: een betaalde afspraak bij de eigen aanbieder ---- */
  async function afspraak(c, betaald) {
    await eens(c.w, 'zorgsaldo', () => c.doe('proefklant', '/api/pay/oplaad', { centen: 90000 }));
    const n = c.w.lusAfspraak = (c.w.lusAfspraak || 0) + 1;
    const d = await c.doe('proefklant', '/api/care/boek', { aanbiederId: 'zenith', behandelingId: 'zt1', datum: dag(5 + n), tijd: '10:00' });
    const ref = moet(d.boeking && d.boeking.ref, 'de ref van de afspraak');
    if (betaald) await c.doe('proefklant', '/api/care/betaal', { ref });
    return ref;
  }

  return {
    '/api/mall/land-bestel': maak(async c => ({ strikt: true, als: 'proefklant', ...(await landvraag(c)) })),
    '/api/mall/bestel': maak(async c => ({ strikt: true, als: 'proefklant', ...(await merkvraag(c)) })),
    '/api/mall/bestelling/annuleer': maak(async c => ({ als: 'proefklant', id: await bestelling(c) })),
    '/api/supplier/boerderij/bestelling': maak(async c => ({ als: BOER, id: await bestelling(c), actie: 'aanvaard' })),
    '/api/office/mall/bestelling': maak(async c => ({ als: 'office', id: await eigenMerk(c), actie: 'aanvaard' })),
    '/api/office/mall/retour': maak(async c => ({ als: 'office', id: await retour(c), naar: 'aanvaard' })),
    '/api/podium/evenement/zet': maak(async c => { await kanaal(c); return { als: 'proefklant', titel: 'Proefavond ' + versSleutel('z').slice(-5), start: over(96), kaartCenten: 800 }; }),
    '/api/podium/evenement/af': maak(async c => { await avond(c, true); return { als: 'proefklant' }; }),
    '/api/supplier/care/termijn': maak(async () => ({ als: ZORG, uren: 36 })),
    '/api/supplier/care/terugbetaal': maak(async c => ({ als: ZORG, ref: await afspraak(c, true) })),
    '/api/care/annuleer': maak(async c => ({ als: 'proefklant', ref: await afspraak(c, true) })),
    '/api/care/betaal': maak(async c => ({ als: 'proefklant', ref: await afspraak(c, false) }))
  };
};
