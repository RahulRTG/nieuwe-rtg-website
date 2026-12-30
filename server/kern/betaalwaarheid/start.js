/* EEN BETALING STARTEN bij de provider, en een gestarte weer oppakken. Uit ./index.js gehaald: dat was vol,
   en dit is het ene stuk van de waarheid dat naar buiten belt.

   DE WAARHEID STAAT VAST VOORDAT DE BANK WORDT GEBELD (docs/money-012.md). Op de JSON-opslag en op SQLite doet
   save() dat. Op PostgreSQL staat wat een verzoek bewaart pas vast als zijn antwoord klaar is, en bij een
   weigering niet -- en "de betaling wacht op bevestiging" IS een weigering (402). `vast` (../../opzet/betaalketen.js)
   legt de betaling daar daarom meteen vast: hier voor de aanroep, en in pasProviderToe (./index.js) zodra de
   uitkomst binnen is. Zo vindt de bevestiging van de bank haar betaling altijd terug, en pakt de veegronde
   (./hervat.js) op wat bij een processtop bleef liggen. Dat alles hoort bij EEN stap, de betaling: begint de
   server het verzoek zelf opnieuw, dan vindt `begin` haar terug en belt niet nog eens (../../db/vroegestap.js). */
'use strict';

const beeld = require('./beeld');
const { eisVrij, BEZET } = require('./bron');
const { stapVan } = require('./staten');
const { metStap } = require('../../db/vroegestap');

/* Fouten waar deze poging geen PROVIDER_FOUT van maakt: de bank antwoordde al, of het verzoek zelf botste. */
const GEEN_PROVIDERFOUT = ['BETAAL_AFHANDELING_MISLUKT', 'BETAALWAARHEID_PUBLICATIE_CONFLICT',
  'BETAAL_PROVIDER_HERSTART_ONZEKER', 'PG_REQUEST_CONFLICT', BEZET];

module.exports = (ctx) => {
  const { doos, save, nuIso, gebeurtenis, naar, STATUS, betaal, anker, ververs, vast,
    definitiefBetaald, publiek, startcontroles, bewijs, pasProviderToe, handelAf } = ctx;
  const startend = new Map();
  const herstartgrens = require('./herstartgrens')({ STATUS, nuIso, naar, save });

  async function hervatProvider(r, actueel) {
    if (!r.providerId) return null;
    if (definitiefBetaald(r.status)) {
      await handelAf(r);
      return { betaling: publiek(actueel()), actie: { soort: 'klaar' } };
    }
    const verwacht = r.start?.terugkerend?.modus === 'innen' ? {
      referentie: r.id, bedrag: r.centen, valuta: r.valuta, terugkerend: r.start.terugkerend } : undefined;
    const vers = await metStap(stapVan(r), () => betaal.haalBetaling(r.provider, r.providerId, verwacht));
    const stand = await pasProviderToe(actueel(), vers, 'hervat:' + r.providerId, 'ophalen', bewijs.providerProof(vers));
    return { betaling: stand, actie: beeld.actieVan(vers) };
  }

  return async function begin(id, opties = {}) {
    const bezig = startend.get(id);
    if (bezig) return bezig;
    let actueel;
    const werk = (async () => {
      // De pollcache van een oude worker is geen bewijs dat een provider-id
      // ontbreekt. Sluit de bestaande collectietransactie vóór provider-I/O.
      if (ververs) await ververs();
      let r = doos()[id];
      if (!r) throw new Error('Betaling niet gevonden.');
      actueel = anker(r);
      const bestaand = await hervatProvider(r, actueel);
      if (bestaand) return bestaand;
      // Een voorbereide intentie is nog geen gevalideerde externe start.
      // Ook de achtergrondronde gaat langs de geregistreerde domeineigenaar.
      if (r.context?.startcontrole) {
        const toets = startcontroles.get(r.context.startcontrole);
        if (!toets) throw Object.assign(Error('De betaalstartcontrole is niet aangesloten.'), { nietVerstuurd: true });
        try { await toets(r); }
        catch (e) { e.nietVerstuurd = true; throw e; }
        r = actueel();
        // De controle kan wachten op een andere worker die dezelfde duurzame
        // opdracht al bij de provider startte. Vraag die dan op; start nooit
        // nogmaals op basis van het oude object van vóór de await.
        const inmiddels = await hervatProvider(r, actueel);
        if (inmiddels) return inmiddels;
      }
      // een betaling tegelijk voor dit stuk: hier op wat dit verzoek ziet, hieronder op wat vaststaat (./bron.js)
      const keur = opties.enkel && (kaart => eisVrij(kaart, id, opties.enkel));
      if (keur) keur(doos());
      require('./bewijsruimte').eisRuimte(r); // zonder plek voor het bewijs wordt de bank niet gebeld
      // startopties vast, eenmalig: een hervatting moet dezelfde aanbieder gebruiken (./hervat.js)
      const eersteStart = !r.start;
      if (eersteStart) r.start = require('./hervat').startVan(opties);
      herstartgrens(r, eersteStart);
      const st = r.start;
      gebeurtenis(r, 'PROVIDER_START', { bron: st.aanbieder || 'automatisch', hervat: !!opties.hervat, aangeroepen: true });
      save(); /* waarheid bestaat VOOR de externe aanroep */
      if (vast) {
        try { await vast(keur && (kast => keur(kast.betaalWaarheid)), stapVan(r)); }
        catch (e) { e.nietVerstuurd = true; throw e; } // de bank is dan niet gebeld
        r = doos()[id];
      }
      actueel = anker(r);
      const p = await metStap(stapVan(r), () => betaal.maakBetaling(Object.assign({ bedrag: r.centen, valuta: r.valuta,
        referentie: r.id, idempotentieSleutel: 'waarheid:' + r.id }, st)));
      const stand = await pasProviderToe(actueel(), p, 'start:' + p.id, 'start', bewijs.providerProof(p));
      return { betaling: stand, actie: beeld.actieVan(p) };
    })();
    startend.set(id, werk);
    try { return await werk; } catch (e) {
      if (actueel && !GEEN_PROVIDERFOUT.includes(e && e.code)) {
        const nu = actueel();
        gebeurtenis(nu, 'PROVIDER_FOUT', { fout: String(e && e.message || e).slice(0, 180) }); save();
        // De poging en haar bewijs liggen samen vast. Weigert het bewijsvlak, dan staat de poging er toch;
        // een misser bij het vastleggen meldt de opslag.
        let nee = null;
        if (!e || e.nietVerstuurd !== true) try { bewijs.unknown(nu, e); } catch (x) { nee = x; }
        if (vast) await Promise.resolve(vast(null, stapVan(nu))).catch(() => {});
        if (nee) throw nee;
      }
      throw e;
    } finally { startend.delete(id); }
  };
};
