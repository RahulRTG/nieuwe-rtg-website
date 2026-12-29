/* Markt-handel (deelmodule): de veilige deal (prijs afspreken, GPS bij
   elkaar, factuur, betalen) en het postvak. chatId en sein komen uit de
   chatlaag via de context. Krijgt de gedeelde context een keer bij het
   opstarten vanuit kern/markt/handel.js. */
const S = require('./samenkomst');
const { eigenVeld } = require('../../util');
const tijdzone = require('../../tijdzone');
const hoogstens = require('../../../db/hoogstens');
const { SAMEN_METER, SAMEN_VERS_MS } = require('../regels');
module.exports = (ctx) => {
  const { save, haversine, store, kijk, nu, pk, vind } = ctx;
  const { chatId, sein } = ctx;
  /* ---------- veilig samen betalen (GPS bij elkaar -> factuur -> Apple Pay) ----------
     De koper betaalt de verkoper pas nadat ze fysiek samen zijn: beide delen bij
     de overhandiging hun locatie; zijn die dichtbij en vers, dan komt er een
     factuur en kan de koper via zijn account betalen (Apple Pay). Zo is er geen
     vooruitbetaling op afstand mogelijk. */
  function chatMet(cid) { return eigenVeld(store().chats, cid) || null; }
  function isDeelnemer(chat, partij) { return pk(partij) === pk(chat.koper) || pk(partij) === pk(chat.verkoper); }
  function rolIn(chat, partij) { return pk(partij) === pk(chat.verkoper) ? 'verkoper' : 'koper'; }

  // Prijs afspreken (of bijstellen). Elke deelnemer mag het bedrag zetten; de
  // andere ziet het en stemt in door verder te gaan naar de overhandiging.
  function dealVoorstel(cid, partij, bedrag) {
    const chat = chatMet(cid);
    if (!chat) return { error: 'Gesprek niet gevonden.', status: 404 };
    if (!isDeelnemer(chat, partij)) return { error: 'Dit gesprek is niet van jou.', status: 403 };
    const ad = vind(chat.adId);
    const b = Math.max(0, Math.round(Number(bedrag) || (ad ? ad.prijs : 0)));
    if (b <= 0) return { error: 'Vul een bedrag in om af te spreken.', status: 400 };
    const oud = chat.deal || {};
    chat.deal = { bedrag: b, status: 'afgesproken', door: rolIn(chat, partij),
      wacht: null, gedeeld: {}, samen: false, factuur: null, betaald: false, methode: null, at: nu() };
    if (oud.betaald) chat.deal = oud; // een afgeronde betaling niet overschrijven
    chat.berichten.push({ van: pk(partij), naam: rolIn(chat, partij) === 'verkoper' ? chat.verkoper.naam : chat.koper.naam, tekst: 'Prijs afgesproken: € ' + b + '. Betalen kan zodra jullie samen zijn.', at: nu(), systeem: true });
    save();
    const ander = pk(partij) === pk(chat.koper) ? chat.verkoper : chat.koper;
    sein(ander, { icon: 'rechterhand', title: 'Prijs afgesproken', body: '€ ' + b + ' voor "' + (chat.adTitel || '').slice(0, 30) + '"' });
    return { ok: true, chat: chatPub(chat, partij) };
  }

  // "Ik ben hier": deel je locatie bij de overhandiging. Zijn beide locaties
  // dichtbij en vers, dan zijn jullie 'samen' en komt de factuur vrij.
  function dealHier(cid, partij, lat, lng) {
    const chat = chatMet(cid);
    if (!chat) return { error: 'Gesprek niet gevonden.', status: 404 };
    if (!isDeelnemer(chat, partij)) return { error: 'Dit gesprek is niet van jou.', status: 403 };
    if (!chat.deal || !chat.deal.bedrag) return { error: 'Spreek eerst een prijs af.', status: 400 };
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return { error: 'We konden je locatie niet lezen. Zet locatie aan.', status: 400 };
    /* Een wachtend punt en daarna de uitkomst, nooit twee punten op de chat
       (NAVIGATIE.md N21, ./samenkomst.js). Al samen: een nieuw punt heeft geen doel. */
    if (chat.deal.samen) return { ok: true, chat: chatPub(chat, partij), samen: true, afstand: chat.deal.afstand };
    const nuMs = Date.now();
    S.vervalAlle(store().chats, nuMs, SAMEN_VERS_MS);
    const uit = S.samenMeld(chat.deal, rolIn(chat, partij), Number(lat), Number(lng),
      { nuMs, versMs: SAMEN_VERS_MS, samenMeter: SAMEN_METER, haversine });
    const afstand = uit.afstand;
    if (uit.samen && !chat.deal.betaald && !chat.deal.samen) {
      chat.deal.samen = true;
      chat.deal.status = 'samen';
      chat.deal.factuur = maakFactuur(chat);
      const ander = pk(partij) === pk(chat.koper) ? chat.verkoper : chat.koper;
      sein(ander, { icon: 'gps', title: 'Jullie zijn samen', body: 'De factuur staat klaar; de koper kan nu betalen.' });
    }
    chat.deal.afstand = afstand;
    save();
    return { ok: true, chat: chatPub(chat, partij), samen: !!chat.deal.samen, afstand };
  }

  function maakFactuur(chat) {
    const m = store();
    m.teller = (m.teller || 0) + 1;
    const jaar = tijdzone.jaarIn(), nummer = 'SAL-' + jaar + '-' + String(m.teller).padStart(6, '0');
    // twee deals die op hetzelfde moment rond komen, telden allebei vanaf dezelfde stand
    hoogstens.eenKeer('markt', (deel, k) => (k === 'chats' ? Object.values(deel || {}).map(c => c && c.deal && c.deal.factuur) : null), 'nummer', nummer);
    return {
      nummer,
      bedrag: chat.deal.bedrag, verkoper: chat.verkoper.naam, koper: chat.koper.naam,
      omschrijving: chat.adTitel || 'Marktplaats-aankoop', at: nu()
    };
  }

  // De koper betaalt de verkoper: via de betaalwaarheid, in ./dealbetaal.js
  function dealBetaal(...a) { return betaalDeel.dealBetaal(...a); }

  function dealPub(chat, kijker) {
    const d = chat.deal;
    if (!d) return null;
    const rol = rolIn(chat, kijker);
    const nuMs = Date.now(), ander = rol === 'koper' ? 'verkoper' : 'koper';
    return {
      bedrag: d.bedrag, status: d.status, rol,
      ikGedeeld: S.gedeeldVers(d, rol, nuMs, SAMEN_VERS_MS),
      anderGedeeld: S.gedeeldVers(d, ander, nuMs, SAMEN_VERS_MS), samen: !!d.samen,
      afstand: d.afstand != null ? d.afstand : null,
      factuur: d.factuur || null, betaald: !!d.betaald, methode: d.methode || null,
      magBetalen: rol === 'koper' && !!d.samen && !d.betaald
    };
  }
  function chatPub(chat, kijker) {
    const kijkerKey = pk(kijker);
    return {
      id: chatId(chat.adId, pk(chat.koper)), adId: chat.adId, adTitel: chat.adTitel,
      metNaam: kijkerKey === pk(chat.koper) ? chat.verkoper.naam : chat.koper.naam,
      rol: rolIn(chat, kijker),
      berichten: chat.berichten.map(b => ({ mijn: b.van === kijkerKey, naam: b.naam, tekst: b.tekst, at: b.at, let: !!b.let, systeem: !!b.systeem })),
      deal: dealPub(chat, kijker)
    };
  }
  function postvak(partij) {
    const key = pk(partij);
    return Object.values(kijk().chats) // openen legt geen marktplaats aan
      .filter(c => pk(c.koper) === key || pk(c.verkoper) === key)
      .sort((a, b) => String(b.laatst || b.at).localeCompare(String(a.laatst || a.at)))
      .map(c => ({
        id: chatId(c.adId, pk(c.koper)), adId: c.adId, adTitel: c.adTitel,
        metNaam: key === pk(c.koper) ? c.verkoper.naam : c.koper.naam,
        laatste: (c.berichten[c.berichten.length - 1] || {}).tekst || '', laatst: c.laatst || c.at,
        rol: key === pk(c.koper) ? 'koper' : 'verkoper',
        deal: c.deal ? { status: c.deal.status, bedrag: c.deal.bedrag, samen: !!c.deal.samen, betaald: !!c.deal.betaald } : null
      }));
  }
  /* Een keer gebouwd, na chatPub: de afhandelaar van de betaalwaarheid hoort bij
     het opstarten geregistreerd te zijn, niet pas bij de eerste betaling. */
  const betaalDeel = require('./dealbetaal')(ctx, { chatMet, isDeelnemer, rolIn, chatPub });
  return { postvak, chatPub, dealVoorstel, dealHier, dealBetaal };
};
