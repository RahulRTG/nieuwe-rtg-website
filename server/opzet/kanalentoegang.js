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
   moment van goedkeuren uit de aanmeldingen telde. */
'use strict';
const { adresVoor } = require('../kern/rtmail-adres');
const db = require('../db');

module.exports = bronnen => Object.freeze({
  zaakKanalen: Object.freeze({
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
