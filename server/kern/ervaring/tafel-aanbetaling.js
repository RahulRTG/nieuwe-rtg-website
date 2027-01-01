/* Ervaring-deel "tafel-aanbetaling": HET GELD DAT EEN GAST VOORAF VOOR ZIJN TAFEL
   BETAALT, van betalen tot verrekenen, terug of behouden. De regels staan in
   ../reservering/aanbetaling.js; hier staan de stappen.

   HET GELD GAAT LANGS DE BESTAANDE WEG: betaalZaak en terugZaak van RTG Pay
   (../pay/zaakbetaling*.js), met een vaste sleutel per reservering. Een dubbele
   tik is dezelfde boeking. RTG houdt niets vast: het bedrag staat bij de zaak.

   NIEMAND ZEGT IETS? Dan krijgt de gast zijn geld terug: een dag na de tafel,
   als de zaak niet meldde of hij kwam, en als er na het bezoek iets overblijft.
   De weg terug staat in ./tafel-geldterug.js, het verrekenen in ./tafel-verrekenen.js. */
'use strict';
const klok = require('../../lib/klok');
const regels = require('../reservering/aanbetaling');
const { euro, stand, betaalVerlopen } = regels;

module.exports = (ctx, { antwoordTot, naBetaling }) => {
  const { reserveringen, save, notify, notifySupplier, sseToCustomer, sseToSupplier, payVan, codenaamVan, zaakVan } = ctx;
  const nu = () => klok.datum().toISOString();
  const vindTafel = id => reserveringen().find(x => x.id === id);
  const poging = require('../../lib/betaalpoging')({ vind: vindTafel, save, vak: r => r.aanbetaling });
  const pay = () => (typeof payVan === 'function' && payVan()) || null;
  const metGeld = r => !!(r && r.aanbetaling && r.aanbetaling.betaaldAt);
  const moment = r => r.datum + ' om ' + r.tijd;
  function meldGeld(r, body) {
    if (!r.customerKey) return;
    notify(r.customerKey, { icon: 'betalen', title: r.supplierName || 'Uw tafel', body, scope: 'orders', link: '/apps/foodcourt.html' });
    sseToCustomer(r.customerKey, 'sync', { scope: 'reserveringen' });
  }
  /* Is een kassa met dit bedrag bezig? Twee minuten, en langer zolang RTG Pay een betaling voor die bon kent. */
  function bezet(r) {
    const v = r.aanbetaling && r.aanbetaling.verrekend;
    if (!v || !v.bezig) return false;
    if (klok.nu() - Date.parse(v.sinds) <= regels.LOS_NA_MS) return true;
    return !!(v.bon && pay() && pay().kasZonderBon && pay().kasZonderBon({ supplierCode: r.supplierCode }).some(b => b.bon === v.bon));
  }
  const basis = { reserveringen, save, vindTafel, pay, metGeld, moment, meldGeld, nu, bezet };
  const terug = require('./tafel-geldterug')({ ...basis, notifySupplier, sseToSupplier, zaakVan });
  const { zetTerug, werkTerugAf, vindBetaling } = terug;

  /* Voor het reserveren: moet er vooraf betaald worden, en zag de gast dat bedrag? */
  function vraagVooraf(zaak, personen, begin, akkoordCenten) {
    const centen = regels.bedrag(zaak, personen);
    if (!centen) return { centen: 0 };
    if (Number(akkoordCenten) === centen) return { centen };
    return { status: 409, code: 'BEVESTIG_AANBETALING', aanbetaling: { centen, voorwaarden: regels.voorwaarden(zaak, personen, begin.lastMinute, begin.perDirect) },
      error: zaak.name + ' vraagt ' + euro(centen) + ' vooraf voor deze tafel. Bekijk de voorwaarden en betaal in RTG Eten.' };
  }
  function openstellen(r, centen) {
    r.status = 'wacht-op-betaling';
    r.aanbetaling = { centen, akkoordAt: nu(), ...(r.lastMinute ? { vastNaJa: true } : {}), betaalTot: new Date(klok.nu() + regels.BETAALTIJD_MS).toISOString() };
  }

  function zetBetaald(r, codenaam, at) {
    Object.assign(r.aanbetaling, { betaaldAt: at, codenaam });
    r.aanbetaald = true;
    if (r.status === 'wacht-op-betaling') { // vanaf nu loopt de antwoordtermijn van de zaak
      r.status = 'aangevraagd'; r.at = at; r.antwoordTot = antwoordTot(r, zaakVan(r.supplierCode));
      save(); naBetaling(r);
    } else { r.aanbetaling.terug = { centen: r.aanbetaling.centen, reden: 'De tafel was al vrijgegeven' }; save(); }
  }
  async function betaalTafel(key, rid, akkoordCenten) {
    let r = vindTafel(rid);
    if (!r || r.customerKey !== key) return { status: 404, error: 'Reservering niet gevonden.' };
    if (metGeld(r)) return { ok: true, herhaald: true, reservering: r };
    if (r.status !== 'wacht-op-betaling') return { status: 409, error: r.status === 'verlopen' ? 'De betaaltijd is voorbij en de tafel is vrijgegeven. Vraag hem opnieuw aan.' : 'Voor deze tafel hoeft u niets vooraf te betalen.' };
    if (betaalVerlopen(r)) return { status: 409, error: 'De betaaltijd is voorbij en de tafel is vrijgegeven. Vraag hem opnieuw aan.' };
    const centen = r.aanbetaling.centen, zaak = r.supplierCode;
    if (Number(akkoordCenten) !== centen) return { status: 409, code: 'BEVESTIG_BEDRAG', centen, error: 'U betaalt ' + euro(centen) + ' vooraf. Bevestig dit bedrag.' };
    if (!pay()) return { status: 503, error: 'RTG Pay is niet bereikbaar. ' + (r.aanbetaling.poging ? 'Uw betaling is nog niet bevestigd; probeer het straks opnieuw.' : 'Er is niets afgeschreven.') };
    const codenaam = codenaamVan(key);
    poging.begin(rid, { at: nu(), codenaam });
    let uit;
    try {
      uit = await pay().betaalZaak({ codenaam, supplierCode: zaak, centen, bijlageCenten: 0, soort: 'tafel',
        oms: 'Aanbetaling tafel ' + moment(r), ref: r.id, idem: 'tafelaanbetaling:' + r.id });
    } catch (e) { return { status: 503, error: 'De betaling kon niet worden bevestigd. Probeer het opnieuw; u betaalt nooit dubbel.' }; }
    r = vindTafel(rid);
    if (!r) return { status: 409, error: 'Deze reservering bestaat niet meer.' };
    if (uit.error) { if (!(uit.status >= 500)) poging.einde(rid); return { status: uit.status || 402, error: uit.error, code: uit.code }; }
    if (metGeld(r)) return { ok: true, herhaald: true, reservering: r };   // een gelijktijdige tik was eerst
    zetBetaald(r, codenaam, nu());
    if (r.aanbetaling.terug) { await werkTerugAf([r]); return { status: 409, error: 'De betaaltijd was net voorbij en de tafel is vrijgegeven. Uw geld gaat terug.' }; }
    return { ok: true, reservering: r, bijgeladen: uit.bijgeladen || 0 };
  }

  /* Wat vanzelf afloopt. Berekend bij het lezen en op de halfuurronde. */
  function loopGeldNa(lijst) {
    let n = 0;
    for (const r of (lijst || reserveringen()).filter(x => x.aanbetaling)) {
      const a = r.aanbetaling;
      if (betaalVerlopen(r)) {
        const p = a.poging || { codenaam: r.customerCodename, at: nu() };
        if (vindBetaling(r, p)) zetBetaald(r, p.codenaam, p.at);   // het antwoord viel weg, het geld niet
        else { Object.assign(r, { status: 'verlopen', verlopenAt: nu() }); meldGeld(r, 'De betaling voor uw tafel op ' + moment(r) + ' kwam niet op tijd. De tafel is vrijgegeven; ' + (a.poging ? 'is er toch iets afgeschreven, dan gaat dat terug.' : 'er is niets afgeschreven.')); }
        n++; continue;
      }
      // betaald nadat de tafel al was afgezegd of vrijgegeven: alles terug
      if (r.status !== 'wacht-op-betaling' && vindBetaling(r)) { zetTerug(r, 'De tafel ging niet door'); n++; continue; }
      if (stand(a) !== 'betaald') continue;
      if (['geweigerd', 'verlopen'].includes(r.status) || (r.status === 'geannuleerd' && r.geannuleerdDoor === 'zaak')) { if (zetTerug(r, 'De tafel ging niet door')) n++; continue; }
      const start = regels.beginMs(r, zaakVan(r.supplierCode)), dagLater = start != null && klok.nu() > start + regels.KOMST_MS;
      if (r.status === 'afgerond' || r.tafelVerlatenAt || (r.status === 'aangekomen' && dagLater)) { if (zetTerug(r, 'Het is niet met uw rekening verrekend')) n++; }
      else if (r.status === 'bevestigd' && dagLater && zetTerug(r, 'De zaak meldde niet of u bent gekomen')) {
        n++; notifySupplier(r.supplierCode, { icon: 'table', title: 'Aanbetaling terug naar de gast', over: { soort: 'reservering', id: r.id }, body: moment(r) + ', ' + r.personen + 'p: u meldde niet of de gast kwam. ' + euro(a.centen) + ' gaat terug.' });
      }
    }
    if (n) save();
    return n;
  }

  /* Dezelfde reservering, met het geld als stand en uitleg in plaats van als administratie. */
  const voorGast = r => (r.aanbetaling ? { ...r, aanbetaling: regels.beeld(r, zaakVan(r.supplierCode)) } : r);

  /* Meteen afmaken wat een besluit in gang zette; wat niet lukt doet de halfuurronde. */
  async function rondGeldAf(rid) {
    const rij = () => [vindTafel(rid)].filter(Boolean);
    loopGeldNa(rij()); await werkTerugAf(rij());
  }

  /* De gast wist zijn account: een tafel die op betaling wacht stopt, en een betaling die
     toch gelukt blijkt gaat terug zolang zijn rekening nog bestaat (opzet/geldvoorvertrek.js). */
  async function vertrek(key) {
    const van = reserveringen().filter(r => key && r.customerKey === key && r.aanbetaling);
    for (const r of van) {
      if (r.status === 'wacht-op-betaling') r.status = 'geannuleerd'; else if (!r.aanbetaling.poging) continue;
      if (vindBetaling(r, r.aanbetaling.poging || { codenaam: r.customerCodename, at: nu() })) zetTerug(r, 'De tafel ging niet door');
      save();
    }
    await werkTerugAf(van);
  }

  // wat hij hoort voor hij zijn account wist (opzet/geldbijwissen.js)
  const onzeker = key => reserveringen().filter(r => key && r.customerKey === key && r.aanbetaling).flatMap(r => {
    const a = r.aanbetaling, wat = 'uw tafel bij ' + r.supplierName + ' op ' + moment(r);
    return a.terug && !a.terug.at && a.terug.gemeld ? [{ wat, tekort: true }] : a.poging && !metGeld(r) && !terug.bewezen(r, a.poging) ? [{ wat }] : [];
  });

  return { voorGast, rondGeldAf, vertrek, onzeker, vraagVooraf, openstellen, betaalTafel, loopGeldNa, ...terug,
    ...require('./tafel-verrekenen')({ ...basis, zetTerug, werkTerugAf }) };
};
