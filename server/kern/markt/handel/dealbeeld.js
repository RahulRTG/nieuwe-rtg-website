/* Markt-handel (deelmodule van ./deal.js): wat een deelnemer van een gesprek en zijn deal ziet,
   en zijn postvak. Leest alleen; de deal zelf verandert in ./deal.js en ./dealbetaal.js. */
'use strict';
const S = require('./samenkomst');
const { SAMEN_VERS_MS } = require('../regels');
module.exports = (ctx, { rolIn }) => {
  const { kijk, pk, chatId } = ctx;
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
      magBevestigen: rol === 'verkoper' && !!d.samen && !d.betaald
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
  return { chatPub, postvak };
};
