/* RTG School Partner: de lijst met lesmodules van deze klas. Hoort bij
   lesmodules.js, dat het formulier tekent en zegt wat openen en weghalen doen. */
window.SPart = window.SPart || {};
window.SPart.modulelijst = function (b, doe, haal) {
  var P = window.SPart, kl = P.kl, esc = P.esc, meld = P.meld, M = P.meeleesModule, vak = document.getElementById('modLijst');
  vak.innerHTML = (b.modules.map(function (m) {
    return '<div class="item"><span><b>' + esc(m.titel) + '</b> <span class="stil">' + m.stukken.length + (m.stukken.length === 1 ? ' stuk · ' : ' stukken · ') +
      (m.zichtbaar ? m.af + ' van ' + b.leerlingen + ' klaar' : 'concept') + (m.vanaf ? ' · vanaf ' + esc(m.vanaf) : '') + (m.lijn ? ' · ' + esc(m.lijn) : '') + '</span>' + M.regel(m) + '</span><span>' + M.knop(m, b.school) +
      '<button class="knop" data-mod="' + esc(m.id) + '">Pas aan</button> <button class="knop" data-modweg="' + esc(m.id) + '">Verwijder</button></span></div>';
  }).join('') || '<p class="stil">Nog geen modules.</p>') +
    '<p class="stil">' + esc(b.uitleg) + '</p>' +
    '<div class="rij"><input class="veld" id="modVan" maxlength="8" placeholder="Code van uw andere klas" aria-label="Code van uw andere klas">' +
    '<button class="knop" id="modHaal" type="button">Bekijk de modules daar</button></div><div id="modVanLijst"></div>';
  vak.querySelectorAll('[data-mod]').forEach(function (k) { k.addEventListener('click', function () { doe.open(k.dataset.mod); }); });
  vak.querySelectorAll('[data-modweg]').forEach(function (k) {
    k.addEventListener('click', function () {
      if (!window.confirm('Deze module verwijderen? De opdrachten en toetsen erin blijven bestaan.')) return;
      kl('/school/module/weg', { moduleId: k.dataset.modweg }).then(function (r) {
        if (r.body.error) return meld(r.body.error);
        doe.weg(k.dataset.modweg);
        meld('De module is weg.'); haal(true);
      });
    });
  });
  M.bind(vak, haal);
  P.moduleOvernemen(haal);
};
