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
   de tellingen zonder bezoekers), en een door de manager goedgekeurde beschrijving
   met trefwoorden op die site zetten. Niets anders aan de site verandert.

   SINDS DE ANALYTICS LOOP (MARKETING.md par. 0.7): de cijfers van een dag
   LEZEN zoals de marketingochtend ze nodig heeft -- hoeveel boekingen en
   bestellingen er binnenkwamen, wat er werd betaald (zonder terugbetaald), en
   hoe vaak de eigen site werd geopend en in de zoekresultaten stond -- en per
   Salon-post van de zaak hoeveel likes en reacties hij kreeg. Alleen
   aantallen: geen codenaam, geen bedrag per klant, niet wie er reageerde.

   Finance blijft hieronder bij zijn bestaande bronbinding; Support
   (MARKETING.md par. 6.4) staat in ./kanalentoegang-afdelingen.js. */
'use strict';
const { adresVoor } = require('../kern/rtmail-adres');
const crypto = require('node:crypto');
const tijdzone = require('../kern/tijdzone');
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
    ...require('./kanalentoegang-afdelingen')(Object.assign({ boekingenVanZaak: (c) => db.boekingenVanZaak(c) }, bronnen)),
    /* De cijfers van een dag (YYYY-MM-DD, huiszone) voor de marketingochtend. */
    dagcijfers(code, dag) {
      const z = String(code || '');
      let binnen = 0, omzet = 0;
      for (const b of [...(db.boekingenVanZaak(z) || []), ...(db.ordersVanZaak(z) || [])]) {
        if (!b) continue;
        if (dagVan(b.at) === dag) binnen++;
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
      return { binnen, omzet: Math.round(omzet * 100) / 100, site };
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
    vindbaarZet(code, data, wie) {
      const web = bronnen.webmaker();
      if (!web) return { error: 'de website-maker is niet beschikbaar' };
      const z = zaakSite(web, code);
      if (!z || !z.d) return { error: 'deze zaak heeft nog geen website; maak die eerst in de website-maker' };
      return web.vindbaar.zet(z.d.id, data, wie);
    },
    financeStand(code, nuMs) {
      const d = bronnen.db();
      const data = (d && d.data) || {};
      const z = String(code || '');
      const open = (data.facturen || []).filter((f) => f && f.verkoper && f.verkoper.code === z && f.betaald === false)
        .map((f) => ({ id: f.id, nummer: f.nummer, klant: (f.koper && f.koper.codenaam) || null,
          /* De vergelijking bindt ook externe klanten. Geen tweede naamkopie
             op de balie; alleen deze vaste interne bronvingerafdruk. */
          klantBron: crypto.createHash('sha256').update(JSON.stringify(['key', 'supplierCode', 'codenaam', 'naam']
            .map(k => f.koper && f.koper[k] != null ? String(f.koper[k]) : null)))
            .digest('hex'),
          totaal: f.totaal, vervaldatum: f.vervaldatum || null,
          laatsteHerinnering: (f.herinneringen || []).map(h => String((h && h.datum) || '')).sort().pop() || null }));
      const eigen = new Set(Object.values(data.bankRekeningen || {}).filter((m) => m && m.codenaam === 'zaak:' + z).map((m) => m.iban));
      const sinds = (Number.isFinite(nuMs) ? nuMs : Date.now()) - 90 * 86400000;
      const inkomend = (Array.isArray(data.bankBoekingen) ? data.bankBoekingen : [])
        .filter((b) => b && eigen.has(b.naar) && !eigen.has(b.van) && Date.parse(b.at) >= sinds)
        .map((b) => ({ id: b.id, at: b.at, centen: b.centen, oms: b.oms || '',
          rekeningBron: crypto.createHash('sha256').update(JSON.stringify([b.van || null, b.naar || null])).digest('hex') }));
      return { open, inkomend };
    },
    factuurAfboeken(code, id) {
      const f = bronnen.facturatie();
      if (!f) return { error: 'de facturatie is niet beschikbaar' };
      return f.factuurBetaald(String(id || ''), String(code || ''), true);
    },
    mailConcept(code, { onderwerp, tekst, naar } = {}) {
      const schrijf = bronnen.rtmailSchrijf();
      if (!schrijf) return { error: 'RTMAIL is niet beschikbaar' };
      return schrijf.bewaar(adresVoor('zaak', String(code || '')), naar ? { onderwerp, tekst, naar } : { onderwerp, tekst });
    },
    klanten(code) {
      const d = bronnen.db();
      if (!d) return [];
      const boek = require('../kern/klantenboek')({ db: d, save: () => {}, scho: (v) => v,
        boekingenVanZaak: db.boekingenVanZaak, ordersVanZaak: db.ordersVanZaak });
      return boek.klantenboek(String(code || '')).map((k) => ({ codenaam: k.codenaam, aantal: k.aantal, laatste: k.laatste }));
    },
    zaakpost(code, { onderwerp, tekst, codenamen, ref } = {}) {
      const rt = bronnen.rtmail();
      if (!rt) return { error: 'RTMAIL is niet beschikbaar' };
      const van = adresVoor('zaak', String(code || ''));
      if (!van) return { error: 'het postvak van de zaak is niet te bepalen' };
      const ids = [];
      for (const c of (Array.isArray(codenamen) ? codenamen : [])) {
        const naar = rt.normAdres(c);
        if (!naar) continue;
        const m = rt.stuur({ van, naar, onderwerp, tekst, soort: 'zaakpost', bron: 'zaak' });
        if (m && !m.error) ids.push(m.id);
      }
      // de Email Analyst telt kliks per mail (./kanalentoegang-kliks.js)
      const k = ref ? require('./kanalentoegang-kliks')(bronnen) : null;
      if (k) k.telMail(code, ref, ids, onderwerp);
      return { ok: true, bezorgd: ids.length };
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
      return web.bewaar(key, { ...d, blokken: [...(d.blokken || []), ...nieuw] },
        { zaakCode: String(code), reden: 'marketingbalie', wie: wie || null });
    }
  })
});
