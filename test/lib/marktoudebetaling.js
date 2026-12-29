/* Een tweedehandsbetaling die VOOR 29 december 2026 is gestart. RTG start ze niet
   meer (koper en verkoper rekenen onderling af), maar wat nog liep moet goed aflopen:
   dezelfde soort, sleutel, context en hetzelfde slot als toen. */
'use strict';
module.exports = async function oudeBetaling({ betaalWaarheid, chat, cid, ad }) {
  const w = betaalWaarheid.maak({ actor: 'markt:oud', soort: 'markt-deal', bronRef: cid, idem: 'markt-deal:' + cid + ':' + chat.deal.factuur.nummer,
    centen: Math.round(chat.deal.bedrag * 100), valuta: 'eur', context: { cid, methode: 'apple-pay', factuur: chat.deal.factuur.nummer } });
  if (ad) ad.betaalSlot = { cid, at: Date.now() };
  await betaalWaarheid.begin(w.id, { omschrijving: 'De Salon' });
  return { betalingId: w.id };
};
