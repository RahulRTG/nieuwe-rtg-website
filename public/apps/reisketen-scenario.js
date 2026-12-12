/* Bedragen bij een expliciet annuleringsvoorstel. Geen standaardpercentage,
   geen wijziging van de order en geen knop die een refund uitvoert. */
(function (w) {
  'use strict';
  function node(tag, tekst) { var n = document.createElement(tag); if (tekst != null) n.textContent = tekst; return n; }
  function geld(c) { return (c / 100).toLocaleString(document.documentElement.lang || navigator.language, { style: 'currency', currency: 'EUR' }); }
  function formulier(form, vraag, reis) {
    if (vraag.soort !== 'annulering') return function () { return {}; };
    var label = node('label'), aan = node('input'); aan.type = 'checkbox';
    label.append(aan, document.createTextNode(' Voeg een annuleringsscenario toe, zonder uitvoering.')); form.appendChild(label);
    var vak = node('fieldset'); vak.className = 'ds-velden'; vak.disabled = true; vak.hidden = true;
    vak.append(node('legend', 'Voorgestelde bedragen'), node('p', 'Vul hele eurocenten in. De leverancier heeft geen vermindering aanvaard; dit is geen terugbetalingsrecht. Vernieuwen wist dit onopgeslagen scenario.'));
    var regels = vraag.onderdelen.map(function (id) {
      var p = reis.offerte.onderdelen.find(function (x) { return x.id === id; });
      function veld(tekst, max) {
        var l = node('label'), el = node('input'); l.className = 'ds-veldlabel'; el.className = 'ds-invoer';
        el.type = 'number'; el.min = '0'; el.max = String(max); el.step = '1'; el.required = true;
        l.append(node('span', p.wat + ': ' + tekst), el); vak.appendChild(l); return el;
      }
      return { id: id, terug: veld('voorgesteld terug aan reiziger (centen)', p.centen),
        minder: veld('voorgestelde vermindering leveranciersbedrag (centen)', p.verschuldigdCenten) };
    });
    aan.addEventListener('change', function () { vak.disabled = !aan.checked; vak.hidden = !aan.checked; });
    form.appendChild(vak);
    return function () { return aan.checked ? { berekening: { regels: regels.map(function (r) {
      return { id: r.id, terugAanReizigerCenten: Number(r.terug.value), verminderingLeverancierCenten: Number(r.minder.value) };
    }) } } : {}; };
  }
  function toon(host, antwoord, rol) {
    var b = antwoord && antwoord.berekening; if (!b) return;
    host.appendChild(node('p', 'Annuleringsscenario, niet uitgevoerd. Voorgesteld terug aan reiziger: ' + geld(b.terugAanReizigerCenten) + '.'));
    b.regels.forEach(function (r) { host.appendChild(node('p', 'Onderdeel ' + r.id + ': voorgesteld terug ' + geld(r.terugAanReizigerCenten))); });
    if (rol === 'verkoper') host.appendChild(node('p', 'Voorgestelde vermindering leveranciersbedrag: ' + geld(b.verminderingLeverancierCenten) +
      ' · verschil voor verkoper: ' + geld(b.verminderingLeverancierCenten - b.terugAanReizigerCenten) +
      '. Negatief verschil vraagt dekking. Exclusief onbekende kosten, btw en commissies. Dit scenario staat los van andere voorstellen.'));
  }
  w.RTGReisScenario = { formulier: formulier, toon: toon };
})(window);
