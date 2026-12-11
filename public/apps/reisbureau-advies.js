/* Het adviesformulier van het bestaande reisbureau: expliciete voorwaarden,
   catalogussuggesties en een uitlegbaar voorstel. Deze eigenaar boekt niets;
   Bekijk draagt alleen de gekozen reis en het aantal reizigers aan het reisblad over. */
(function (w) {
'use strict';
w.RTGReisbureauAdvies = function ({ $, esc, api, meld, euro, openReis }) {
  function bericht(tekst, eigen) { return '<p class="ds-gesprek__bericht' + (eigen ? ' ds-gesprek__bericht--eigen" data-user-content' : '"') + '>' + tekst + '</p>'; }
  const GEEN = 'Er is nu geen passend catalogusvoorstel. Er is niets aangevraagd of geboekt.';
  async function advies() {
    const wens = $('#adviesIn').value.trim();
    if (!$('#adviesBestemming').checkValidity() || !$('#adviesPersonen').checkValidity() || !$('#adviesBudget').checkValidity()) {
      meld('Controleer bestemming, reizigers en budget.'); return;
    }
    const voorwaarden = { personen: Number($('#adviesPersonen').value) };
    const bestemming = $('#adviesBestemming').value.trim();
    if (bestemming) voorwaarden.bestemming = bestemming;
    if ($('#adviesBudget').value) voorwaarden.budget = Number($('#adviesBudget').value);
    const uit = $('#adviesUit'), eigen = bericht(esc(wens), true);
    uit.innerHTML = eigen + bericht('Catalogusvoorwaarden controleren…');
    try {
      const d = await api('/api/reisbureau/advies', { wens, voorwaarden });
      const grenzen = bericht(Array.isArray(d.nietGetoetst) && d.nietGetoetst.length
        ? 'Niet getoetst: ' + esc(d.nietGetoetst.join(', ')) + '.'
        : 'Er is geen informatie ontvangen over wat is getoetst.');
      if (d.reis) {
        uit.innerHTML = eigen + bericht('<b>' + esc(d.reis.titel) + '</b> · ' + esc(d.reden)) +
          bericht('Catalogustotaal voor ' + voorwaarden.personen + ' reiziger(s): ' + euro(d.totaal) + '.') + grenzen +
          '<div><button class="ds-knop ds-knop--stil ds-knop--klein" type="button" id="adviesOpen">Bekijk</button></div>';
        $('#adviesOpen').addEventListener('click', () => openReis(d.reis.id, voorwaarden));
      } else uit.innerHTML = eigen + bericht(esc(d.reden || GEEN)) + grenzen;
    } catch (e) { uit.innerHTML = eigen + bericht(e.status === 404 ? GEEN : esc(e.message)); }
    uit.scrollIntoView({ block: 'center' });
  }

  function toonBestemmingen(reizen) {
    $('#adviesBestemmingen').innerHTML = [...new Set(reizen.map(r => r.bestemming).filter(Boolean))]
      .map(bestemming => '<option value="' + esc(bestemming) + '"></option>').join('');
  }
  $('#adviesGo').addEventListener('click', advies);
  return { toonBestemmingen };
};
})(window);
