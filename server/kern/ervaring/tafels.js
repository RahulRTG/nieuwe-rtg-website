/* Ervaring-deel "tafels" (kern/ervaring): tafelreserveringen en de
   tafelplanning - van losse aanvragen naar een gedekte avond, met walk-ins
   en komst-meldingen. Verbatim afgesplitst uit kern/ervaring.js. */
const { createHash } = require('crypto');
const beleid = require('../reservering/beleid');
const huisklok = require('../../lib/klok').nu; // het beleid rekent in milliseconden, `nu` is hier een tekst
const capaciteit = require('../reservering/capaciteit');
const { betaalVerlopen } = require('../reservering/aanbetaling');
const { zaakbeeld } = require('../reservering/zaakbeeld');

module.exports = (ctx) => {
  const { db, save, findSupplier, notify, notifySupplier, sseToCustomer, sseToSupplier, sseToOffice, zijnVrienden, ticketsVoorSlot, optieAan,
    orderMetRef, boekingMetRef, boekingenVanKlant, id, nu, vandaag, rond, MELDING_SCOPES, trustPlane,
    bewijsHospitalityBesluit } = ctx;

  const { observe, metricTimer, finish } = require('./trust-meting')(trustPlane);
  const vindVonkMatch = reservationId => {
    const matches = db.data.vonk && Array.isArray(db.data.vonk.matches) ? db.data.vonk.matches : [];
    return matches.find(m => m.reserveringId === reservationId);
  };
  const besluit = require('./reservering-besluit')({ ...ctx, observe, metricTimer, finish, vindVonkMatch,
    vindReservering: (supplierCode, rid) => (db.data.reserveringen || [])
      .find(x => x.id === rid && x.supplierCode === supplierCode) });
  // hoe een tafel ophoudt zonder de gast: de zaak annuleert, of niemand antwoordt
  const einde = require('./tafel-einde')({ ...ctx, reserveringen: () => db.data.reserveringen || [] },
    { naBesluit: r => naBesluit(r), vonkMatch: vindVonkMatch, geldTerug: (r, reden) => geld.zetTerug(r, reden) });
  // wat de gast vooraf betaalt: ./tafel-aanbetaling.js. De zaak hoort pas van de tafel als hij betaald is.
  const geld = require('./tafel-aanbetaling')({ ...ctx, zaakVan: findSupplier, reserveringen: () => db.data.reserveringen || [] },
    { antwoordTot: capaciteit.antwoordTot, naBetaling: r => meldZaak(r) });
  function loopTafelsNa(lijst) {
    const n = geld.loopGeldNa(lijst) + einde.loopTafelsNa(lijst);
    geld.werkTerugAf(lijst).catch(() => {});   // lukt het nu niet, dan de volgende ronde
    return n;
  }
  const meldZaak = require('./tafel-bericht')(ctx);

  function beslisReservering(supplier, rid, action, authority) {
    loopTafelsNa((db.data.reserveringen || []).filter(r => r.id === rid)); // te laat is te laat
    const uit = besluit(supplier, rid, action, authority);
    if (!uit || !uit.ok) return uit;
    if (uit.reservering.status === 'geweigerd' && geld.zetTerug(uit.reservering, 'De zaak kon u niet plaatsen')) save();
    naBesluit(uit.reservering);   // een vervangende tafel: ./tafel-vervang
    return { ...uit, reservering: zaakbeeld(uit.reservering) };   // het antwoord gaat naar de zaak
  }

  /* Lazy sweep: reserveringen waarvan de 24u-bedenktijd voorbij is worden
     definitief zodra iemand ze opvraagt. Eén keer opslaan als er iets rijpte. */
  function rijpMaak(lijst) {
    let veranderd = false;
    for (const r of lijst) if (beleid.rijp(r, huisklok())) veranderd = true;
    if (veranderd) save();
    loopTafelsNa(lijst);
  }

  function reserveerTafel(sess, codename, body, { alBetaald = false } = {}) {
    const s = findSupplier(body.supplierCode);
    if (!s) return { status: 404, error: 'Partner niet gevonden.' };
    /* Dezelfde vraag nog eens is geen tweede tafel: wie geen antwoord kreeg, mag op dezelfde sleutel opnieuw vragen en
       krijgt dan de reservering die er al staat, wat er bij de zaak intussen ook veranderde. De zaak ziet deze rij, dus
       staat er een vingerafdruk van de sleutel en niet de sleutel zelf. */
    const idem = body.idempotencyKey ? createHash('sha256').update(String(body.idempotencyKey)).digest('hex').slice(0, 32) : null;
    const eerder = idem && (db.data.reserveringen || []).find(r => r.idem === idem && r.customerKey === sess.key &&
      r.supplierCode === s.code && r.datum === body.datum && r.tijd === body.tijd);
    if (eerder) return { ok: true, reservering: eerder };
    if (!(s.tables || []).length) return { status: 409, error: s.name + ' werkt niet met tafelreserveringen.' };
    if (s.settings && s.settings.reservationsOpen === false) return { status: 409, error: s.name + ' neemt op dit moment geen reserveringen aan.' };
    const datum = String(body.datum || '');
    const tijd = String(body.tijd || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || datum < vandaag()) return { status: 400, error: 'Kies een datum vanaf vandaag.' };
    if (!/^\d{2}:\d{2}$/.test(tijd)) return { status: 400, error: 'Kies een tijd (bijv. 20:00).' };
    const personen = Math.min(20, Math.max(1, parseInt(body.personen, 10) || 2));
    // dubbele aanvraag voor hetzelfde moment tegenhouden
    if ((db.data.reserveringen || []).some(r => r.customerKey === sess.key && r.supplierCode === s.code &&
      r.datum === datum && r.tijd === tijd && ['aangevraagd', 'bevestigd', 'wacht-op-betaling'].includes(r.status) && !betaalVerlopen(r)))
      return { status: 409, error: 'U heeft hier al een reservering voor dit moment.' };
    // Beschikbaarheid opnieuw beoordelen bij uitvoering, niet alleen bij tonen.
    const capacityTimer = metricTimer({ capability: 'hospitality.availability.check',
      boundary: 'supplier:' + s.code });
    let beschikbaar;
    try {
      beschikbaar = capaciteit.past(s,db.data.reserveringen,datum,tijd,personen);
      finish(capacityTimer, { outcome: 'SUCCEEDED', domainOutcome: beschikbaar ? 'AVAILABLE' : 'FULL',
        measurementKey: body.idempotencyKey ? 'availability:' + body.idempotencyKey : null });
    } catch (e) {
      finish(capacityTimer, { outcome: 'FAILED', domainOutcome: 'CAPACITY_CHECK_FAILED',
        errorClass: e.code || 'CAPACITY_EXCEPTION' });
      throw e;
    }
    observe({ capability: 'hospitality.availability.check', boundary: 'supplier:' + s.code,
      subjectRef: { domain: 'hospitality', type: 'availability-window', id: s.code + ':' + datum + ':' + tijd },
      predicate: 'hospitality.capacity.available', value: { available: beschikbaar },
      evidence: { available: beschikbaar, requestedSeats: personen, source: 'reservation-capacity' },
      policy: { id: 'hospitality-policy', version: 1, decision: 'SHADOW' } });
    if (!beschikbaar)
      return {status:409,error:'Dit tijdstip is inmiddels vol. Kies een andere tijd.'};
    // het gedeelde reserverings-beleid: 24u bedenktijd (of last-minute/per-direct)
    const begin = beleid.beginToestand({ datum, tijd, perDirect: !!body.perDirect, nu: huisklok() });
    // vraagt de zaak iets vooraf, dan moet de gast dat bedrag hebben gezien (Vonk nam het zelf al)
    const vooraf = alBetaald ? { centen: 0 } : geld.vraagVooraf(s, personen, begin, body.aanbetalingCenten);
    if (vooraf.error) return vooraf;
    const bookingTimer = metricTimer({ capability: 'reservation.request', boundary: 'supplier:' + s.code });
    const r = {
      id: id(), supplierCode: s.code, supplierName: s.name,
      customerKey: sess.key, customerCodename: codename, tier: sess.tier,
      datum, tijd, personen, notitie: String(body.notitie || '').slice(0, 140),
      status: 'aangevraagd', at: nu(), ...(idem ? { idem } : {})
    };
    r.antwoordTot = capaciteit.antwoordTot(r, s);   // daarna is de aanvraag verlopen: ./tafel-einde.js
    Object.assign(r, begin, { aanbetalingCenten: vooraf.centen, aanbetaald: !vooraf.centen });
    if (vooraf.centen) geld.openstellen(r, vooraf.centen);
    db.data.reserveringen.unshift(r);
    db.data.reserveringen = db.data.reserveringen.slice(0, 20000);
    try { save(); }
    catch (e) {
      finish(bookingTimer, { outcome: 'FAILED', domainOutcome: 'REQUEST_NOT_PERSISTED',
        errorClass: e.code || 'STORAGE_EXCEPTION' });
      throw e;
    }
    finish(bookingTimer, { outcome: 'SUCCEEDED', domainOutcome: 'REQUESTED',
      measurementKey: 'reservation-requested:' + r.id });
    observe({ capability: 'reservation.request', boundary: 'supplier:' + s.code,
      subjectRef: { domain: 'hospitality', type: 'reservation', id: r.id },
      predicate: 'reservation.requested', value: { status: r.status },
      evidence: { status: r.status, supplierRef: s.code, date: datum, time: tijd, people: personen },
      policy: { id: 'hospitality-policy', version: 1, decision: 'SHADOW' } });
    if (!vooraf.centen) meldZaak(r);
    return { ok: true, reservering: r };
  }
  function mijnReserveringen(key, limiet = 25) {
    const mijn = (db.data.reserveringen || []).filter(r => r.customerKey === key);
    rijpMaak(mijn);
    return mijn.slice(0, limiet).map(geld.voorGast);
  }
  const annuleerReservering = require('./tafel-afzegging')({ save, notifySupplier, sseToSupplier, naAfzegging: r => geld.naAfzegging(r),
    vindEigen: (key, rid) => (db.data.reserveringen || []).find(x => x.id === rid && x.customerKey === key) });
  /* ---- 1b. de tafelplanning: van losse aanvragen naar een gedekte avond ----
     De toewijzing, de komst-meldingen en de walk-in draaien als submodule op
     dezelfde context (plus de gedeelde rijpMaak-sweep); zie
     ervaring/tafelplanning.js. */
  const { tafelplanning, reserveringTafel, reserveringKomst, walkIn } = require('./tafelplanning')(ctx, { rijpMaak, geld });

  const { tafelHerstel, naBesluit } = require('./tafel-vervang')(ctx, { reserveer: reserveerTafel, annuleer: annuleerReservering });
  tafelHerstel.geld = geld;
  tafelHerstel.einde = { ...einde, loopTafelsNa };   // opzet/kernlaag2b.js en kernlaag5.js lezen hem hier

  return { tafelHerstel, reserveerTafel, mijnReserveringen, annuleerReservering, beslisReservering,
    tafelplanning, reserveringTafel, reserveringKomst, walkIn };
};
