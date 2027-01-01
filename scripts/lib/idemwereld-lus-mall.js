/* De Mall van een lid: verlanglijsten, het hartje, een vraag aan de winkels en de
   drie bibliotheken (apps, reisgidsen, RTFoundation). De bestelling met haar
   terugweg staat al in ./idemwereld-lus-markt.js. */
'use strict';
const { keten, moet, eens, dag } = require('./idemlus');
const IK = 'proefklant', ZAAK = 'zaak:KIKUNOI', M = '/api/mall/';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const uit = {};
  const zet = (pad, fn) => { uit[M + pad] = maak(async c => ({ als: IK, ...(await fn(c)) })); };

  const aanbod = c => eens(c.w, 'mall-aanbod', async () => {
    const d = await c.doe(IK, M + 'zoek', { per: 20 });
    return moet(((d.items || d.aanbod || d.treffers || [])[0] || {}).id, 'iets in de etalage');
  });
  const lijst = async (c) => {
    const d = await c.doe(IK, M + 'lijst/nieuw', { naam: 'Zomer ' + versSleutel('l').slice(-6) });
    return moet((d.lijst || {}).id, 'de lijst');
  };
  const gevuld = async (c) => {
    const regel = { id: await lijst(c), aanbodId: await aanbod(c) };
    await c.doe(IK, M + 'lijst/voegtoe', regel);
    return regel;
  };
  zet('lijst', async c => ({ id: await lijst(c) }));
  zet('lijst/zet', async c => ({ id: await lijst(c), naam: 'Najaar op Ibiza' }));
  zet('lijst/weg', async c => ({ id: await lijst(c) }));
  zet('lijst/voegtoe', async c => ({ id: await lijst(c), aanbodId: await aanbod(c) }));
  zet('lijst/regel-weg', gevuld);
  zet('bewaar', async c => ({ aanbodId: await aanbod(c) }));
  zet('land', async () => ({ code: 'CANFERRER' }));
  zet('concierge', async () => ({ vraag: 'scooter huren op Ibiza' }));
  zet('collectie', async (c) => {
    // het kantoor stelt samen uit de hele etalage; een zaak alleen uit haar eigen aanbod
    const winkel = (await c.doe(IK, M + 'zoek', { per: 20 })).items || [];
    await c.doe('boardroom', '/api/office/mall/collectie/zet', { soort: 'collectie', titel: 'Zomer op Ibiza', van: dag(-1), tot: dag(20), regels: winkel.slice(0, 2).map(x => x.id) });
    const d = await c.doe(IK, M + 'collecties');
    return { id: moet(((d.collecties || [])[0] || {}).id, 'een lopende collectie') };
  });

  /* ---- een vraag aan de winkels: pas met een reactie valt er iets te kiezen ---- */
  const VRAAG = { wat: 'Diner voor zes op vrijdag', verdieping: 'eten', plek: 'Ibiza' };
  const vraag = async c => moet((await c.doe(IK, M + 'aanvraag', { ...VRAAG, sleutel: versSleutel('v') })).aanvraag, 'de aanvraag');
  zet('aanvraag', async () => ({ ...VRAAG, sleutel: versSleutel('v') }));
  zet('aanvraag/sluit', async c => { const a = await vraag(c); return { id: a.id, versie: a.versie }; });
  zet('aanvraag/kies', async (c) => {
    const a = await vraag(c);
    const d = await c.doe(ZAAK, '/api/supplier/mall/aanvraag/reageer', { id: a.id, versie: a.versie, tekst: 'Kan om 19 uur', prijs: 90 });
    return { id: a.id, versie: moet(d.aanvraag, 'de reactie').versie, code: 'KIKUNOI' };
  });

  /* ---- de drie bibliotheken ---- */
  for (const bieb of ['apps', 'reis', 'rtf']) {
    const eerste = c => eens(c.w, 'bieb-' + bieb, async () => {
      const d = await c.doe(IK, M + bieb + '/catalogus', {});
      return moet(((d.apps || d.items || d.gidsen || [])[0] || {}).id, 'iets in de bibliotheek ' + bieb);
    });
    zet(bieb + '/installeer', async c => ({ id: await eerste(c) }));
    zet(bieb + '/weg', async c => { const id = await eerste(c); await c.doe(IK, M + bieb + '/installeer', { id }); return { id }; });
    if (bieb === 'reis') zet('reis/lees', async c => ({ id: await eerste(c) }));
  }
  return uit;
};
