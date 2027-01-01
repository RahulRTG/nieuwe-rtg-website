/* Rahul-routering blijft bij de bestaande gesprekseigenaar. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  if (!R || !R.edge) return;
  var E = R.edge, D = E.delen, el = R.hulp.el;
  /* Een scherm met Rahul Command behoudt zijn bestaande eigenaar, context,
     historie en goedkeuringsweg. De Edge opent die bediening via haar
     publieke hook; hij kiest daar geen eigen actor of tweede transport.
     Schermen zonder die bediening houden hun bestaande ledenvraagweg. */
  function vraagRahul(q, bron, host) {
    function toon(inhoud) { if (host) host.appendChild(inhoud); else D.openBlad('Rahul', bron, inhoud); }
    function nietGeopend() {
        var melding = el('p', 'ds-edge__bladtekst', { 'role': 'status' });
        melding.textContent = 'Uw vraag kon niet worden afgehandeld. Uw vraag blijft staan; probeer het opnieuw.';
        toon(melding);
    }
    /* Een aangekondigde gesprekseigenaar kan nog laden terwijl de Edge al
       zichtbaar is. Die tussenstand geeft geen toestemming voor vrije AI. */
    if (!(w.RTGMetgezel && typeof w.RTGMetgezel.rahul === 'function') && d.querySelector &&
        d.querySelector('script[src^="/shared/rahul-tab.js"],script[src^="/shared/metgezel.js"]')) {
      var identiteit = R.sessie();
      return (async function () {
        for (var i = 0; i < 80; i++) {
          if (R.sessie() !== identiteit) { nietGeopend(); return false; }
          if (w.RTGMetgezel && typeof w.RTGMetgezel.rahul === 'function') return vraagRahul(q, bron, host);
          await new Promise(function (ok) { setTimeout(ok, 50); });
        }
        nietGeopend(); return false;
      })();
    }
    if (w.RTGMetgezel && typeof w.RTGMetgezel.rahul === 'function') {
      try { return Promise.resolve(w.RTGMetgezel.rahul(q)).then(function (overgenomen) {
        if (overgenomen === false) nietGeopend();
        return overgenomen !== false;
      }, function () { nietGeopend(); return false; }); }
      catch (e) { nietGeopend(); return Promise.resolve(false); }
    }
    var t = R.token();
    var uit = el('p', 'ds-edge__bladtekst', { 'aria-live': 'polite' });
    if (!t) {
      uit.textContent = 'Log in om Rahul te spreken.';
      var f = d.createDocumentFragment();
      f.appendChild(uit);
      f.appendChild(D.lijst([{ label: 'Inloggen', href: '/apps/app.html' }]));
      toon(f); return Promise.resolve(false);
    }
    uit.textContent = 'Rahul denkt mee...';
    toon(uit);
    return fetch('/api/fluister', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
      /* Wat het scherm aanwijst (EDGE.md par. 14.4): alleen als het scherm het
         blikveld laadt, en dan alleen soort en id; de server zoekt zelf op. */
      body: JSON.stringify(R.edgeGekozenContext ? { q: q, context: R.edgeGekozenContext() } : w.RTGEdgeBlikveld ? { q: q, context: w.RTGEdgeBlikveld.voorRahul() } : { q: q })
    }).then(function (r) { return r.json().then(function (data) { if (r.ok === false || data.error || data.ok === false) throw new Error('vraag-mislukt'); return data; }); })
      .then(function (data) {
        if (R.token() !== t || uit.isConnected === false) return false;
        var tekst = data && (data.antwoord || data.reply);
        uit.textContent = tekst || 'Ik kwam er niet uit.'; return !!tekst;
      })
      .catch(function () { if (R.token() === t && uit.isConnected) uit.textContent = 'Even geen verbinding; probeer het zo weer.'; return false; });
  }
  E.vraag = vraagRahul;
}(window, document));
