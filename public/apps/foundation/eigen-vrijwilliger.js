/* EEN KIND VAN 16 OF 17 WIL VRIJWILLIGER WORDEN (server: kern/rtfos/vrijwilligerouder.js).
   In het venster Mijn gezin, met het account van de ouder: toestemming geven, weigeren of
   intrekken. Stoppen vraagt een tweede tik, omdat het werk dan meteen stopt. */
(function () {
  'use strict';
  function el(soort, klas, tekst) { var e = document.createElement(soort); if (klas) e.className = klas; if (tekst) e.textContent = tekst; return e; }
  function vraag(pad, token, body) {
    return fetch('/api/rtfos/vrijwilliger-ouder' + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error(d.error || 'Er ging iets mis.');
        return d;
      }); });
  }
  function toon(vak, token, fout) {
    function teken(d) {
      vak.textContent = ''; vak.hidden = !(d.kinderen || []).length;
      (d.kinderen || []).forEach(function (k) {
        var rij = el('div'), gegeven = k.stand === 'gegeven';
        rij.dataset.vrijwilliger = k.id;
        rij.appendChild(el('p', 'mini', gegeven ? k.naam + ' is met uw toestemming vrijwilliger bij RTF ' + k.stad + '.'
          : k.naam + ' wil vrijwilliger worden bij RTF ' + k.stad + '. Alleen licht werk: geen zorg voor kwetsbare mensen, geen geld en niet in de nacht.'));
        (k.werk || []).forEach(function (w) { rij.appendChild(el('p', 'mini', w.naam + (w.wanneer ? ', ' + w.wanneer : ''))); });
        function knop(klas, tekst, doe) { var b = el('button', klas, tekst); b.addEventListener('click', function () { doe(b); }); rij.appendChild(b); return b; }
        function stuur(akkoord) { return function (b) { b.disabled = true; fout('');
          vraag('/beslis', token, { id: k.id, akkoord: akkoord }).then(teken).catch(function (e) { b.disabled = false; fout(e.message); }); }; }
        if (gegeven) knop('knop grijs', 'Toestemming intrekken', function (b) {
          b.remove(); rij.appendChild(el('p', 'mini', 'Het werk stopt meteen. ' + k.naam + ' en de coördinator krijgen bericht.'));
          knop('knop', 'Ja, intrekken', stuur(false)); knop('knop grijs', 'Nee, zo laten', function () { teken(d); });
        });
        else { knop('knop', 'Toestemming geven', stuur(true)); knop('knop grijs', 'Geen toestemming', stuur(false)); }
        vak.appendChild(rij);
      });
    }
    vraag('', token).then(teken).catch(function () { vak.hidden = true; }); // het gezin zelf blijft bruikbaar
  }
  window.RTGEigenVrijwilliger = { toon: toon };
})();
