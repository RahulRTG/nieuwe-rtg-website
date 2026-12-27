/* De kanalen van een zaak voor de marketingbalie (MARKETING.md par. 4).

   EEN SMALLE INGANG, met opzet. De balie mag namens een zaak twee dingen en
   niet meer: een CONCEPT in het RTMAIL-postvak van die zaak zetten, en een
   kop en tekst aan het CONCEPT van haar website toevoegen. Geen ontvanger,
   geen gepland verzenden, geen publiceren, geen andere site: dat blijven de
   knoppen van de manager in RTMAIL en in de website-maker. Wie deze ingang
   krijgt, krijgt daarom niet de hele schrijfkant van RTMAIL (rtmailSchrijf)
   of van de website-maker (webZaak).

   SINDS DE DRAAIBOEKEN (MARKETING.md par. 4, stap 5) nog twee dingen, even
   smal: het klantenboek LEZEN zoals de draaiboekregel het nodig heeft
   (codenaam, aantal, laatste dag -- geen omzet, geen notitie), en een door de
   manager goedgekeurde mail namens de zaak bezorgen aan leden. Wie die leden
   zijn, beslist deze ingang niet: dat zijn de codenamen die de balie op het
   moment van goedkeuren uit de aanmeldingen telde.

   SINDS DE VINDBAARHEID (MARKETING.md par. 3.5, stap 7): de eigen site van de
   zaak LEZEN zoals de Search-afdeling het nodig heeft (titel, adres, tekst, en
   de tellingen zonder bezoekers), de huisbrede lijst van zoekwoorden zonder
   resultaat vanaf de drempel, en een door de manager goedgekeurde beschrijving
   met trefwoorden op die site zetten. Niets anders aan de site verandert.

   SINDS DE ANALYTICS LOOP (MARKETING.md par. 0.7): de cijfers van een dag
   LEZEN zoals de marketingochtend ze nodig heeft -- hoeveel boekingen,
   bestellingen, Mall-vragen en berichten via de eigen site er binnenkwamen, wat er
   werd betaald (zonder terugbetaald), en
   hoe vaak de eigen site werd geopend en in de zoekresultaten stond -- en per
   Salon-post van de zaak hoeveel likes en reacties hij kreeg. Alleen
   aantallen: geen codenaam, geen bedrag per klant, niet wie er reageerde.

   SINDS FINANCE EN SUPPORT (MARKETING.md par. 6.4 en 6.5): zie
   ./kanalentoegang-afdelingen.js, achter deze zelfde ingang.

   SINDS HET EIGEN MODEL (MARKETING.md par. 6.6b): een handeling op de balie zelf die
   meteen vaststaat (kern/eigenslot.js), over de balie en haar journaal en niets anders. */
'use strict';
const { adresVoor } = require('../kern/rtmail-adres');
const tijdzone = require('../kern/tijdzone');
const { BLOKKEN_MAX } = require('../kern/webmaker-ontwerp');
const { kreegOp } = require('./kanalentoegang-klanten');
const db = require('../db');

/* De eerste site van een zaak, zoals siteConcept hem ook kiest. */
function zaakSite(web, code) {
  const key = 'zaak:' + String(code || '');
  const sites = web.mijn(key);
  return sites.length ? { key, d: web.haal(key, sites[0].id) } : null;
}
/* De leesbare tekst van een site: alle tekstvelden van haar blokken. */
function siteTekst(d) {
  const uit = [];
  for (const b of (d.blokken || [])) {
    for (const v of Object.values(b || {})) if (typeof v === 'string' && v.length > 2 && !/^[a-z]+$/.test(v)) uit.push(v);
  }
  return uit.join(' ').slice(0, 20000);
}

const dagVan = (t) => (t ? tijdzone.datumIn(new Date(t)) : null);

module.exports = bronnen => Object.freeze({
  zaakKanalen: Object.freeze({
    balieSlot: require('../kern/eigenslot')({ ...db, bakken: require('../kern/marketing/balie-plek').BAKKEN }),
    ...require('./kanalentoegang-afdelingen')(Object.assign({ boekingenVanZaak: (c) => db.boekingenVanZaak(c) }, bronnen)),
    /* De cijfers van een dag (YYYY-MM-DD, huiszone) voor de marketingochtend. */
    dagcijfers(code, dag) {
      const z = String(code || ''), d = bronnen.db();
      let binnen = 0, omzet = 0;
      /* Een vraag in de Mall en een bericht via de eigen site zijn ook binnenkomers; dat
         laatste wordt een klus in de werklijst van de zaak (routes/webbrowser.js). */
      const mall = require('./kanalentoegang-buiten')(bronnen).aanvragen(z).filter((a) => dagVan(a.at) === dag).length;
      const berichten = (((d && d.data && d.data.tickets) || {})[z] || []).filter((t) => t && String(t.by || '').startsWith('RTG-web') && dagVan(t.at) === dag).length;
      for (const b of [...(db.boekingenVanZaak(z) || []), ...(db.ordersVanZaak(z) || [])]) {
        if (!b) continue;
        // op de dag dat de zaak hem kreeg; wie voor het betalen afhaakte en een spoedbon van het eigen team tellen niet
        if (!b.intern && dagVan(kreegOp(b)) === dag) binnen++;
        if (b.paid && !b.refunded && dagVan(b.paidAt || b.finishedAt || b.at) === dag) omzet += Number(b.price) || Number(b.total) || 0;
      }
      const web = bronnen.webmaker();
      const s = web && zaakSite(web, z);
      let site = null;
      if (s && s.d) {
        const c = web.cijfers(s.key, s.d.id);
        const opDag = (rij) => ((rij || []).find((r) => r.dag === dag) || {}).aantal || 0;
        site = { online: !!s.d.online, geopend: opDag(c && c.cijfers && c.cijfers.dagen), verschenen: opDag(web.vindbaar.verschenen(s.d.id)) };
      }
      return { binnen, mall, berichten, omzet: Math.round(omzet * 100) / 100, site };
    },
    /* Per Salon-post van deze zaak: likes en reacties, als aantal. */
    salonCijfers(code, ids) {
      const d = bronnen.db();
      const posts = (d && d.data && d.data.posts) || [];
      const uit = {};
      for (const id of (Array.isArray(ids) ? ids : [])) {
        const p = posts.find((x) => x && String(x.id) === String(id) && x.partnerCode === String(code || ''));
        if (p) uit[id] = { likes: (p.baseLikes || 0) + Object.keys(p.likedBy || {}).length, reacties: (p.comments || []).length };
      }
      return uit;
    },
    vindbaarheid(code) {
      const web = bronnen.webmaker();
      const z = web && zaakSite(web, code);
      if (!z || !z.d) return { site: null };
      const c = web.cijfers(z.key, z.d.id);
      return { site: { titel: z.d.titel || '', adres: z.d.adres || '', online: !!z.d.online, plan: z.d.plan || null },
        tekst: siteTekst(z.d), vindbaar: web.vindbaar.van(z.d.id), verschenen: web.vindbaar.verschenen(z.d.id),
        geopend: (c && c.cijfers && c.cijfers.dagen) || [] };
    },
    leegZoekwoorden() {
      const web = bronnen.webmaker();
      return web ? web.vindbaar.leeg() : [];
    },
    vindbaarZet(code, data, wie) {
      const web = bronnen.webmaker();
      if (!web) return { error: 'de website-maker is niet beschikbaar' };
      const z = zaakSite(web, code);
      if (!z || !z.d) return { error: 'deze zaak heeft nog geen website; maak die eerst in de website-maker' };
      return web.vindbaar.zet(z.d.id, data, wie);
    },
    mailConcept(code, { onderwerp, tekst, naar } = {}) {
      const schrijf = bronnen.rtmailSchrijf();
      if (!schrijf) return { error: 'RTMAIL is niet beschikbaar' };
      return schrijf.bewaar(adresVoor('zaak', String(code || '')), naar ? { onderwerp, tekst, naar } : { onderwerp, tekst });
    },
    klanten: require('./kanalentoegang-klanten')(bronnen), // (code, dag): zoals de zaak ze toen kende
    /* `aantalDicht` (kern/marketing/draaiboeken.js) reist op elk bericht en bij de kliks
       mee, zodat geen lezer het aantal later alsnog toont. Niet gezegd is dicht. */
    zaakpost(code, { onderwerp, tekst, codenamen, ref, aantalDicht = true } = {}) {
      const rt = bronnen.rtmail();
      if (!rt) return { error: 'RTMAIL is niet beschikbaar' };
      const van = adresVoor('zaak', String(code || ''));
      if (!van) return { error: 'het postvak van de zaak is niet te bepalen' };
      // in een keer, en helemaal of niet (kern/rtmail-bezorg.js)
      const r = rt.mailing({ van, onderwerp, tekst, soort: 'zaakpost', bron: 'zaak', aantalDicht }, codenamen);
      if (r.error) return { error: r.error };
      // de Email Analyst telt kliks per mail (./kanalentoegang-kliks.js)
      const k = ref ? require('./kanalentoegang-kliks')(bronnen) : null;
      if (k) k.telMail(code, ref, r, onderwerp, aantalDicht);
      return { ok: true, bezorgd: r.bezorgd };
    },
    siteConcept(code, blokken, wie) {
      const web = bronnen.webmaker();
      if (!web) return { error: 'de website-maker is niet beschikbaar' };
      const key = 'zaak:' + String(code || '');
      const sites = web.mijn(key);
      if (!sites.length) return { error: 'deze zaak heeft nog geen website; maak die eerst in de website-maker' };
      const d = web.haal(key, sites[0].id);
      const nieuw = Array.isArray(blokken) ? blokken : [];
      if (!nieuw.length) return { error: 'dit concept levert geen tekst voor de site op' };
      if ((d.blokken || []).length + nieuw.length > BLOKKEN_MAX) return { error: 'de site heeft al ' + (d.blokken || []).length + ' blokken en draagt er hooguit ' + BLOKKEN_MAX + '; haal er in de website-maker eerst een weg' };
      return web.bewaar(key, { ...d, blokken: [...(d.blokken || []), ...nieuw] },
        { zaakCode: String(code), reden: 'marketingbalie', wie: wie || null });
    }
  })
});
