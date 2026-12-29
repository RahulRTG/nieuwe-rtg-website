/* Werk OS op een installatie van één instelling: inloggen gaat via de eigen organisatie.

   Twee momenten. Na de provider staat er een eenmalig bewijs in het adres; dat wordt meteen uit
   de adresbalk gehaald en geruild voor een sessie. En wie nog niet binnen is, krijgt één knop
   in plaats van een code- en sleutelveld. Op een gewone installatie doet dit bestand niets. */
(function () {
  'use strict';
  var K = window.RTGWerk, SLEUTEL = 'rtg_member_token';
  function bewijs() {
    var p = new URLSearchParams(location.search), s = p.get('sso'); if (!s) return '';
    p.delete('sso'); history.replaceState(null, '', location.pathname + (String(p) ? '?' + p : '')); return s;
  }
  function wissel(s) {
    return fetch('/api/sso/wissel', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sso: s }) })
      .then(function (r) { return r.json().then(function (d) {
        if (!r.ok || !d.token) throw new Error(d.error || 'Inloggen is niet gelukt. Probeer het opnieuw.');
        K.wis(); localStorage.setItem(SLEUTEL, d.token);
      }); });
  }
  function toon(d) {
    var kaart = document.getElementById('inlog'); if (!d.eigen || !kaart) return;
    var uitleg = kaart.querySelector(':scope > p'), rij = kaart.querySelector(':scope > .rij'), zelf = kaart.querySelector('.praktijk');
    uitleg.textContent = d.start ? 'U logt in met het account van uw organisatie.' : 'De inlog van uw organisatie is nog niet ingesteld. Vraag uw beheerder.';
    // Een werkruimte maakt hier de beheerder aan, niet een bezoeker.
    rij.hidden = true; if (zelf) zelf.hidden = true;
    if (d.start) { var a = document.createElement('a'); a.className = 'knop p'; a.href = d.start; a.dataset.instelling = ''; a.textContent = 'Inloggen via ' + d.naam; uitleg.after(a); }
    // Uitloggen sluit hier ook de accountsessie: er is geen ledenapp waar die nog voor dient.
    document.getElementById('inlogUit').addEventListener('click', function () {
      var t = localStorage.getItem(SLEUTEL); localStorage.removeItem(SLEUTEL);
      if (t) fetch('/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: '{}' })
        .catch(function () { K.meld('De server kon uw sessie niet sluiten. Sluit de browser.'); });
    });
  }
  fetch('/api/sso/instelling', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).then(toon).catch(function () {});
  var s = bewijs();
  window.RTGWerkInstelling = { klaar: s ? wissel(s).catch(function (e) { K.meld(e.message); }) : Promise.resolve() };
})();
