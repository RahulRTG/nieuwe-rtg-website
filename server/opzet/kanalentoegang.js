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
   met trefwoorden op die site zetten. Niets anders aan de site verandert. */
'use strict';
const { adresVoor } = require('../kern/rtmail-adres');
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

module.exports = bronnen => Object.freeze({
  zaakKanalen: Object.freeze({
    vindbaarheid(code) {
      const web = bronnen.webmaker();
      const z = web && zaakSite(web, code);
      if (!z || !z.d) return { site: null };
      const c = web.cijfers(z.key, z.d.id);
      return { site: { titel: z.d.titel || '', adres: z.d.adres || '', online: !!z.d.online },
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
    mailConcept(code, { onderwerp, tekst } = {}) {
      const schrijf = bronnen.rtmailSchrijf();
      if (!schrijf) return { error: 'RTMAIL is niet beschikbaar' };
      return schrijf.bewaar(adresVoor('zaak', String(code || '')), { onderwerp, tekst });
    },
    klanten(code) {
      const d = bronnen.db();
      if (!d) return [];
      const boek = require('../kern/klantenboek')({ db: d, save: () => {}, scho: (v) => v,
        boekingenVanZaak: db.boekingenVanZaak, ordersVanZaak: db.ordersVanZaak });
      return boek.klantenboek(String(code || '')).map((k) => ({ codenaam: k.codenaam, aantal: k.aantal, laatste: k.laatste }));
    },
    zaakpost(code, { onderwerp, tekst, codenamen } = {}) {
      const rt = bronnen.rtmail();
      if (!rt) return { error: 'RTMAIL is niet beschikbaar' };
      const van = adresVoor('zaak', String(code || ''));
      if (!van) return { error: 'het postvak van de zaak is niet te bepalen' };
      let bezorgd = 0;
      for (const c of (Array.isArray(codenamen) ? codenamen : [])) {
        const naar = rt.normAdres(c);
        if (!naar) continue;
        const m = rt.stuur({ van, naar, onderwerp, tekst, soort: 'zaakpost', bron: 'zaak' });
        if (m && !m.error) bezorgd++;
      }
      return { ok: true, bezorgd };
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
