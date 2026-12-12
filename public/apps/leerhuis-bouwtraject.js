/* Alleen het eigen ingeschreven leerpad wordt aangeleverd. De missies zijn
   opdrachten, geen aftekenlijst of automatische verklaring van vakmanschap. */
(function () {
  'use strict';
  window.RTGLeerhuisBouwtraject = function (traject) {
    const vak = document.getElementById('bouwtraject');
    vak.hidden = !traject; vak.replaceChildren(); if (!traject) return;
    function zet(tag, tekst, ouder = vak) { const el = document.createElement(tag); el.textContent = tekst; ouder.append(el); return el; }
    zet('h2', traject.titel); zet('p', traject.grens);
    const dag = zet('ol', ''); traject.dag.forEach(stap => zet('li', stap, dag));
    zet('p', 'Online: ' + traject.online); zet('p', 'Op kantoor: ' + traject.kantoor);
    const a = zet('a', 'Open je eigen projecten en uitgeversbureau'); a.href = '/apps/appstore-uitgever.html?deur=persoon'; a.className = 'knop';
    for (const m of traject.missies) {
      const d = zet('details', ''); zet('summary', 'Missie ' + m.nummer + ' · ' + m.titel, d);
      zet('p', m.opdracht, d); zet('p', 'Het bewijs: ' + m.resultaat, d);
    }
  };
})();
