/* RTG Design System: de vaste voet van de open Edge (/ds/edge-scherm.js), op
   elke pagina gelijk: de vraag aan Rahul en de keuze van de weergave. */
(function (w) {
  'use strict';
  var R = w.RTGDs;
  if (!R || !R.edge || R.edgeVoet) return;
  var el = R.hulp.el;
  var NAMEN = { licht: 'Licht', donker: 'Donker', rtg: 'RTG' };

  /* Vraag het Rahul, op elke pagina van het paneel. Dezelfde modus en dezelfde
     verzendweg als de balk (edge-modi.js); hier komt geen tweede vraagweg. */
  function rahulVeld(naarBalk) {
    var vorm = el('form', 'ds-edge__vraag'), veld = el('input', '', { type: 'text', maxlength: '300', autocomplete: 'off', enterkeyhint: 'send', 'aria-label': 'Vraag het Rahul', placeholder: 'Vraag het Rahul…' });
    vorm.appendChild(veld);
    vorm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var q = veld.value.trim();
      naarBalk();
      veld.value = '';
      if (R.gast) return R.gast.rahul(q);
      R.edge.modus('rahul', { vraag: q });
      var stuur = R.edge.delen.balk().querySelector('button[aria-label="Verstuur"]');
      if (q && stuur) stuur.click();
    });
    return vorm;
  }

  function weergaveRij() {
    var r = el('div', 'ds-edge__weergave', { role: 'group', 'aria-label': 'Weergave' }), l = el('span');
    l.textContent = 'Weergave'; r.appendChild(l);
    R.weergaven.forEach(function (v) {
      var b = el('button', 'ds-edge__keuze', { type: 'button', 'data-ds-weergave-kies': v, 'aria-pressed': String(R.weergave() === v) });
      b.textContent = NAMEN[v];
      b.addEventListener('click', function () {
        R.weergave(v);
        Array.prototype.forEach.call(r.querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      });
      r.appendChild(b);
    });
    return r;
  }

  R.edgeVoet = { rahul: rahulVeld, weergave: weergaveRij };
}(window));
