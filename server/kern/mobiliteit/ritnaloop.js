/* Mobility OS (deelmodule): NAVRAGEN OF EEN RITBETALING TOCH IS GELUKT.

   Viel het antwoord van RTG Pay weg, dan staat er `ritPoging` op de rit, of `poging` bij de
   kosten van een rit. Tikte het lid niet nog eens, dan vroeg niemand het na. Deze ronde wel:
     - een gereden rit die betaald blijkt, is afgerekend via RTG Pay;
     - kosten die betaald blijken zijn betaald, ook als RTG er niet meer om vroeg;
     - liet de vervoerder de kosten intussen vallen, dan gaat het geld een keer terug.
   Het bewijs komt altijd van RTG Pay (`ontvangstZaak`); zonder bewijs verandert er niets. */
'use strict';
const A = require('./ritafspraak');
const huisklok = require('../../lib/klok');
const RUST_MS = 120000; // zo lang kan het lid er zelf nog mee bezig zijn

module.exports = (ctx) => {
  const { opslag, nu, save, opdrachtMet } = ctx;
  const rust = p => huisklok.nu() - Date.parse(p.at) >= RUST_MS;
  const openRit = o => !!(o.ritPoging && !o.ritBetaling && o.reiziger);
  const openKosten = o => !!(o.ritKosten && o.ritKosten.poging && o.reiziger);
  const rijen = () => opslag.lees('mobOpdrachten').filter(o => o && (openRit(o) || openKosten(o)));

  async function een(ref, nuMeteen) {
    let o = opdrachtMet(ref), n = 0;
    if (o && openRit(o) && (nuMeteen || rust(o.ritPoging)) && ctx.ritBewijs(o, o.ritPoging)) {
      if (o.status === 'afgerekend') { // gemeld als "buiten RTG betaald": het bewijs wint
        o.ritBetaling = { centen: o.prijs, at: o.ritPoging.at, codenaam: o.ritPoging.codenaam };
        o.afgerekend = { bedrag: o.prijs, weg: 'rtg-pay', at: nu() }; save(); n++;
      } else if (ctx.opdrachtNaar(ref, 'afgerekend', 'systeem').ok) n++;
    }
    o = opdrachtMet(ref);
    const k = o && o.ritKosten, p = k && k.poging;
    if (!p || !o.reiziger || !(nuMeteen || rust(p)) || !ctx.ritKostenOntving(o, p)) return n;
    if (k.stand !== 'vervallen') { ctx.ritKostenBetaald(o, p.codenaam); return n + 1; }
    let r;
    try { r = await ctx.pay.terugZaak({ codenaam: p.codenaam, supplierCode: o.vervoerder, centen: k.centen, bijlageCenten: 0, oms: 'Kosten van een rit terug', ref, idem: 'mobritkosten-terug:' + ref }); }
    catch (e) { r = { error: 'weg' }; }
    o = opdrachtMet(ref);
    if (r.error || !o.ritKosten.poging) return n; // lukt het nu niet, dan de volgende ronde met dezelfde sleutel
    Object.assign(o.ritKosten, { stand: 'terug', klaarAt: nu() }); delete o.ritKosten.poging; save();
    ctx.reizigerHoort(o, 'afgerekend', 'De vervoerder rekent u de kosten van uw rit niet aan. ' + A.euro(o.ritKosten.centen) + ' staat terug op uw RTG-saldo.');
    return n + 1;
  }
  async function ronde() {
    let n = 0;
    for (const { ref } of rijen()) n += await een(ref);
    return n;
  }
  // hij wist zijn account: nu of niet meer (../../opzet/geldvoorvertrek.js)
  async function vertrek(key) { for (const { ref } of rijen().filter(o => key && o.reiziger === key)) await een(ref, true); }
  // wat hij hoort voor hij zijn account wist (../../opzet/geldbijwissen.js)
  const onzeker = key => rijen().filter(o => key && o.reiziger === key && ((openRit(o) && !ctx.ritBewijs(o, o.ritPoging)) || (openKosten(o) && !ctx.ritKostenOntving(o, o.ritKosten.poging))))
    .map(o => ({ wat: 'uw rit naar ' + String((o.naar && o.naar.label) || 'uw bestemming').slice(0, 80) }));
  return { ritNaloop: Object.freeze({ ronde, vertrek, onzeker, nodig: () => rijen().length > 0 }) };
};
