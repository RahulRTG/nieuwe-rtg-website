/* Rahul-motor: de persoonlijke assistent van het hele ecosysteem.
   Voor leden heet hij Rahul (een gezicht, geen tweede assistent naast
   de bestaande AI: dit IS die AI); voor personeel en zaken is dezelfde
   motor "uw assistent". Iedereen gebruikt hem voor zichzelf, en hij leert
   de gebruiker kennen. De interne naam fluister blijft, zodat opslag en
   routes stabiel zijn.

   Twee soorten geheugen, allebei van de gebruiker zelf:
   - weetjes: wat je hem expliciet vertelt ("onthoud dat ik cava drink,
     nooit rode wijn"); wisbaar per stuk of in een keer, en altijd
     opvraagbaar ("wat weet je over mij?") - volledige transparantie.
   - focus: welke schermen en kaarten je het meest gebruikt (geteld door de
     inklap-laag in de apps). Daarmee weet hij waar je heen wilt en klapt
     de app precies open wat jouw ogen nodig hebben.

   Antwoorden komen van Claude als er een sleutel is, anders van de eigen
   regels; het geheugen en de actuele stand van het lid (bestellingen,
   reserveringen, assets) reizen als context mee.

   En hij fluistert ook zelf: seintjes. Uit datums in je eigen weetjes
   (een verjaardag), uit je agenda (reserveringen, check-in, je
   24-uursblokken) en uit lopende zaken (bedenktijd, terugkoop). Verder
   onthoudt hij de laatste beurten van het gesprek, zodat een vervolgvraag
   gewoon begrepen wordt; ook dat gesprek wist "vergeet alles".

   Nieuwe seintjes worden een echte melding op het toestel (fluisterPush,
   met dedupe zodat niets twee keer piept). En hij kan het ook dóén:
   "zet mijn 24 uur op 3 augustus" boekt het blok, "reserveer bij Sal de
   Mar morgen om 20:00 met 2 personen" vraagt de tafel aan, "stuur 15
   euro naar Noordelijke Ster" maakt een Tik - alleen voor het lid zelf,
   en het antwoord zegt eerlijk wat er is gebeurd.

   De drempel: alles met geld (een Tik) of een claim op een gedeeld
   object (het 24-uursblok) wordt eerst een voorstel dat u bevestigt met
   "ja" (of afblaast met "nee"). Een tafelreservering blijft direct:
   gratis en altijd annuleerbaar. */
module.exports = ({ db, save, wisVastleggen, wisBevestigen, schoon, anthropic, notify, reserveerTafel, annuleerReservering, assetGebruik, zorgVoor, pay, acties, verblijfBoek, retailLegApart, retailKlantProfiel, gegevensStart, gegevensZeg }) => {
  /* De acties-registry: vermogens die pas na deze module op de kern komen
     (bestellen, tickets, ritten worden in routes/member.js geregistreerd,
     want daar wonen die regels). Het contract: elke actie is een functie
     (session, body) die { ok, ... } of { status, error } teruggeeft -
     exact dezelfde functie die de app-knoppen bedient, dus geen drift. */
  const nu = () => new Date().toISOString();
  // hetzelfde brein, een passend gezicht: Rahul voor leden, "uw
  // assistent" voor personeel en zaken
  const wieBen = () => 'Rahul'; // het ene AI-hart: iedereen praat met Rahul
  const eigen = require('./eigencollectie')({ db, domein: 'kern/fluister', bezit: { fluister: 'kaart' } });
  const lijsten = () => { eigen.bak('fluister'); };
  const kijk = key => {
    const p = eigen.kijk('fluister')[key] || { weetjes: [], focus: {} };
    return Object.assign({}, p, { gesprek: Array.isArray(p.gesprek) ? p.gesprek : [] });
  };
  const van = key => {
    const alles = eigen.bak('fluister');
    if (!alles[key]) alles[key] = { weetjes: [], focus: {}, at: nu() };
    const p = alles[key]; // lees via de opslagproxy, ook bij een nieuw profiel
    if (!Array.isArray(p.gesprek)) p.gesprek = [];
    return p;
  };

  function fluisterOnthoud(key, tekstIn) {
    // alleen een echte tekst kan een weetje worden; een array/object laat
    // schoon() zelf vallen (dus geen "1,2,3" uit een gecoerced array)
    const rauw = typeof tekstIn === 'string' ? tekstIn.replace(/^onthoud\s+(dat\s+|alsjeblieft\s+)?/i, '') : tekstIn;
    const tekst = schoon(rauw, 200);
    if (!tekst) return { status: 400, error: 'Vertel me wat ik moet onthouden.' };
    const p = van(key);
    if (!p.weetjes.some(w => w.tekst.toLowerCase() === tekst.toLowerCase())) {
      p.weetjes.push({ tekst, at: nu() });
      p.weetjes = p.weetjes.slice(-30);
      save();
    }
    return { ok: true, weetjes: p.weetjes };
  }
  function fluisterVergeet(key, wat, wisVersie) {
    // lezen zonder scheppen: van() schept, dus de nummercontrole gaat ervoor
    const i = parseInt(wat, 10);
    if (wat !== 'alles') {
      const bestaand = eigen.kijk('fluister')[key];
      const n = bestaand && Array.isArray(bestaand.weetjes) ? bestaand.weetjes.length : 0;
      if (!(i >= 0) || i >= n) return { status: 404, error: 'Dat weetje ken ik niet.' };
      if (typeof wisVersie !== 'string' || wisVersie !== require('./fluister/wisversie')(key, bestaand.weetjes))
        return { status: 409, error: 'Deze lijst is gewijzigd of verouderd. Open het geheugen opnieuw en kies het weetje dat u wilt wissen.' };
    }
    // Een gekoppelde melder moet zijn eigen afgeleide records kunnen wissen.
    // Eerst controleren: een ontbrekende of onleesbare deur wist geen geheugen.
    if (notify) {
      if (typeof notify.wisFluister !== 'function')
        return { status: 503, error: 'Geheugen en meldingen kunnen nu niet samen worden gewist.' };
      const uit = notify.wisFluister(key);
      if (!uit || uit.ok !== true) return uit?.error ? uit : { status: 503, error: 'De meldingen zijn niet bevestigd gewist.' };
    }
    const p = van(key);
    if (wat === 'alles') {
      p.weetjes = [];
      p.focus = {};
      p.wacht = null;
      p.wachtGeg = null;
      p.concepten = [];
      p.spar = [];
    }
    else p.weetjes = p.weetjes.filter((_, n) => n !== i);
    // Antwoorden kunnen het gewiste weetje herhalen; geen trefwoordfilter.
    p.gesprek = [];
    // De dedupesleutels bevatten volledige afgeleide herinneringsteksten.
    // Zonder bronverwijzing kan ook een los weetje daarin achterblijven.
    p.geseind = {};
    p.wisOntvangst = require('node:crypto').randomUUID();
    save();
    return { ok: true, weetjes: p.weetjes, wisOntvangst: p.wisOntvangst };
  }
  // de inklap-laag stuurt door wat je het meest gebruikt; alleen tellers, nooit inhoud
  function fluisterFocus(key, scoresIn) {
    const p = van(key);
    const scores = scoresIn && typeof scoresIn === 'object' ? scoresIn : {};
    for (const [naam, n] of Object.entries(scores).slice(0, 40)) {
      const k = schoon(naam, 40);
      // alleen een echt getal telt; een array/object als waarde negeren we
      // (Number() op een diep geneste array laat anders de stack overlopen)
      if (k && (typeof n === 'number' || typeof n === 'string') && Number.isFinite(Number(n)))
        p.focus[k] = Math.min(100000, Math.max(0, Math.round(Number(n))));
    }
    save();
    return { ok: true };
  }
  const topFocus = (p, n) => Object.entries(p.focus).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);

  const { MAANDEN, vandaag, datumUit, dagenTot, plusDagen, wanneer, datumInZin } = require('./fluister/datumtaal');
  const eur = c => '€ ' + (c / 100).toFixed(2).replace('.', ',');

  /* De seintjesmotor draait als submodule op een gedeelde context, een
     keer opgebouwd bij het opstarten. */
  const ctx = { db, save, schoon, anthropic, notify, reserveerTafel, annuleerReservering, assetGebruik, zorgVoor, pay, acties,
    nu, wieBen, lijsten, van, kijk, topFocus, MAANDEN, vandaag, datumUit, dagenTot, plusDagen, wanneer, eur, datumInZin };
  const { teSnel, maakSeintjesIndex, bronnenVoor, fluisterSeintjes, fluisterPush, fluisterPushAlle, fluisterProfiel, standVan } = require('./fluister/seintjes')(ctx);

  /* Sparren (kern/fluister/sparren.js): Rahul denkt mee om het idee beter te
     maken (niet om zijn gelijk te halen), en komt op een geparkeerde gedachte
     terug als je rustig thuis bent met een lege agenda. */
  const sparren = require('./fluister/sparren')({ db, save, schoon, notify, van, nu });
  ctx.sparHouding = sparren.sparHouding;
  ctx.sparParkeer = sparren.parkeer;

  /* ---- het doe-deel: voerUit (een bevestigd voorstel echt uitvoeren, en
     eerlijk zeggen wat er gebeurde) en fluisterZeg wonen in fluister/acties.js;
     geheugen, seintjes en stand blijven hier. De reislaag (een hele reis,
     kleding, voorspellen, het reisconcept) haakt via de context in. */
  const { rahulExtra, voerReisUit, voerKledingUit, concepten } = require('./fluister/reis')({
    db, save, acties, reserveerTafel, zorgVoor, eur, datumInZin, plusDagen, nu, van,
    alleFluister: () => eigen.kijk('fluister'), verblijfBoek, retailLegApart, retailKlantProfiel });

  const vergeet = (key, wat, versie, ontvangst) => {
    if (wat === 'bevestig') return wisBevestigen
      ? wisBevestigen(key, ontvangst)
      : { status: 503, error: 'Herbevestiging is nu niet beschikbaar.' };
    let uitgevoerd;
    const werk = () => (uitgevoerd = fluisterVergeet(key, wat, versie));
    if (!wisVastleggen) return werk();
    return Promise.resolve(wisVastleggen(werk)).then(r => {
      if (r?.opslagUitkomst === 'onzeker' && uitgevoerd?.ok && uitgevoerd.wisOntvangst)
        return { ...r, wisOntvangst: uitgevoerd.wisOntvangst };
      return r;
    });
  };
  const { voerUit, fluisterZeg } = require('./fluister/acties')({
    db, save, schoon, anthropic, notify, reserveerTafel, annuleerReservering,
    assetGebruik, zorgVoor, pay, acties, nu, wieBen, lijsten, van, kijk,
    fluisterOnthoud, fluisterVergeet: vergeet, teSnel, fluisterSeintjes, standVan, topFocus, eur, datumInZin,
    rahulExtra, voerReisUit, voerKledingUit, sparHouding: sparren.sparHouding, sparParkeer: sparren.parkeer,
    gegevensStart, gegevensZeg });

  return { fluisterZeg, conceptWijzig: concepten.conceptAanpassen, conceptDomein: concepten.contextDomein, fluisterOnthoud, fluisterVergeet: vergeet, fluisterFocus, fluisterProfiel, fluisterSeintjes, fluisterPush, fluisterPushAlle,
    sparParkeer: sparren.parkeer, sparLijst: sparren.lijst, sparStatus: sparren.status,
    sparHouding: sparren.sparHouding, sparRustMoment: sparren.rustMoment, sparSweepVoor: sparren.sweepVoor, sparSweepAlle: sparren.sweepAlle };
};
