/* De Foundation-lussen: vrijwilliger worden, uren melden en stoppen
   (rtfos/vrijwilligerlus.js) en een opvangplek vragen, toezeggen, terugnemen en
   afronden (rtfos/opvang.js). Met een EIGEN stad: de stad van ./wereld-rtfos.js
   blijft van de wereldwacht. */
'use strict';
const { keten, eens, moet } = require('./idemlus');
const LAND = 'boardroom', IK = 'proefklant';
const WAAROM = 'Ik wil graag helpen bij de huiswerkklas.';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const o = (c, pad, lijf, wie = LAND) => c.doe(wie, '/api/rtfos/' + pad, lijf);
  const stad = (c) => eens(c.w, 'lusstad', async () => {
    const s = await o(c, 'stad/maak', { naam: 'RTF Lusstad', land: 'Nederland' });
    const id = moet(s.stad && s.stad.id, 'de stadsafdeling');
    await o(c, 'stad/status', { id, status: 'actief' });
    for (const vlag of ['volunteer_management', 'youth_programs', 'events', 'individual_cases']) await o(c, 'stad/module', { id, vlag, aan: true });
    return id;
  });

  /* ---- vrijwilliger: een lid heeft per stad een lopend dossier ---- */
  async function dossier(c, stap) {
    const s = await stad(c);
    for (const d of (await o(c, 'vrijwilliger-mijn', {}, IK)).dossiers || []) if (d.kanStoppen) await o(c, 'vrijwilliger-mijn/stop', { id: d.id }, IK);
    if (stap === 'geen') return { stad: s };
    const d = await o(c, 'vrijwilliger-mijn/aanmelden', { stad: s, waarom: WAAROM, beschikbaar: ['za'] }, IK);
    const id = moet(d.dossier && d.dossier.id, 'het vrijwilligersdossier');
    if (stap === 'aangemeld') return { stad: s, id };
    await o(c, 'vrijwilliger/besluit', { id, besluit: 'aannemen' });
    if (stap === 'uren') await o(c, 'vrijwilliger-mijn/uren', { id, uren: 3 }, IK);
    return { stad: s, id };
  }

  /* ---- opvang: een zaak, een voorziening en een aanbieder ---- */
  const aanbieder = (c) => eens(c.w, 'opvangaanbieder', async () => {
    const s = await stad(c);
    const p = moet((await o(c, 'partner/maak', { stad: s, naam: 'Veilige Nacht' })).partner, 'de opvangpartner');
    await o(c, 'partner/zet', { id: p.id, bevoegdheden: ['opvang'] });
    await o(c, 'partner/document', { id: p.id, soort: 'overeenkomst', naam: 'Samenwerking' });
    await o(c, 'partner/status', { id: p.id, status: 'actief' });
    const v = (await o(c, 'opvang/voorziening/maak', { partnerId: p.id, naam: 'Nachtopvang Centrum', soort: 'nachtopvang' })).voorziening;
    const plek = moet(v && v.id, 'de opvangvoorziening');
    await o(c, 'portaal/partner/opvang/capaciteit', { code: p.code, voorzieningId: plek, beschikbaar: 90,
      geldigTot: new Date(Date.now() + 20 * 3600000).toISOString() }, IK);
    return { code: p.code, plek, partnerId: p.id };
  });
  async function opvang(c, stap) {
    const a = await aanbieder(c), s = await stad(c);
    const z = moet((await o(c, 'bescherming/open', { stad: s, aanleiding: 'dakloos', wat: 'Zoekt een plek voor vannacht.' })).zaak, 'de beschermingszaak');
    await o(c, 'bescherming/veiligheid', { id: z.id, nuVeilig: true, kanMeekijken: false });
    for (const naar of ['minimaal', 'toestemming']) await o(c, 'bescherming/stand', { id: z.id, naar });
    await o(c, 'bescherming/toestemming', { id: z.id, ontvanger: 'Veilige Nacht', tekst: 'Mag weten dat ik een plek zoek.' });
    await o(c, 'bescherming/stand', { id: z.id, naar: 'stabilisatie' });
    const vraag = { zaakId: z.id, voorzieningId: a.plek, financiering: 'niet_vereist' };
    if (stap === 'zaak') return { ...a, vraag };
    const r = (await o(c, 'opvang/aanvraag', { ...vraag, idempotentie: versSleutel('opvang') })).reservering;
    const id = moet(r && r.id, 'de opvangaanvraag');
    if (stap === 'aanvraag') return { ...a, id };
    await o(c, 'portaal/partner/opvang/besluit', { code: a.code, id, accepteer: true }, IK);
    if (stap === 'aangekomen') await o(c, 'portaal/partner/opvang/aankomst', { code: a.code, id }, IK);
    return { ...a, id };
  }
  const P = '/api/rtfos/portaal/partner/opvang';

  return {
    '/api/rtfos/vrijwilliger-mijn/aanmelden': maak(async c => ({ als: IK, stad: (await dossier(c, 'geen')).stad, waarom: WAAROM })),
    '/api/rtfos/vrijwilliger-mijn/zet': maak(async c => ({ strikt: true, als: IK, id: (await dossier(c, 'actief')).id, talen: ['Frans'], rijbewijs: true })),
    '/api/rtfos/vrijwilliger-mijn/uren': maak(async c => ({ als: IK, id: (await dossier(c, 'actief')).id, uren: 3 })),
    '/api/rtfos/vrijwilliger-mijn/stop': maak(async c => ({ als: IK, id: (await dossier(c, 'aangemeld')).id })),
    '/api/rtfos/vrijwilliger/besluit': maak(async c => ({ als: LAND, id: (await dossier(c, 'aangemeld')).id, besluit: 'aannemen' })),
    '/api/rtfos/vrijwilliger/uren-weiger': maak(async c => {
      const d = await dossier(c, 'uren');
      const v = ((await o(c, 'vrijwilligers', { stad: d.stad })).vrijwilligers || []).find(x => x.id === d.id);
      return { als: LAND, id: d.id, meldingId: moet(v && v.gemeldeUren[0] && v.gemeldeUren[0].id, 'de gemelde uren'), reden: 'Die dag was er geen dienst.' };
    }),
    '/api/rtfos/portaal/vrijwilliger/stop': maak(async c => {
      const v = (await o(c, 'vrijwilliger/maak', { stad: await stad(c), naam: 'Saskia V.' })).vrijwilliger;
      await o(c, 'vrijwilliger/zet', { id: moet(v && v.id, 'de vrijwilliger'), status: 'actief' });
      return { als: IK, code: moet((await o(c, 'vrijwilliger/code', { id: v.id })).code, 'de vrijwilligerscode') };
    }),
    '/api/rtfos/opvang/voorziening/maak': maak(async c => {
      return { als: LAND, partnerId: (await aanbieder(c)).partnerId, naam: 'Tweede opvang', soort: 'nachtopvang' };
    }),
    '/api/rtfos/opvang/aanvraag': maak(async c => ({ als: LAND, ...(await opvang(c, 'zaak')).vraag, idempotentie: versSleutel('opvang') })),
    '/api/rtfos/opvang/intrek': maak(async c => ({ als: LAND, id: (await opvang(c, 'aanvraag')).id, reden: 'Er is familie gevonden.' })),
    '/api/rtfos/opvang/afronden': maak(async c => ({ als: LAND, id: (await opvang(c, 'aangekomen')).id, uitkomst: 'Heeft een eigen kamer.' })),
    [P + '/capaciteit']: maak(async c => { const a = await aanbieder(c); return { als: IK, code: a.code, voorzieningId: a.plek, beschikbaar: 90, geldigTot: new Date(Date.now() + 18 * 3600000).toISOString() }; }),
    [P + '/besluit']: maak(async c => { const a = await opvang(c, 'aanvraag'); return { als: IK, code: a.code, id: a.id, accepteer: true }; }),
    [P + '/terug']: maak(async c => { const a = await opvang(c, 'toegezegd'); return { als: IK, code: a.code, id: a.id, reden: 'De verwarming is stuk.' }; }),
    [P + '/aankomst']: maak(async c => { const a = await opvang(c, 'toegezegd'); return { als: IK, code: a.code, id: a.id }; })
  };
};
