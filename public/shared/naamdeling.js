/* Sociale namen blijven op de toestellen. WebCrypto ECDH/HKDF/AES-GCM;
   geen server-decryptie, geen echte naam in URL, opslagmetadata of telemetry.
   Sleuteldirectory-authenticiteit vraagt daarnaast een gecontroleerd toestel.
   Herstel herstelt alleen decryptie: nooit toestemming, sessies of bindingen. */
(function (global) {
  'use strict';
  const subtle = global.crypto.subtle, enc = new TextEncoder(), dec = new TextDecoder('utf-8', { fatal: true });
  const alg = { name: 'ECDH', namedCurve: 'P-256' };
  const pub = j => ({ kty: j.kty, crv: j.crv, x: j.x, y: j.y });
  const bytes = n => crypto.getRandomValues(new Uint8Array(n));
  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function raw(s, n) {
    if (typeof s !== 'string' || !/^[A-Za-z0-9_-]+$/.test(s) || s.length > 4096) throw new Error('Ongeldige versleutelde gegevens.');
    const b = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    if ((n && b.length !== n) || b64(b) !== s) throw new Error('Ongeldige versleutelde gegevens.');
    return b;
  }
  function scopeVan(scope) {
    if (typeof scope !== 'string' || !scope || scope.length > 200) throw new Error('Account ontbreekt.');
    return scope;
  }
  function aad(context, van, naar) {
    if (!context || typeof context !== 'object' || Array.isArray(context)) throw new Error('Naamtoestemming ontbreekt.');
    const velden = ['id', 'van', 'naar', 'toestel', 'tot'];
    if (velden.some(k => typeof context[k] !== 'string' || !context[k] || context[k].length > 200)) throw new Error('Naamtoestemming is onvolledig.');
    return enc.encode(JSON.stringify({ doel: 'rtg-sociale-naam-v1',
      context: Object.fromEntries(velden.map(k => [k, context[k]])), van: pub(van), naar: pub(naar) }));
  }
  async function sleutel(privateKey, publieke, zout) {
    const p = await subtle.importKey('jwk', pub(publieke), alg, false, []);
    const bits = await subtle.deriveBits({ name: 'ECDH', public: p }, privateKey, 256);
    const basis = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
    new Uint8Array(bits).fill(0);
    return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: zout,
      info: enc.encode('rtg-sociale-naam-v1') }, basis, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function maak(scope) {
    scopeVan(scope);
    const paar = await subtle.generateKey(alg, true, ['deriveBits']);
    const jwk = await subtle.exportKey('jwk', paar.privateKey), publieke = pub(jwk);
    const herstelcode = b64(bytes(32)), iv = bytes(12);
    const k = await subtle.importKey('raw', raw(herstelcode, 32), 'AES-GCM', false, ['encrypt']);
    const inhoud = enc.encode(JSON.stringify(jwk));
    const ciphertext = await subtle.encrypt({ name: 'AES-GCM', iv,
      additionalData: enc.encode('rtg-naamherstel-v1:' + scope) }, k, inhoud);
    inhoud.fill(0);
    const privateKey = await subtle.importKey('jwk', jwk, alg, false, ['deriveBits']);
    delete jwk.d;
    return { privateKey, publieke, herstelcode,
      herstel: { versie: 1, scope, iv: b64(iv), ciphertext: b64(ciphertext) } };
  }
  async function openHerstel(scope, herstel, herstelcode) {
    scopeVan(scope);
    if (!herstel || herstel.versie !== 1 || herstel.scope !== scope) throw new Error('Dit herstelbestand hoort niet bij dit account.');
    const k = await subtle.importKey('raw', raw(herstelcode, 32), 'AES-GCM', false, ['decrypt']);
    const inhoud = await subtle.decrypt({ name: 'AES-GCM', iv: raw(herstel.iv, 12),
      additionalData: enc.encode('rtg-naamherstel-v1:' + scope) }, k, raw(herstel.ciphertext));
    let jwk;
    try { jwk = JSON.parse(dec.decode(inhoud)); } finally { new Uint8Array(inhoud).fill(0); }
    if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || typeof jwk.d !== 'string') throw new Error('Ongeldig herstelbestand.');
    const privateKey = await subtle.importKey('jwk', jwk, alg, false, ['deriveBits']);
    const publieke = pub(jwk); delete jwk.d;
    return { privateKey, publieke, herstel };
  }
  async function versleutel(paar, ontvanger, context, naam) {
    if (typeof naam !== 'string' || !naam.trim() || Array.from(naam).length > 100 || /[\u0000-\u001f\u007f]/.test(naam)) throw new Error('Vul een naam van maximaal 100 tekens in.');
    const salt = bytes(32), iv = bytes(12), k = await sleutel(paar.privateKey, ontvanger, salt);
    const inhoud = enc.encode(naam.trim());
    try {
      const ciphertext = await subtle.encrypt({ name: 'AES-GCM', iv,
        additionalData: aad(context, paar.publieke, ontvanger) }, k, inhoud);
      return { versie: 1, salt: b64(salt), iv: b64(iv), ciphertext: b64(ciphertext) };
    } finally { inhoud.fill(0); }
  }
  async function ontsleutel(paar, afzender, context, envelop) {
    if (!envelop || envelop.versie !== 1) throw new Error('Onbekende naamversie.');
    const tot = Date.parse(context && context.tot);
    if (!Number.isFinite(tot) || tot <= Date.now()) throw new Error('Naamtoestemming verlopen.');
    const k = await sleutel(paar.privateKey, afzender, raw(envelop.salt, 32));
    const inhoud = await subtle.decrypt({ name: 'AES-GCM', iv: raw(envelop.iv, 12),
      additionalData: aad(context, afzender, paar.publieke) }, k, raw(envelop.ciphertext));
    try {
      if (tot <= Date.now()) throw new Error('Naamtoestemming verlopen.');
      const naam = dec.decode(inhoud);
      if (!naam.trim() || Array.from(naam).length > 100 || /[\u0000-\u001f\u007f]/.test(naam)) throw new Error('Ongeldige naam.');
      return naam;
    } finally { new Uint8Array(inhoud).fill(0); }
  }
  global.RTGNaamdeling = { maak, openHerstel, versleutel, ontsleutel };
})(typeof window === 'undefined' ? globalThis : window);
