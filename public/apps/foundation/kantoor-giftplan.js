/* De meerjarige giften op het kantoorscherm (kantoor.html, server:
   server/kern/rtfos/gift-periodiek-kantoor.js).

   Een voorstel wordt pas een overeenkomst als een mens hem hier vastlegt, met het kenmerk
   van een stuk dat terug te vinden is. Weigeren kan ook, met een reden. De gever hoort het
   allebei. Codenamen, geen namen. Er wordt hier niets geind. */
(function () {
  'use strict';
  const STAND = { voorgesteld: 'wacht op u', vastgelegd: 'vastgelegd', gestopt: 'gestopt' };

  function start({ $, esc, giftApi }) {
    const eur = n => '\u20ac ' + Number(n || 0).toFixed(2).replace('.', ',');
    const veld = (klas, naam, soort) => '<input class="veld smal ' + klas + '" type="' + (soort || 'text') + '" placeholder="' + naam + '" aria-label="' + naam + '">';

    function rij(p, sluit) {
      return '<div class="h-mt70" data-plan="' + esc(p.id) + '"><div class="kpi"><b>' + esc(p.gever) + '</b> \u00b7 ' + esc(eur(p.euroPerJaar)) + ' per jaar, ' + p.jaren + ' jaar \u00b7 ' + esc(STAND[p.stand] || p.stand) +
        (p.kenmerk ? ' \u00b7 ' + esc(p.kenmerk) + ' tot ' + esc(p.tot) : '') + ' \u00b7 ' + p.termijnen.filter(t => t.voldaan).length + ' van ' + p.jaren + ' voldaan</div>' +
        (p.stand === 'voorgesteld' ? '<div class="kpi">' + p.dagen + ' dagen geleden voorgesteld. Na ' + sluit + ' dagen sluit het voorstel.</div>' +
          '<div class="rij h-mt40">' + veld('gpKenmerk', 'Kenmerk van de overeenkomst') + veld('gpTot', 'Loopt tot', 'date') + '<button class="knop" data-gp="vastleggen">Vastleggen</button></div>' +
          '<div class="rij h-mt40">' + veld('gpReden', 'Reden voor de gever') + '<button class="knop stil" data-gp="afwijzen">Niet vastleggen</button></div>' : '') +
        (p.stand === 'gestopt' && p.gestoptOm ? '<div class="kpi">' + esc(p.gestoptOm) + '</div>' : '') + '</div>';
    }

    async function teken(melding, fout) {
      const vak = $('#giftplanIn');
      try {
        const d = await giftApi('plan/lijst', {});
        const open = d.plannen.filter(p => p.stand === 'voorgesteld'), rest = d.plannen.filter(p => p.stand !== 'voorgesteld');
        vak.innerHTML = '<div id="gpMeld">' + (melding ? '<div class="melder' + (fout ? ' fout' : '') + '">' + esc(melding) + '</div>' : '') + '</div>' +
          (open.concat(rest).map(p => rij(p, d.sluitNaDagen)).join('') || '<div class="leeg">Nog geen voorstellen.</div>') +
          '<div class="kpi h-mt70">Vastleggen maakt een gift niet vanzelf aftrekbaar. Dat hangt af van de ANBI-status hierboven.</div>';
        vak.querySelectorAll('[data-gp]').forEach(b => b.addEventListener('click', async () => {
          const doos = b.closest('[data-plan]'), w = k => doos.querySelector('.' + k).value.trim(), id = doos.dataset.plan;
          b.disabled = true;
          try {
            await giftApi('plan/' + b.dataset.gp, b.dataset.gp === 'vastleggen' ? { id, kenmerk: w('gpKenmerk'), tot: w('gpTot') } : { id, reden: w('gpReden') });
            teken(b.dataset.gp === 'vastleggen' ? 'Vastgelegd. De gever krijgt bericht.' : 'Niet vastgelegd. De gever krijgt bericht.');
          } catch (e) { b.disabled = false; $('#gpMeld').innerHTML = '<div class="melder fout">' + esc(e.message) + '</div>'; }
        }));
      } catch (e) { vak.innerHTML = '<div class="melder fout">' + esc(e.message) + '</div>'; }
    }
    teken();
  }

  window.RTGGiftplan = { start };
})();
