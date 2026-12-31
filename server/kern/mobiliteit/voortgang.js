/* Mobility OS (deelmodule): de voortgang van een opdracht. Statusovergangen,
   de gebeurtenissen die eruit vallen, locatie-updates en annuleren.

   EEN OVERGANG GAAT ALTIJD LANGS DE KETEN (./keten, magNaar). Er is geen
   tweede weg om een status te zetten, ook niet voor de dispatcher en ook niet
   voor het AI-stuur -- die lopen allemaal over dezelfde functie. Was er wel
   een tweede weg, dan zou de keten precies zo lang kloppen als de discipline
   van degene die de volgende route schrijft.

   DE GEBEURTENISSEN ZIJN HET KOPPELVLAK. Taxi, bedrijfsvervoer, pendel en
   later OV hangen allemaal aan dezelfde namen (ride.accepted, driver.arrived,
   trip.completed). Daardoor hoeft een nieuwe vervoersmodule geen nieuwe
   meldingen, geen nieuw dispatch-scherm en geen nieuwe rapportage.

   WAT HIER NIET GEBEURT IS GELD VERPLAATSEN. Betalen gaat via ./ritgeld.js en
   de betaalkern (kern/pay); daarna pas komt de stand hier langs, met de weg
   waarlangs er is betaald erbij. */

const { magNaar, GEBEURTENIS, EIND, KETEN, UITZONDERINGEN, VOLGENDE } = require('./keten');
const { VOORBIJ, wisRitpunten } = require('./ritpunten');

const huisklok = require('../../lib/klok');
const { annuleerCenten, noShow, euro, klok } = require('./ritafspraak');
const GEBEURTENIS_MAX = 60;        // per opdracht; genoeg voor een lange rit met stops

module.exports = (ctx) => {
  const { save, nu, schoon, opdrachtMet, opdrachtBeeld, sseToOffice, sseToCustomer } = ctx;

  function schrijf(o, soort, door, extra) {
    o.gebeurtenissen = (o.gebeurtenissen || []).concat([
      Object.assign({ soort, at: nu(), door: door || 'systeem' }, extra || {})]);
    // de staart afkappen aan de VOORKANT: het begin van een rit (aanvraag,
    // prijs, toewijzing) is bewijs, de honderdste locatieprik is dat niet
    if (o.gebeurtenissen.length > GEBEURTENIS_MAX) {
      const kop = o.gebeurtenissen.slice(0, 6);
      o.gebeurtenissen = kop.concat(o.gebeurtenissen.slice(-(GEBEURTENIS_MAX - 6)));
    }
  }

  /* De enige weg naar een andere status. `door` is wie hem zet (lid,
     chauffeur, dispatcher, systeem); die naam belandt in de gebeurtenis, want
     achteraf willen weten wie een rit op no-show zette is een reele vraag. */
  function opdrachtNaar(ref, status, door, extra = {}) {
    const o = opdrachtMet(ref);
    if (!o) return { status: 404, error: 'Opdracht niet gevonden.' };
    const check = magNaar(o.status, status);
    if (!check.mag) return { status: 409, error: check.reden, van: o.status };
    /* Wacht deze rit op akkoord van de werkgever, dan beweegt hij niet --
       behalve naar 'geannuleerd', want afzeggen mag altijd. De grendel staat
       HIER, op de enige weg naar een andere status, en niet bij het planbord:
       een filter op een scherm wordt door de volgende ingang omzeild en dan
       rijdt de wagen voordat de leidinggevende ja heeft gezegd. */
    if (o.goedkeuring && o.goedkeuring.status === 'wacht' && status !== 'geannuleerd')
      return { status: 409, error: 'Deze rit wacht op akkoord van de werkgever.', van: o.status };

    // 'afgerekend' zegt altijd HOE er is betaald (./ritgeld.js)
    const afrekening = status === 'afgerekend' ? ctx.afrekenStand(o, door, extra) : null;
    if (afrekening && afrekening.error) return afrekening;

    // niet gekomen kost alleen iets als het zo is afgesproken en de chauffeur echt wachtte
    const kost = status === 'no-show' ? noShow(o, huisklok.nu()) : { centen: 0 };
    if (kost.wachtTot) return { status: 409, code: 'NOG_WACHTEN', error: 'Wacht nog tot ' + klok(kost.wachtTot) + '. Daarna kunt u melden dat de reiziger niet kwam.' };

    const vorige = o.status;
    o.status = status;
    o[status + 'At'] = nu();

    if (status === 'geaccepteerd' && extra.chauffeur) o.chauffeur = extra.chauffeur;
    if (status === 'geaccepteerd' && extra.voertuig) o.voertuig = extra.voertuig;
    if (status === 'vervangend-voertuig') { o.voertuig = null; o.chauffeur = null; delete o.aangekomenAt; }
    if (status === 'incident') o.incident = { reden: schoon(extra.reden, 200) || 'gemeld door ' + (door || 'systeem'), at: nu() };
    if (afrekening) o.afgerekend = Object.assign({ at: nu() }, afrekening.stand);
    /* De rit is voorbij: de ritlijn en het exacte ophaalpunt gaan weg, afstand,
       duur en de plekken als tekst blijven (NAVIGATIE.md N16). Hier, op de
       enige weg naar een andere status, zodat geen ingang eromheen kan. */
    if (VOORBIJ.has(status)) wisRitpunten(o, nu());

    schrijf(o, GEBEURTENIS[status], door, extra.reden ? { reden: schoon(extra.reden, 200) } : null);
    save();

    // de reiziger hoort het, in gewone taal en nooit als kale statusnaam
    if (!kost.centen) ctx.reizigerHoort(o, status, extra.bericht || (afrekening && afrekening.bericht));
    if (o.reiziger) sseToCustomer(o.reiziger, 'sync', { scope: 'mobiliteit' });
    sseToOffice('sync', { scope: 'mobiliteit' });
    ctx.ritKostenZet(o, 'noshow', kost.centen);
    return { ok: true, van: vorige, opdracht: opdrachtBeeld(o, true) };
  }

  /* Een locatieprik tijdens de rit. Bewust GEEN statusovergang: hij mag vaak
     komen, hij verandert niets aan de keten, en hij hoort alleen te bestaan
     zolang de rit loopt. Na afloop nog posities aannemen zou een
     bewegingsprofiel opbouwen van een rit die al voorbij is. */
  function opdrachtPositie(ref, punt, door) {
    const o = opdrachtMet(ref);
    if (!o) return { status: 404, error: 'Opdracht niet gevonden.' };
    /* VOORBIJ en niet alleen EIND: na `voltooid` is de ritlijn gewist (N16), en
       een prik die daarna nog binnenkomt zou hem stil opnieuw beginnen. */
    if (EIND.has(o.status) || VOORBIJ.has(o.status)) return { status: 409, error: 'De rit is al ' + o.status + '.' };
    if (!Number.isFinite(punt.lat) || !Number.isFinite(punt.lng)) return { status: 400, error: 'Geen geldige positie.' };
    o.positie = { lat: punt.lat, lng: punt.lng, at: nu() };
    schrijf(o, 'trip.location_updated', door, { lat: punt.lat, lng: punt.lng });
    save();
    if (o.reiziger) sseToCustomer(o.reiziger, 'sync', { scope: 'mobiliteit' });
    return { ok: true, positie: o.positie };
  }

  /* Annuleren, met de afspraak die BIJ DE BOEKING is vastgelegd en niet met de
     instelling van vandaag (./ritafspraak.js). Alleen de reiziger kan kosten maken; de
     werkgever, de vervoerder en het systeem nooit. */
  function opdrachtAnnuleer(ref, door, reden) {
    const o = opdrachtMet(ref);
    if (!o) return { status: 404, error: 'Opdracht niet gevonden.' };
    const check = magNaar(o.status, 'geannuleerd');
    if (!check.mag) return { status: 409, error: check.reden, van: o.status };
    const kosten = door === 'lid' ? annuleerCenten(o, huisklok.nu()) : 0;
    o.annuleerKosten = kosten;
    const zaak = o.vervoerder;
    const r = opdrachtNaar(ref, 'geannuleerd', door, { reden });
    if (r.error) return r;
    // de vervoerder die hem had, hoort het; wie zelf afzegde weet het al
    if (zaak && door !== 'vervoerder') ctx.vervoerderHoort(zaak, 'Rit geannuleerd', o.ref + ' (' + ctx.ritRoute(o) + ') gaat niet door. U hoeft niet te rijden.');
    ctx.ritKostenZet(o, 'annuleren', kosten);
    return Object.assign(r, { opdracht: opdrachtBeeld(o, true), kosten, kostenUitleg: kosten
      ? 'Geannuleerd. Te laat annuleren kost ' + euro(kosten) + ', zoals bij het boeken getoond.' : 'Geen annuleringskosten.' });
  }

  // wat mag er nu, gezien de status? voedt de knoppen in dispatch en de app
  const opdrachtVolgende = o => (VOLGENDE[o.status] || []).concat(
    EIND.has(o.status) ? [] : ['geannuleerd', 'incident'].filter(s => s !== o.status && !(VOLGENDE[o.status] || []).includes(s)));

  return { opdrachtNaar, opdrachtPositie, opdrachtAnnuleer, opdrachtVolgende,
    KETEN, UITZONDERINGEN, MOB_GEBEURTENIS: GEBEURTENIS };
};
