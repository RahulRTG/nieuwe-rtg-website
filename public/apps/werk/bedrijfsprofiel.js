(function () {
  'use strict';
  var K = window.RTGWerk, root = document.getElementById('wkBedrijfsprofiel'), ronde = 0;
  if (!root) return;
  var uit = root.querySelector('[data-bedrijfsprofiel-uit]');
  K.bijSessiewissel(function () { ++ronde; uit.replaceChildren(); });
  root.querySelector('[data-bedrijfsprofiel-open]').addEventListener('click', async function () {
    var nr = ++ronde, sessie = K.sessieVersie();
    function actueel() { return nr === ronde && sessie === K.sessieVersie(); }
    uit.textContent = 'Bedrijfsstructuur laden…';
    try {
      var r = await K.api('/bedrijfsprofiel', {});
      if (!actueel()) return;
      var d = r.body || {};
      if (d.error) { uit.textContent = d.error; return; }
      uit.textContent = d.uitleg || '';
      (d.vestigingen || []).forEach(function (v) {
        var p = document.createElement('p'), profiel = v.bedrijfsprofiel;
        p.textContent = v.naam + ': ' + (profiel.activiteiten.map(function (a) { return a.label; }).join(', ') || 'nog geen activiteiten') +
          (profiel.ontbrekendeUnits.length ? '. Let op: ' + profiel.ontbrekendeUnits.length + ' bronzaak ontbreekt.' : '');
        uit.append(p);
      });
      var link = document.createElement('a'); link.href = '/apps/concern.html';
      link.textContent = 'Bedrijfsstructuur bekijken in Concern'; uit.append(link);
    } catch (e) {
      if (actueel()) uit.textContent = 'De bedrijfsstructuur kon niet worden geladen. Probeer opnieuw.';
    }
  });
})();
