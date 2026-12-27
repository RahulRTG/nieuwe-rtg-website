/* WAT EEN TLS-LIJN GEWORDEN IS, gelezen nadat hij er ligt (of juist niet kwam).

   Hoort bij ./tls-beleid.js: dat zegt wat er MAG, geeft de lijst hybride groepen
   hierheen door zodat die maar op een plek staat, en is ook waar een ander deze
   functies ophaalt. Hier gaat geen verbinding open. */
'use strict';

module.exports = function maakUitkomst(HYBRIDE) {
  /* Wat er is afgesproken, gelezen aan de CLIENTkant (een server ziet het niet).
     Node 24 en nieuwer noemt de groep; Node 22 geeft bij een hybride groep een
     leeg antwoord. Leeg is dus `null` (niet te zeggen) en telt nergens als bewijs. */
  function uitkomst(socket) {
    const vraag = naam => (socket && socket[naam] && socket[naam]()) || null;   // een gewone socket heeft ze niet
    const protocol = vraag('getProtocol'), k = vraag('getEphemeralKeyInfo') || {};
    const klassiek = protocol !== 'TLSv1.3' || k.type === 'ECDH' || k.type === 'DH';
    return { protocol, groep: k.name || null, hybride: protocol && klassiek ? false : (HYBRIDE.includes(k.name) ? true : null) };
  }

  /* Terugvallen naar een derde mag, stil terugvallen niet: een regel per host. */
  const klassiekGemeld = new Set();
  function meldKlassiek(host, socket) {
    const u = uitkomst(socket);
    if (u.hybride === false && !klassiekGemeld.has(host) && klassiekGemeld.size < 500) {
      klassiekGemeld.add(host);
      console.warn('[tls] ' + host + ' koos ' + u.protocol + ' met een klassieke sleuteluitwisseling (' + (u.groep || 'onbekend') +
        '); wat nu op die lijn wordt opgenomen, is later te openen.');
    }
    return u;
  }

  /* Een weigering omdat de overkant geen hybride groep of geen TLS 1.3 kent. Node
     geeft daar per laag een andere code voor (EPROTO via https, ERR_SSL_... via
     tls), dus code en tekst tellen allebei mee. */
  function weigertHybride(e) {
    return /handshake[ _]failure|protocol[ _]version|unsupported[ _]protocol|no[ _]suitable[ _]key[ _]share/i
      .test(String((e && e.code) || '') + ' ' + String((e && e.message) || ''));
  }

  return { uitkomst, meldKlassiek, weigertHybride };
};
