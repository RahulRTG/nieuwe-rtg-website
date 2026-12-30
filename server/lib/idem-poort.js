/* ============================================================================
   DE IDEM-POORT: dezelfde opdracht twee keer sturen mag nooit twee keer werken.

   Eén transportpoort bewaart succesvolle antwoorden en wacht op lopende
   opdrachten. Diner hervat dezezelfde poort pas na zijn actuele toegangscheck,
   die ook na wachten opnieuw geldt. De duurzame domeinontvangst blijft leidend.

   WAAROM ALLEEN DE HEADER, EN NIET `idem` IN DE BODY. Dit is de belangrijkste
   grens van deze laag, en hij is duur geleerd.

   De eerste opzet las ook `idem`/`idempotentieSleutel` uit de body, want dat is
   wat de idemproef stuurt. Dat brak twee toetsen die er al stonden, en ze hadden
   gelijk: sommige routes gebruiken dat veld ZELF en geven bij een herhaling met
   opzet een ANDER antwoord dan de eerste keer.

     /api/pakket/koop     eerste keer {betaald: 25000}, daarna {alBetaald: true}
     /api/wbw/verreken    eerste keer 200, daarna 409 "er is geen schuld meer"

   Die tweede antwoorden zijn de bedoeling: ze vertellen de gebruiker dat het al
   gebeurd is. Een generieke poort die er het eerste antwoord overheen legt,
   maakt van "al betaald" weer "zojuist betaald" -- erger dan het probleem dat
   hij oplost.

   Deze poort neemt body-sleutels alleen over in een expliciet na autorisatie
   gemonteerde ontvangstinstantie; standaard blijven ze van de applicatie.

   DE TWEEDE BRON: DE VERKLAARDE SLEUTEL. Alleen de header bood geen antwoord op
   de 94 routes die de idemproef vond, want die stuurt zijn sleutel in de body.
   Daarom kent deze poort er een tweede bron bij: de verklaring die een route in
   ./idemsleutels.js over ZICHZELF aflegt.

   Staat daar dat een woordelijk gelijk verzoek een herhaling is, dan maakt de
   poort daar zelf een sleutel van -- de client hoeft niets te sturen, en de
   route hoeft geen regel te veranderen. Staat er dat de route juist NIET
   idempotent is (een dobbelworp, een teller), dan doet de poort niets.

   Waarom dat een verklaring is en geen slimmigheid: twee keer `{}` naar een
   dobbelworp zijn twee legitieme worpen. Een laag die generiek op inhoud
   dedupliceert, slikt die tweede stil op -- en een verdwenen worp valt niet op,
   een dubbele boeking wel. Idempotentie is een eigenschap van de HANDELING en
   valt niet te raden. Zie de kop van ./idemsleutels.js.

   DE VERHOUDING TOT server/lib/idem.js. Dat is de GELDLAAG: duurzaam op schijf,
   in een commit met de boeking zelf, en die blijft de baas over geld. Deze poort
   staat ervoor en is een geheugenlaag. Ze mogen elkaar niet tegenspreken, dus
   volgt deze poort exact dezelfde drie regels:

     1. alleen een GESLAAGD antwoord wordt bewaard -- 2xx en niet `ok:false`.
        Dit is de regel die er het meest toe doet. Zou een mislukking bewaard
        worden, dan krijgt de retry waar idem-sleutels juist voor bestaan een
        oude fout terug en probeert het nooit meer echt.
     2. dezelfde sleutel met een ANDER verzoek is een 409, geen stille herhaling
        van het oude antwoord.
     3. een herhaald antwoord draagt `herhaald: true`, hetzelfde merk.

   Daardoor is deze laag voor de geldroutes een doorzichtige cache: hij geeft
   precies wat de geldlaag eronder ook zou hebben gegeven, en na een herstart is
   hij leeg en antwoordt de duurzame laag weer. Geen uitzonderingslijst nodig --
   die zou toch verouderen, want de geldkernen hangen onder /api/pay, /api/bank,
   /api/member, /api/office en /api/supplier tegelijk.

   DE SLEUTEL IS PER PERSOON. Een sleutel van iemand anders mag nooit jouw
   antwoord opleveren. De opslagsleutel is daarom een hash over (wie, methode,
   pad, sleutel) en niet over de sleutel alleen. Zonder die binding kon een
   geraden `idemproef-apiconcernnieuw-1` het antwoord van een ander lid teruggeven.

   ========================================================================== */
'use strict';

const crypto = require('crypto');
const verzoekcontext = require('../db/verzoekcontext');
const { bewaarBijEind } = require('./eindstatus');   // N11: pas bij de eindstatus
const { VENSTER_MS } = require('./idemsleutels');
const { isEenmalig } = require('./eenmalig-geheim-routes');
/* De bewaarkast staat apart: dat is een gegevensstructuur (ring, vervaltijd,
   wat er wel en niet in mag) zonder een enkel begrip uit het web erin. Wat
   HIER staat is het http-deel: welke sleutel geldt, wie de afzender is, en wat
   er met een herhaling gebeurt. Zie de kop van ./idem-kast.js. */
const { maakKast, afdrukVan, MAX, TTL_MS } = require('./idem-kast');
const { naAntwoord } = require('./antwoord-einde');
/* En de SLEUTELBEPALING staat sinds 3 september 2026 ook apart (TAKEN.md 5.57):
   "welke sleutel geldt en van wie" is een andere vraag dan "wat doet de poort
   met een herhaling", en dit bestand stond met allebei erin boven de maat. */
const { wieVan, sleutelVan, verklaardeSleutel } = require('./idem-sleutelbepaling');
/* En wat er nog onderweg is (twee gelijktijdige dubbeltikken): idem-vlucht.js. */
const { maakVluchten } = require('./idem-vlucht');

/* De poort zelf. `nu` is injecteerbaar zodat de verlooptoets niet hoeft te
   wachten; standaard is het de huisklok en niet Date.now(). */
function maakIdemPoort(opties) {
  const ttl = (opties && opties.ttl) || TTL_MS;
  const kast = maakKast(opties);
  const vluchten = maakVluchten();
  // An explicitly mounted post-auth receipt may reuse this transport window.
  const naAuth = opties && opties.naAutorisatie;
  const bevoegd = req => {
    if (!naAuth) return true;
    try { return naAuth.authority(req) === true; } catch (_) { return false; }
  };
  const weiger = res => res.status(401).json({ error: 'Uw sessie is ingetrokken.' });

  function opslagsleutel(req, sleutel) {
    return crypto.createHash('sha256')
      .update(wieVan(req) + '\u0000' + req.method + '\u0000' + (req.path || req.url || '') + '\u0000' + sleutel)
      .digest('hex');
  }

  let ontvangstOperatiepad = null; // behoud opstartvolgorde
  function middleware(req, res, next, toegang = null) {
    if (req.method !== 'POST' && req.method !== 'PUT' && req.method !== 'PATCH') return next();
    if (!bevoegd(req)) return weiger(res);
    if (isEenmalig(req.method, req.path)) return next();
    ontvangstOperatiepad ||= require('./ontvangst-operatiepad');
    if (!toegang && !naAuth && ontvangstOperatiepad(req.path)) {
      // De gastdeur hervat dezelfde kast/vlucht pas na actuele autorisatie.
      // De betaalroute behoudt haar eigen duurzame ontvangst.
      if (ontvangstOperatiepad.naGastToegang(req.path)) req.idemNaToegang = (controle, vervolg) => {
        if (typeof controle !== 'function') throw new TypeError('Actuele toegangscontrole vereist.');
        return middleware(req, res, vervolg, controle);
      };
      return next();
    }
    const mag = () => { try { return !toegang || toegang() === true; } catch (_) { return false; } };
    const geweigerd = () => res.status(403).json({ code: 'toegang-veranderd',
      error: 'Je toegang is gewijzigd. Open deze handeling opnieuw.' });
    if (!mag()) return geweigerd();
    /* Twee bronnen, en de header wint. Stuurt een client een eigen sleutel, dan
       is dat een bewuste opdracht met een lang venster; de verklaring is de
       vangnet-vorm met het korte dubbeltikvenster. */
    const uitKop = naAuth ? naAuth.sleutel(req) : sleutelVan(req);
    const sleutel = uitKop || verklaardeSleutel(req);
    if (!sleutel) return next();
    const vensterMs = uitKop ? (naAuth && naAuth.vensterMs ? naAuth.vensterMs(req) : ttl) : VENSTER_MS;

    const id = opslagsleutel(req, sleutel);
    const afdruk = naAuth && naAuth.afdruk ? naAuth.afdruk(req) : afdrukVan(req.body);

    const eerder = kast.haal(id);
    if (eerder) {
      if (afdruk && eerder.afdruk && eerder.afdruk !== afdruk)
        return res.status(409).json({ error: 'Deze idem-sleutel is al gebruikt voor een ander verzoek.' });
      return res.status(eerder.status).json(herhaal(eerder.lijf));
    }

    const bezig = vluchten.bezig(id);
    if (bezig) {
      if (afdruk && bezig.afdruk && bezig.afdruk !== afdruk)
        return res.status(409).json({ error: 'Deze idem-sleutel is al gebruikt voor een ander verzoek.' });
      // Wachten op de eerste in plaats van er naast draaien (idem-vlucht.js).
      return bezig.belofte.then(r => {
        if (!bevoegd(req)) return weiger(res);
        if (!mag()) return geweigerd();
        if (!r) return middleware(req, res, next, toegang);   // weer door de poort: er kunnen er meer wachten
        res.status(r.status).json(herhaal(r.lijf));
      });
    }

    const rond = vluchten.open(id, afdruk);
    const echteJson = res.json.bind(res);

    // jsonGzip meldt grote antwoorden via idemZie.
    let gezien = null;
    const zie = (lijf) => {
      const ronde = verzoekcontext.huidige() || rond;   // een tweede kans (../db/herkans.js) antwoordt opnieuw
      if (gezien === ronde) return;
      gezien = ronde;
      const status = res.statusCode || 200;
      /* De kast beslist zelf of dit bewaard mag worden (alleen een geslaagd
         antwoord) en snoeit meteen daarna. Levert hij false, dan is er niets
         onthouden en mag een volgende poging het werk echt opnieuw doen. */
      const bewaar = () => {
        if (kast.zet(id, { status, lijf, afdruk }, vensterMs)) rond({ status, lijf });
        else rond(null);
      };
      bewaarBijEind(res, bewaar);
    };
    res[Symbol.for('rtg.idemZie')] = zie;
    res.json = (lijf) => {
      zie(lijf);
      return echteJson(lijf);
    };
    /* Een verzoek dat nooit bij res.json komt (crash, stream, afgebroken
       verbinding) mag de vlucht niet laten hangen. */
    res.on('close', () => rond(null));
    naAntwoord(res, () => rond(null));

    next();
  }

  function herhaal(lijf) {
    return (lijf && typeof lijf === 'object' && !Array.isArray(lijf))
      ? Object.assign({}, lijf, { herhaald: true })
      : lijf;
  }

  middleware.omvang = () => kast.omvang();
  return middleware;
}

module.exports = maakIdemPoort;
module.exports._afdrukVan = afdrukVan;
module.exports._sleutelVan = sleutelVan;
module.exports._wieVan = wieVan;
module.exports.MAX = MAX;
module.exports.TTL_MS = TTL_MS;
