/* RTG Mall, deelbestand "winkelbetaling": VOORAF BETALEN VIA RTG PAY.

   Besluit van de eigenaar, 30 december 2026: een bestelling bij een boer of bij het
   eigen merk van RTG wordt vooraf via RTG Pay betaald. Zelfde vorm als de
   modebezorging (../modebezorg/betaling.js): de server rekent het totaal, het lid
   bevestigt precies dat bedrag, en pas na de betaling ziet de verkoper de bestelling.

   WAAR HET GELD HEEN GAAT. Naar het zaaksaldo van de boer; uitbetalen loopt via de
   weg die er al was. Bij het eigen merk is RTG zelf de verkoper, dus daar gaat het
   naar de huisrekening. Er staat dus nooit geld van een ander bij RTG vast.

   EEN SLEUTEL PER BESTELLING: `mall:<id>` heen en `mall-terug:<id>` terug. Een tweede
   tik, een herstart halverwege of een nieuwe poging is daardoor dezelfde boeking.

   DE FACTUUR KOMT BIJ HET AFRONDEN: tot dan kan de bestelling nog terug. */
'use strict';
const { maakFactuurVoorLid } = require('../lidacties/factuur');
const { tariefVan } = require('../fiscaal/tarief');
const OPEN = 'wacht-op-betaling';
const MAISON = 'RTG-MAISON'; // de verkoper op de factuur van het eigen merk
const MAX_CENTEN = 500000;
const ONZEKER = 'Er kwam geen bevestiging van uw betaling. Is er toch iets afgeschreven, dan gaat dat vanzelf terug naar uw RTG Pay.';
const DOOD = ['geannuleerd', 'geweigerd', 'vervallen'];

module.exports = ({ payVan, facturatieVan, op, save, vind, laatVallen, betaald }) => {
  const poging = require('../../lib/betaalpoging')({ vind, save });
  const cent = n => Math.round((Number(n) || 0) * 100);
  const euro = centen => '\u20AC\u00A0' + (centen / 100).toFixed(2).replace('.', ',');
  const pay = () => { try { return (payVan && payVan()) || null; } catch (e) { return null; } };

  /* Wat het lid nu betaalt. Een boer rekent inclusief btw; het eigen merk staat zonder
     btw in de catalogus. Een maandbedrag zit niet in `centen`: zie ./winkelmaand.js. */
  function bedragVan(rij) {
    if (rij.leverancier) return { centen: cent(rij.prijs.totaal), btwCenten: null, perMaandCenten: 0 };
    const pct = tariefVan(null, 'standaard') / 100, stuk = Math.round(cent(rij.prijs.eenmalig) * (1 + pct));
    const centen = stuk * rij.aantal;
    return { centen, btwCenten: centen - cent(rij.prijs.eenmalig) * rij.aantal,
      perMaandCenten: Math.round(cent(rij.prijs.perMaand) * (1 + pct)) * rij.aantal };
  }
  // null als het lid precies dit bedrag bevestigde, en bij automatisch afschrijven ook het maandbedrag
  function toets(bedrag, gezien, maand) {
    if (Math.max(bedrag.centen, bedrag.perMaandCenten || 0) > MAX_CENTEN) return { status: 400, code: 'BOEKING_TE_GROOT',
      error: 'Een bestelling kan tot ' + euro(MAX_CENTEN) + ' per keer. Kies minder stuks.' };
    const maandOk = !maand || maand.maandwijze !== 'automatisch' || !(bedrag.perMaandCenten > 0) || cent(maand.perMaand) === bedrag.perMaandCenten;
    if (maandOk && gezien != null && gezien !== '' && cent(gezien) === bedrag.centen) return null;
    return { status: 409, code: 'BEVESTIG_BEDRAG', totaal: bedrag.centen / 100, btw: bedrag.btwCenten == null ? null : bedrag.btwCenten / 100,
      perMaand: bedrag.perMaandCenten / 100, error: 'De bestelling kost ' + euro(bedrag.centen) + '. Bevestig dit bedrag om te betalen.' };
  }

  const heen = o => ({ codenaam: o.codenaam, idem: 'mall:' + o.id });
  // is er voor deze bestelling echt afgeschreven? Alleen lezen.
  function ontvangst(o) {
    const p = pay();
    if (!p) return null;
    return o.leverancier ? p.ontvangstZaak({ ...heen(o), supplierCode: o.leverancier, ref: o.id }) : p.ontvangstHuis(heen(o));
  }

  /* VIEL HET ANTWOORD WEG, dan weet RTG Pay of er is betaald. `poging` staat op de rij tot
     er uitsluitsel is; elke stap die de bestelling beeindigt vraagt dit eerst, en de
     uurronde blijft het vragen, ook als de bestelling al dood is. */
  function vindWinkelgeld(o) {
    if (o.betaling || !o.customerKey || !(o.teBetalen && o.teBetalen.centen > 0)) return false;
    const bewijs = ontvangst(o);
    if (!bewijs || !bewijs.ok) return false;
    legVast(o); save();
    return true;
  }
  function legVast(o) { o.betaling = { centen: o.teBetalen.centen, op: op(), codenaam: o.codenaam, pas: o.pas || null }; delete o.poging; }

  /* `nieuw` = de eerste poging: weigert RTG Pay voor er geld bewoog, dan blijft er
     niets van de bestelling over en is de voorraad weer vrij. */
  async function betaal(o, { nieuw } = {}) {
    if (o.status !== OPEN) return { ok: true, herhaald: true };
    const { centen } = o.teBetalen, id = o.id, p = pay();
    if (centen > 0 && (!p || typeof p.betaalZaak !== 'function')) {
      if (o.poging) return { status: 503, error: 'RTG Pay is niet bereikbaar. ' + ONZEKER };
      if (nieuw) laatVallen(o);
      return { status: 503, error: 'RTG Pay is niet bereikbaar. Er is niets afgeschreven.' };
    }
    let r = { ok: true };
    if (centen > 0) poging.begin(id, { at: op() });
    try {
      if (centen > 0) r = o.leverancier
        ? await p.betaalZaak({ ...heen(o), supplierCode: o.leverancier, centen, bijlageCenten: 0, soort: 'bestelling', oms: 'Bestelling bij ' + o.leverancierNaam, ref: id })
        : await p.huisIn({ vanCodenaam: o.codenaam, centen, oms: 'Bestelling bij RTG Maison', idem: 'mall:' + id });
    } catch (e) { r = { status: 503, error: 'De betaling kon niet worden bevestigd. Probeer het opnieuw; u betaalt nooit dubbel.' }; }
    const nu = vind(id);
    if (r.error) {
      // 4xx is een weigering voor er geld bewoog; al het andere is onzeker en blijft staan
      if (r.status >= 400 && r.status < 500 && nu && !ontvangst(nu)) {
        if (nieuw && nu.status === OPEN) laatVallen(nu); else poging.einde(id);
      }
      return { status: r.status || 402, error: r.error, code: r.code };
    }
    if (!nu) return { status: 409, error: 'Deze bestelling is er niet meer. Neem contact op met RTG.' };
    if (nu.betaling && nu.status !== OPEN && !DOOD.includes(nu.status)) return { ok: true, herhaald: true }; // een gelijktijdige tik was eerst
    if (centen > 0 && !nu.betaling) legVast(nu);
    if (nu.status !== OPEN) { // intussen geannuleerd of vervallen: het geld gaat meteen terug
      save(); await geldTerug(nu);
      return { status: 409, error: 'Deze bestelling loopt niet meer. Het geld gaat terug naar uw RTG Pay.' };
    }
    betaald(nu);
    return { ok: true };
  }

  /* Geld terug gaat voor de stand. Lukt het niet, dan verandert er niets. Is het lid
     intussen weg, dan bestaat zijn rekening niet meer: dan boekt de software niets. */
  async function geldTerug(o) {
    vindWinkelgeld(o);
    if (!o.betaling || o.terugbetaald) return { ok: true, centen: o.terugbetaald ? o.terugbetaald.centen : 0 };
    if (!o.customerKey || !o.betaling.codenaam) return { ok: true, centen: 0, zelfRegelen: true };
    const p = pay(), id = o.id, { centen, codenaam } = o.betaling, idem = 'mall-terug:' + id;
    if (!p || typeof p.terugZaak !== 'function') return { status: 503, error: 'RTG Pay is niet bereikbaar; er is niets veranderd.' };
    let r;
    try {
      r = o.leverancier ? await p.terugZaak({ codenaam, supplierCode: o.leverancier, centen, bijlageCenten: 0, oms: 'Terug van ' + o.leverancierNaam, ref: id, idem })
        : await p.huisUit({ aanCodenaam: codenaam, centen, oms: 'Terug van RTG Maison', idem, afwikkeling: 'een betaalde Mall-bestelling die niet doorgaat' });
    } catch (e) { r = { status: 503, error: 'De terugbetaling kon niet worden geboekt; er is niets veranderd.' }; }
    if (r.error) return { status: r.status || 409, error: r.error };
    const nu = vind(id) || o;
    if (!nu.terugbetaald) { nu.terugbetaald = { centen, op: op() }; save(); }
    return { ok: true, centen };
  }

  // de verkoop is rond
  const boek = (o, codenaam, ref, omschrijving, centen) => maakFactuurVoorLid(facturatieVan && facturatieVan())({ supplierCode: o.leverancier || MAISON,
    supplierNaam: o.leverancierNaam || 'RTG Maison', codenaam, ref, methode: 'rtg', regels: [{ omschrijving, aantal: o.aantal, stuk: centen / 100 / o.aantal }] });
  const boekFactuur = o => (!o.betaling || !o.customerKey ? null : boek(o, o.betaling.codenaam, o.id, o.productNaam, o.betaling.centen));
  const boekMaandfactuur = (o, t) => (o.customerKey ? boek(o, o.codenaam, o.id + '-M' + t.nr, o.productNaam + ', maand ' + t.nr, t.centen) : null);

  return { OPEN, DOOD, bedragVan, toets, ontvangst, vindWinkelgeld, betaal, geldTerug, boekFactuur, boekMaandfactuur, euro };
};
module.exports.OPEN = OPEN;
module.exports.DOOD = DOOD;
module.exports.ONZEKER = ONZEKER;
module.exports.MAISON = MAISON;
