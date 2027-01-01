/* RTG Zegel controleren (offline): een leverancier scant het Zegel van een lid
   en verifieert het HIER, op het toestel, met alleen de publieke sleutel van RTG
   -- geen serveroproep. De handtekening bewijst dat RTG deze feiten verklaart,
   niet meer. Wat RTG verklaart verschilt per feit: een leeftijd (18+, 21+) zit
   er alleen in als RTG het identiteitsbewijs heeft gezien en de geboortedatum
   van dat document komt (server/kern/betrouwbaarheid.js `leeftijdGezien`);
   `lid` en `pas` zeggen niets over identiteit. Ontbreekt een leeftijdsclaim,
   dan is hij niet bewezen -- niet onwaar. De partner leert nooit de naam.

   Puur WebCrypto (Ed25519), dezelfde code in de browser en in node. Geen extern
   pakket. Levert {geldig, claims, sub, exp, reden}. */
(function (root) {
  'use strict';
  var G = (typeof globalThis !== 'undefined') ? globalThis : root;
  var subtle = (G.crypto && G.crypto.subtle) || null;
  var _sleutel = null;

  function b64uNaarBytes(s) {
    s = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = G.atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function bytesNaarTekst(bytes) { return new G.TextDecoder().decode(bytes); }

  /* EEN GELDIGE HANDTEKENING IS NOG GEEN ZEGEL. Dezelfde sleutel tekent ook
     servicebewijzen (server/lib/zegel.js `tekenBericht`), en ook dat zijn
     leesbare JSON-bytes. Zonder deze vorm ging zo'n bewijs door voor een Zegel
     zonder feiten dat nooit verloopt. Alles wat RTG uitgeeft heeft deze velden;
     langer dan een dag geeft het nergens voor uit. server/lib/zegel.js leest
     dezelfde regel, dus de balie en de server zeggen altijd hetzelfde. */
  var MAX_DUUR = 86400;                                   // seconden
  function vormKlopt(d) {
    return !!d && d.v === 1 && typeof d.sub === 'string' && /^pw_[A-Za-z0-9_-]{16}$/.test(d.sub) &&
      !!d.claims && typeof d.claims === 'object' && Number.isFinite(d.iat) && Number.isFinite(d.exp) &&
      d.exp > d.iat && d.exp - d.iat <= MAX_DUUR;
  }

  // Offline verificatie met de publieke sleutel (base64url SPKI-DER).
  async function verifieer(token, publiekeSleutelB64u, nu) {
    try {
      var t = String(token), punt = t.indexOf('.');
      if (punt < 0) return { geldig: false, reden: 'vorm' };
      if (!subtle) return { geldig: false, reden: 'geen-webcrypto' };
      var payload = b64uNaarBytes(t.slice(0, punt));
      var sig = b64uNaarBytes(t.slice(punt + 1));
      var der = b64uNaarBytes(publiekeSleutelB64u);
      var key = await subtle.importKey('spki', der, { name: 'Ed25519' }, false, ['verify']);
      if (!(await subtle.verify({ name: 'Ed25519' }, key, sig, payload))) return { geldig: false, reden: 'handtekening' };
      var data = JSON.parse(bytesNaarTekst(payload));
      if (!vormKlopt(data)) return { geldig: false, reden: 'vorm' };
      var sec = nu || Math.floor(Date.now() / 1000);
      if (sec > data.exp) return { geldig: false, reden: 'verlopen', sub: data.sub, exp: data.exp };
      return { geldig: true, sub: data.sub, claims: data.claims, exp: data.exp, partner: data.aud || null };
    } catch (e) { return { geldig: false, reden: 'fout' }; }
  }

  // Een geldig bewijs is alleen bruikbaar bij de bedoelde zaak. Afwijzingen
  // geven geen claims of pseudoniem uit een andere context terug.
  function voorPartner(r, partner) {
    if (!r || r.geldig !== true) return { geldig: false, reden: (r && r.reden) || 'fout' };
    if (typeof partner !== 'string' || !partner || r.partner !== partner)
      return { geldig: false, reden: 'partner' };
    return r;
  }

  // Browser: haal en cache de publieke sleutel van RTG (mag lang blijven staan).
  async function haalSleutel(force) {
    if (_sleutel && !force) return _sleutel;
    var r = await G.fetch('/api/zegel/sleutel');
    _sleutel = (await r.json()).sleutel;
    return _sleutel;
  }

  var api = { verifieer: verifieer, voorPartner: voorPartner, haalSleutel: haalSleutel, vormKlopt: vormKlopt, MAX_DUUR: MAX_DUUR };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RTGZegelcheck = api;
})(typeof self !== 'undefined' ? self : this);
