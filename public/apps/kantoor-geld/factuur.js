/* RTG GELDHERSTEL, deel factuur: codenaam -> betaalde factuur -> reden -> passkey. */
(function (w, d) {
  'use strict';
  var K = w.RTGKantoorScherm, $ = K.$, lid = null, gronden = [];
  var form = $('factuurForm'), keuze = form.elements.invoiceId, grond = form.elements.grond;

  function optie(waarde, tekst, dicht) {
    var o = d.createElement('option'); o.value = waarde; o.textContent = tekst; o.disabled = !!dicht; return o;
  }
  function gekozen() { return lid && lid.facturen.find(function (f) { return f.id === keuze.value; }); }
  function gevolg() {
    var f = gekozen(), g = gronden.find(function (x) { return x.id === grond.value; });
    $('factuurGevolg').textContent = !f ? '' : K.euro(f.centen) + ' gaat terug naar het lid.' +
      (f.centen >= lid.vierOgenVanafCenten ? ' Vanaf ' + K.euro(lid.vierOgenVanafCenten) + ' tekent ook een collega; dan pas gaat het geld weg.' : '') +
      (g && g.wat ? ' ' + g.wat : '');
  }
  keuze.addEventListener('change', gevolg); grond.addEventListener('change', gevolg);

  function toon() {
    keuze.replaceChildren.apply(keuze, lid.facturen.map(function (f) {
      return optie(f.id, f.id + ' · ' + f.wat + (f.bron ? ' (' + f.bron + ')' : '') + ' · ' + K.euro(f.centen) + (f.gecorrigeerd ? ' · al terugbetaald' : ''), f.gecorrigeerd);
    }));
    var kan = lid.facturen.find(function (f) { return !f.gecorrigeerd; });
    if (kan) keuze.value = kan.id;
    form.hidden = !kan || lid.eigen;
    gevolg();
    return lid.eigen ? 'Dit bent u zelf. Uw eigen factuur handelt een collega af.'
      : !lid.facturen.length ? 'Dit lid heeft geen betaalde facturen.'
      : !kan ? 'Alle betaalde facturen van dit lid zijn al terugbetaald.' : '';
  }
  function zoek(codenaam) {
    return K.api('/api/office/pay/factuurcorrectie/zoek', { codenaam: codenaam }).then(function (r) { lid = r; lid.codenaam = codenaam; return toon(); });
  }
  K.formulier('zoekForm', 'factuurUit', function (v) { form.hidden = true; lid = null; return zoek(v.codenaam); });

  K.formulier('factuurForm', 'factuurUit', function (v) {
    var f = gekozen(), vraag = { userId: lid.userId, invoiceId: v.invoiceId };
    if (!f) throw new Error('Kies eerst een factuur.');
    return K.metVinger('pay/factuurcorrectie', Object.assign({ grond: v.grond, reden: v.reden }, vraag),
      'pay/factuurcorrectie/opties', vraag).then(function (r) {
      form.elements.reden.value = '';
      var zin = r.needsAuth ? 'Aangevraagd. Een collega tekent binnen tien minuten in de kamer RTG Rekening; dan gaat ' + K.euro(f.centen) + ' terug.'
        : r.herhaald ? 'Deze factuur was al terugbetaald. Er is niets nieuws geboekt.'
        : K.euro(r.teruggeboekt) + ' is terugbetaald op factuur ' + f.id + '.';
      return zoek(lid.codenaam).then(function () { return zin; }, function () { return zin; });
    });
  });

  d.addEventListener('kantoorscherm:open', function () {
    K.api('/api/office/pay/factuurcorrectie/gronden').then(function (r) {
      gronden = r.gronden || [];
      grond.replaceChildren.apply(grond, gronden.map(function (g) { return optie(g.id, g.label); }));
      gevolg();
    }, function (fout) { $('factuurUit').textContent = fout.message; });
  });
})(window, document);
