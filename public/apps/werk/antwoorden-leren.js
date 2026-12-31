/* RTG Werk OS (scherm): de antwoorden van de leerlus (./leren.js), met wat u er meteen mee kunt:
   uit een les een voorstel maken, en zeggen of een les van nut was. */
(function () {
  'use strict';
  var K = window.RTGWerk, L = window.RTGWerkLeren, A = window.RTGWerkAntwoorden, esc = K.esc, dag = L.dag;
  var STAND = { current: 'geldt nu', corrected: 'gecorrigeerd', contested: 'betwist', 'superseded-change': 'inmiddels opnieuw gewijzigd' };
  function $(id) { return document.getElementById(id); }
  function zin(t) { return t ? '<p class="stil">' + esc(t) + '</p>' : ''; }

  A.lessen = function (d) {
    if (!d.items.length) return zin('Er zijn nog geen lessen. Leg er hierboven een vast bij een storing.');
    return d.items.map(function (x, i) {
      return '<div class="kaart" data-les="' + i + '"><div class="kop">' + esc(x.title) + '</div><p>' + esc(x.text) + '</p>' + zin(dag(x.occurredAt) + (x.status === 'current' ? '' : ' · ' + (STAND[x.status] || x.status))) +
        '<div class="rij"><select class="veld" data-lus-artikel aria-label="Welk artikel moet anders"><option value="">Welk artikel moet anders: laden…</option></select>' +
        '<input class="veld" data-lus-verwacht maxlength="1000" placeholder="Wat verwacht u ervan" aria-label="Wat verwacht u ervan">' +
        '<input class="veld" data-lus-merk maxlength="300" placeholder="Waaraan merkt u dat het werkt" aria-label="Waaraan merkt u dat het werkt">' +
        '<button class="knop" type="button" data-lus-voorstel>Voorstel indienen bij Besluiten</button></div></div>';
    }).join('');
  };
  A.terugzien = function (d) {
    var r = d.recall;
    return (r.candidates.length ? r.candidates.map(function (c) {
      var n = d.namen.find(function (x) { return x.receipt.receiptId === c.source.changeReceiptId; }) || {};
      return K.rij('<b>' + esc(n.sub || 'Een eerdere les') + '</b>', esc(STAND[c.status] || c.status) + ' · gezien ' + esc(dag(c.observedAt)) + ' · aangepast ' + esc(dag(c.appliedAt)));
    }).join('') + '<div class="rij" data-lus-recall="' + esc(r.recallId) + '"><input class="veld" data-lus-reden maxlength="500" placeholder="Toelichting (optioneel)" aria-label="Toelichting (optioneel)">' +
      '<button class="knop" type="button" data-lus-oordeel="accepted">Ik gebruik dit</button><button class="knop" type="button" data-lus-oordeel="ignored">Nu niet nodig</button>' +
      '<button class="knop" type="button" data-lus-oordeel="contested">Dit klopt niet</button></div>' : zin('Achter dit artikel zit nog geen les.')) +
      (r.omissions.length ? zin(r.omissions.length + ' les(sen) kunt u niet meer zien: ingetrokken, verlopen of niet voor u.') : '');
  };
  A.aangepast = function (d) {
    return (d.changes.length ? d.changes.map(function (x) { return K.rij('<b>' + esc(x.titel) + '</b>', esc(x.sub) + ' · ' + esc(dag(x.receipt.appliedAt))); }).join('')
      : zin('Er is nog niets aangepast na een les.')) +
      zin(d.integrity === true ? 'De keten van les tot wijziging is compleet en ongewijzigd. Dat zegt niet dat de wijziging ook hielp.' : 'De keten is niet te bevestigen. Vertrouw hier nu niet op.');
  };

  $('mActie').addEventListener('click', function (e) {
    var b = e.target.closest('[data-lus-voorstel],[data-lus-oordeel]');
    if (!b || b.disabled) return;
    b.disabled = true;
    (b.dataset.lusOordeel ? oordeel(b) : voorstel(b)).then(function (r) {
      if (!r.body.error) return;
      b.disabled = false; K.meld(L.fout(r));
    }, function (f) { b.disabled = false; K.meld(f.message); });
  });
  function oordeel(b) {
    var vak = b.parentElement;
    vak.dataset.op = vak.dataset.op || window.RTGId('werkos');
    return K.api('/api/loop/recall/disposition', { operationId: vak.dataset.op, recallId: vak.dataset.lusRecall, decision: b.dataset.lusOordeel,
      reason: vak.querySelector('[data-lus-reden]').value.trim() }).then(function (r) { if (!r.body.error) vak.innerHTML = zin('Uw oordeel is vastgelegd.'); return r; });
  }
  function voorstel(b) {
    var vak = b.closest('[data-les]'), les = L.les(Number(vak.dataset.les));
    var waarde = function (n) { return vak.querySelector('[data-lus-' + n + ']').value.trim(); };
    return Promise.resolve().then(function () {
      if (!waarde('verwacht') || !waarde('merk')) throw new Error('Schrijf op wat u ervan verwacht en waaraan u dat merkt.');
      return L.artikelRef(waarde('artikel'));
    }).then(function (ref) {
      return K.api('/besluit/maak', { titel: 'Naar aanleiding van: ' + les.title.slice(0, 95), onderbouwing: les.text, soort: 'overig',
        loopContext: { observationRef: les.observationRef, observationHash: les.observationHash, changeTargetRef: ref, scopeRefs: les.scopeRefs,
          expectation: waarde('verwacht'), successCriteria: [waarde('merk')], purpose: les.purpose } });
    }).then(function (r) { if (!r.body.error) b.parentElement.innerHTML = zin('Het voorstel staat bij Besluiten, in de adviesronde. Na een aangenomen besluit vernieuwt u hier het artikel.'); return r; });
  }
  new MutationObserver(function () {
    var open = $('mActie').querySelectorAll('[data-lus-artikel]:not([data-vol])');
    if (!open.length) return;
    open.forEach(function (s) { s.dataset.vol = '1'; });
    L.artikelen().then(function (rij) {
      open.forEach(function (s) { s.innerHTML = '<option value="">Welk artikel moet anders</option>' + rij.map(function (a) { return '<option value="' + esc(a.id) + '">' + esc(a.titel) + ' · versie ' + esc(a.versie) + '</option>'; }).join(''); });
    });
  }).observe($('mActie'), { childList: true, subtree: true });
})();
