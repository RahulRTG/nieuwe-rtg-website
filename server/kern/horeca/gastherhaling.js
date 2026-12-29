'use strict';

/* Alleen de twee gastmutaties op een horecarekening. De rekening bewaart de
   intentie zolang zij bestaat; verlopen antwoordcache is geen toestemming om
   nogmaals te bestellen of af te boeken. Een oude rekening zonder startversie
   wordt nooit op grond van ontbrekende historie tot een nieuwe gepromoveerd. */
const crypto = require('node:crypto');
const canoniek = require('../../lib/canonieke-json');
const afdruk = inhoud => crypto.createHash('sha256').update(canoniek(inhoud)).digest('hex');
const kopie = waarde => JSON.parse(JSON.stringify(waarde));
const nieuw = () => ({ versie: 1, intenties: {} });
const herstel = () => ({ status: 409, code: 'gast-herstel-nodig',
  error: 'Deze eerdere gastopdracht moet eerst met de bediening worden afgestemd. Er is niets opnieuw uitgevoerd.' });
function bewezen(rekening, rekeningen) {
  if (!rekeningen || typeof rekeningen !== 'object' || Array.isArray(rekeningen)) return false;
  const pad = new Set(), klaar = new Set(), stapel = [{ rekening }];
  let stappen = 0;
  while (stapel.length) {
    const stap = stapel.pop(), r = stap.rekening;
    if (!r || typeof r.id !== 'string' || !r.id) return false;
    if (stap.terug) { pad.delete(r.id); klaar.add(r.id); continue; }
    if (pad.has(r.id)) return false;
    if (klaar.has(r.id)) continue;
    // Ook ongeldige of onbegrensde bronafstamming blijft herstelwerk.
    if (++stappen > 300) return false;
    const b = r.gastherhaling;
    if (!b || b.versie !== 1 || !b.intenties || typeof b.intenties !== 'object' || Array.isArray(b.intenties) ||
        Object.values(b.intenties).some(i => !i || i.stand !== 'voltooid')) return false;
    if (r.samengevoegdUit !== undefined && !Array.isArray(r.samengevoegdUit)) return false;
    const bronnen = (r.samengevoegdUit || []).map(x => x && x.id);
    if (r.gesplitstUit !== undefined) bronnen.push(r.gesplitstUit);
    if (bronnen.length > 300) return false;
    pad.add(r.id); stapel.push({ rekening: r, terug: true });
    for (const id of bronnen) {
      if (typeof id !== 'string' || !Object.hasOwn(rekeningen, id) || rekeningen[id]?.id !== id) return false;
      stapel.push({ rekening: rekeningen[id] });
    }
  }
  return true;
}

module.exports = ({ H, Hlees, nu, schoon }) => {
  function zoek(zaak, rekening, deelnemer, handeling, idem, inhoud) {
    const bewaard = rekening.gastherhaling;
    if (!bewezen(rekening, H(zaak).rekeningen)) return { fout: herstel() };
    if (!['bestel', 'betaal'].includes(handeling) || !deelnemer || !deelnemer.nr ||
        !(deelnemer.account || deelnemer.handle)) return { fout: herstel() };
    const s = schoon(idem, 80);
    // De oude zaakbrede antwoorden bewijzen geen actor of opdrachtinhoud.
    if (s && Object.hasOwn(H(zaak).idem || {}, s)) return { fout: herstel() };
    if (!s) return { sleutel: null };
    if (typeof idem !== 'string' || idem.length > 80) return { fout: {
      status: 400, code: 'gast-idem-ongeldig', error: 'Gebruik een opdrachtsleutel van maximaal 80 tekens.' } };
    const context = { zaak, rekening: rekening.id, deelnemer: deelnemer.nr,
      actor: deelnemer.account || deelnemer.handle, sessie: deelnemer.hash || null, handeling, idem: s };
    const sleutel = afdruk(context), inhoudHash = afdruk(inhoud);
    const ticket = { sleutel, context, inhoudHash, bewaard,
      // De bestaande bonrail krijgt een vaste sleutel van 72 tekens.
      railIdem: 'gast-v2:' + sleutel };
    const vorig = bewaard.intenties[sleutel];
    if (vorig) {
      if (vorig.versie !== 1 || afdruk(vorig.context) !== sleutel) return { fout: herstel() };
      if (vorig.inhoudHash !== inhoudHash) return { fout: { status: 409, code: 'gast-idem-inhoud',
        error: 'Deze opdrachtsleutel hoort bij andere inhoud. Er is niets gewijzigd.' } };
      if (vorig.stand !== 'voltooid' || !vorig.uit) return { fout: herstel() };
      return { eerder: Object.assign(kopie(vorig.uit), { herhaald: true }) };
    }
    // Geen oude intentie uitwerpen om plaats te maken: een volle rekening
    // vraagt afstemming, geen mogelijk tweede uitvoering van dezelfde opdracht.
    if (Object.keys(bewaard.intenties).length >= 300) return { fout: herstel() };
    return ticket;
  }
  function begin(ticket) {
    if (!ticket.sleutel) return;
    ticket.bewaard.intenties[ticket.sleutel] = { versie: 1, context: kopie(ticket.context),
      inhoudHash: ticket.inhoudHash, at: nu(), stand: 'onbeslist' };
  }
  function leg(ticket, uit) {
    if (ticket.sleutel) ticket.bewaard.intenties[ticket.sleutel] = {
      versie: 1, context: kopie(ticket.context), inhoudHash: ticket.inhoudHash,
      at: nu(), stand: 'voltooid', uit: kopie(uit) };
    return uit;
  }
  /* DEZELFDE KNOP NOG EENS, BIJ BEZORGEN EN AFHALEN. Een sleutel hoort bij een rekening, en daar
     opent elke nieuwe bestelling er een. De opdracht wordt dus over de rekeningen heen gezocht.
     Alleen kijken; van wie de bestelling is gaat de aanroeper na (routes/gast/herhaling-buiten.js).
     HALF: de gerechten staan er, maar de bestelling kreeg nog geen tijd. Dan is dezelfde sleutel geen
     herhaling van iets dat klaar is: zij maakt de bestelling af. */
  function vind(zaak, idem) {
    const s = schoon(idem, 80);
    if (!s) return null;
    for (const r of Object.values(Hlees(zaak).rekeningen))
      for (const i of Object.values((r.gastherhaling || {}).intenties || {}))
        if (i && i.stand === 'voltooid' && i.context.handeling === 'bestel' && i.context.idem === s) return i;
    return null;
  }
  function zetHalf(zaak, idem, half) {
    const i = vind(zaak, idem);
    if (i && half) i.half = true; else if (i && i.half) delete i.half;
  }
  return { zoek, begin, leg, vind, zetHalf };
};
module.exports.nieuw = nieuw;
module.exports.bewezen = bewezen;
