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
  /* VOORAF BETALEN VOOR EEN TAFEL (server/kern/reservering/aanbetaling.js). Het bedrag
     geldt per persoon en staat aan zodra het is ingevuld, tot de zaak het uitzet. */
  function kaartVooraf(st){
    if (!has('reservations')) return '';
    const nu = (st.aanbetalingCenten || 0) / 100, aan = !st.aanbetalingUit;
    return '<div class="card"><div class="tt-h">' + T('va.kop','Vooraf betalen voor een tafel') + '</div>' +
      '<div class="note-soft">' + T('va.uitleg','De gast betaalt dit bedrag per persoon met RTG Pay bij het aanvragen, en het staat op uw RTG Pay-saldo. Komt de gast, dan gaat het van de rekening af. Annuleert de gast op tijd, of gaat het van uw kant niet door, dan gaat alles terug. Komt de gast niet, dan houdt u het. Meld wel wie er kwam: hoort RTG na een dag niets, dan gaat het terug.') + '</div>' +
      '<div class="tt-add"><input id="vaBedrag" type="number" min="0" max="250" step="0.5" inputmode="decimal" value="' + (nu || '') + '" placeholder="0" aria-label="' + T('va.veld','Bedrag per persoon in euro') + '"><button id="vaZet">' + T('va.zet','Bedrag opslaan') + '</button></div>' +
      '<div class="note-soft" id="vaStand" aria-live="polite">' + (!nu ? T('va.leeg','U heeft geen bedrag ingevuld. Gasten betalen dus niets vooraf.')
        : aan ? T('va.aan','Aan: een gast betaalt vooraf') + ' ' + eur(nu) + ' ' + T('va.pp','per persoon.') : T('va.uit','Uit: gasten betalen niets vooraf.')) + '</div>' +
      (nu ? '<div class="tt-add"><button id="vaSchakel" data-aan="' + !aan + '">' + (aan ? T('va.zetuit','Zet vooraf betalen uit') : T('va.zetaan','Zet vooraf betalen aan')) + '</button></div>' : '') + '</div>';
  }
  function koppelVooraf(el, klaar){
    const zet = async (aanbetaling) => {
      try { await API.call('/supplier/settings', { aanbetaling }); toast(T('va.klaar','Opgeslagen. Dit geldt voor nieuwe aanvragen.')); klaar(); } catch(e){ toast(e.message); }
    };
    const b = el.querySelector('#vaZet'); if (!b) return;
    b.addEventListener('click', () => zet({ perPersoon: el.querySelector('#vaBedrag').value || 0 }));
    const s = el.querySelector('#vaSchakel'); if (s) s.addEventListener('click', () => zet({ aan: s.dataset.aan === 'true' }));
  }
