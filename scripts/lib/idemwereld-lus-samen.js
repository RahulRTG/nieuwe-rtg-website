/* Samen reizen en samen spelen. Het reisbureau zet een reis klaar, het lid eist hem op
   en vraagt een reisgenoot; en twee leden zitten samen aan een bord. De reis is per
   meting nieuw: een gezelschap onthoudt opgaven, opties en instemming. */
'use strict';
const { keten, eens, moet, dag } = require('./idemlus');
const IK = 'proefklant', ANDER = 'proefander', BUREAU = 'boardroom';
const G = '/api/reis/gezelschap', P = '/api/member/spel/';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const uit = {};
  const zet = (pad, fn, als = IK) => { uit[pad] = maak(async c => ({ als, ...(await fn(c)) })); };
  const naamVan = (c, wie) => eens(c.w, 'codenaam:' + wie, async () =>
    moet((await c.doe(wie, '/api/pay/overzicht')).codenaam, 'de codenaam van ' + wie));

  /* Onderdelen die op elkaar aansluiten worden een en dezelfde reis; elke meting
     krijgt daarom een eigen week. */
  let week = 0;
  const reis = async (c) => {
    const van = 40 + 14 * week++;
    const titel = 'Casa Proef ' + versSleutel('r').slice(-8);
    const d = await c.doe(BUREAU, '/api/office/reisbureau/klaarzetten', { onderdelen: [
      { soort: 'verblijf', titel, bestemming: 'Ibiza', van: dag(van), tot: dag(van + 5), kenmerk: 'QQ1234', herkomst: 'document' }] });
    await c.doe(IK, '/api/reis/uitnodiging/eisop', { code: moet(String(d.link || '').split('code=')[1], 'de reiscode') });
    const mijn = (await c.doe(IK, '/api/reis/reizen')).reizen || [];
    return { reis: moet((mijn.find(r => JSON.stringify(r).includes(titel)) || {}).id, 'de reis') };
  };
  const gevraagd = async (c) => {
    const r = await reis(c);
    const d = await c.doe(IK, G + '/nodig-uit', { ...r, codenaam: await naamVan(c, ANDER), rol: 'reisgenoot' });
    return { r, id: moet(d.lid && d.lid.id, 'de uitnodiging') };
  };
  const samen = async (c) => { const { r, id } = await gevraagd(c); await c.doe(ANDER, G + '/antwoord', { id, ja: true }); return r; };
  for (const pad of ['', '/reis', '/tijdlijn', '/beleid', '/opgave', '/opgave/voortgang', '/opties']) zet(G + pad, samen);
  zet(G + '/nodig-uit', async c => ({ ...(await reis(c)), codenaam: await naamVan(c, ANDER), rol: 'reisgenoot' }));
  zet(G + '/antwoord', async c => ({ id: (await gevraagd(c)).id, ja: true }), ANDER);
  zet(G + '/weg', async c => ({ id: (await gevraagd(c)).id }));
  zet(G + '/schrijf', async c => ({ ...(await samen(c)), tekst: 'Ik neem de zonnebrand mee.' }));
  zet(G + '/aangekomen', samen);
  zet(G + '/beleid/zet', async c => ({ ...(await samen(c)), veld: 'aankomst', aan: false }));
  const OPGAVE = { plafond: 150000 };
  zet(G + '/opgave/zet', async c => ({ ...(await samen(c)), opgave: OPGAVE }));
  const opgegeven = async (c) => { const r = await samen(c); for (const wie of [IK, ANDER]) await c.doe(wie, G + '/opgave/zet', { ...r, opgave: OPGAVE }); return r; };
  zet(G + '/opgave/wis', opgegeven);
  const VILLA = { titel: 'Villa aan zee', prijsPP: 100000, van: dag(60), tot: dag(64), kenmerken: ['strand'] };
  const metOptie = async (c) => {
    const r = await opgegeven(c), d = await c.doe(IK, G + '/opties/zet', { ...r, optie: VILLA });
    return { r, optie: moet(d.optie && d.optie.id, 'de optie') };
  };
  zet(G + '/opties/zet', async c => ({ ...(await samen(c)), optie: VILLA }));
  zet(G + '/opties/wis', async c => { const { r, optie } = await metOptie(c); return { ...r, id: optie }; });
  const voorgelegd = async (c) => {
    const { r, optie } = await metOptie(c);
    await c.doe(IK, G + '/voorstel/leg', { ...r, optie });
    const d = await c.doe(ANDER, G + '/opties', r), v = (d.groep && d.groep.voorlegging) || {};
    return { r, v };
  };
  zet(G + '/voorstel/leg', async c => { const { r, optie } = await metOptie(c); return { ...r, optie }; });
  zet(G + '/voorstel/trek', async c => (await voorgelegd(c)).r);
  const stem = async (c) => { const { r, v } = await voorgelegd(c); return { ...r, versie: moet(v.versie, 'de versie van het voorstel'), vingerafdruk: v.vingerafdruk, ja: true }; };
  zet(G + '/instem', stem, ANDER);
  zet(G + '/instem/terug', async c => { const s = await stem(c); await c.doe(ANDER, G + '/instem', s); return { reis: s.reis }; }, ANDER);

  /* ---- een potje schaak ---- */
  const uitgenodigd = async (c) => {
    const d = await c.doe(IK, P + 'nieuw', { soort: 'schaak', codenamen: [await naamVan(c, ANDER)] });
    return { id: moet(d.id || (d.potje && d.potje.id), 'het potje') };
  };
  /* Praten aan het bord mag alleen met wie u buiten het spel ook kunt bereiken. */
  const vriend = (c) => eens(c.w, 'vriend', async () => {
    const naam = await naamVan(c, ANDER);
    for (const wie of [IK, ANDER]) await c.doe(wie, '/api/member/connections');
    const zoek = (await c.doe(IK, '/api/member/find', { q: naam })).results || [];
    const key = moet((zoek.find(r => r.codename === naam) || {}).key, 'de sleutel van het andere lid');
    const d = await c.doe(IK, '/api/member/connect', { key });
    if (d.status !== 'connected') {
      const mij = ((await c.doe(ANDER, '/api/member/connections')).requests || [])[0];
      await c.doe(ANDER, '/api/member/connect/respond', { key: moet(mij && mij.key, 'het vriendverzoek'), action: 'accept' });
    }
    return key;
  });
  const bezig = async (c) => { const p = await uitgenodigd(c); await c.doe(ANDER, P + 'antwoord', { ...p, akkoord: true }); return p; };
  zet(P + 'antwoord', async c => ({ ...(await uitgenodigd(c)), akkoord: true }), ANDER);
  const onderVrienden = async (c) => { await vriend(c); return bezig(c); };
  for (const pad of ['staat', 'opgeven', 'projectie-open']) zet(P + pad, bezig);
  zet(P + 'praat', onderVrienden);
  zet(P + 'praat-stuur', async c => ({ ...(await onderVrienden(c)), tekst: 'Mooie opening.' }));
  zet(P + 'rahul', async c => ({ ...(await bezig(c)), vraag: 'Hoe loopt een paard?' }));
  zet(P + 'projectie-sluit', async c => { const p = await bezig(c); await c.doe(IK, P + 'projectie-open', p); return p; });
  /* Een verloop bestaat pas als er gezet is. */
  const klaar = async (c) => {
    const p = await bezig(c);
    await c.doe(IK, P + 'zet', { ...p, zet: { van: 52, naar: 36 } });
    await c.doe(ANDER, P + 'zet', { ...p, zet: { van: 12, naar: 28 } });
    await c.doe(IK, P + 'opgeven', p);
    return p;
  };
  zet(P + 'zet', async c => ({ ...(await bezig(c)), zet: { van: 52, naar: 36 } }));
  for (const pad of ['replay', 'nabespreking']) zet(P + pad, klaar);
  zet(P + 'naspelen', async c => ({ ...(await klaar(c)), stap: 0 }));

  /* ---- het gesprek tussen die twee vrienden ---- */
  const Q = '/api/comm/';
  const gesprek = async (c) => {
    const d = await c.doe(IK, Q + 'begin', { met: await vriend(c) });
    return { id: moet(d.id || (d.gesprek && d.gesprek.id), 'het gesprek') };
  };
  const bericht = async (c) => {
    const g = await gesprek(c), tekst = 'Donderdag eten? ' + versSleutel('q').slice(-8);
    const d = await c.doe(IK, Q + 'stuur', { ...g, tekst });
    return { ...g, berichtId: moet(((((d.gesprek || {}).berichten) || []).find(b => b.tekst === tekst) || {}).id, 'het bericht') };
  };
  zet(Q + 'begin', async c => ({ met: await vriend(c) }));
  for (const pad of ['gesprek', 'lees', 'typt', 'por']) zet(Q + pad, gesprek);
  zet(Q + 'stuur', async c => ({ ...(await gesprek(c)), tekst: 'Zullen we donderdag eten?' }));
  zet(Q + 'concept', async c => ({ ...(await gesprek(c)), tekst: 'Prima, ik reserveer' }));
  zet(Q + 'vlag', async c => ({ ...(await gesprek(c)), vlag: 'stil', aan: true }));
  zet(Q + 'ai', async c => { const { id } = await bericht(c); return { id, taak: 'samenvat' }; });
  zet(Q + 'wijzig', async c => ({ ...(await bericht(c)), tekst: 'Vrijdag eten?' }));
  zet(Q + 'wis', bericht);
  zet(Q + 'reactie', async c => ({ ...(await bericht(c)), teken: '\u{1F44D}' }), ANDER);
  return uit;
};
