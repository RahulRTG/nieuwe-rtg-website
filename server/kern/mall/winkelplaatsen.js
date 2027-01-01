/* RTG Mall, deelbestand "winkelplaatsen": een bestelling plaatsen en betalen. De
   stappen daarna staan in ./winkelorders.js, het geld in ./winkelbetaling.js. */
'use strict';
const { nuVast } = require('../../db/blijvend');
const MAX_OPEN = 20;

module.exports = ({ crypto, save, eigenC, rijen, vind, schoon, op, loopt, betaling, maand, antwoord, koperBeeld, OPEN, bewerkCollectie }) => {
  /* Plaatsen. `rij` komt uit ./catalogus.js (prijs en product van de server);
     `sleutel` is de verzendsleutel van het scherm: een tweede tik geeft dezelfde
     bestelling terug in plaats van een tweede. */
  async function plaats(wie, rij, data, voorraadAf) {
    if (!wie || !wie.key) return { status: 401, error: 'Log in om te bestellen.' };
    const sleutel = schoon(data.sleutel, 100), van = rijen().filter(o => o.customerKey === wie.key);
    const eerder = sleutel && van.find(o => o.sleutel === sleutel);
    if (eerder) {
      if (eerder.product !== rij.product || eerder.aantal !== rij.aantal || (eerder.leverancier || null) !== (rij.leverancier || null))
        return { status: 409, error: 'Deze verzendsleutel hoort bij een andere bestelling.' };
      const r = await betaling.betaal(eerder, { nieuw: true });
      return r.error ? r : { ok: true, herhaald: true, bestelling: antwoord(vind(eerder.id) || eerder) };
    }
    const teBetalen = betaling.bedragVan(rij);
    const leeg = voorraadAf ? voorraadAf(true) : null; if (leeg) return leeg; // eerst weten of het er is, dan pas een bedrag
    const eerst = betaling.toets(teBetalen, data.totaal, data); if (eerst) return eerst;
    if (!rij.leverancier && van.some(o => !o.leverancier && ['nieuw', OPEN].includes(o.status) && o.product === rij.product))
      return { status: 409, error: 'Deze bestelling staat al open. U ziet haar in Mijn Mall.' };
    if (van.filter(loopt).length >= MAX_OPEN) return { status: 409, error: 'U heeft al ' + MAX_OPEN + ' bestellingen lopen. Rond er eerst een af.' };
    const nee = voorraadAf ? voorraadAf() : null; if (nee) return nee;
    const o = Object.assign({ id: crypto.randomBytes(8).toString('hex') }, rij, { customerKey: wie.key, codenaam: wie.codenaam || 'Lid',
      note: schoon(data.note, 500), kanaal: 'lid', teBetalen, pas: wie.pas || null, status: OPEN, at: op(), verloop: [{ status: OPEN, at: op() }], ...(sleutel ? { sleutel } : {}) });
    const perMaand = maand.afspraak(teBetalen, data); if (perMaand) o.maand = perMaand;
    eigenC.bak('winkelBestellingen').unshift(o);
    save();
    /* De bestelling, haar nummer en de voorraad liggen vast VOOR er geld beweegt. Botst het verzoek daarna, dan vindt de
       volgende poging haar terug aan de verzendsleutel en betaalt onder hetzelfde nummer. */
    await nuVast(bewerkCollectie, { winkelBestellingen: 'lijst', suppliers: 'lijst' }, null, 'mall-wacht:' + o.id);
    const r = await betaling.betaal(vind(o.id) || o, { nieuw: true });
    return r.error ? r : { ok: true, bestelling: antwoord(vind(o.id) || o) };
  }
  // een bestelling die nog op betaling wacht (de vorige poging bleef onzeker) alsnog betalen
  async function koperBetaalt(key, id, totaal) {
    const o = vind(id);
    if (!o || o.customerKey !== key) return { status: 404, error: 'Deze bestelling is er niet.' };
    if (o.betaling) return { ok: true, herhaald: true, bestelling: koperBeeld(o) };
    if (o.status !== OPEN) return { status: 409, error: 'Deze bestelling loopt niet meer.' };
    const eerst = betaling.toets(o.teBetalen, totaal); if (eerst) return eerst;
    const r = await betaling.betaal(o);
    return r.error ? r : { ok: true, ...(r.herhaald ? { herhaald: true } : {}), bestelling: koperBeeld(vind(id)) };
  }

  return { plaats, koperBetaalt };
};
