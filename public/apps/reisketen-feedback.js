/* Vrijwillige, gestructureerde feedback alleen naar de eigen verkoper. */
(function (w) {
  'use strict';
  function node(tag, tekst) { var n = document.createElement(tag); if (tekst != null) n.textContent = tekst; return n; }
  function teken(host, reis, verstuur) {
    if (!reis.offerte || !reis.offerte.programma) return;
    var f = reis.reizigersfeedback;
    if (f) { host.appendChild(node('p', 'Uw gedeelde ervaring: ' + f.score + '/5 · verbeterkeuze: ' + f.les + '. Alleen voor u en uw verkoper.')); return; }
    if (reis.status !== 'geleverd') return;
    var vak = node('div'); vak.className = 'ds-velden'; host.appendChild(vak);
    vak.appendChild(node('h4', 'Help uw verkoper de volgende ervaring te verbeteren'));
    function keuze(label, opties) {
      var l = node('label'), el = node('select'); l.className = 'ds-veldlabel'; el.className = 'ds-invoer';
      opties.forEach(function (s) { var opt = node('option', s); opt.value = s; el.appendChild(opt); });
      l.append(node('span', label), el); vak.appendChild(l); return el;
    }
    var score = keuze('Uw ervaring (1 laag, 5 hoog)', ['', '1', '2', '3', '4', '5']);
    var les = keuze('Wat neemt uw verkoper mee?', ['', 'behouden', 'meer-tijd', 'minder-overgangen', 'andere-samenstelling']);
    var label = node('label'), akkoord = node('input'); akkoord.type = 'checkbox';
    label.append(akkoord, document.createTextNode(' Deel deze feedback met mijn verkoper. Niet publiceren of delen met andere aanbieders.')); vak.appendChild(label);
    var status = node('p'); status.setAttribute('role', 'status');
    var b = node('button', 'Feedback delen'); b.type = 'button'; b.className = 'ds-knop ds-knop--stil'; vak.append(b, status);
    b.addEventListener('click', function () {
      if (!score.value || !les.value || !akkoord.checked) { status.textContent = 'Kies uw score, verbeterkeuze en toestemming.'; return; }
      verstuur('/api/reisbureau/keten/programma/feedback', { ref: reis.ref, versie: reis.versie,
        offerteHash: reis.offerte.hash, idem: crypto.randomUUID(), score: Number(score.value), les: les.value, delenMetVerkoper: true });
    });
  }
  w.RTGReisFeedback = { teken: teken };
})(window);
