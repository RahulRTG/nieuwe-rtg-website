/* RTF School, gezinskant: een praktijkcasus spelen. Hoort bij ./school-lessen.js.

   Je kiest wat je doet en leest wat er dan gebeurt. Gaat het mis, dan kies je
   gewoon opnieuw: dat wordt niet bewaard en je leraar ziet het niet. Er is geen
   score en geen klok. */
(function () {
  'use strict';
  var STAND = {}; // per casus: de weg tot nu toe, zolang deze pagina open is

  function el(soort, tekst, klasse) {
    var e = document.createElement(soort);
    if (tekst) e.textContent = tekst;
    if (klasse) e.className = klasse;
    return e;
  }
  function knop(tekst, doe) { var b = el('button', tekst, 'knop grijs mini'); b.type = 'button'; b.addEventListener('click', doe); return b; }

  /* wie = { klasCode, moduleId, stukId }; klaar() als de casus uit is. */
  function teken(plek, casus, wie, af, klaar) {
    var id = wie.stukId, s = STAND[id] = STAND[id] || { weg: [], stap: null, gedaan: [], uit: false };
    if (af && !s.stap && !s.uit) s.uit = 'eerder';
    function opnieuw() { delete STAND[id]; teken(plek, casus, wie, false, klaar); plek.querySelector('button').focus(); }
    plek.textContent = '';
    if (s.uit === 'eerder') { plek.appendChild(knop('Speel nog een keer', opnieuw)); return; }
    plek.appendChild(el('div', casus.begin, 'ds-schooltekst'));
    s.gedaan.forEach(function (g) {
      var d = el('div', '', 'mini h-my35');
      d.appendChild(el('b', g.vraag)); d.appendChild(el('div', 'Jij: ' + g.keuze)); d.appendChild(el('div', g.gevolg)); plek.appendChild(d);
    });
    var zegt = el('div', '', 'h-my35'); zegt.setAttribute('role', 'status');
    if (s.uit) { zegt.textContent = 'Klaar. Je hebt deze casus uitgespeeld.'; plek.appendChild(zegt); plek.appendChild(knop('Speel nog een keer', opnieuw)); return; }
    var stap = s.stap || casus.stap, vak = el('div', '', 'h-my35');
    vak.setAttribute('role', 'group'); vak.setAttribute('aria-label', 'Stap ' + stap.nr + ' van ' + stap.van);
    vak.appendChild(el('div', 'Stap ' + stap.nr + ' van ' + stap.van, 'mini')); vak.appendChild(el('b', stap.vraag));
    stap.keuzes.forEach(function (tekst, i) {
      var rij = el('div', '', 'h-my35'), b = knop(tekst, function () { kies(i, tekst, b); }); b.dataset.casuskeuze = i;
      rij.appendChild(b); vak.appendChild(rij);
    });
    plek.appendChild(vak); plek.appendChild(zegt);

    async function kies(i, tekst, b) {
      var knoppen = vak.querySelectorAll('button'), r;
      knoppen.forEach(function (x) { x.disabled = true; });
      try { r = await gezinApi('/school/module/casus', Object.assign({ keuzes: s.weg.concat(i) }, wie)); }
      catch (e) { zegt.textContent = e.message; knoppen.forEach(function (x) { x.disabled = false; }); return b.focus(); }
      if (!r.goed) {
        // deze keuze is bekeken; de andere blijven staan
        zegt.textContent = r.gevolg + ' Kies opnieuw.';
        knoppen.forEach(function (x) { x.disabled = x === b || x.dataset.bekeken === '1'; }); b.dataset.bekeken = '1';
        var vrij = vak.querySelector('button:not([disabled])'); if (vrij) vrij.focus();
        return;
      }
      s.weg.push(i); s.gedaan.push({ vraag: stap.vraag, keuze: tekst, gevolg: r.gevolg }); s.stap = r.volgende; s.uit = r.klaar;
      if (r.klaar) return klaar();
      teken(plek, casus, wie, false, klaar);
      plek.querySelector('[data-casuskeuze]').focus();
    }
  }
  window.SchoolCasus = { teken: teken };
})();
