/* Lidacties (deelmodule): ritten: vraagRitVoor (slimme offerte op afstand
   en tarief, leeftijdsgrens voor jets/helikopters, vooruit, het
   zorgprofiel voor de chauffeur) en betaalRitVoor.
   Context: kern/lidacties.js. */
const ritreferentie = require('./ritreferentie');
const voordeel = require('../ledenvoordeel');
const ritafspraak = require('../mobiliteit/ritafspraak');
module.exports = (ctx) => {
  const { db, save, crypto, schoon, PERSONAS, findSupplier, ledenPrijs, optieAan,
    leeftijdVan, geborenVan, alcoholGrensVan, pickupCode, entreeCode, ticketsVoorSlot,
    fooiUit, liveCodename, haversine, pushLive,
    notifySupplier: meld, sseToSupplier, sseToOffice, zorgVoor, zorgMee, zorgContact, keuken,
    orderMetRef, ordersVoegToe, boekingMetRef, boekingenVoegToe, openLijnVoor, factuurVoorLid } = ctx;
  const { rekenAf, metBetaalslot } = require('./afrekenen')(ctx);
function vraagRitVoor(session, body, { vraagtAkkoord } = {}) {
  if (session.tier === 'guest') return { status: 403, error: 'Alleen voor leden.' };
  const s = findSupplier(body.supplierCode);
  const caps = s ? (db.capsVan(s)) : [];
  if (!s || !caps.includes('rides')) return { status: 404, error: 'Geen vervoerspartner gevonden.' };
  // activiteitenzaken rijden alleen hun eigen transfers: die regel je via je ticket
  if (s.type === 'activiteit') return { status: 409, error: 'De transfer van ' + s.name + ' regel je via je ticket (Ter plaatse, Mijn tickets).' };
  if (!optieAan(s, 'ritten')) return { status: 409, error: s.name + ' neemt op dit moment geen ritaanvragen aan.' };
  /* De vervoerder kiest ritten met bestemming vooraf, onderweg, of beide
     (ZAAK_OPTIES in kern/leverancier.js). Ook een eenmanszaak kiest dit zelf.
     Deze domeinpoort bepaalt of de rit mag bestaan, vóór de appbrug hem op
     het dispatchbord zet. Een weigering noemt reden en herstelweg. */
  const metDoel = !!(body.toCode || (Number.isFinite(body.toLat) && Number.isFinite(body.toLng)));
  if (metDoel && !optieAan(s, 'rittenMetDoel'))
    return { status: 409, error: s.name + ' rijdt alleen ritten waarbij u de bestemming onderweg doorgeeft.', code: 'alleen-zonder-doel' };
  if (!metDoel && !optieAan(s, 'rittenZonderDoel'))
    return { status: 409, error: s.name + ' vraagt om een bestemming voordat de rit begint. Kies er een en probeer het opnieuw.', code: 'doel-nodig' };
  /* Leeftijd uit het paspoort: privejets en helikopters boek je vanaf 18 jaar.
     Hier stond `lftR != null &&` voor, en dat maakte de grens fail-open:
     leeftijdVan geeft null zodra de geboortedatum ontbreekt of niet klopt, dus
     een onbekende leeftijd telde als volwassen. De broer-route in dezelfde map
     beslist dezelfde vraag andersom en schrijft dat ook op (bestellen.js: "een
     onbekende of ongeverifieerde leeftijd telt dus als te jong"). Een grens die
     bij twijfel doorlaat is geen grens. */
  const lftR = leeftijdVan(geborenVan(session));
  const volwassen = lftR >= 18;
  if ((s.type === 'jet' || s.type === 'helikopter') && !volwassen)
    return { status: 403, error: (s.type === 'helikopter' ? 'Helikoptervluchten' : 'Privejets') + ' boek je vanaf 18 jaar' + (lftR == null ? '; vul eerst je geboortedatum in je paspoort in.' : '. Een taxi regelen we graag voor je.') };
  const dest = body.toCode ? findSupplier(body.toCode) : null;
  const codename = liveCodename(session);
  // slimme offerte: afstand uit de live-locatie en de bestemming, anders een
  // realistisch stadsgemiddelde; prijs volgt het tarief van de vervoerder
  const pax = Math.min(9, Math.max(1, Number(body.passengers) || 1));
  const koffers = Math.min(9, Math.max(0, Number(body.luggage) || 0));
  const L = db.data.live[session.key];
  const van = (L && Number.isFinite(L.lat)) ? { lat: L.lat, lng: L.lng } : (s.loc || null);
  const naar = dest && dest.loc ? dest.loc : null;
  let km = s.type === 'jet' ? 350 : (s.type === 'helikopter' ? 60 : 9);
  const meters = haversine(van, naar);
  if (meters != null && meters > 200) km = Math.max(1, meters / 1000);
  // geen tarief, geen prijs
  const t = s.settings && s.settings.tarief;
  if (!t) return { status: 409, error: s.name + ' heeft nog geen tarief ingesteld, dus een rit aanvragen kan nog niet.' };
  const tarief = Math.round(Math.max(t.minimum || 0, (t.start || 0) + (t.perKm || 0) * km));
  const quote = voordeel.prijsVoorLid(s, tarief);
  /* Kosten bij te laat annuleren of niet komen: alleen vooraf getoond en alleen als de
     reiziger vooraf betaalt. Wie het niet kan bevestigen (de assistent), betaalt ze niet. */
  const vooraf = (optieAan(s, 'betaalVooraf') || !volwassen) && quote > 0;
  const ritAfspraak = vraagtAkkoord && vooraf ? ritafspraak.afspraakVan(s, quote * 100) : null;
  if (!ritafspraak.magDoor(ritAfspraak, body.ritkosten)) return { status: 409, code: 'BEVESTIG_RITKOSTEN', ritkosten: ritAfspraak, prijs: quote * 100,
    error: ritafspraak.voorwaarden(ritAfspraak, !!body.date) };
  const ref = ritreferentie(db.data.rides, crypto);
  if (!ref) return { status: 503, error: 'Een unieke ritaanvraag maken lukt nu niet. Probeer het opnieuw.' };
  const ride = {
    ref,
    supplierCode: s.code, supplierName: s.name, type: s.type,
    customerTier: session.tier, customerKey: session.key, customerCodename: codename,
    from: schoon(body.from || 'Huidige locatie', 80),
    to: schoon(body.to || (dest && dest.name) || '', 80),
    toCode: dest ? dest.code : null,
    when: schoon(body.when || 'Zo snel mogelijk', 40),
    // vooruit plannen: datum en tijd geven een geplande rit (taxi en jet)
    plannedFor: (() => {
      const d = schoon(body.date, 10), u = schoon(body.time, 5);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
      const iso = d + 'T' + (/^\d{2}:\d{2}$/.test(u) ? u : '12:00') + ':00';
      return isNaN(new Date(iso)) ? null : iso;
    })(),
    passengers: pax, luggage: koffers, note: schoon(body.note, 140),
    // de chauffeur weet het (alleen met toestemming): bijv. rolstoel of medicatie
    zorg: zorgMee(session.key, { zaak: s.code, reden: 'zorgprofiel meegegeven bij een rit' }),
    km: Math.round(km * 10) / 10, quote, ...voordeel.merk(s, tarief, quote),
    driver: null, vehicle: null, ...(ritAfspraak ? { ritAfspraak } : {}),
    // de vervoerder kiest het betaalmoment: vooraf (standaard) of achteraf;
    // jeugdleden (15-17) betalen altijd vooraf
    // ook hier fail-closed: onbekende leeftijd telt als jeugdlid, dus vooraf betalen
    betaalMoment: (optieAan(s, 'betaalVooraf') || !volwassen) ? 'vooraf' : 'achteraf',
    status: vooraf ? 'wacht-op-betaling' : 'aangevraagd',
    paid: quote === 0, at: new Date().toISOString()
  };
  if (ride.plannedFor) ride.when = 'Gepland: ' + ride.plannedFor.slice(0, 16).replace('T', ' ');
  db.data.rides.unshift(ride);
  save();
  if (ride.status === 'aangevraagd') {
    (meld.naOpslag || meld)(s.code, { icon: 'auto', title: 'Nieuwe ritaanvraag', body: codename + ': ' + ride.from + ' naar ' + (ride.to || 'bestemming') + ' \u00B7 ' + pax + 'p \u00B7 \u20AC ' + quote });
    sseToSupplier(s.code, 'sync', { scope: 'orders' });
    sseToOffice('sync', { scope: 'orders' });
  }
  pushLive(session.key);
  return { ok: true, ride };
}

async function betaalRitVoor(session, body) {
  return metBetaalslot(session, async () => {
  let r = db.data.rides.find(x => x.ref === body.ref && (x.customerKey || x.customerTier) === session.key);
  if (!r) return { status: 404, error: 'Rit niet gevonden.' };
  if (r.paid) return { status: 409, error: 'Al betaald.' };
  /* Dezelfde grendel als bij een bestelling, en om dezelfde reden: de annulering
     zet `paid` juist weer op false (ervaring/leden/annuleren.js: paid=false,
     refunded=true, status 'geweigerd'), zodat de poort hierboven wegvalt en een
     al terugbetaalde rit opnieuw betaald kon worden -- punten er nog eens bij en
     de vervoerder kreeg opnieuw "Nieuwe ritaanvraag (betaald)" voor een rit die
     niet meer bestaat. De verloopgrens hieronder ving dat niet: die geldt alleen
     bij 'wacht-op-betaling'. */
  if (r.refunded || ['geweigerd', 'terugbetaald', 'geannuleerd'].includes(r.status))
    return { status: 409, error: 'Deze rit is geannuleerd (' + r.status + ') en kan niet opnieuw betaald worden.' };
  // de verloopgrens geldt alleen voor vooraf betalen; achteraf mag later
  const ontvangst = ctx.pay.ontvangstZaak({ codenaam: ctx.liveCodename(session), supplierCode: r.supplierCode,
    idem: 'rit:' + r.ref, ref: r.ref });
  if (!ontvangst && r.status === 'wacht-op-betaling' && Date.now() - new Date(r.at) > 30 * 60000) return { status: 410, error: 'Deze aanvraag is verlopen. Vraag de rit opnieuw aan.' };
  const geld = await rekenAf({ session, supplierCode: r.supplierCode, supplierNaam: r.supplierName,
    bedrag: r.quote, fooi: fooiUit(body, r.quote), soort: 'rit', ref: r.ref, idem: 'rit:' + r.ref,
    onderwerpen: [r], collectie: 'rides' });
  if (geld.error) return geld;
  if (geld.herhaald) return { status: 409, error: 'Deze rit is al betaald.' };
  r = db.data.rides.find(x => x.ref === body.ref);
  // en de factuur, net als bij een bestelling (zie ../lidacties.js)
  const factuur = await factuurVoorLid({ soort: 'dienst', supplierCode: r.supplierCode, supplierNaam: r.supplierName,
    codenaam: r.customerCodename, ref: r.ref, methode: 'rtg',
    regels: [{ omschrijving: (r.type === 'jet' ? 'Vlucht ' : 'Rit ') + r.from + ' naar ' + (r.to || 'bestemming'),
      aantal: 1, stuk: r.quote || 0 }] });
  (meld.naOpslag || meld)(r.supplierCode, { icon: r.type === 'jet' ? 'vluchten' : 'auto', title: 'Nieuwe ritaanvraag (betaald)', body: r.customerCodename + ': ' + r.from + ' naar ' + (r.to || 'bestemming') + ' \u00B7 ' + r.passengers + 'p \u00B7 \u20AC ' + r.quote + (r.plannedFor ? ' \u00B7 ' + r.when : '') });
  sseToSupplier(r.supplierCode, 'sync', { scope: 'orders' });
  sseToOffice('sync', { scope: 'orders' });
  pushLive(session.key);
  return { ok: true, ride: r, bijgeladen: geld.bijgeladen || 0, ...factuur };
  });
}
  return { vraagRitVoor, betaalRitVoor };
};
