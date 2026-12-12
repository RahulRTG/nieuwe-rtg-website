/* Verkoperprojectie binnen dezelfde werktafel; opslaan blijft bij de
   bestaande sessie-, versie- en herstelpoort van die werktafel. */
(function (w) {
  'use strict';
  function node(tag, tekst, klasse) {
    var n = document.createElement(tag); if (tekst != null) n.textContent = tekst;
    if (klasse) n.className = klasse; return n;
  }
  function teken(vak, reis, opslaan) {
    if (!reis.economie) return;
    var e = reis.economie;
    if (reis.reizigersfeedback) vak.appendChild(node('p', 'Reizigersfeedback: ' + reis.reizigersfeedback.score + '/5 · ' +
      reis.reizigersfeedback.les + '. Alleen gedeeld met u; geen openbare beoordeling.', 'ds-meta'));
    if (reis.leerlus) vak.appendChild(node('p', reis.leerlus.uitleg + ' Vorige voorbereiding: ' + reis.leerlus.vorigeMinuten +
      ' minuten. Verschil met deze reis: ' + (reis.leerlus.verschilMinuten === null ? 'nog niet geëvalueerd' : reis.leerlus.verschilMinuten + ' minuten') + '.', 'ds-meta'));
    vak.appendChild(node('h5', reis.offerte.programma.naam, 'ds-titel'));
    var planning = node('ol', null, 'ds-detail__gegevens');
    reis.offerte.programma.momenten.forEach(function (m) {
      var deel = reis.offerte.onderdelen.find(function (p) { return p.id === m.id; });
      planning.appendChild(node('li', 'Dag ' + m.dag + ' · ' + m.tijd + ' · ' + deel.wat + ' · ' +
        m.duurMinuten + ' min · overstaptijd ' + m.bufferMinuten + ' min', 'ds-detail__gegeven'));
    }); vak.appendChild(planning);
    vak.appendChild(node('h5', 'Waarde voor uw bedrijf', 'ds-titel'));
    vak.appendChild(node('p', 'Verkoop € ' + (e.verkoopCenten / 100).toFixed(2) + ' · aanbieders € ' +
      (e.aanbiedersCenten / 100).toFixed(2) + ' · voorbereiding € ' + (e.voorbereidingCenten / 100).toFixed(2) +
      ' · overige kosten € ' + (e.overigeCenten / 100).toFixed(2) + ' · geraamde bijdrage € ' + (e.geraamdeBijdrageCenten / 100).toFixed(2), 'ds-meta'));
    vak.appendChild(node('p', e.kwalificatie, 'ds-meta'));
    if (e.geraamdeBijdrageCenten < 0) vak.appendChild(node('p', 'Let op: de opgegeven kosten zijn hoger dan de verkoopopbrengst.', 'ds-meta'));
    if (reis.programmaEvaluatie) vak.appendChild(node('p', 'Verbeterkeuze: ' + reis.programmaEvaluatie.les +
      '. Gemelde voorbereiding: ' + reis.programmaEvaluatie.minuten + ' minuten. Deze structuur is beschikbaar bij een volgende offerte.', 'ds-meta'));
    else if (reis.status === 'geleverd') {
      var label = node('label', null, 'ds-veldlabel'), minuten = node('input', null, 'ds-invoer');
      minuten.type = 'number'; minuten.min = '0'; minuten.max = '100000'; minuten.step = '1'; minuten.required = true;
      label.append(node('span', 'Werkelijke voorbereidingsminuten (eigen verklaring)'), minuten); vak.appendChild(label);
      var keuzeLabel = node('label', null, 'ds-veldlabel'), les = node('select', null, 'ds-invoer');
      ['behouden', 'meer-tijd', 'minder-overgangen', 'andere-samenstelling'].forEach(function (s) { var opt = node('option', s); opt.value = s; les.appendChild(opt); });
      keuzeLabel.append(node('span', 'Verbeterkeuze voor een volgend programma'), les); vak.appendChild(keuzeLabel);
      var vastleggen = node('button', 'Evaluatie vastleggen en structuur vrijgeven voor hergebruik', 'ds-knop ds-knop--stil'); vastleggen.type = 'button';
      vastleggen.addEventListener('click', function () {
        if (!minuten.reportValidity()) return;
        opslaan({ ref: reis.ref, versie: reis.versie, idem: crypto.randomUUID(), minuten: Number(minuten.value), les: les.value }, null, 'keten/programma/evaluatie');
      }); vak.appendChild(vastleggen);
    }
  }
  w.RTGReisprogrammaBeeld = { teken: teken };
})(window);
