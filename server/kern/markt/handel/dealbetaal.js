/* Markt-handel: koper en verkoper rekenen ONDERLING af.

   Besluit van de eigenaar, 29 december 2026: bij tweedehands betaalt de koper de
   verkoper rechtstreeks bij de overhandiging. RTG houdt geen geld van een ander
   vast en biedt dus ook geen koperbescherming. Tot die dag startte de koper hier een
   betaling via RTG, terwijl de verkoper dat geld nooit kreeg.

   DE VERKOPER BEVESTIGT, want alleen hij weet of het geld er is. Zijn "Geld ontvangen"
   zet de deal op betaald en de advertentie op verkocht, precies een keer.

   WAT NOG LIEP, LOOPT AF. Een betaling die voor het besluit is gestart kan nog
   bevestigd worden; daarvoor blijft de afhandelaar van de betaalwaarheid (soort
   markt-deal) staan. Nieuwe betalingen start dit bestand niet meer. */
'use strict';

module.exports = (ctx, { chatMet, isDeelnemer, rolIn, chatPub, elders, betalingLoopt }) => {
  const { save, nu, pk, vind, sein, betaalWaarheid } = ctx;

  /* De mutatie precies een keer. Een herhaling bevestigt de eigen opslag:
     betaald in RAM kan het resultaat zijn van een eerdere mislukte save. */
  function zetBetaald(chat, methode) {
    if (!chat || !chat.deal) return false;
    if (chat.deal.betaald) {
      save();
      return false;
    }
    const m = methode || 'apple-pay', onderling = m === 'onderling';
    chat.deal.betaald = true; chat.deal.status = 'betaald'; chat.deal.methode = m; chat.deal.betaaldAt = nu();
    const ad = vind(chat.adId); if (ad) ad.status = 'verkocht';
    const van = onderling ? chat.verkoper : chat.koper;
    chat.berichten.push({ van: pk(van), naam: van.naam, at: nu(), systeem: true,
      tekst: onderling ? 'Geld ontvangen: € ' + chat.deal.bedrag + ', onderling afgerekend. Verkocht.'
        : 'Betaald via ' + (m === 'apple-pay' ? 'Apple Pay' : m) + ': € ' + chat.deal.bedrag + '. Bedankt!' });
    save();
    const stuk = '"' + (chat.adTitel || '').slice(0, 30) + '"';
    if (onderling) sein(chat.koper, { icon: 'pas', title: 'Ontvangst bevestigd', body: chat.verkoper.naam + ' heeft € ' + chat.deal.bedrag + ' ontvangen voor ' + stuk + '.' });
    else sein(chat.verkoper, { icon: 'pas', title: 'Betaald', body: chat.koper.naam + ' heeft € ' + chat.deal.bedrag + ' betaald voor ' + stuk + '.' });
    return true;
  }

  /* DE BEVESTIGING MOET BIJ DE DEAL HOREN DIE ER NU STAAT. De afhandelaar zette
     elke bevestiging om in "betaald", zonder te kijken of het bedrag en de
     factuur nog die van deze betaling waren, of dat het stuk intussen aan een
     ander was verkocht. Klopt het niet, dan wordt er niets op betaald gezet: het
     geld is dan wel binnen, en dat staat als geschil op de deal en als fout in
     het log, zodat een mens het terugstort. */
  function pastBij(chat, w) {
    const d = chat && chat.deal;
    if (!d || !d.factuur) return 'de deal bestaat niet meer';
    if (d.betaald && d.methode === 'onderling') return 'er is al onderling afgerekend';
    if (Math.round(d.bedrag * 100) !== Math.round(Number(w.centen))) return 'het bedrag van de deal is veranderd';
    if ((w.context || {}).factuur && w.context.factuur !== d.factuur.nummer) return 'de factuur is vervangen';
    const ad = vind(chat.adId);
    if (ad && ad.status === 'verkocht' && !d.betaald) return 'het is al aan iemand anders verkocht';
    return null;
  }
  if (betaalWaarheid) betaalWaarheid.registreerAfhandeling('markt-deal', async (w) => {
    const c = w.context || {};
    const chat = chatMet(c.cid);
    const mis = chat && chat.deal && chat.deal.betaald && chat.deal.methode !== 'onderling' ? null : pastBij(chat, w);
    if (mis) {
      if (chat && chat.deal) { chat.deal.geschil = { betalingId: w.id, centen: w.centen, reden: mis, at: nu() }; save(); }
      require('../../../log').log.error('markt-deal: betaling ontvangen die niet bij de deal past; NIET op betaald gezet, terugstorten nodig',
        { betalingId: w.id, cid: c.cid, centen: w.centen, reden: mis });
      return;
    }
    zetBetaald(chat, c.methode);
    const ad = chat && vind(chat.adId);
    if (ad && ad.betaalSlot && ad.betaalSlot.cid === c.cid) delete ad.betaalSlot;
  });

  function dealBetaal(cid, partij) {
    const chat = chatMet(cid);
    if (!chat) return { error: 'Gesprek niet gevonden.', status: 404 };
    if (!isDeelnemer(chat, partij)) return { error: 'Dit gesprek is niet van jou.', status: 403 };
    if (rolIn(chat, partij) !== 'verkoper')
      return { error: 'Betaal de verkoper zelf; RTG houdt geen geld voor jullie vast. De verkoper bevestigt hier dat het geld er is.', status: 403 };
    if (!chat.deal || !chat.deal.samen) return { error: 'Bevestigen kan pas als jullie samen zijn (locaties bij elkaar).', status: 409 };
    if (chat.deal.betaald) return { error: 'Deze verkoop is al afgerond.', status: 409 };
    const weg = elders(chat, cid); if (weg) return weg;
    if (betalingLoopt(chat, cid)) return { error: 'Er loopt nog een betaling voor deze verkoop. Wacht tot die klaar is.', status: 409 };
    zetBetaald(chat, 'onderling');
    return { ok: true, betaald: true, factuur: chat.deal.factuur, chat: chatPub(chat, partij) };
  }

  return { dealBetaal };
};
