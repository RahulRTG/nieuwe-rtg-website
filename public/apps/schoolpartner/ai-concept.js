/* RTG School Partner: een les of toetsvragen laten voorbereiden door AI. Het is
   altijd een voorstel: elk stuk van een les leest u na voordat de klas hem kan
   zien, en van de vragen kiest u zelf welke mee mogen. */
window.SPart = window.SPart || {};
window.SPart.aiConcept = (function () {
  var P = window.SPart;
  var q = function (id) { return document.getElementById(id); };

  /* `voor` is het begin van de veld-id's; `klaar` krijgt het voorstel. */
  function paneel(vak, voor, wat, doelen, klaar) {
    var esc = P.esc;
    vak.innerHTML = '<label class="stil ds-schoolveld">Leerdoel<select class="veld" id="' + voor + 'Doel"><option value="">Kies het leerdoel</option>' + doelen + '</select></label>' +
      '<label class="stil ds-schoolveld">Wens (mag leeg). Noem geen leerlingen.<input class="veld" id="' + voor + 'Wens" maxlength="400" placeholder="Bijvoorbeeld: gebruik voorbeelden uit de keuken"></label>' +
      '<div class="rij ds-inhoud-mt50"><button class="knop" id="' + voor + 'Vraag" type="button">' + (wat === 'les' ? 'Laat AI een les voorbereiden' : 'Laat AI vragen voorbereiden') + '</button></div><div id="' + voor + 'Uit" role="status"></div>';
    var klas = P.klasCode();
    q(voor + 'Vraag').addEventListener('click', function () {
      var knop = q(voor + 'Vraag'), uit = q(voor + 'Uit');
      if (!q(voor + 'Doel').value) { uit.innerHTML = '<p class="stil">Kies eerst het leerdoel.</p>'; return; }
      knop.disabled = true; uit.innerHTML = '<p class="stil">Bezig met voorbereiden. Dit kan een halve minuut duren.</p>';
      function zeg(t) { knop.disabled = false; uit.innerHTML = '<p class="stil">' + esc(t) + '</p>'; }
      P.kl('/school/ai-concept', { wat: wat, doel: q(voor + 'Doel').value, wens: q(voor + 'Wens').value }).then(function (r) {
        if (P.klasCode() !== klas || !q(voor + 'Uit')) return;
        zeg(r.body.error || r.body.uitleg);
        if (r.body.ai && wat === 'vragen') uit.innerHTML = ''; // de vragen dragen hun eigen uitleg
        if (r.body.ai) klaar(r.body);
      }, function () { zeg('Dat lukte niet. Probeer het opnieuw.'); });
    });
  }

  /* Het nakijken van een stuk, in de lijst van een module. */
  function nakijk(s, i) {
    if (!s.ai) return '';
    return '<div class="ds-inhoud-mt50"><label class="stil ds-schoolveld">Met AI voorbereid. Lees en verbeter de tekst.<textarea class="veld ds-schoolschrijf" rows="7" maxlength="8000" data-aitekst="' + i + '">' + P.esc(s.tekst) + '</textarea></label>' +
      '<label class="stil"><input type="checkbox" data-aiklaar="' + i + '"' + (s.ai.nagekeken ? ' checked' : '') + '> Ik heb dit stuk gelezen en het klopt</label></div>';
  }
  function bind(vak, stukken) {
    vak.querySelectorAll('[data-aitekst]').forEach(function (t) { t.addEventListener('input', function () { stukken[Number(t.dataset.aitekst)].tekst = t.value; }); });
    vak.querySelectorAll('[data-aiklaar]').forEach(function (b) { b.addEventListener('change', function () { stukken[Number(b.dataset.aiklaar)].ai = { nagekeken: b.checked }; }); });
  }
  return { paneel: paneel, nakijk: nakijk, bind: bind };
})();
