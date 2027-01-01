/* Gedeelde app-shell: één canonieke API-client voor alle apps, zodat elke app
   zich identiek gedraagt en niet z'n eigen fetch-wrapper hoeft te onderhouden.
   maakAPI() geeft een object met .token en .call(pad, body): POST naar /api+pad,
   met de taal meegestuurd, Authorization als er een token is, en een nette fout
   als de server een fout teruggeeft. Insluiten na /shared/i18n.js. */
(function (w) {
  'use strict';
  function maakAPI(opties) {
    opties = opties || {};
    var prefix = opties.prefix || '/api';
    var foutTekst = opties.foutTekst || 'Fout';
    return {
      // enabled: alleen echt praten met de server op http(s); token maakt 'live'.
      enabled: (typeof location !== 'undefined') && (location.protocol === 'http:' || location.protocol === 'https:'),
      token: null,
      get live() { return this.enabled && !!this.token; },
      async call(pad, body, herkans) {
        var headers = { 'Content-Type': 'application/json' };
        if (this.token) headers['Authorization'] = 'Bearer ' + this.token;
        var lang = (w.RTGi18n ? w.RTGi18n.lang : 'nl');
        // een volledig /api/-pad gaat letterlijk, zodat SCHERMROUTES.json het ziet
        var res = await fetch((String(pad).indexOf('/api/') === 0 ? '' : prefix) + pad, {
          method: 'POST', headers: headers,
          body: JSON.stringify(Object.assign({ lang: lang }, body || {}))
        });
        var data = await res.json().catch(function () { return {}; });
        /* De gegevenspoort (428): de server houdt een handeling met een derde
           partij tegen omdat er nog iets nodig is. Dat hoort hier af te lopen en
           niet bij de aanroeper, want anders moet elk scherm het los onthouden.
           Rahul vraagt het, en daarna doen we gewoon wat er gevraagd was. Een
           herkansing krijgt geen tweede: anders kan dit blijven rondlopen. */
        var self = this;
        if (!herkans && w.RTGGegevensPoort) {
          var p = w.RTGGegevensPoort.vang(data, res.status,
            function () { return self.call(pad, body, true); },
            function (q, b) { return self.call(String(q).replace(/^\/api/, ''), b); });
          if (p) return p;
        }
        // de HTTP-status gaat mee op de fout, zodat aanroepers erop kunnen sturen.
        if (!res.ok) throw Object.assign(new Error(data.error || foutTekst), { status: res.status, data: data });
        return data;
      },
      /* Hetzelfde verzoek, maar het antwoord komt in regels JSON binnen
         (application/x-ndjson): opRegel krijgt elke regel, en de belofte geeft
         de regel met type "klaar". Antwoordt de server gewoon met JSON (een
         fout, of een server zonder stroom), dan gedraagt dit zich als call(). */
      async stroom(pad, body, opRegel) {
        var headers = { 'Content-Type': 'application/json' };
        if (this.token) headers['Authorization'] = 'Bearer ' + this.token;
        var lang = (w.RTGi18n ? w.RTGi18n.lang : 'nl');
        var res = await fetch((String(pad).indexOf('/api/') === 0 ? '' : prefix) + pad, {
          method: 'POST', headers: headers,
          body: JSON.stringify(Object.assign({ lang: lang }, body || {}, { stroom: true }))
        });
        var soort = res.headers.get('content-type') || '';
        if (soort.indexOf('application/x-ndjson') !== 0 || !res.body) {
          var data = await res.json().catch(function () { return {}; });
          if (!res.ok) throw Object.assign(new Error(data.error || foutTekst), { status: res.status, data: data });
          return data;
        }
        var lezer = res.body.getReader(), dec = new TextDecoder(), rest = '', klaar = null;
        function regel(r) {
          if (!r.trim()) return;
          var o; try { o = JSON.parse(r); } catch (e) { return; }
          if (o.type === 'klaar') klaar = o;
          else if (o.type === 'fout') throw Object.assign(new Error(o.error || foutTekst), { data: o });
          else if (opRegel) opRegel(o);
        }
        for (;;) {
          var stap = await lezer.read();
          if (stap.done) break;
          rest += dec.decode(stap.value, { stream: true });
          var i;
          while ((i = rest.indexOf('\n')) !== -1) { regel(rest.slice(0, i)); rest = rest.slice(i + 1); }
        }
        regel(rest + dec.decode());
        if (!klaar) throw new Error(foutTekst);
        return klaar;
      },
      /* Een bestand downloaden dat achter de inlog zit. Nooit via
         window.open('...?token=...'): dat token opent elke schrijfroute van de
         app en belandt in serverlogs, proxylogs, de Referer en de
         browsergeschiedenis. Dus POST met de Authorization-header en dan een
         blob-download, precies zoals de backoffice zijn export doet. */
      async download(pad, body, bestandsnaam) {
        var headers = { 'Content-Type': 'application/json' };
        if (this.token) headers['Authorization'] = 'Bearer ' + this.token;
        var res = await fetch(prefix + pad, { method: 'POST', headers: headers, body: JSON.stringify(body || {}) });
        if (!res.ok) throw Object.assign(new Error(foutTekst), { status: res.status });
        var downloadAnker = document.createElement('a');
        downloadAnker.href = URL.createObjectURL(await res.blob());
        downloadAnker.download = bestandsnaam || 'download.csv';
        document.body.appendChild(downloadAnker); downloadAnker.click(); downloadAnker.remove();
        setTimeout(function () { URL.revokeObjectURL(downloadAnker.href); }, 5000);
      }
    };
  }
  /* Deze sleutels ook op de server ongeldig maken. Elke sleutel meldt zichzelf af en
     raakt dus nooit een ander toestel. Een storing houdt het uitloggen niet op;
     keepalive laat het verzoek leven als de pagina meteen herlaadt. */
  function meldAf(sleutels) {
    var uniek = (sleutels || []).filter(function (t, i, a) { return typeof t === 'string' && t && a.indexOf(t) === i; });
    return Promise.all(uniek.map(function (t) {
      return fetch('/api/logout', { method: 'POST', keepalive: true, body: '{}',
        headers: { 'Content-Type': 'application/json', 'RTG-Meld-Af': t } }).catch(function () {});
    }));
  }
  w.RTGApp = { maakAPI: maakAPI, meldAf: meldAf };
})(window);
