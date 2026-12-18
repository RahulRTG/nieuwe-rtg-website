/* De kanalen van een zaak voor de marketingbalie (MARKETING.md par. 4).

   EEN SMALLE INGANG, met opzet. De balie mag namens een zaak twee dingen en
   niet meer: een CONCEPT in het RTMAIL-postvak van die zaak zetten, en een
   kop en tekst aan het CONCEPT van haar website toevoegen. Geen ontvanger,
   geen gepland verzenden, geen publiceren, geen andere site: dat blijven de
   knoppen van de manager in RTMAIL en in de website-maker. Wie deze ingang
   krijgt, krijgt daarom niet de hele schrijfkant van RTMAIL (rtmailSchrijf)
   of van de website-maker (webZaak). */
'use strict';
const { adresVoor } = require('../kern/rtmail-adres');

module.exports = bronnen => Object.freeze({
  zaakKanalen: Object.freeze({
    mailConcept(code, { onderwerp, tekst } = {}) {
      const schrijf = bronnen.rtmailSchrijf();
      if (!schrijf) return { error: 'RTMAIL is niet beschikbaar' };
      return schrijf.bewaar(adresVoor('zaak', String(code || '')), { onderwerp, tekst });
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
