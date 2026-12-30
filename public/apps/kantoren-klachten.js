/* DE KLACHTEN DIE OPENSTAAN -- de rij van de Ledenbalie, bij
   /api/office/service/klachten (server/kern/ledenbalie-klacht.js).

   Een klacht stond tot 30 december 2026 alleen in het dossier van dat ene lid:
   wie hem niet opzocht, zag hem niet. Hier staan ze allemaal, de oudste eerst,
   ook wat een lid zelf indiende en waar een lid het niet mee eens is. Een besluit
   vraagt uitleg, want het lid leest die. Een bezwaar beoordeelt een ander dan
   wie het eerste besluit nam; de server houdt dat tegen, het scherm zegt het.

   Gebruik: RTGKlachtenrij({ api, balieApi, meld, esc }).laad(element). */
window.RTGKlachtenrij = function (o) {
  'use strict';
  const { api, balieApi, meld, esc } = o;

  function regel(k) {
    const id = esc(k.id);
    const kop = '<strong>' + (k.bezwaar ? 'Bezwaar' : 'Klacht') + '</strong> · ' + esc(k.codenaam || 'onbekend') +
      (k.over ? ' · ' + esc(k.over.titel) : ' · ' + esc(k.soort)) + ' · ' + (k.dagen ? k.dagen + (k.dagen === 1 ? ' dag' : ' dagen') : 'vandaag') +
      (k.status === 'in behandeling' ? ' · in behandeling' : '');
    const inhoud = '<p class="stil">' + esc(k.tekst) + '</p>' + (k.bezwaar
      ? '<p class="stil">Eerste besluit: ' + esc(k.bezwaar.eersteUitleg || k.bezwaar.eersteBesluit) + '</p>' +
        '<p class="stil">Het lid is het er niet mee eens: ' + esc(k.bezwaar.tekst) + '</p>' : '');
    const knop = (st, naam, stil) => '<button class="knop' + (stil ? ' stil' : '') + '" type="button" data-klacht="' + id + '" data-stand="' + st + '">' + naam + '</button>';
    return '<div class="betaal-waarschuwing" data-klachtrij="' + id + '">' + kop + inhoud + (k.nietVoorU
      ? '<p class="stil">U nam het eerste besluit. Een andere medewerker bekijkt dit bezwaar.</p>'
      : '<input class="veld" maxlength="500" aria-label="Uitleg voor het lid" placeholder="Uitleg voor het lid">' +
        '<div class="taakrij">' + (k.status === 'open' ? knop('in behandeling', 'Ik pak dit op', true) : '') +
          knop('opgelost', 'Opgelost') + knop('gesloten', 'Afwijzen', true) + '</div>') + '</div>';
  }

  async function laad(el) {
    if (!el) return;
    try {
      const d = await api('service/klachten');
      el.innerHTML = d.klachten.length ? d.klachten.map(regel).join('') : '<div class="leeg">Er staan geen klachten open.</div>';
      el.querySelectorAll('button[data-klacht]').forEach(b => b.addEventListener('click', async () => {
        const veld = b.closest('[data-klachtrij]').querySelector('input');
        b.disabled = true;
        try {
          await balieApi('klacht/status', { klachtId: b.dataset.klacht, status: b.dataset.stand, uitleg: veld.value });
          meld('Vastgelegd op uw naam; het lid krijgt bericht.');
          laad(el);
        } catch (e) { b.disabled = false; meld(e.message); }
      }));
    } catch (e) { el.innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; }
  }
  return { laad };
};
