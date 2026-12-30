/* RTG School Partner: de vragenbank van de hele school. Hoort bij vragenbank.js.

   Er staat bij van wie een vraag komt. Wijzigen kan alleen de klas die hem deelde
   of de directie; ieder ander neemt hem over in de eigen vragenbank. */
window.SPart = window.SPart || {};
window.SPart.vragenSchool = function (d, stand) {
  var P = window.SPart, esc = P.esc, vak = document.getElementById('vbSchool');
  if (!stand.heeftSchool) { vak.innerHTML = ''; return; }
  var open = Array.prototype.map.call(vak.querySelectorAll('details[open]'), function (x) { return x.dataset.vsdoel; });
  vak.innerHTML = '<div class="kop ds-inhoud-mt50">Van de hele school</div>' +
    '<p class="stil">Collega\'s van uw school zien deze vragen met het antwoord erbij en kunnen ze in hun toetsen gebruiken. Leerlingen zien ze alleen in een toets.</p>' +
    (stand.school.map(function (g) {
      return '<details class="ds-inhoud-my40" data-vsdoel="' + esc(g.doel) + '"><summary>' + esc(g.doelNaam) + ' <span class="stil">' + g.aantal + (g.aantal === 1 ? ' vraag' : ' vragen') + '</span></summary><div role="status"></div></details>';
    }).join('') || '<p class="stil">Er is nog niets gedeeld.</p>');

  function toon(det) {
    var uit = det.lastChild;
    uit.innerHTML = '<p class="stil">Bezig met ophalen.</p>';
    P.kl('/school/vraag/lijst', { doel: det.dataset.vsdoel }).then(function (r) {
      if (!d.zelfde()) return;
      if (r.body.error) { uit.innerHTML = '<p class="stil">' + esc(r.body.error) + '</p>'; return; }
      var rij = r.body.schoolVragen;
      uit.innerHTML = rij.map(function (v) {
        return d.regel(v, d.knop('neem', v.id, 'Neem over') + (v.mag ? d.knop('zet', v.id, 'Wijzig') + d.knop('terug', v.id, 'Haal terug') + d.knop('weg', v.id, 'Verwijder') : ''));
      }).join('');
      var bij = function (wat, doe) { uit.querySelectorAll('[data-vb' + wat + ']').forEach(function (b) {
        b.addEventListener('click', function () { var id = b.getAttribute('data-vb' + wat); doe(rij.filter(function (v) { return v.id === id; })[0]); });
      }); };
      bij('neem', function (v) { d.open(v, false); });
      bij('zet', function (v) { d.open(v, true); });
      bij('terug', function (v) { d.deel([v.id], false); });
      bij('weg', function (v) { d.weg(v.id); });
    }, function () { uit.innerHTML = '<p class="stil">Ophalen lukte niet. Sluit dit en open het opnieuw.</p>'; });
  }
  vak.querySelectorAll('details').forEach(function (det) {
    det.addEventListener('toggle', function () { if (det.open) toon(det); });
    if (open.indexOf(det.dataset.vsdoel) >= 0) det.open = true;
  });
};
