/* HET LEDENVOORDEEL van deze zaak (server/kern/ledenvoordeel.js). De manager
   kiest zelf; zonder keuze is er geen voordeel. Het bedrag gaat van de eigen
   prijs af en RTG vult niets aan: dat staat er dus bij VOOR er wordt opgeslagen. */
  const lvPct = () => Number((state.settings || {}).ledenvoordeelPct) || 0;
  const lvUitleg = pct => pct > 0
    ? pct + '%: ' + T('lv.reken','een prijs van € 20,00 wordt voor een lid') + ' ' + eur(Math.round(2000 * (100 - pct) / 100) / 100) + '. ' + T('lv.zelf','Het verschil betaalt u zelf; RTG vult het niet aan.')
    : T('lv.uit','U geeft nu geen ledenvoordeel. Leden betalen uw gewone prijs.');
  function kaartVoordeel(){
    const oud = $('#lvPct'), nu = lvPct();
    // Een live verversing wist niet wat u net typt.
    const veld = oud && Number(oud.dataset.nu) === nu ? oud.value : nu;
    return '<div class="card"><div class="tt-h">' + T('lv.kop','Ledenvoordeel') + '</div>' +
      '<div class="note-soft">' + T('lv.uitleg','Geef leden korting op uw kaart, bezorging, diensten, tickets, verhuur en ritten in de app. U kiest zelf of u meedoet en hoeveel; 0 zet het uit. Leden zien meteen de lagere prijs. Kamers, events, artikelen en uw eigen kassa vallen erbuiten, en lopende bestellingen veranderen niet.') + '</div>' +
      '<div class="tt-add"><input id="lvPct" type="number" min="0" max="50" step="0.5" inputmode="decimal" data-nu="' + nu + '" value="' + esc(String(veld)) + '" aria-label="' + T('lv.veld','Ledenvoordeel in procenten') + '"><button id="lvZet">' + T('lv.zet','Voordeel opslaan') + '</button></div>' +
      '<div class="note-soft" id="lvUitleg" aria-live="polite">' + lvUitleg(Number(veld) || 0) + '</div></div>';
  }
  function koppelVoordeel(el, klaar){
    const veld = el.querySelector('#lvPct');
    veld.addEventListener('input', () => { el.querySelector('#lvUitleg').textContent = lvUitleg(Number(veld.value) || 0); });
    el.querySelector('#lvZet').addEventListener('click', async () => {
      try {
        await API.call('/supplier/settings', { ledenvoordeelPct: veld.value });
        toast(T('lv.klaar','Ledenvoordeel opgeslagen. Leden zien het direct.'));
        klaar();
      } catch(e){ toast(e.message); }
    });
  }
