/* Maandgiften en het incassocontract op het kantoorscherm (kantoor.html).

   DIT SCHERM INT NIETS EN ZEGT DAT. De boardroom legt vast dat het contract met
   de bank er is; wat er daarna nog ontbreekt, komt als lijst van de server
   (server/kern/rtfos/gift-incasso.js). Codenamen, geen namen. */
(function () {
  'use strict';

  function start({ $, esc, giftApi }) {
    const eur = n => '\u20ac ' + Number(n || 0).toFixed(2).replace('.', ',');
    const kpi = t => '<div class="kpi">' + t + '</div>';
    const veld = (id, naam, soort) => '<input class="veld smal" id="' + id + '" type="' + (soort || 'text') +
      '" placeholder="' + naam + '" aria-label="' + naam + '">';

    async function zet(lijf) {
      try { teken(await giftApi('incasso/contract/zet', lijf)); }
      catch (e) { $('#incassoMeld').innerHTML = '<div class="melder fout">' + esc(e.message) + '</div>'; }
    }

    function teken(d) {
      const c = d.contract, m = d.machtigingen, p = d.samenMetPas;
      $('#incassoIn').innerHTML =
        kpi('<b>' + p.aantal + '</b> samen met een pas \u00b7 ' + esc(eur(p.perMaand)) + ' per maand') +
        kpi('<b>' + m.aantal + '</b> met een machtiging \u00b7 ' + esc(eur(m.perMaand)) + ' per maand, wordt niet ge\u00efnd') +
        '<div class="h-mt70"><div class="sec">Incassocontract</div>' + kpi(esc(d.uitleg)) +
        (c ? kpi('<b>' + esc(c.incassantId) + '</b> \u00b7 ' + esc(c.bank) + ' \u00b7 ' + esc(c.kenmerk) + ' \u00b7 vanaf ' + esc(c.vanaf)) +
            '<div class="rij h-mt40"><button class="knop stil" id="incassoWeg">Contract weghalen</button></div>'
          : '<div class="rij h-mt40">' + veld('incId', 'Incassant-ID') + veld('incBank', 'Bank') +
            veld('incKenmerk', 'Kenmerk van het contract') + veld('incVanaf', 'Geldig vanaf', 'date') +
            '<button class="knop" id="incassoZet">Contract vastleggen</button></div>') +
        '</div><div id="incassoMeld" role="status"></div>' +
        '<div class="h-mt70"><div class="sec">Nodig voordat er ge\u00efnd kan worden</div>' + d.vraagt.map(v => kpi(esc(v))).join('') + '</div>' +
        (m.aantal ? '<div class="h-mt70"><div class="sec">Getekende machtigingen</div>' + m.rijen.map(r =>
          kpi('<b>' + esc(r.codenaam) + '</b> ' + esc(r.kenmerk) + ' \u00b7 ' + esc(eur(r.euro)) + ' per maand \u00b7 ' + esc(r.stad))).join('') + '</div>' : '');
      const weg = $('#incassoWeg'), leg = $('#incassoZet');
      if (weg) weg.addEventListener('click', () => zet({ contract: null }));
      if (leg) leg.addEventListener('click', () => zet({ incassantId: $('#incId').value, bank: $('#incBank').value,
        kenmerk: $('#incKenmerk').value, vanaf: $('#incVanaf').value }));
    }

    giftApi('incasso/stand', {}).then(teken)
      .catch(e => { $('#incassoIn').innerHTML = '<div class="melder fout">' + esc(e.message) + '</div>'; });
  }

  window.RTGIncasso = { start };
})();
