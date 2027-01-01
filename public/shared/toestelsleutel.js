/* Toestelbewijs: ECDSA-sleutel niet-exporteerbaar in IndexedDB. Dit bewijst
   sleutelbezit, geen menselijke identiteit. Scriptcode op deze origin kan de
   sleutel gebruiken; extractable=false is geen bescherming tegen een volledig
   gecompromitteerd toestel. Naamdecryptiesleutels staan apart per account. */
(function (global) {
  'use strict';
  var DB = 'rtg-toestel', WINKEL = 'sleutels', ID = 'toestel-v1';

  function open() {
    return new Promise(function (klaar, stuk) {
      var v = indexedDB.open(DB, 1);
      v.onupgradeneeded = function () { v.result.createObjectStore(WINKEL); };
      v.onsuccess = function () { klaar(v.result); };
      v.onerror = function () { stuk(v.error); };
    });
  }
  function doe(modus, fn) {
    return open().then(function (db) {
      return new Promise(function (klaar, stuk) {
        var t, uit;
        try {
          t = db.transaction(WINKEL, modus, { durability: modus === 'readwrite' ? 'strict' : 'default' });
          t.oncomplete = function () { db.close(); klaar(uit); };
          t.onabort = function () { db.close(); stuk(t.error || new Error('Sleutelopslag afgebroken.')); };
          fn(t.objectStore(WINKEL), function (waarde) { uit = waarde; });
        } catch (e) {
          if (t) t.abort();
          db.close(); stuk(e);
        }
      });
    });
  }

  /* Sleutels blijven niet-exporteerbaar. Genereren gebeurt buiten de IDB-
     transactie; daarna kiest de readwrite-transactie de al aanwezige sleutel
     of bewaart de nieuwe. Zo kiezen ook verschillende tabbladen dezelfde
     sleutel. Een request-success is nog geen duurzame transaction-complete. */
  function sleutel() {
    return doe('readonly', function (w, klaar) {
      var r = w.get(ID); r.onsuccess = function () { klaar(r.result); };
    }).then(function (paar) {
      if (paar && paar.privateKey) return paar;
      return crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])
        .then(function (nieuw) {
          return doe('readwrite', function (w, klaar) {
            var r = w.get(ID);
            r.onsuccess = function () {
              if (r.result && r.result.privateKey) { klaar(r.result); return; }
              var schrijf = w.put(nieuw, ID);
              schrijf.onsuccess = function () { klaar(nieuw); };
            };
          });
        });
    });
  }

  /* Naamdecryptie is accountgebonden, los van de ondertekeningssleutel.
     Herstelcodes blijven buiten IndexedDB; alleen de versleutelde backup blijft.
     Geen overschrijven: herstel van een andere sleutel vraagt een nieuw profiel. */
  async function naamSleutel(scope, maak) {
    if (typeof scope !== 'string' || !scope || scope.length > 200) throw new Error('Account ontbreekt.');
    const id = 'naam-v1:' + scope;
    const bestaand = await doe('readonly', function (w, klaar) {
      const r = w.get(id); r.onsuccess = function () { klaar(r.result); };
    });
    if (bestaand || !maak) return bestaand || null;
    const nieuw = await maak();
    const bewaren = { privateKey: nieuw.privateKey, publieke: nieuw.publieke, herstel: nieuw.herstel };
    if (!bewaren.privateKey || bewaren.privateKey.extractable || bewaren.privateKey.algorithm.name !== 'ECDH')
      throw new Error('Naamdecryptie vereist een niet-exporteerbare sleutel.');
    return doe('readwrite', function (w, klaar) {
      const r = w.get(id);
      r.onsuccess = function () {
        if (r.result) { klaar(r.result); return; }
        const q = w.put(bewaren, id);
        q.onsuccess = function () { klaar(Object.assign({}, bewaren, { herstelcode: nieuw.herstelcode })); };
      };
    });
  }

  /* Een uitdaging ondertekenen. Geeft de publieke sleutel mee, want de server
     kent hem bij een eerste binding nog niet -- en bij een volgende leidt hij
     de toestelId er sowieso uit af, zodat een toestel zijn id niet kan kiezen. */
  function bewijs(nonce, naamJwk) {
    var tekst = naamJwk ? JSON.stringify({ doel: 'rtg-naamdeling-v1', nonce: nonce,
      sleutel: { kty: naamJwk.kty, crv: naamJwk.crv, x: naamJwk.x, y: naamJwk.y } }) : String(nonce);
    return sleutel().then(function (paar) {
      return Promise.all([
        crypto.subtle.exportKey('jwk', paar.publicKey),
        crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, paar.privateKey,
          new TextEncoder().encode(tekst))
      ]).then(function (uit) {
        var jwk = uit[0], ruw = new Uint8Array(uit[1]), s = '';
        for (var i = 0; i < ruw.length; i++) s += String.fromCharCode(ruw[i]);
        return {
          jwk: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y },
          naamJwk: naamJwk ? { kty: naamJwk.kty, crv: naamJwk.crv, x: naamJwk.x, y: naamJwk.y } : undefined,
          handtekening: btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
        };
      });
    });
  }

  /* De sleutel van dit toestel weggooien. Hoort bij "trek dit toestel in":
     zonder dit blijft er een sleutel liggen die niets meer opent maar er nog
     wel is, en dat is precies het soort restje waar niemand meer naar kijkt. */
  function vergeet() {
    return doe('readwrite', function (w, klaar) {
      var r = w.delete(ID); r.onsuccess = function () { klaar(true); };
    })
      .catch(function () { return false; });
  }

  /* ---- HET BEZITSBEWIJS ----
     Bewijzen dat DIT toestel dit ENE verzoek doet. De handeling zit in de
     handtekening (methode en pad), anders zou een bewijs voor het lezen van een
     saldo ook een overboeking dekken -- en dan bewijst het alleen nog dat het
     toestel er ooit was. Server: server/kern/identiteit/bezitsbewijs.js. */
  function bewijsVoor(methode, pad) {
    var lading = {
      jti: btoa(String.fromCharCode.apply(null, crypto.getRandomValues(new Uint8Array(18))))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
      tijd: Date.now(), methode: String(methode || 'POST').toUpperCase(), pad: String(pad || '')
    };
    var kop = btoa(JSON.stringify(lading)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return sleutel().then(function (paar) {
      return crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, paar.privateKey,
        new TextEncoder().encode(kop)).then(function (sig) {
          var ruw = new Uint8Array(sig), t = '';
          for (var i = 0; i < ruw.length; i++) t += String.fromCharCode(ruw[i]);
          return kop + '.' + btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        });
    });
  }

  /* De paden waarbij dit huis een bewijs vraagt. Deze lijst is een KOPIE van de
     server (kern/identiteit/bezitsbewijs.js) en dat is bewust: de client
     bepaalt niets, hij weet alleen wanneer het zin heeft te tekenen. Loopt hij
     achter, dan weigert de server -- de verkeerde kant om te falen is dat de
     CLIENT zou beslissen dat iets niet zwaar is. */
  var ZWAAR = [
    '/api/member/naam/delen/','/api/pay/', '/api/betaal/', '/api/wallet/', '/api/bank/', '/api/wbw/verreken', '/api/auth/password',
    '/api/webauthn/registreer', '/api/webauthn/weg', '/api/mijn/toestel/introk',
    '/api/privacy/delete', '/api/rtgid/machtig', '/api/mijn/sessies/sluit',
    '/api/privacy/export', '/api/privacy/inzage', '/api/gegevens/start', '/api/gegevens/zeg',
    '/api/onboarding/inricht'];
  function zwaar(pad) {
    for (var i = 0; i < ZWAAR.length; i++) if (String(pad).indexOf(ZWAAR[i]) === 0) return true;
    return false;
  }

  /* EEN PLEK WAAR DE KOP MEEGAAT. Zonder dit zou elk scherm apart moeten weten
     wanneer het moet tekenen, en dan is het over een half jaar op een scherm
     vergeten -- precies het scherm waar geld beweegt. Dit haakt op fetch en
     laat alles wat niet zwaar is ongemoeid.

     Faalt het tekenen (geen sleutel op dit toestel, een browser zonder
     WebCrypto), dan gaat het verzoek gewoon zonder kop de deur uit: de server
     beslist of dat mag. De client hoort geen handeling tegen te houden op grond
     van iets dat hij zelf niet kon leveren. Een transportfout herhaalt het
     verzoek nooit: de server kan de eerste handeling al hebben vastgelegd. */
  function haakAan() {
    if (!beschikbaar() || global.__rtgBewijsHaak) return false;
    global.__rtgBewijsHaak = true;
    var origineel = global.fetch;
    global.fetch = function (invoer, opties) {
      var url = typeof invoer === 'string' || invoer instanceof URL ? String(invoer) : (invoer && invoer.url) || '';
      var adres;
      try { adres = new URL(url, global.location.href); }
      catch (_) { return origineel.apply(this, arguments); }
      if (adres.origin !== global.location.origin) return origineel.apply(this, arguments);
      var pad = adres.pathname;
      var methode = ((opties && opties.method) || (invoer && invoer.method) || 'GET').toUpperCase();
      if (!zwaar(pad)) return origineel.apply(this, arguments);
      var eigen = opties || {};
      return bewijsVoor(methode, pad).catch(function () { return null; }).then(function (bewijs) {
        if (!bewijs) return origineel.call(global, invoer, eigen);
        var koppen = new Headers(eigen.headers || (typeof invoer === 'object' && invoer.headers) || {});
        koppen.set('RTG-Bezitsbewijs', bewijs);
        return origineel.call(global, invoer, Object.assign({}, eigen, { headers: koppen }));
      });
    };
    return true;
  }

  function beschikbaar() {
    return typeof indexedDB !== 'undefined' && !!(global.crypto && global.crypto.subtle);
  }

  global.RTGToestel = { naamSleutel: naamSleutel, bewijs: bewijs, bewijsVoor: bewijsVoor, vergeet: vergeet,
    beschikbaar: beschikbaar, zwaar: zwaar, haakAan: haakAan };
  /* Meteen aanhaken. Wie dit bestand laadt, wil de bescherming -- een tweede
     regel die iemand moet onthouden is een regel die vergeten wordt. */
  haakAan();
})(window);
