/* RTG Concern: DE WERKRUIMTES DIE AAN DEZE ENTITEIT HANGEN (CONCERN.md).

   Een werkruimte in het Werk OS kan aan een entiteit hangen. Dan gelden haar
   tekengrenzen daar, en kan er van haar RTG-rekening worden betaald. Koppelen doet
   de eigenaar vanuit die werkruimte. Is hij daar uit dienst, dan komt hij er niet
   meer in; hier ziet hij dat de koppeling nog staat en maakt hij haar los.

   Losmaken vraagt een tweede klik, met de gevolgen erbij. Lukt het niet, dan zegt
   het scherm waarom en herhaalt het niets uit zichzelf. */
(function () {
  'use strict';
  function vak(rk, entiteit, esc) {
    if (!rk) return '';
    var ruimtes = rk.werkruimtes;
    if (ruimtes && !ruimtes.length) return '';
    return '<div class="vak" id="ruimteVak" data-entiteit="' + esc(entiteit) + '"><h2>Werkruimtes</h2>' + (ruimtes
      ? '<p class="subtxt">Deze werkruimtes hangen aan deze entiteit. Haar tekengrenzen gelden daar, en er kan van haar RTG-rekening worden betaald zolang u er beheerder bent. Werkt u er niet meer, dan kunt u de koppeling hier losmaken.</p>' +
        '<div class="lijst">' + ruimtes.map(function (r) {
          return '<div class="regel"><strong>' + esc(r.naam || r.code) + '</strong><span class="meta">' + esc(r.code) + '</span><span class="sp"></span>' +
            '<button class="knop" type="button" data-ruimte-los="' + esc(r.code) + '" data-ruimte-naam="' + esc(r.naam || r.code) + '">Losmaken</button></div>';
        }).join('') + '</div><div class="r10" data-ruimte-paneel aria-live="polite"></div>'
      : '<p class="stil">Welke werkruimtes er aan deze entiteit hangen, is nu niet op te halen. Probeer het later opnieuw.</p>') + '</div>';
  }

  function knopen(h) {
    var root = document.getElementById('ruimteVak');
    var paneel = root && root.querySelector('[data-ruimte-paneel]');
    if (!paneel) return;
    var bezig = false;
    function vraag(code, naam) {
      if (bezig) return;
      paneel.innerHTML = '<p class="subtxt"></p><div class="rij r8"><button class="knop" type="button" data-ruimte-bevestig>Bevestigen</button>' +
        '<button class="knop" type="button" data-ruimte-annuleer>Annuleren</button></div>';
      paneel.querySelector('p').textContent = naam + ' losmaken van deze entiteit? De werkruimte blijft bestaan. Zij betaalt dan niet meer van deze rekening, ' +
        'de tekengrenzen van deze entiteit gelden er niet meer, en uw zaak leest er niet meer mee. Uitgaven die al waren goedgekeurd maar nog niet betaald, moeten daar opnieuw worden goedgekeurd.';
      paneel.querySelector('[data-ruimte-annuleer]').addEventListener('click', function () { if (!bezig) paneel.replaceChildren(); });
      paneel.querySelector('[data-ruimte-bevestig]').addEventListener('click', function (e) { los(code, e.target); });
    }
    async function los(code, knop) {
      if (bezig) return;
      bezig = true; knop.disabled = true;
      try {
        await h.api('entiteit/werkruimte/los', { entiteit: root.getAttribute('data-entiteit'), werkruimte: code });
        h.meld('Losgemaakt. De werkruimte zelf blijft bestaan.');
        await h.herlaad();
      } catch (fout) {
        bezig = false;
        if (paneel.isConnected) paneel.textContent = fout.message;
        else h.meld(fout.message);
      }
    }
    root.querySelectorAll('[data-ruimte-los]').forEach(function (b) {
      b.addEventListener('click', function () { vraag(b.getAttribute('data-ruimte-los'), b.getAttribute('data-ruimte-naam')); });
    });
  }
  window.ConcernWerkruimtes = { vak: vak, knopen: knopen };
})();
