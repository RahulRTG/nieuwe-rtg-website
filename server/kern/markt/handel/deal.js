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
  const { sein } = ctx;
  /* ---------- veilig overhandigen (GPS bij elkaar -> factuur -> onderling afrekenen) ----------
     De koper betaalt de verkoper pas nadat ze fysiek samen zijn: beide delen bij
     de overhandiging hun locatie; zijn die dichtbij en vers, dan komt er een
     factuur. Ze rekenen onderling af en de verkoper bevestigt dat het geld er is
     (./dealbetaal.js). RTG vraagt nooit om vooruit te betalen. */
  function chatMet(cid) { return eigenVeld(store().chats, cid) || null; }
  function isDeelnemer(chat, partij) { return pk(partij) === pk(chat.koper) || pk(partij) === pk(chat.verkoper); }
  function rolIn(chat, partij) { return pk(partij) === pk(chat.verkoper) ? 'verkoper' : 'koper'; }
  // wat een deelnemer van gesprek en deal ziet, en zijn postvak
  const { chatPub, postvak } = require('./dealbeeld')(ctx, { rolIn });
  /* EEN ADVERTENTIE WORDT EEN KEER VERKOCHT. Elke geinteresseerde heeft een eigen
     gesprek, en elk gesprek kon zijn eigen deal afrekenen: twee kopers betaalden
     voor dezelfde fiets. Is hij via een ander gesprek verkocht, dan stopt het
     hier; en terwijl een betaling loopt, houdt die het stuk vast (BETAALSLOT_MS,
     zodat een afgebroken betaling het niet voor altijd blokkeert). */
  const BETAALSLOT_MS = 15 * 60000;
  function elders(chat, cid) {
    const ad = vind(chat.adId);
    if (!ad) return null;
    if (ad.status === 'verkocht' && !(chat.deal && chat.deal.betaald))
      return { error: 'Dit is al aan iemand anders verkocht.', status: 409 };
    const slot = ad.betaalSlot;
    if (slot && slot.cid !== cid && Date.now() - slot.at < BETAALSLOT_MS)
      return { error: 'Iemand anders rekent dit op dit moment af. Probeer het zo nog eens.', status: 409 };
    return null;
  }

  // Een betaling van voor 29 december 2026 kan nog lopen; dan staat de deal even vast.
  function betalingLoopt(chat, cid) {
    const slot = (vind(chat.adId) || {}).betaalSlot;
    return !!((chat.deal || {}).status === 'in-behandeling' || (slot && slot.cid === cid && Date.now() - slot.at < BETAALSLOT_MS));
  }

  // Prijs afspreken (of bijstellen). Elke deelnemer mag het bedrag zetten; de
  // andere ziet het en stemt in door verder te gaan naar de overhandiging.
  function dealVoorstel(cid, partij, bedrag) {
    const chat = chatMet(cid);
    if (!chat) return { error: 'Gesprek niet gevonden.', status: 404 };
    if (!isDeelnemer(chat, partij)) return { error: 'Dit gesprek is niet van jou.', status: 403 };
    const ad = vind(chat.adId);
    const weg = elders(chat, cid); if (weg) return weg;
    const b = Math.max(0, Math.round(Number(bedrag) || (ad ? ad.prijs : 0)));
    if (b <= 0) return { error: 'Vul een bedrag in om af te spreken.', status: 400 };
    const oud = chat.deal || {};
    if (oud.betaald) return { ok: true, chat: chatPub(chat, partij) }; // een afgeronde betaling niet overschrijven
    /* Loopt er een betaling, dan staat het bedrag vast: anders komt de
       bevestiging binnen op een deal die intussen iets anders kost. */
    if (betalingLoopt(chat, cid))
      return { error: 'Er loopt een betaling voor deze prijs. Wacht tot die klaar is.', status: 409 };
    /* Een nieuw bedrag is een NIEUWE deal: wie er was en wie akkoord was, telt
       niet meer. Alleen wie het voorstel doet, is het er vanzelf mee eens. */
    chat.deal = { bedrag: b, status: 'afgesproken', door: rolIn(chat, partij), akkoord: { [rolIn(chat, partij)]: b },
      wacht: null, gedeeld: {}, samen: false, factuur: null, betaald: false, methode: null, at: nu() };
    chat.berichten.push({ van: pk(partij), naam: rolIn(chat, partij) === 'verkoper' ? chat.verkoper.naam : chat.koper.naam, tekst: 'Prijs afgesproken: € ' + b + '. Reken onderling af zodra jullie samen zijn.', at: nu(), systeem: true });
    save();
    const ander = pk(partij) === pk(chat.koper) ? chat.verkoper : chat.koper;
    sein(ander, { icon: 'rechterhand', title: 'Prijs afgesproken', body: '€ ' + b + ' voor "' + (chat.adTitel || '').slice(0, 30) + '"' });
    return { ok: true, chat: chatPub(chat, partij) };
  }

  // "Ik ben hier": deel je locatie bij de overhandiging. Zijn beide locaties
  // dichtbij en vers, dan zijn jullie 'samen' en komt de factuur vrij.
  function dealHier(cid, partij, lat, lng, bedrag) {
    const chat = chatMet(cid);
    if (!chat) return { error: 'Gesprek niet gevonden.', status: 404 };
    if (!isDeelnemer(chat, partij)) return { error: 'Dit gesprek is niet van jou.', status: 403 };
    if (!chat.deal || !chat.deal.bedrag) return { error: 'Spreek eerst een prijs af.', status: 400 };
    const weg = elders(chat, cid); if (weg) return weg;
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return { error: 'We konden je locatie niet lezen. Zet locatie aan.', status: 400 };
    /* Een wachtend punt en daarna de uitkomst, nooit twee punten op de chat
       (NAVIGATIE.md N21, ./samenkomst.js). Al samen: een nieuw punt heeft geen doel. */
    if (chat.deal.samen) return { ok: true, chat: chatPub(chat, partij), samen: true, afstand: chat.deal.afstand };
    /* "IK BEN HIER" IS OOK "IK BEN AKKOORD MET DEZE PRIJS", en dan moet het de
       prijs zijn die je ZAG. Elke deelnemer mag het bedrag zetten; de koper kon
       het dus vlak voor de overhandiging op 1 euro zetten, waarna de locatie van
       de verkoper als instemming gold en de factuur op 1 euro kwam. Het verzoek
       noemt nu het bedrag van het scherm; wijkt dat af, dan gebeurt er niets en
       hoort de deelnemer de nieuwe prijs. */
    const rol = rolIn(chat, partij);
    {
      if (Math.round(Number(bedrag)) !== chat.deal.bedrag)
        return { error: 'De afgesproken prijs is \u20AC ' + chat.deal.bedrag + '. Bekijk hem en bevestig opnieuw.', status: 409, prijs: chat.deal.bedrag, chat: chatPub(chat, partij) };
      if (!chat.deal.akkoord) chat.deal.akkoord = {};
      chat.deal.akkoord[rol] = chat.deal.bedrag;
    }
    const nuMs = Date.now();
    S.vervalAlle(store().chats, nuMs, SAMEN_VERS_MS);
    const uit = S.samenMeld(chat.deal, rolIn(chat, partij), Number(lat), Number(lng),
      { nuMs, versMs: SAMEN_VERS_MS, samenMeter: SAMEN_METER, haversine });
    const afstand = uit.afstand;
    const eens = chat.deal.akkoord && chat.deal.akkoord.koper === chat.deal.bedrag && chat.deal.akkoord.verkoper === chat.deal.bedrag;
    if (uit.samen && eens && !chat.deal.betaald && !chat.deal.samen) {
      chat.deal.samen = true;
      chat.deal.status = 'samen';
      chat.deal.factuur = maakFactuur(chat);
      const ander = pk(partij) === pk(chat.koper) ? chat.verkoper : chat.koper;
      sein(ander, { icon: 'gps', title: 'Jullie zijn samen', body: 'De factuur staat klaar. Reken onderling af; de verkoper bevestigt de ontvangst.' });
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

  // De verkoper bevestigt dat hij het geld heeft: ./dealbetaal.js
  function dealBetaal(...a) { return betaalDeel.dealBetaal(...a); }

  /* Een keer gebouwd, na chatPub: de afhandelaar van de betaalwaarheid hoort bij
     het opstarten geregistreerd te zijn, niet pas bij de eerste betaling. */
  const betaalDeel = require('./dealbetaal')(ctx, { chatMet, isDeelnemer, rolIn, chatPub, elders, betalingLoopt });
  return { postvak, chatPub, dealVoorstel, dealHier, dealBetaal };
};
