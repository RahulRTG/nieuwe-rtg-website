/* Mobility OS (deelmodule): DE KOSTEN VAN TE LAAT ANNULEREN OF NIET KOMEN OPDAGEN.
   Wat er is afgesproken en wanneer het geldt, rekent ./ritafspraak.js. Hier staat wat
   er daarna met het bedrag gebeurt.

   EEN GEWONE RIT betaalt de reiziger pas na afloop. Er is dus nog niets betaald, en het
   bedrag wordt een nieuwe betaling met RTG Pay (vaste sleutel `mobritkosten:<ref>`). RTG
   schrijft niets af zonder dat de reiziger op het bedrag tikt. EEN ZAKELIJKE RIT gaat als
   regel op de maandfactuur (./zakenfactuur.js). EEN RIT UIT DE LEDENAPP is vooraf betaald;
   daar houdt ../ervaring/leden/ritkosten.js het in.

   HET EINDE. De vervoerder kan het laten vallen of teruggeven. Betaalt niemand, dan komt
   er na een week een herinnering en kan een nieuwe rit pas na betaling (./ritopen.js).
   Bezwaar gaat via de klacht bij de rit; daar beslist een mens. */
'use strict';
const A = require('./ritafspraak');
const huisklok = require('../../lib/klok');
const { opRekening } = require('./ritgeld');
const WAAROM = { annuleren: 'te laat annuleren', noshow: 'niet komen opdagen' };
// een rit uit de ledenapp heet bij de klachten `ride`
const klachtLink = (ref, soort = 'rit') => '/apps/mijnmall.html?klachtover=' + soort + '%3A' + encodeURIComponent(ref) + '#bestellingen';

module.exports = (ctx) => {
  const { opslag, nu, save, schoon, codenaamVan, findSupplier, opdrachtMet } = ctx;
  const klok = () => huisklok.nu();

  /* Wat er voor het boeken op het scherm staat. Zonder vervoerder: het hoogste wat een
     vervoerder met zo'n wagen in deze stad kan vragen. */
  function ritAfspraakVoor({ vervoerder, prijs, stad, categorie, ritsoort }) {
    if (A.zorgrit(ritsoort)) return null;
    if (vervoerder) return A.afspraakVan(findSupplier(vervoerder), prijs);
    const codes = new Set(opslag.lees('mobAssets').filter(a => a && (!categorie || a.categorie === categorie)
      && (!stad || !(a.gebieden || []).length || a.gebieden.includes(stad))).map(a => a.vervoerder));
    return A.hoogste([...codes].map(c => A.afspraakVan(findSupplier(c), prijs)));
  }
  /* Een andere vervoerder neemt de rit: zijn bedrag, en nooit meer dan is afgesproken. */
  function ritAfspraakNaar(o, code) {
    if (o.ritAfspraak) o.ritAfspraak = A.krapste(o.ritAfspraak, A.afspraakVan(findSupplier(code), o.prijs));
  }

  function ritKostenBeeld(o) {
    const k = o.ritKosten, a = o.ritAfspraak || null;
    if (!a && !k) return null;
    return { voorwaarden: a ? A.ritvoorwaarden(a, !!o.vertrekWens) : null, annulerenNu: k ? 0 : A.annuleerCenten(o, klok()),
      stand: k ? k.stand : null, soort: k ? k.soort : null, centen: k ? k.centen : 0,
      openCenten: k && k.stand === 'open' && !o.uitApp ? k.centen : null, klacht: k ? klachtLink(o.ref) : null };
  }

  /* Na de overgang naar geannuleerd of no-show. Hier beweegt nog geen geld. */
  function ritKostenZet(o, soort, centen) {
    if (!centen || o.ritKosten) return;
    o.ritKosten = { soort, centen, at: nu(), stand: opRekening(o) ? 'rekening' : 'open' };
    save();
    const wat = A.euro(centen) + ' voor ' + WAAROM[soort];
    if (soort === 'noshow') ctx.reizigerHoort(o, 'no-show', 'De chauffeur wachtte op u en is zonder u vertrokken. Zoals bij het boeken getoond kost dat ' + A.euro(centen) +
      (opRekening(o) ? '; het komt op de rekening van uw werkgever.' : '. U betaalt het bij de rit; een nieuwe rit kan pas daarna.') + ' Klopt het niet, dien dan een klacht in bij de rit.');
    if (o.vervoerder) ctx.vervoerderHoort(o.vervoerder, 'Kosten voor een rit', o.ref + ': ' + wat + (opRekening(o) ? '. Het komt op de maandfactuur.' : '. De reiziger betaalt dit met RTG Pay.'));
  }

  const ontving = (o, p) => !!(p && ctx.pay && ctx.pay.ontvangstZaak &&
    (ctx.pay.ontvangstZaak({ codenaam: p.codenaam, supplierCode: o.vervoerder, idem: 'mobritkosten:' + o.ref, ref: o.ref }) || {}).ok);
  const poging = require('../../lib/betaalpoging')({ vind: opdrachtMet, save, vak: o => o.ritKosten });
  function legRitBetaald(o, codenaam) {
    Object.assign(o.ritKosten, { stand: 'betaald', codenaam, betaaldAt: nu() }); delete o.ritKosten.poging; save();
    ctx.vervoerderHoort(o.vervoerder, 'Kosten betaald', o.ref + ': ' + A.euro(o.ritKosten.centen) + ' voor ' + WAAROM[o.ritKosten.soort] + ' via RTG Pay.');
  }

  async function ritKostenBetaal(session, body = {}) {
    let o = opdrachtMet(schoon(body.ref, 30));
    if (!o || o.reiziger !== session.key || !o.ritKosten) return { status: 404, error: 'Er staat niets open bij deze rit.' };
    const k = o.ritKosten;
    if (k.stand === 'betaald') return { ok: true, herhaald: true, betaald: true, opdracht: ctx.opdrachtBeeld(o, true) };
    if (k.stand !== 'open') return { status: 409, error: 'Dit bedrag staat niet meer open. U hoeft niets te betalen.' };
    if (Number(body.centen) !== k.centen) return { status: 409, code: 'BEVESTIG_BEDRAG', centen: k.centen,
      error: 'Het gaat om ' + A.euro(k.centen) + ' voor ' + WAAROM[k.soort] + '. Bevestig dit bedrag om te betalen.' };
    if (!ctx.pay || typeof ctx.pay.betaalZaak !== 'function') return { status: 503, error: 'RTG Pay is niet bereikbaar. ' + (k.poging ? 'Uw betaling is nog niet bevestigd; probeer het straks opnieuw.' : 'Er is niets afgeschreven.') };
    const codenaam = codenaamVan(session.key);
    poging.begin(o.ref, { at: nu(), codenaam });
    let r;
    try {
      r = await ctx.pay.betaalZaak({ codenaam, supplierCode: o.vervoerder, centen: k.centen, bijlageCenten: 0, soort: 'rit',
        oms: 'Rit: ' + WAAROM[k.soort], ref: o.ref, idem: 'mobritkosten:' + o.ref });
    } catch (e) { return { status: 503, error: 'De betaling kon niet worden bevestigd. Probeer het opnieuw; u betaalt nooit dubbel.' }; }
    o = opdrachtMet(o.ref);
    if (r.error) { if (r.status < 500 && o.ritKosten) poging.einde(o.ref); return { status: r.status || 402, error: r.error, code: r.code }; }
    // liet de vervoerder de kosten intussen vallen, dan geeft ./ritnaloop.js het geld terug
    if (o.ritKosten.stand === 'vervallen') return { status: 409, error: 'De vervoerder rekent u deze kosten niet meer aan. Uw geld gaat vanzelf terug naar uw RTG-saldo.' };
    if (o.ritKosten.stand === 'open') legRitBetaald(o, codenaam);
    return { ok: true, betaald: true, opdracht: ctx.opdrachtBeeld(o, true), bijgeladen: r.bijgeladen || 0 };
  }

  /* De afloop (./ritkosten-einde.js) deelt het bewijs van de betaling. */
  const einde = require('./ritkosten-einde')(ctx, { ontving, legRitBetaald, klok });
  return { ritAfspraakVoor, ritAfspraakNaar, ritKostenBeeld, ritKostenZet, ritKostenBetaal, ritKostenOntving: ontving, ritKostenBetaald: legRitBetaald, ...einde };
};
module.exports.klachtLink = klachtLink;
