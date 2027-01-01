/* RTG School Partner: reacties van leerlingen bij een opdracht.

   U zet het per opdracht aan. Elke reactie leest u eerst; pas uw tik op
   "Laat door" brengt hem in de klas. Er is met opzet geen knop voor alles
   tegelijk. Zelfde SPart-patroon; ./opdrachten.js roept dit aan. */
window.SPart = window.SPart || {};
window.SPart.opdrachtreacties = function () {
  var P = window.SPart, kl = P.kl, esc = P.esc, meld = P.meld;
  var vak = document.getElementById('opdReacties');
  if (!vak) return;
  var STAND = { wacht: 'wacht op u', door: 'de klas ziet hem', weg: 'tegengehouden' };

  function reactie(o, r) {
    var wie = esc(o.id) + '|' + esc(r.id);
    return '<div class="item ds-inhoud-boven"><span><b>' + esc(r.van) + '</b> <span class="stil">' + STAND[r.stand] + '</span>' +
      '<div class="ds-schooltekst">' + esc(r.tekst) + '</div>' + (r.uitleg ? '<span class="stil">Uw uitleg: ' + esc(r.uitleg) + '</span>' : '') +
      (r.stand === 'weg' ? '' : '<input class="veld ds-inhoud-mt50" maxlength="300" data-ruitleg="' + wie + '" placeholder="Uitleg (mag leeg)" aria-label="Uitleg voor ' + esc(r.van) + '">') +
      '<div class="rij ds-inhoud-mt50">' + (r.stand === 'door' ? '' : '<button class="knop" type="button" data-rbesluit="' + wie + '|door">Laat door</button>') +
      (r.stand === 'weg' ? '' : '<button class="knop" type="button" data-rbesluit="' + wie + '|weg">' + (r.stand === 'door' ? 'Haal weg voor de klas' : 'Houd tegen') + '</button>') + '</div></span></div>';
  }
  var VOLGORDE = { wacht: 0, door: 1, weg: 2 };

  function lijst() {
    kl('/school/opdracht/reacties').then(function (r) {
      if (r.body.error) return meld(r.body.error);
      vak.innerHTML = r.body.opdrachten.map(function (o) {
        return '<div class="s-1s5ggrl"><b>' + esc(o.titel) + '</b>' + (o.open ? '' : ' <span class="tag">gesloten</span>') +
          (o.anoniem ? '<p class="stil">Deze opdracht wordt anoniem beoordeeld; reageren kan dan niet.</p>'
            : '<div class="rij"><label class="stil ds-schoolkeuze"><input type="checkbox" data-raan="' + esc(o.id) + '"' + (o.aan ? ' checked' : '') + '> De klas mag hier reageren</label></div>') +
          o.reacties.slice().sort(function (a, b) { return VOLGORDE[a.stand] - VOLGORDE[b.stand]; }).map(function (x) { return reactie(o, x); }).join('') +
          (o.aan && !o.reacties.length ? '<p class="stil">Nog geen reacties.</p>' : '') + '</div>';
      }).join('') || '<p class="stil">Zet eerst een opdracht klaar.</p>';
      vak.querySelectorAll('[data-raan]').forEach(function (c) {
        c.addEventListener('change', function () { stuur('/school/opdracht/reacties-zet', { opdrachtId: c.dataset.raan, aan: c.checked }); });
      });
      vak.querySelectorAll('[data-rbesluit]').forEach(function (b) {
        b.addEventListener('click', function () {
          var d = b.dataset.rbesluit.split('|'), u = vak.querySelector('[data-ruitleg="' + d[0] + '|' + d[1] + '"]');
          stuur('/school/opdracht/reactie-besluit', { opdrachtId: d[0], reactieId: d[1], besluit: d[2], uitleg: u ? u.value : '' },
            d[2] === 'door' ? 'De klas ziet de reactie nu.' : 'De klas ziet deze reactie niet.');
        });
      });
    });
  }
  function stuur(pad, body, tekst) {
    kl(pad, body).then(function (r) { meld(r.body.error || tekst || r.body.uitleg); lijst(); });
  }
  lijst();
};
