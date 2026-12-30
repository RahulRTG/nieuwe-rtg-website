/* RTG Werk OS (scherm): het grootboek van een maand, alleen om te lezen. De controle is van de
   server: wat niet aansluit staat er als verschil, met de reden, en nooit als nul. */
(function () {
  'use strict';
  const K = window.RTGWerk, e = K.esc;
  const euro = n => window.RTGWorkOndernemenUI.geld(n, { valuta: 'EUR', decimalen: 2 });
  const tabel = (naam, koppen, rijen) => '<div class="ds-on-tabel" tabindex="0" role="region" aria-label="' + naam + '; horizontaal te verschuiven"><table><caption>' + naam +
    '</caption><thead><tr>' + koppen.map(k => '<th>' + k + '</th>').join('') + '</tr></thead><tbody>' + rijen.join('') + '</tbody></table></div>';
  const cellen = l => l.map(c => '<td>' + e(c) + '</td>').join('');

  function teken(d) {
    const c = d.controle, balans = c.balans.filter(r => r.beginMinor || r.debetMinor || r.creditMinor || r.saldoMinor);
    return '<p>' + (d.gesloten ? 'Deze maand is afgesloten.' : 'Deze maand is nog open.') +
      (d.afsluiting?.bronGewijzigd ? ' Na het afsluiten is een bron gewijzigd; kijk hem opnieuw na.' : '') + '</p>' +
      (balans.length ? tabel('Rekeningen in EUR', ['Rekening', 'Begin', 'Debet', 'Credit', 'Saldo'], balans.map(r =>
        '<tr><th>' + e(r.code + ' ' + r.naam) + '</th>' + cellen([r.beginMinor, r.debetMinor, r.creditMinor, r.saldoMinor].map(euro)) + '</tr>'))
        : '<p>In deze maand is nog niets geboekt.</p>') +
      '<h4>Wat nog niet aansluit</h4>' + (c.open.length ? '<ul>' + c.open.map(o => '<li>' + e(o.uitleg || o.soort) + '</li>').join('') + '</ul>' : '<p>Alles sluit aan.</p>') +
      '<h4>Boekingen (' + e(d.aantal) + ')</h4>' + (d.journaal.length ? '<ul>' + d.journaal.map(j =>
        '<li>' + e([j.datum || j.periode, j.omschrijving || j.reden || j.soort].filter(Boolean).join(' · ')) + '</li>').join('') + '</ul>' : '<p>Geen boekingen.</p>') +
      (d.offset ? '<button class="knop" type="button" data-gb-naar="' + Math.max(0, d.offset - 50) + '">Nieuwere boekingen</button>' : '') +
      (d.volgende === null ? '' : '<button class="knop" type="button" data-gb-naar="' + e(d.volgende) + '">Oudere boekingen</button>') +
      '<p class="stil">' + e(d.let) + '</p>';
  }
  const maand = () => new Date().toISOString().slice(0, 7);
  const vorm = () => '<details class="ds-ondernemen"><summary>Grootboek per maand</summary><form data-gb-form><label>Maand<input class="veld" type="month" name="periode" min="1900-01" max="' +
    maand() + '" value="' + maand() + '" required></label><button class="knop" id="doe-grootboek-lees" type="submit">Grootboek bekijken</button></form><div data-gb-uit role="status"></div></details>';

  async function haal(vak, offset, geldig) {
    const uit = vak.querySelector('[data-gb-uit]'), periode = vak.querySelector('[name=periode]').value;
    const ronde = uit._ronde = (uit._ronde || 0) + 1; uit.textContent = 'Grootboek laden…';
    const actueel = () => geldig() && uit.isConnected && ronde === uit._ronde;
    try {
      const r = await K.api('/api/bedrijf/ondernemen/grootboek/beeld', { periode, offset });
      if (!actueel() || !r.isActueel()) return;
      if (r.body.ok) uit.innerHTML = teken(r.body); else uit.textContent = r.body.error || 'Het grootboek kon niet worden gelezen.';
    } catch (_) { if (actueel()) uit.textContent = 'Er is geen verbinding. Probeer het opnieuw.'; }
  }
  function bind(wortel, geldig) {
    const vak = wortel.querySelector('[data-gb-form]').closest('details');
    vak.addEventListener('submit', ev => { ev.preventDefault(); haal(vak, 0, geldig); });
    vak.addEventListener('click', ev => { const k = ev.target.closest('[data-gb-naar]'); if (k) haal(vak, Number(k.dataset.gbNaar), geldig); });
  }
  window.RTGWerkGrootboek = { vorm, bind };
})();
