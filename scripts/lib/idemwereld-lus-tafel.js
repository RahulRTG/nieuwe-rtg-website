/* Een tafel in de zaak: een open rekening met een gerecht erop, een gezelschap met
   stoelen en een gang die de keuken in gaat. En de zakelijke en eigen post van RTMail,
   want ook daar vraagt elke handeling een bericht dat er echt ligt. */
'use strict';
const { keten, moet } = require('./idemlus');
const ZAAK = 'zaak:KIKUNOI', H = '/api/supplier/horeca/';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const uit = {};
  const zet = (pad, fn, als = ZAAK) => { uit[pad] = maak(async c => ({ als, ...(await fn(c)) })); };
  const z = (c, pad, lijf) => c.doe(ZAAK, H + pad, lijf);
  const leeg = async (c) => {
    const d = await z(c, 'rekening/open', { tafel: 'P' + versSleutel('t').slice(-6), naam: 'Proeftafel' });
    return { rekeningId: moet((d.rekening && d.rekening.id) || d.id, 'de rekening') };
  };
  const REGEL = { naam: 'Proefgerecht', centen: 1800, aantal: 1, gang: 1 };
  const gedekt = async (c) => { const r = await leeg(c); await z(c, 'rekening/regel', { ...r, ...REGEL }); return r; };
  const gang = async (c) => ({ ...(await gedekt(c)), gang: 1 });
  const stappen = (...paden) => async (c) => { const g = await gang(c); for (const p of paden) await z(c, p, g); return g; };

  zet(H + 'rekening', gedekt);
  zet(H + 'gezelschap', gedekt);
  zet(H + 'rekening/regel', async c => ({ ...(await leeg(c)), ...REGEL }));
  zet(H + 'betaal', async c => ({ ...(await gedekt(c)), wijze: 'contant' }));
  zet(H + 'fooi', async c => ({ ...(await gedekt(c)), bedrag: 6 }));
  zet(H + 'korting', async c => ({ ...(await gedekt(c)), reden: 'proef', centen: 100 }));
  zet(H + 'oninbaar', async c => ({ ...(await gedekt(c)), reden: 'gast vertrok zonder te betalen' }));
  zet(H + 'rekening/splits', async c => ({ ...(await gedekt(c)), perPersoon: 2 }));
  zet(H + 'rekening/verplaats', async c => ({ ...(await gedekt(c)), naarTafel: 'V' + versSleutel('v').slice(-6) }));
  zet(H + 'rekening/voeg-samen', async c => ({ ...(await gedekt(c)), metId: (await gedekt(c)).rekeningId }));
  zet(H + 'gezelschap/stoel', async c => ({ ...(await gedekt(c)), handle: 'bij het raam' }));
  const gezeten = async (c) => { const r = await gedekt(c); await z(c, 'gezelschap/stoel', { ...r, handle: 'bij het raam' }); return r; };
  zet(H + 'gezelschap/stoel/weg', async c => ({ ...(await gezeten(c)), nr: 1 }));
  zet(H + 'rekening/verdeel', async c => ({ ...(await gezeten(c)), wijze: 'gelijk' }));
  zet(H + 'gang/vrij', gang);
  /* De pas geeft een gang pas uit als de keuken elk bord klaar meldt. */
  const klaar = async (c) => {
    const g = await stappen('gang/vrij')(c);
    const d = await z(c, 'rekening', g), r = d.rekening || d;
    for (const regel of r.regels || []) await z(c, 'keuken/stand', { rekeningId: g.rekeningId, regelId: regel.id, stand: 'klaar' });
    return g;
  };
  const gepakt = async (c) => { const g = await klaar(c); await z(c, 'pas/pak', g); return g; };
  zet(H + 'pas/pak', klaar);
  for (const pad of ['los', 'uit']) zet(H + 'pas/' + pad, gepakt);

  /* ---- post die er echt ligt ---- */
  const L = '/api/member/rtmail/', S = '/api/supplier/rtmail/', ZENDER = 'zaak:MKKX';
  const adres = async (c, als, basis) => { const d = await c.doe(als, basis + 'inbox'); return moet(d.adres || (d.adressen || [])[0], 'het adres van ' + als); };
  const bericht = (als, basis) => async (c) => {
    const onderwerp = 'Proefpost ' + versSleutel('m').slice(-8);
    await c.doe(ZENDER, S + 'stuur', { naar: await adres(c, als, basis), onderwerp, tekst: 'Is er zaterdag plek voor twee?' });
    const d = await c.doe(als, basis + 'inbox'), lijst = d.berichten || d.inbox || [];
    return { id: moet((lijst.find(m => m.onderwerp === onderwerp) || {}).id, 'het bericht in de inbox') };
  };
  for (const [als, basis] of [['proefklant', L], [ZAAK, S]]) {
    const post = bericht(als, basis);
    for (const pad of ['draad', 'hulp']) zet(basis + pad, post, als);
    zet(basis + 'antwoord', async c => ({ ...(await post(c)), tekst: 'Ja, dat kan. Tot zaterdag.' }), als);
    zet(basis + 'etiket', async c => ({ ...(await post(c)), label: 'Belangrijk' }), als);
    zet(basis + 'ster', async c => ({ ...(await post(c)), aan: true }), als);
    zet(basis + 'verplaats', async c => ({ ...(await post(c)), map: 'archief' }), als);
    zet(basis + 'sluimer', async c => ({ ...(await post(c)), tot: new Date(Date.now() + 7200000).toISOString() }), als);
  }
  return uit;
};
