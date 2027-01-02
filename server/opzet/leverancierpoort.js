/* DE LEVERANCIERSPOORT: wie er binnenkomt, waar hij heen mag seinen, en wat er
   van de MENS achter de balie wordt gevraagd.

   Acht dingen die bij elkaar horen: de twee SSE-wegen (naar een zaak, naar het
   kantoor), de melding aan een zaak, de index die een code op een actuele zaak
   terugvoert, de opzoeking zelf, de poort waar ELKE supplier-route doorheen
   moet, de persoonseis die daaraan hangt, en het activiteitenjournaal.

   supplierAuth is apart leesbaar omdat ELKE supplier-route hierlangs gaat.
   De persoonseis geldt ook voor de manager (kinderopvang, beveiliging en
   hulpdiensten). De index mag daarvoor nooit een vervangen partner vasthouden.

   `bus` en `kern` komen als GETTER binnen: diensten.js levert de bus maar
   gebruikt findSupplier en de SSE-wegen van deze poort; kern wordt later
   gebouwd. Beide worden daarom pas bij het verzoek opgehaald. Een kopie bij
   opbouw bevriest undefined. `grootSupplierSync` blijft een expliciete binding:
   die wordt alleen na een actuele lokale miss aangesproken. De eigen toetsen
   in test/leverancierpoort.test.js bewaken deze grenzen.
   ========================================================================== */
'use strict';

const envelop = require('./envelop');
const kostenhaak = require('../kern/kosten/haak');
const logboekzicht = require('../kern/leverancier/logboekzicht');

module.exports = ({ db, save, crypto, rtgKlok, sessionFor, DEMO, accounts,
  grootSupplierSync, busGeef, kernGeef, markeerHospitalityRequest }) => {
  const routepoort = require('../kern/commercie/routepoort');
  const bus = { publish: (a, b) => busGeef().publish(a, b) };
  const kern = new Proxy({}, { get: (_, naam) => kernGeef()[naam] });

  // SSE-routering naar een specifieke leverancier of naar de backoffice
  // `alleenVoor` ({ staffId }) beperkt het signaal tot de managers en die ene medewerker (kern/sse.js)
  function sseToSupplier(code, event, data, alleenVoor) {
    bus.publish('sse', { doel: 'sup', match: code, event, data, envelop: { classificatie: 'intern' },
      ...(alleenVoor ? { alleenVoor } : {}) });
  }
  // Voor het kantoor is `alleenVoor` { balie } (een zetel) en/of { mens } (een persoon); zonder: elke kantoorstroom
  function sseToOffice(event, data, alleenVoor) {
    bus.publish('sse', { doel: 'office', event, data, envelop: { classificatie: 'intern' },
      ...(alleenVoor ? { alleenVoor } : {}) });
  }

  const notifySupplier = require('./leveranciersmeldingen')({ meldingen: () => db.data.supplierNotifications, save, crypto, rtgKlok, sseToSupplier,
    bewerkCollectie: (...a) => require('../db').bewerkCollectie(...a) });

  const supplierIndex = require('./leverancierindex')(() => db.data.suppliers);
  function findSupplier(code) {
    const c = String(code || '').trim().toUpperCase();
    // Eerst de actuele kleine kast in het geheugen; anders het grootboek
    // in Postgres (miljoenen bulk-zaken, op aanvraag ingeladen met cache).
    return supplierIndex().get(c) || grootSupplierSync(c) || null;
  }
  function supplierAuth(req, res, next) {
    const header = req.get('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    const sess = token && sessionFor(token);
    const identiteit = accounts.controleerStaffSessie(sess);
    if (!identiteit.ok) return res.status(identiteit.status).json({ error: identiteit.error });
    req.supplier = findSupplier(sess.code);
    if (!req.supplier) return res.status(401).json({ error: 'Leverancier niet gevonden.' });
    if (req.supplier.partnerStatus === 'geschorst' || req.supplier.partnerStatus === 'beeindigd')
      return res.status(401).json({ error: 'Deze partnerwerkplek is door RTG gesloten.' });
    // Wie is er aan het werk (voor toeschrijving van activiteiten).
    req.actor = identiteit.actor;
    // een toestel met een wachtrij moet weten bij welke zaak het is ingelogd (shared/wachtrij.js)
    if (typeof res.set === 'function') res.set('X-RTG-Zaak', encodeURIComponent(req.supplier.code));
    envelop.zet(req, { soort: 'medewerker', id: req.actor.staffId || req.actor.lidKey || null,
      naam: req.actor.name, rol: req.actor.role,
      tenantSoort: 'zaak', tenantId: req.supplier.code || null,
      gezagBron: 'zaakrol', gezagBaas: req.actor.manager });
    /* DE PERSOONSEIS. Hier en niet bij de inlog, want dit is het enige keelgat
       waar ELKE supplier-route doorheen moet -- een tweede poort bij /login zou
       de route missen die iemand er later naast bouwt (LAT-regel 5: niets slaat
       stil over). De inlog roept dezelfde functie aan om het meteen te kunnen
       zeggen in plaats van een sessie uit te delen die nergens komt.

       Hij geldt ook voor de manager. Bij een kinderopvang is er geen functie
       waarbij je niet in de buurt van een kind komt, en juist de vrijstelling
       voor de baas is de deur waar een fraudeur op mikt. De weg terug loopt via
       het EIGEN RTG-account (/api/vakbewijs/...), niet via de werkgever: wie zijn
       eigen VOG kan aftekenen, heeft geen VOG nodig. */
    const poort = persoonsPoort(req.supplier, req.actor);
    if (!poort.ok) return res.status(403).json({ error: poort.error, persoonseis: poort.missend || null });

    /* HET ABONNEMENT VAN DE ZAAK. Hier, om precies dezelfde reden als de
       persoonseis erboven: dit is het enige keelgat waar elke leveranciersroute
       doorheen moet, dus een kassaroute die er morgen naast wordt gebouwd valt
       er vanzelf onder. Waarom deze poort TERUGVALT waar de persoonseis
       DICHTVALT, staat in kern/commercie/routepoort.js. */
    const abo = routepoort.voorZaak(kern.zaakAbonnement, req.supplier.code, req.path, kern.handhavingSchaduw);
    if (!abo.ok) return res.status(402).json({ error: abo.error, capability: abo.cap, nodig: abo.nodig || null });

    /* Pas NA identiteit, persoonseis en abonnement is dit een bevoegde
       provider-ingress. De opaque request-marker kan alleen door de latere
       reserveringsbeslisroute worden verbruikt. */
    if (typeof markeerHospitalityRequest === 'function')
      markeerHospitalityRequest(req, req.supplier, req.actor);

    // Hergebruik dezelfde poorten wanneer een domein op zijn collectieslot
    // moest wachten. Geen sessie- of rolgegevens uit de requestbody.
    const zaakCode = req.supplier.code, staffId = req.actor.staffId ?? null;
    const lidKey = req.actor.lidKey ?? sess.lidKey ?? null;
    const lid = req.actor.lid ?? null;
    const pad = req.path, sid = sess.sid;
    req.zaakAuthority = (opties = {}) => {
      try {
        const nu = token && sessionFor(token);
        if (!nu || nu.sid !== sid || String(nu.code || '').toUpperCase() !== zaakCode) return false;
        const recht = accounts.controleerStaffSessie(nu);
        if (!recht.ok || (recht.actor.staffId ?? null) !== staffId ||
            (recht.actor.lid ?? null) !== lid ||
            (recht.actor.lidKey ?? nu.lidKey ?? null) !== lidKey ||
            (opties.manager === true && !recht.actor.manager)) return false;
        const zaak = findSupplier(zaakCode);
        if (!zaak || ['geschorst', 'beeindigd'].includes(zaak.partnerStatus) ||
            !persoonsPoort(zaak, recht.actor).ok) return false;
        return routepoort.voorZaak(kern.zaakAbonnement, zaakCode, pad, kern.handhavingSchaduw).ok === true;
      } catch (_) { return false; }
    };

    req.zaakAuthority.ververs = async () => {
      await require('../kern/intreksignaal').controleerGedeeld(token, sid); return true;
    };

    // Kostencontext op de ZAAKCODE en NA de abonnementspoort (KOSTEN.md par. 6).
    const drager = kostenhaak.drager('zaak', req.supplier.code);
    kostenhaak.verzoek({ drager, pas: 'zaak' });
    require('./kritiekspoor').poort(req, res, req.actor.staffId || sess.lidKey || ('zaak:' + req.supplier.code), () => kostenhaak.binnen(drager, next, 'zaak', 'sessie'));
  }

  // Mag deze mens werken in een zaak van dit genre: ./persoonspoort.js.
  const persoonsPoort = require('./persoonspoort')({ kern, DEMO });

  // Legt vast wie wat deed binnen het bedrijf; live zichtbaar in de team-tab.
  // `soort` markeert een klokregel; wie hem mag ontvangen beslist ../kern/leverancier/logboekzicht.js
  function noteerActiviteit(code, actor, text, bewaar, soort) {
    if (soort != null && !logboekzicht.isKlokSoort(soort)) throw new Error('Onbekende logboeksoort: ' + soort);
    const list = db.data.supplierActivity[code] = (db.data.supplierActivity[code] || []);
    const regel = { who: actor ? actor.name : 'Beheer', text, at: new Date().toISOString() };
    if (soort != null) {
      regel.soort = soort;
      // zodat de medewerker zelf zijn eigen beschermde regel terugkrijgt, op id en nooit op naam
      if (actor && actor.staffId != null) regel.staffId = actor.staffId;
    }
    list.unshift(regel);
    // een eigen grens per klasse: een beschermde regel drukt geen zichtbare regel weg (zijkanaal)
    db.data.supplierActivity[code] = logboekzicht.bewaarLogboek(list);
    bewaar();
    /* een beschermde regel geeft geen signaal aan het hele team -- een signaal
       zonder zichtbare nieuwe regel zou een collega het tijdstip verraden --
       maar wel aan de managers en de medewerker zelf, die hem kunnen zien */
    sseToSupplier(code, 'sync', { scope: 'team' },
      soort != null ? { staffId: actor && actor.staffId != null ? actor.staffId : null } : undefined);
  }
  const logActivity = (code, actor, text, soort) => noteerActiviteit(code, actor, text, save, soort);
  // Alleen voor een caller die zijn andere mutaties al zelf heeft bewaard.
  // Gewone activiteit bewaart ook de bestaande impliciete domeinmutaties mee.
  logActivity.alleenActiviteit = (code, actor, text, soort) => noteerActiviteit(code, actor, text,
    () => typeof save.sleutels === 'function' ? save.sleutels(['supplierActivity']) : save(), soort);

  return { sseToSupplier, sseToOffice, notifySupplier, supplierIndex,
    findSupplier, supplierAuth, persoonsPoort, logActivity };
};
