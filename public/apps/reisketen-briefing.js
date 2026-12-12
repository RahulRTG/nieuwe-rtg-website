/* Vrijwillige, reisgebonden keuzes. Geen profielopslag in de browser en geen
   automatische verspreiding naar aanbieders. */
(function (w) {
  'use strict';
  function n(tag, tekst) { var el = document.createElement(tag); if (tekst != null) el.textContent = tekst; return el; }
  function geld(c) { return (c / 100).toLocaleString(document.documentElement.lang || navigator.language, { style: 'currency', currency: 'EUR' }); }
  function formulier(form) {
    var vak = n('details'); vak.className = 'ds-velden'; vak.appendChild(n('summary', 'Maak uw reiswens persoonlijk (optioneel)'));
    vak.appendChild(n('p', 'Alleen voor deze reis en uw gekozen verkoper. Geen automatisch profiel of doorgifte aan uitvoerders. Na versturen bespreekt u wijzigingen met uw reisadviseur.'));
    function veld(naam, tekst, type, min, max) {
      var label = n('label'), el = n('input'); label.className = 'ds-veldlabel'; el.className = 'ds-invoer';
      el.type = type; el.name = naam; el.min = String(min); el.max = String(max); el.step = '1';
      label.append(n('span', tekst), el); vak.appendChild(label); return el;
    }
    var personen = veld('briefingReizigers', 'Aantal reizigers', 'number', 1, 50); personen.defaultValue = '1';
    var dagen = veld('briefingDagen', 'Aantal reisdagen', 'number', 1, 90); dagen.defaultValue = '1';
    var budget = veld('briefingBudget', 'Gewenst totaalbudget (eurocenten, optioneel)', 'number', 1, 200000000);
    var label = n('label'), tempo = n('select'); label.className = 'ds-veldlabel'; tempo.className = 'ds-invoer';
    ['rustig', 'gebalanceerd', 'vol'].forEach(function (x) { var o = n('option', x); o.value = x; o.defaultSelected = x === 'gebalanceerd'; tempo.appendChild(o); });
    label.append(n('span', 'Gewenst reistempo'), tempo); vak.appendChild(label);
    function keuzes(titel, waarden) {
      var groep = n('fieldset'); groep.className = 'ds-velden'; groep.appendChild(n('legend', titel)); vak.appendChild(groep);
      return waarden.map(function (x) { var l = n('label'), input = n('input'); input.type = 'checkbox'; input.value = x;
        l.append(input, document.createTextNode(' ' + x)); groep.appendChild(l); return input; });
    }
    var doelen = keuzes('Wat zoekt u in deze reis?', ['ontdekken', 'ontmoeten', 'leren', 'ontspannen', 'vieren']);
    var rollen = keuzes('Welke bijdragen spreken u aan?', ['hotel', 'appartement', 'dmc', 'concierge', 'taxi', 'activiteit', 'local', 'wijnhuis', 'warenhuis', 'kapper', 'restaurant']);
    var toestemming = n('input'); toestemming.type = 'checkbox'; var deel = n('label');
    deel.append(toestemming, document.createTextNode(' Deel deze keuzes en dit budget met mijn gekozen reisverkoper.')); vak.appendChild(deel);
    form.appendChild(vak);
    return function () {
      if (!toestemming.checked) return {};
      return { briefing: { reizigers: Number(personen.value), dagen: Number(dagen.value), tempo: tempo.value,
        budgetCenten: budget.value === '' ? null : Number(budget.value), delenMetVerkoper: true,
        doelen: doelen.filter(function (el) { return el.checked; }).map(function (el) { return el.value; }),
        rollen: rollen.filter(function (el) { return el.checked; }).map(function (el) { return el.value; }) } };
    };
  }
  function teken(host, reis) {
    var b = reis.briefing; if (!b) return;
    var vak = n('section'); vak.className = 'ds-velden'; vak.dataset.reisBriefing = '';
    vak.append(n('h5', 'Persoonlijke reisbriefing'), n('p', b.reizigers + ' reiziger(s) · ' + b.dagen + ' dag(en) · tempo ' + b.tempo),
      n('p', 'Doelen: ' + (b.doelen.join(', ') || 'niet opgegeven') + '. Gewenste bijdragen: ' + (b.rollen.join(', ') || 'niet opgegeven') + '.'),
      n('p', 'Totaalbudgetwens: ' + (b.budgetCenten === null ? 'niet opgegeven' : geld(b.budgetCenten)) + '. Alleen gedeeld met de eigen verkoper.'));
    var v = reis.wensvergelijking;
    if (v) {
      vak.appendChild(n('p', v.uitleg));
      if (v.budgetVerschilCenten !== null) vak.appendChild(n('p', v.budgetVerschilCenten < 0 ?
        'Offerte boven budgetwens: ' + geld(-v.budgetVerschilCenten) : 'Ruimte ten opzichte van budgetwens: ' + geld(v.budgetVerschilCenten)));
      if (!v.planningAanwezig) vak.appendChild(n('p', 'Nog geen persoonlijke planning om de gewenste bijdragen mee te vergelijken.'));
      else if (v.ontbrekendeRollen.length) vak.appendChild(n('p', 'Nog niet opgenomen als programmarol: ' + v.ontbrekendeRollen.join(', ') + '.'));
      if (v.buitenReisdagen.length) vak.appendChild(n('p', 'Geplande onderdelen buiten de gewenste reisdagen: ' + v.buitenReisdagen.join(', ') + '.'));
    }
    host.appendChild(vak);
  }
  w.RTGReisBriefing = { formulier: formulier, teken: teken };
})(window);
