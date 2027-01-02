/* ============================================================================
   DE DOELPOORT -- mag dit gegeven voor DIT doel gebruikt worden?

   Het register staat in ./doelen.js; dit bestand BESLIST. Die scheiding is
   dezelfde als bij gegevenssoorten/gegevenskaart en sessievelden/sessiecontext.

   Standaard afdwingen: uitsluitend een positief oordeel opent de poort.
   Expliciete schaduw blijft een meetstand, geen autorisatiebewijs. Een foutieve
   configuratie mag geen persoonsgegevens vrijgeven. Bronautorisatie blijft
   naast doelbinding verplicht: een toegestaan doel is geen recht op een lid.

   ER KOMT GEEN TWEEDE TOESTEMMINGSBOEKHOUDING BIJ. Een doel met grond
   `toestemming` vraagt het aan de bestaande post- of naamtoestemmingslaag,
   dezelfde eigenaren die het scherm en het Consent Center lezen. Zou deze poort een eigen ja/nee
   bewaren, dan zijn er binnen een jaar twee waarheden over hetzelfde en
   verschilt de ene van de andere precies wanneer het ertoe doet (LAT-regel 4).

   VIER UITKOMSTEN EN NIET TWEE, in de geest van CONTROLPLANE.md: `onbekend` is
   met opzet geen synoniem van `geweigerd`. Een doel dat niemand kent is een
   fout van de aanroeper; een storing is geen overtreding. Ze klinken hier dus
   ook niet hetzelfde.
   ========================================================================== */
'use strict';

const { DOELEN, GRONDEN, DOEL_IDS } = require('./doelen');
const GEGEVEN_IDS = new Set(require('./gegevenssoorten').SOORTEN.map(s => s.id));

const STANDEN = ['schaduw', 'afdwingen'];

function standVan() {
  const v = String(process.env.RTG_DOELBINDING || '').trim().toLowerCase();
  if (!v) return { stand: 'afdwingen', reden: 'veilige standaard' };
  if (!STANDEN.includes(v)) return { stand: 'afdwingen', reden: 'onbekende waarde; veilig gesloten' };
  return { stand: v, reden: 'ingesteld' };
}

function maakDoelpoort({ commercieel, naamdeling, metier, rtgid }) {
  /* DE TELLERS, en met opzet geen journaal. Wie welk gegeven waarvoor gebruikte
     is een gedragslogboek per lid, en dat is voor deze vraag niet nodig -- het
     gaat erom HOE VAAK er iets langskomt dat niet mag. Zelfde keuze als in
     kern/kosten/meterstand.js, en om dezelfde reden. */
  const tellers = { toegestaan: 0, geweigerd: 0, onbekend: 0, storing: 0 };
  const gemist = new Map(); // Alleen registercategorieën; nooit vrije invoer.

  const doelVan = (id) => DOELEN.find(d => d.id === String(id)) || null;

  /* Het oordeel, zonder de meetstand. Bronrechten blijven een afzonderlijke
     eis; een positief doelbesluit vervangt nooit de bevoegdheidscontrole. */
  function beoordeel(lidKey, doelId, gegevenId, kanaal) {
    if (!DOEL_IDS.has(String(doelId))) {
      return { uitkomst: 'onbekend', reden: 'Het doel bestaat niet in het register.' };
    }
    const doel = doelVan(doelId);
    if (!doel.gegevens.includes(String(gegevenId))) {
      /* DIT IS DE KERN VAN DOELBINDING. Het gegeven bestaat, het doel bestaat,
         en toch mag het niet -- want dit doel is niet waarvoor dit gegeven er
         is. Zonder deze regel is "doel" een woord op een scherm. */
      return { uitkomst: 'geweigerd',
        reden: 'Dit gegeven hoort niet bij dit doel.' };
    }
    const grond = GRONDEN[doel.grond];
    if (!grond.weigerbaar) return { uitkomst: 'toegestaan', grond: doel.grond, reden: grond.naam };

    if (doel.viaRtgid) {
      try {
        if (!rtgid || typeof rtgid.toegestaan !== 'function')
          return { uitkomst: 'storing', reden: 'De RTG-iD-toestemmingsbron ontbreekt.' };
        return rtgid.toegestaan(lidKey, kanaal) === true
          ? { uitkomst: 'toegestaan', grond: doel.grond, reden: 'Actuele naamdeling met de bevestigde dienst.' }
          : { uitkomst: 'geweigerd', grond: doel.grond, reden: 'Geen actuele naamdeling met deze dienst.' };
      } catch (_) { return { uitkomst: 'storing', reden: 'RTG-iD-toestemming kon niet worden gecontroleerd.' }; }
    }

    if (doel.viaMetier) {
      try {
        if (!metier || typeof metier.toegestaan !== 'function')
          return { uitkomst: 'storing', reden: 'De werkgeversnaamtoestemming ontbreekt.' };
        return metier.toegestaan(lidKey, kanaal) === true
          ? { uitkomst: 'toegestaan', grond: doel.grond, reden: 'Actuele naamvrijgave voor deze werkgever.' }
          : { uitkomst: 'geweigerd', grond: doel.grond, reden: 'Geen actuele naamvrijgave voor deze werkgever.' };
      } catch (_) { return { uitkomst: 'storing', reden: 'Werkgeversnaamtoestemming kon niet worden gecontroleerd.' }; }
    }

    if (doel.viaNaam) {
      try {
        if (!naamdeling || typeof naamdeling.toegestaan !== 'function')
          return { uitkomst: 'storing', reden: 'De naamtoestemmingslaag ontbreekt.' };
        return naamdeling.toegestaan(lidKey, kanaal) === true
          ? { uitkomst: 'toegestaan', grond: doel.grond, reden: 'Actuele toestemming voor dit contact en toestel.' }
          : { uitkomst: 'geweigerd', grond: doel.grond, reden: 'Geen actuele naamtoestemming.' };
      } catch (_) { return { uitkomst: 'storing', reden: 'Naamtoestemming kon niet worden gecontroleerd.' }; }
    }

    /* Weigerbaar betekent: het staat UIT tot het lid ja zei. Het antwoord komt
       uit de laag die dat al bijhoudt. */
    if (!commercieel || typeof commercieel.standVan !== 'function') {
      return { uitkomst: 'storing', reden: 'De toestemmingslaag is hier niet aangesloten; dit is dus onbekend en geen ja.' };
    }
    let aan = false;
    try {
      const stand = commercieel.standVan(lidKey);
      const rij = (stand.soorten || []).find(s => s.id === doel.viaPost);
      const vereist = gegevenId === 'email' ? 'email' : gegevenId === 'telefoon' ? 'sms' : kanaal;
      aan = !!(rij && rij.aan === true && ['email', 'sms', 'push'].includes(vereist) &&
        Array.isArray(rij.kanalen) && rij.kanalen.includes(vereist));
    } catch (e) {
      return { uitkomst: 'storing', reden: 'De toestemmingslaag liep stuk; dit is onbekend en geen ja.' };
    }
    return aan
      ? { uitkomst: 'toegestaan', grond: doel.grond, reden: 'U heeft hier toestemming voor gegeven.' }
      : { uitkomst: 'geweigerd', grond: doel.grond, reden: 'Hier heeft u geen toestemming voor gegeven.' };
  }

  /* Een meetstand verleent nooit bevoegdheid. Schaduw blijft zichtbaar voor
     diagnostiek; alleen een positief doeloordeel mag gegevensgebruik openen. */
  function mag(lidKey, doelId, gegevenId, kanaal) {
    const { stand } = standVan();
    const oordeel = beoordeel(lidKey, doelId, gegevenId, kanaal);
    tellers[oordeel.uitkomst] = (tellers[oordeel.uitkomst] || 0) + 1;
    if (oordeel.uitkomst !== 'toegestaan') {
      const sleutel = (DOEL_IDS.has(doelId) ? doelId : 'onbekend-doel') + '/' +
        (GEGEVEN_IDS.has(gegevenId) ? gegevenId : 'onbekend-gegeven');
      gemist.set(sleutel, (gemist.get(sleutel) || 0) + 1);
    }
    // Onbekend en storing blijven afzonderlijke diagnoses, zonder uitlevering.
    const blokkeert = oordeel.uitkomst !== 'toegestaan';
    return Object.assign({ mag: !blokkeert, stand }, oordeel);
  }

  // Operationele lezers stoppen bij ontbrekend of ongeldig bewijs. Geen
  // persoonlijke gegevens of aangeleverde doeltekst in de foutmelding.
  function vereis(lidKey, doelId, gegevens, kanaal) {
    if (!lidKey || !Array.isArray(gegevens) || !gegevens.length ||
        Array.from(gegevens).some(gegeven => mag(lidKey, doelId, gegeven, kanaal).mag !== true)) {
      throw Object.assign(new Error('Dit gegevensgebruik is niet toegestaan.'),
        { status: 403, code: 'DOEL_GEWEIGERD' });
    }
    return true;
  }

  function meter() {
    const totaal = Object.values(tellers).reduce((a, b) => a + b, 0);
    return {
      stand: standVan(),
      tellers,
      /* GEEN PERCENTAGE ZOLANG ER NIETS IS GEMETEN. Nul zou "alles gaat mis"
         kunnen lezen terwijl er domweg niets langskwam. Zelfde regel als in
         kern/identiteit/bezitsmeter.js. */
      aandeelGeweigerd: totaal ? Math.round((tellers.geweigerd / totaal) * 1000) / 10 : null,
      vaakstGeweigerd: [...gemist.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
        .map(([sleutel, n]) => ({ sleutel, aantal: n })),
      nietGemeten: 'Deze tellers lopen per werkproces en beginnen opnieuw bij een herstart. Dit huis draait er meerdere, dus dit is een steekproef en geen totaal.'
    };
  }

  return { mag, vereis, beoordeel, meter, standVan, STANDEN };
}

module.exports = { maakDoelpoort, standVan, STANDEN };
