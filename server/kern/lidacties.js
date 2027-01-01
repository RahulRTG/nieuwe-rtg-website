/* Lidacties: de transactiefuncties van het lid als kern-module met
   EXPLICIETE afhankelijkheden. Bestellen, tickets en ritten, elk als
   (session, body) -> { ok, ... } | { status, error }. Dit zijn exact de
   functies achter de app-knoppen EN achter Rahul (via de
   acties-registry in server.js), dus er is een codepad en geen drift.
   De regels reizen mee: ledenprijsgarantie, 86 van de keuken, de
   leeftijds/alcohol-grens per land, het zorgprofiel en het betaalmoment
   van de zaak. */
// De transactie-index (O(1) opzoeken op ref/klant/zaak) komt rechtstreeks uit de
// opslaglaag: db.js is een singleton en de index hoort bij de collecties zelf.
const { bewerkCollectie, STORE, orderMetRef, ordersVoegToe, ordersVanKlant, boekingMetRef, boekingenVoegToe } = require('../db');

const tijdzone = require('./tijdzone');

const voordeel = require('./ledenvoordeel');
module.exports = ({ db, save, crypto, schoon, PERSONAS, findSupplier, ledenPrijs, optieAan,
  leeftijdVan, geborenVan, idGeverifieerd, alcoholGrensVan, pickupCode, entreeCode, ticketsVoorSlot,
  fooiUit, pasTegoedToe, herstelTegoed, verdienPunten, liveCodename, haversine, pushLive,
  notifySupplier, sseToSupplier, sseToOffice, zorgVoor, zorgMee, zorgContact, keuken,
  facturatie, pay, vakwerk, appbrug }) => {

  const lidSleutels = ['orders', 'boekingen', 'rides', 'punten'];
  const lidSave = (sleutels = lidSleutels) => typeof save.bestaande === 'function'
    ? save.bestaande(sleutels) : save();

  /* Een betaalde lidtransactie wordt een factuur -- waarom dat er niet was en
     waarom het op EEN plek staat: zie de kop van ./lidacties/factuur.js. */
  const factuurVoorLid = require('./lidacties/factuur').maakFactuurVoorLid(facturatie);

  /* Zodra het lid echt bij een partner koopt, opent de chatlijn: ze zijn
     dan geen vreemden meer. Idempotent en stil voor gasten. */
  const openLijnVoor = (s, session) => {
    if (!s || session.tier === 'guest') return;
    try { zorgContact(s, session.key, liveCodename(session), session.tier); } catch (e) {}
  };

function koopTicketVoor(session, body) {
  const s = findSupplier(body.supplierCode);
  const caps = s ? (db.capsVan(s)) : [];
  if (!s || !caps.includes('tickets')) return { status: 404, error: 'Geen activiteitenpartner gevonden.' };
  const act = (s.activiteiten || []).find(a => a.id === body.activiteitId);
  if (!act) return { status: 404, error: 'Deze activiteit bestaat niet (meer).' };
  const datum = String(body.datum || '');
  const tijd = String(body.tijd || '');
  const vandaagBijZaak = tijdzone.datumIn(null, tijdzone.zaakZoneOfHuis(s));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || datum < vandaagBijZaak)
    return { status: 400, error: 'Kies een datum vanaf vandaag.' };
  if (!(act.tijden || []).includes(tijd)) return { status: 400, error: 'Kies een tijdslot van deze activiteit.' };
  /* De sluitdag van de zaak (kern/activiteitendicht.js): een gesloten dag is
     niet vol maar DICHT, en dat verschil hoort de gast te lezen -- "vol" nodigt
     uit tot een ander slot op dezelfde dag, "gesloten" niet. */
  const dicht = require('./activiteitendicht').dichtOp(s, datum, act.id, tijd);
  if (dicht) return { status: 409, error: (dicht.tijd ? 'Dit tijdslot gaat niet door' : s.name + ' is op ' + datum + ' gesloten') +
    (dicht.reden ? ' (' + dicht.reden + ')' : '') + '. Kies een ander moment.' };
  const personen = Math.min(10, Math.max(1, parseInt(body.personen, 10) || 1));
  const bezet = ticketsVoorSlot(s.code, act.id, datum, tijd).reduce((n, t) => n + (t.personen || 1), 0);
  if (bezet + personen > act.capaciteit)
    return { status: 409, error: 'Dit tijdslot heeft nog ' + Math.max(0, act.capaciteit - bezet) + ' plek(ken). Kies een ander slot.' };
  const codename = session.account ? session.account.codename : PERSONAS[session.tier].codename;
  const ticket = {
    ref: 'RTG-T-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
    // geen code op de boeking: de entreecode is een bearer in kern/tickettoegang.js
    kind: 'ticket',
    supplierCode: s.code, supplierName: s.name,
    customerTier: session.tier, customerKey: session.key, customerCodename: codename,
    ...(session.contractOnbekend ? { koperOnbekend: true } : {}),
    service: { id: act.id, name: act.name, soort: 'ticket' },
    activiteitId: act.id, datum, tijd, personen,
    zorg: zorgMee(session.key, { zaak: s.code, reden: 'zorgprofiel meegegeven bij een boeking' }),
    ...voordeel.regel(s, [act.prijs], personen),
    wanneer: datum + ' ' + tijd,
    betaalMoment: 'vooraf', status: 'wacht-op-betaling', paid: false, at: new Date().toISOString()
  };
  boekingenVoegToe(ticket);
  lidSave();
  return { ok: true, ticket }; // afrekenen via /api/booking/pay of Rahul
}

  /* De bestel- en ritlaag draaien als submodules op een gedeelde context,
     een keer opgebouwd bij het opstarten. */
  /* De submodules krijgen `factuurVoorLid` en NIET de facturatiemotor zelf:
     dan is er een plek die weet hoe een lidtransactie een factuur wordt, en
     kan geen van de vier er zijn eigen variant naast zetten. */
  const ctx = { db, bewerkCollectie, store: STORE, save: lidSave, crypto, schoon, PERSONAS, findSupplier, ledenPrijs, optieAan, factuurVoorLid,
    leeftijdVan, geborenVan, idGeverifieerd, alcoholGrensVan, pickupCode, entreeCode, ticketsVoorSlot,
    fooiUit, pasTegoedToe, herstelTegoed, verdienPunten, liveCodename, haversine, pushLive, pay, vakwerk, appbrug,
    notifySupplier, sseToSupplier, sseToOffice, zorgVoor, zorgMee, zorgContact, keuken,
    orderMetRef, ordersVoegToe, ordersVanKlant, boekingMetRef, boekingenVoegToe, openLijnVoor };
  ctx.boekingFactuur = require('./lidacties/factuur').maakBoekingFactuur(facturatie, ctx);
  const { betaalBoekingVoor } = require('./lidacties/boekingen')(ctx);
  const { plaatsOrderVoor, betaalOrderVoor } = require('./lidacties/bestellen')(ctx);
  const { rekeningVoor, betaalRekeningVoor } = require('./lidacties/rekening')(ctx);
  const { vraagRitVoor, betaalRitVoor } = require('./lidacties/ritten')(ctx);

  return { plaatsOrderVoor, betaalOrderVoor, rekeningVoor, betaalRekeningVoor, koopTicketVoor, betaalBoekingVoor, vraagRitVoor, betaalRitVoor };
};
