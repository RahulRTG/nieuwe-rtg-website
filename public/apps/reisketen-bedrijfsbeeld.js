/* Alleen de huidige geautoriseerde werkvoorraad; geen omzet- of winstclaim. */
(function (w) {
  'use strict';
  function n(tag, tekst) { var el = document.createElement(tag); if (tekst != null) el.textContent = tekst; return el; }
  function geld(c) { return (c / 100).toLocaleString(document.documentElement.lang || navigator.language, { style: 'currency', currency: 'EUR' }); }
  function teken(host, b) {
    host.replaceChildren(); if (!b) return;
    var vak = n('details'); vak.className = 'ds-velden'; vak.dataset.reisBedrijfsbeeld = '';
    vak.append(n('summary', 'Uw reisketen in cijfers en opvolging'), n('p', b.uitleg));
    Object.keys(b.categorieen).sort().forEach(function (naam) {
      var c = b.categorieen[naam];
      vak.appendChild(n('p', naam + ': ' + c.reizen + ' reis/reizen · offertes ' + geld(c.offerteCenten) +
        ' · leveranciersbedragen ' + geld(c.leveranciersCenten) + ' · geraamde programmabijdrage ' + geld(c.geraamdeBijdrageCenten) +
        ' over ' + c.programmas + ' programma(s) · ' + c.zonderKostenraming + ' offerte(s) zonder kostenraming.'));
    });
    var p = b.voorbereiding;
    vak.appendChild(n('p', 'Voorbereiding van ' + p.vergelekenProgrammas + ' geëvalueerde programma(s): geraamd ' + p.geraamdMinuten +
      ' minuten, gemeld ' + p.gemeldMinuten + ' minuten. Alleen dezelfde geëvalueerde programma’s zijn vergeleken.'));
    vak.appendChild(n('h5', 'Opvolging'));
    if (!b.opvolging.length) vak.appendChild(n('p', 'Geen van de gemeten opvolgsignalen. Dit bewijst geen volledige afwikkeling.'));
    b.opvolging.forEach(function (r) {
      var regel = n('p', r.titel + ' · ' + r.ref + ': ' + r.reden + ' '), knop = n('button', 'Bekijk reis');
      knop.type = 'button'; knop.className = 'ds-knop ds-knop--stil';
      knop.addEventListener('click', function () {
        var target = Array.from(host.parentElement.querySelectorAll('[data-reisref]')).find(function (el) { return el.dataset.reisref === r.ref; });
        if (target) { target.tabIndex = -1; target.focus(); target.scrollIntoView({ block: 'start' }); }
      }); regel.appendChild(knop); vak.appendChild(regel);
    }); host.appendChild(vak);
  }
  w.RTGReisBedrijfsbeeld = { teken: teken };
})(window);
