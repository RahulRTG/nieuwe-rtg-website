/* Ervaring-deel "tafel-einde": hoe een tafel ophoudt zonder dat de gast het deed.

     de zaak annuleert   een bevestigde tafel, met een reden die de gast leest
     niemand antwoordt   een aanvraag verloopt (../reservering/capaciteit.js zegt
                         wanneer) en houdt vanaf dat moment geen plek meer vast
     het voorstel verloopt  een andere tijd waar de gast niet op antwoordde

   In alle drie hoort de gast het. Dat verlopen wordt berekend; het bericht gaat
   uit zodra iemand de lijst leest of op het halfuur van de fluisterronde
   (opzet/kernlaag5.js), en precies een keer.

   GELD: de zaak die annuleert of niet antwoordt, houdt nooit iets: wat de gast vooraf
   betaalde gaat terug (./tafel-aanbetaling.js). Hangt er een
   betaalde Vonk-tafel aan, dan zet dit de match op "geen tafel" en krijgen beiden
   hun geld terug langs de bestaande weg (../vonk/payment.js). */
'use strict';
const klok = require('../../lib/klok');
const { aanvraagVerlopen, tegenvoorstelVerlopen } = require('../reservering/capaciteit');
const { zaakbeeld } = require('../reservering/zaakbeeld');

module.exports = (ctx, { naBesluit, vonkMatch, geldTerug = () => {} }) => {
  const { reserveringen, save, notify, notifySupplier, sseToCustomer, sseToSupplier, vandaag } = ctx;
  const nu = () => klok.datum().toISOString();
  const moment = r => r.datum + ' om ' + r.tijd;

  function meldGast(r, body) {
    if (!r.customerKey) return;
    notify(r.customerKey, { icon: 'table', title: r.supplierName || 'Uw tafel', body, scope: 'orders' });
    sseToCustomer(r.customerKey, 'sync', { scope: 'reserveringen' });
  }
  function geenVonkTafel(r) {
    const m = vonkMatch(r.id);
    if (!m) return;
    Object.assign(m, { reserveringStatus: r.status, status: 'reservering-geweigerd', reservationEvidence: { state: 'REJECTED',
      finality: 'SOURCE_ATTESTED', missing: ['provider-confirmation', 'operational-outcome'] } });
    for (const wie of [m.a, m.b]) {
      notify(wie, { icon: 'bar', title: r.supplierName, body: 'Jullie tafel gaat niet door. Open deze match in Vonk om uw betaling terug te krijgen.' });
      sseToCustomer(wie, 'vonk', { kind: 'reservation-decision', id: m.id });
    }
  }

  function loopTafelsNa(lijst) {
    const om = (lijst || reserveringen()).filter(r => aanvraagVerlopen(r) || (tegenvoorstelVerlopen(r) && !r.tegenvoorstel.gemeld));
    for (const r of om) {
      if (r.status === 'aangevraagd') {
        Object.assign(r, { status: 'verlopen', verlopenAt: nu() });
        geldTerug(r, 'De zaak antwoordde niet op tijd');
        geenVonkTafel(r);
        meldGast(r, (r.supplierName || 'De zaak') + ' heeft niet op tijd geantwoord op uw aanvraag voor ' + moment(r) + '. De aanvraag is vervallen; u bent niets verschuldigd.' + (r.aanbetaling ? ' Wat u vooraf betaalde gaat terug.' : ''));
        notifySupplier(r.supplierCode, { icon: 'table', title: 'Aanvraag verlopen', over: { soort: 'reservering', id: r.id },
          body: moment(r) + ', ' + r.personen + 'p: er kwam geen antwoord. De plaatsen zijn weer vrij.' });
        naBesluit(r);
      } else {
        r.tegenvoorstel.gemeld = nu();
        geldTerug(r, 'U nam de andere tijd niet aan');
        meldGast(r, 'Het voorstel voor ' + moment(r) + ' is verlopen; de tafel wordt niet meer vastgehouden. Vraag gerust een nieuwe tijd aan.');
      }
      sseToSupplier(r.supplierCode, 'sync', { scope: 'reserveringen' });
    }
    if (om.length) save();
    return om.length;
  }

  function zaakAnnuleert(supplier, rid, redenIn) {
    const r = reserveringen().find(x => x.id === rid && x.supplierCode === supplier.code);
    if (!r) return { status: 404, error: 'Reservering niet gevonden.' };
    if (r.status === 'geannuleerd' && r.geannuleerdDoor === 'zaak') return { ok: true, herhaald: true, reservering: zaakbeeld(r) };
    if (r.status !== 'bevestigd') return { status: 409, error: 'Alleen een bevestigde tafel kunt u annuleren.' };
    const reden = String(redenIn || '').replace(/[<>]/g, '').trim().slice(0, 160);
    if (!reden) return { status: 400, error: 'Waarom gaat de tafel niet door? Dat leest de gast.' };
    Object.assign(r, { status: 'geannuleerd', geannuleerdDoor: 'zaak', annuleerReden: reden, geannuleerdAt: nu() });
    geldTerug(r, 'De zaak annuleerde uw tafel');
    const t = r.tafel && r.datum === vandaag() && (supplier.tables || []).find(x => x.name === r.tafel);
    if (t && t.status === 'gereserveerd' && !reserveringen().some(x => x !== r && x.supplierCode === r.supplierCode && x.datum === r.datum &&
      x.tafel === r.tafel && x.status === 'bevestigd')) t.status = 'vrij';
    geenVonkTafel(r);
    save();
    meldGast(r, 'Uw tafel op ' + moment(r) + ' gaat niet door: ' + reden + '. U bent niets verschuldigd.');
    sseToSupplier(supplier.code, 'sync', { scope: 'reserveringen' });
    return { ok: true, reservering: zaakbeeld(r) };
  }

  return { loopTafelsNa, zaakAnnuleert };
};
