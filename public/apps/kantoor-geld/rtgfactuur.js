/* RTG GELDHERSTEL, deel RTG-factuur: een factuur van RTG aan een zaak als voldaan
   afboeken, of een vergissing daarin herstellen. De lijst en elk bedrag komen van de
   server; het bedrag dat hier staat gaat mee, zodat een oud scherm niets verkeerds boekt. */
(function (w, d) {
  'use strict';
  var K = w.RTGKantoorScherm, $ = K.$, lijst = [];
  var form = $('rtgForm'), keuze = form.elements.factuurId;

  function gekozen() { return lijst.find(function (f) { return f.id === keuze.value; }); }
  function gevolg() {
    var f = gekozen(), terug = !!f && !f.openCenten;
    $('rtgBetaling').hidden = terug;
    ['datum', 'kenmerk'].forEach(function (n) { form.elements[n].disabled = terug; });
    $('rtgKnop').textContent = terug ? 'Zet de factuur weer open' : 'Boek af als voldaan';
    $('rtgKnop').dataset.dsActie = terug ? 'Factuur weer openzetten' : 'Factuur afboeken';
    $('rtgGevolg').textContent = !f ? '' : terug
      ? 'Afgeboekt door ' + f.voldaan.door + ', betaald op ' + f.voldaan.datum + ', kenmerk ' + f.voldaan.kenmerk + '. Was dat een vergissing, dan staat de factuur hierna weer open.'
      : f.waarvoor + '. ' + K.euro(f.openCenten) + ' staat open' + (f.uiterlijk ? ', te betalen uiterlijk ' + f.uiterlijk : '') + '.' +
        (f.gemeldOp ? ' De zaak heeft een betaling gemeld; controleer of die binnen is.' : '');
  }
  function laad() {
    return K.api('pay/rtgfactuur/open', {}).then(function (r) {
      lijst = r.facturen || [];
      var was = keuze.value;
      keuze.replaceChildren.apply(keuze, lijst.map(function (f) {
        var o = d.createElement('option'); o.value = f.id;
        o.textContent = f.nummer + ' · ' + f.naam + ' · ' + (f.openCenten ? K.euro(f.openCenten) : 'voldaan');
        return o;
      }));
      if (lijst.some(function (f) { return f.id === was; })) keuze.value = was;
      form.hidden = !lijst.length;
      gevolg();
      return lijst.length ? '' : 'Er staan geen facturen van RTG aan zaken open.';
    });
  }
  keuze.addEventListener('change', gevolg);

  K.formulier('rtgForm', 'rtgUit', function (v) {
    var f = gekozen();
    if (!f) throw new Error('Kies eerst een factuur.');
    var terug = !f.openCenten;
    return K.api('pay/rtgfactuur', terug ? { factuurId: f.id, wat: 'herstel', reden: v.reden }
      : { factuurId: f.id, wat: 'voldaan', centen: f.openCenten, datum: v.datum, kenmerk: v.kenmerk, reden: v.reden }).then(function (r) {
      form.elements.reden.value = ''; form.elements.kenmerk.value = '';
      var zin = r.herhaald ? 'Factuur ' + r.nummer + (terug ? ' stond al open.' : ' was al afgeboekt.') + ' Er is niets nieuws geboekt.'
        : 'Factuur ' + r.nummer + (terug ? ' staat weer open.' : ' is afgeboekt als voldaan.') + ' De zaak krijgt bericht.';
      return laad().then(function () { return zin; }, function () { return zin; });
    });
  });

  d.addEventListener('kantoorscherm:open', function () {
    laad().then(function (t) { $('rtgUit').textContent = t; }, function (fout) { $('rtgUit').textContent = fout.message; });
  });
})(window, document);
