/* RTG School Partner: een module overnemen uit een andere klas van uzelf. Hoort
   bij lesmodules.js, dat de velden tekent en met `haal` de lijst ververst. */
window.SPart = window.SPart || {};
window.SPart.moduleOvernemen = function (haal) {
  var P = window.SPart, kl = P.kl, esc = P.esc, meld = P.meld;
  var q = function (id) { return document.getElementById(id); };
  q('modHaal').addEventListener('click', function () {
    var van = q('modVan').value.trim().toUpperCase();
    kl('/school/module/lijst', { klasCode: van }).then(function (r) {
      if (r.body.error) return meld(r.body.error);
      q('modVanLijst').innerHTML = r.body.modules.map(function (m) {
        return '<div class="item"><span>' + esc(m.titel) + '</span><button class="knop" data-neem="' + esc(m.id) + '">Neem over</button></div>';
      }).join('') || '<p class="stil">Die klas heeft nog geen modules.</p>';
      q('modVanLijst').querySelectorAll('[data-neem]').forEach(function (b) {
        b.addEventListener('click', function () {
          kl('/school/module/kopieer', { vanKlas: van, moduleId: b.dataset.neem }).then(function (r2) { meld(r2.body.error || r2.body.uitleg); haal(); });
        });
      });
    });
  });
};
