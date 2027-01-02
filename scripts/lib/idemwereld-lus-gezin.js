/* Twee gezinnen op de RTFoundation: het ene biedt iets aan op Markt, het andere
   reageert. En de documentenkast van het gezin. Een gezin opent zijn deur met code
   en token in het lijf, dus die reizen hier mee in plaats van een rol. */
'use strict';
const { keten, eens, moet, Ketenbreuk } = require('./idemlus');
const ZAAK = 'zaak:KIKUNOI';
const PLEK = { lat: 38.908, lng: 1.432 };

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const uit = {};
  /* De gezinsdeur leest het token uit het lijf, maar een sessiekop wint. Daarom
     lopen deze stappen zonder kop: een ledensessie opent geen gezin. */
  const thuis = async (c, pad, lijf) => {
    const r = await c.post(pad, { idem: versSleutel('gezin'), ...lijf });
    if (!r || r.status !== 200 || !r.data || r.data.error) throw new Ketenbreuk(pad + ' gaf ' + (r && r.status) + ': ' + ((r && r.data && r.data.error) || 'geen antwoord'));
    return r.data;
  };
  const gezin = (c, naam) => eens(c.w, 'lusgezin:' + naam, async () => {
    const g = await thuis(c, '/api/foundation/gezin/maak', { gezinsnaam: 'Proef' + naam, naam: 'Ouder', pin: '1357' });
    return { code: moet(g.code || g.gezinscode, 'de gezinscode'), token: moet(g.token, 'het gezinstoken') };
  });
  const F = '/api/foundation/markt/', S = '/api/supplier/markt/', K = '/api/rtf/kantoorpakket/';
  const WAAR = { akkoord: true, titel: 'Houten loopfietsje', beschrijving: 'Mooi houten loopfietsje, weinig gebruikt.', categorie: 'kids', staat: 'gebruikt', prijs: 40 };
  const als = async (c, naam, lijf) => ({ ...(await gezin(c, naam)), ...lijf });
  const zet = (pad, fn) => { uit[pad] = maak(fn); };
  const ad = async (c) => {
    const d = await thuis(c, F + 'plaats', await als(c, 'verkoper', WAAR));
    return moet(d.id || (d.ad && d.ad.id), 'de advertentie');
  };
  const reageer = async (c, id) => {
    const d = await thuis(c, F + 'reageer', await als(c, 'koper', { id, tekst: 'Is het fietsje er nog?' }));
    return moet(d.chatId || (d.chat && d.chat.id), 'het gesprek');
  };
  const gesprek = async (c) => reageer(c, await ad(c));
  const voorstel = async (c) => { const chatId = await gesprek(c); await thuis(c, F + 'deal/voorstel', await als(c, 'verkoper', { chatId, bedrag: 40 })); return chatId; };

  zet(F + 'plaats', c => als(c, 'verkoper', WAAR));
  zet(F + 'status', async c => als(c, 'verkoper', { id: await ad(c), status: 'gereserveerd' }));
  zet(F + 'verwijder', async c => als(c, 'verkoper', { id: await ad(c) }));
  zet(F + 'detail', async c => als(c, 'koper', { id: await ad(c) }));
  zet(F + 'meld', async c => als(c, 'koper', { id: await ad(c), reden: 'lijkt nep' }));
  zet(F + 'reageer', async c => als(c, 'koper', { id: await ad(c), tekst: 'Is het fietsje er nog?' }));
  zet(F + 'chat', async c => als(c, 'koper', { chatId: await gesprek(c) }));
  zet(F + 'antwoord', async c => als(c, 'verkoper', { chatId: await gesprek(c), tekst: 'Ja hoor, kom maar langs.' }));
  zet(F + 'deal/voorstel', async c => als(c, 'verkoper', { chatId: await gesprek(c), bedrag: 40 }));
  zet(F + 'deal/hier', async c => als(c, 'koper', { chatId: await voorstel(c), ...PLEK, bedrag: 40 }));

  const zaakAd = async (c) => {
    const d = await c.doe(ZAAK, S + 'plaats', WAAR);
    return moet(d.id || (d.ad && d.ad.id), 'de advertentie van de zaak');
  };
  const zaakGesprek = async (c) => reageer(c, await zaakAd(c));
  const zaak = (pad, fn) => zet(S + pad, async c => ({ als: ZAAK, ...(await fn(c)) }));
  zaak('plaats', async () => WAAR);
  zaak('status', async c => ({ id: await zaakAd(c), status: 'gereserveerd' }));
  zaak('verwijder', async c => ({ id: await zaakAd(c) }));
  zaak('chat', async c => ({ chatId: await zaakGesprek(c) }));
  zaak('antwoord', async c => ({ chatId: await zaakGesprek(c), tekst: 'Ja hoor, kom maar langs.' }));
  zaak('deal/voorstel', async c => ({ chatId: await zaakGesprek(c), bedrag: 40 }));
  zaak('deal/hier', async c => {
    const chatId = await zaakGesprek(c);
    await c.doe(ZAAK, S + 'deal/voorstel', { chatId, bedrag: 40 });
    return { chatId, ...PLEK, bedrag: 40 };
  });

  /* ---- de documentenkast van het gezin ---- */
  const doc = (soort) => async (c) => {
    const d = await thuis(c, K + 'maak', await als(c, 'verkoper', { soort, titel: 'Vakantieplan' }));
    return als(c, 'verkoper', { id: moet(d.id, 'het document') });
  };
  const brief = doc('tekst'), formulier = doc('formulier');
  const metTekst = async (c) => { const d = await brief(c); await thuis(c, K + 'bewaar', { ...d, inhoud: { tekst: 'Eerste opzet.' } }); return d; };
  for (const pad of ['open', 'samen', 'weg']) zet(K + pad, brief);
  zet(K + 'bewaar', async c => ({ ...(await brief(c)), inhoud: { tekst: 'Eerste opzet.' } }));
  zet(K + 'ster', async c => ({ ...(await brief(c)), aan: true }));
  zet(K + 'gezin', async c => ({ ...(await brief(c)), rechten: 'lezen' }));
  zet(K + 'fase', async c => ({ ...(await metTekst(c)), naar: 'beoordeling' }));
  zet(K + 'ai', async c => ({ ...(await metTekst(c)), opdracht: 'actiepunten' }));
  zet(K + 'aanwezig', async c => ({ ...(await brief(c)), client: 'venster-a', stand: 'bekijkt' }));
  zet(K + 'opmerking', async c => ({ ...(await brief(c)), tekst: 'Denk aan de kinderstoel.' }));
  zet(K + 'beheer', async c => ({ ...(await brief(c)), classificatie: 'vertrouwelijk' }));
  const tweeKeer = async (c) => {
    const d = await metTekst(c);
    await thuis(c, K + 'bewaar', { ...d, inhoud: { tekst: 'Tweede opzet.' } });
    return { d, v: await thuis(c, K + 'versies', d) };
  };
  zet(K + 'versies', metTekst);
  zet(K + 'terug', async c => { const { d, v } = await tweeKeer(c); return { ...d, nr: 0, herstelVersie: moet(v.herstelVersie, 'de herstelversie') }; });
  zet(K + 'uitslag', formulier);
  zet(K + 'vul', async c => ({ ...(await formulier(c)), antwoorden: ['Ik rijd wel'] }));
  return uit;
};
