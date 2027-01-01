/* RTG School Partner: het leerplan nakijken. Wat ontbreekt er tussen de lessen
   en het einddoel, en wat moet u nakijken als een leerdoel verandert?

   De server leidt dit af uit de leerlijn en de lessen; er wordt niets bewaard en
   er staat geen leerling in. Zelfde SPart-patroon als de rest. */
window.SPart = window.SPart || {};
window.SPart.leerplan = function () {
  var P = window.SPart, kl = P.kl, esc = P.esc, meld = P.meld;
  var vak = document.getElementById('lpUit'), knop = document.getElementById('lpKeur');
  if (!vak || !knop) return;
  P.leerplanOfficieel();
  vak.innerHTML = '';

  function rijen(kop, lijst, leeg) {
    return '<div class="kop ds-inhoud-mt50">' + esc(kop) + ' (' + lijst.length + ')</div>' + (lijst.map(function (d) {
      return '<div class="item"><span>' + esc(d.naam) + ' <span class="stil">' + esc(d.vak) +
        (d.nodigVoor.length ? ' · nodig voor ' + d.nodigVoor.slice(0, 3).map(esc).join(', ') + (d.nodigVoor.length > 3 ? ' en ' + (d.nodigVoor.length - 3) + ' andere' : '') : '') +
        '</span></span><button class="knop" data-raakt="' + esc(d.id) + '">Wat raakt dit?</button></div>';
    }).join('') || '<p class="stil">' + esc(leeg) + '</p>');
  }

  function raakt(b) {
    kl('/school/leerplan/raakt', { doel: b.dataset.raakt }).then(function (r) {
      if (r.body.error) return meld(r.body.error);
      var oud = vak.querySelector('[data-raaktuit]'); if (oud) oud.remove();
      b.parentNode.insertAdjacentHTML('afterend', '<div data-raaktuit role="status" class="ds-inhoud-my40"><b>Als "' + esc(r.body.doel.naam) + '" verandert</b>' +
        (r.body.stukken.map(function (s) {
          return '<div class="stil">' + esc(s.titel) + ' (' + esc(s.soort) + (s.concept ? ', concept' : s.vervallen ? ', recht vervallen' : '') + '): ' + esc(s.waarom) + '</div>';
        }).join('') || '<div class="stil">In deze klas gaat nog niets hierover.</div>') +
        '<div class="stil">' + r.body.bouwtVoort.length + ' leerdoelen in de leerlijn bouwen hierop voort. ' + esc(r.body.uitleg) + '</div></div>');
    });
  }

  knop.onclick = function () {
    kl('/school/leerplan/keur').then(function (r) {
      if (r.body.error) return meld(r.body.error);
      var d = r.body;
      vak.innerHTML = '<p class="stil">' + esc(d.uitleg) + '</p>' +
        rijen('Ontbreekt', d.ontbreekt, 'Elk leerdoel van dit jaar komt aan bod.') +
        rijen('Wel gegeven, nog nergens getoetst', d.nietGetoetst, 'Alles wat aan bod komt, wordt ook ergens gemaakt.') +
        '<div class="kop ds-inhoud-mt50">Volgorde (' + d.volgorde.length + ')</div>' + (d.volgorde.map(function (v) {
          return '<div class="item"><span>' + esc(v.doel.naam) + ' staat in "' + esc(v.les) + '", maar de voorkennis ' + esc(v.voorkennis.naam) + ' komt pas in "' + esc(v.staatIn) + '"</span></div>';
        }).join('') || '<p class="stil">Geen les staat voor zijn voorkennis.</p>') +
        '<details class="ds-inhoud-mt50"><summary class="stil">Verondersteld uit eerdere jaren (' + d.voorkennis.length + ')</summary>' +
        d.voorkennis.map(function (x) { return '<div class="stil">' + esc(x.naam) + ' (' + esc(x.vak) + ')</div>'; }).join('') + '</details>';
      vak.querySelectorAll('[data-raakt]').forEach(function (b) { b.addEventListener('click', function () { raakt(b); }); });
    });
  };
};
