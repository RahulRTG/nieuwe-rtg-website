/* 18 GEWORDEN, EN DE OUDER WERKT NIET MEE -- op de Ledenbalie, bij
   /api/office/balie/ingang (server/foundation/gezinachttien-hulp.js).

   De medewerker ziet de codenaam van de jongere en of de gegevens kloppen, en niets uit
   het gezin. Vrijgeven vraagt een reden; de jongere en de ouder krijgen bericht.

   Gebruik: RTGIngangrij({ balieApi, meld, esc }).laad(element). */
window.RTGIngangrij = function (o) {
  'use strict';
  const { balieApi, meld, esc } = o;
  const dag = d => new Date(d).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long' });
  function regel(v) {
    const id = esc(v.id);
    return '<div class="betaal-waarschuwing" data-ingangrij="' + id + '"><strong>Eigen ingang</strong> · ' + esc(v.codenaam || 'onbekend') + ' · gevraagd op ' + esc(dag(v.at)) +
      '<p class="stil">' + (v.gecontroleerd ? 'Identiteit gecontroleerd. De geboortedatum van het document is die van het profiel.' : 'De identiteitscontrole geldt niet meer. Vrijgeven kan niet.') + '</p>' +
      '<p class="stil">' + (v.naamKlopt ? 'De voornaam van het profiel staat in de naam van dit account.' : 'De voornaam van het profiel staat niet in de naam van dit account. Vraag de jongere waarom.') + '</p>' +
      (v.nietVoorU ? '<p class="stil">U hoort bij dit gezin. Een andere medewerker beslist.</p>'
        : '<input class="veld" maxlength="300" aria-label="Reden van uw besluit" placeholder="Uw reden; de jongere leest dit bij weigeren">' +
          '<div class="taakrij"><button class="knop" type="button" data-ingang="' + id + '" data-besluit="vrijgeven">Vrijgeven</button>' +
          '<button class="knop stil" type="button" data-ingang="' + id + '" data-besluit="weigeren">Weigeren</button></div>') + '</div>';
  }
  async function laad(el) {
    if (!el) return;
    try {
      const d = await balieApi('ingang', {});
      el.innerHTML = d.vragen.length ? d.vragen.map(regel).join('') : '<div class="leeg">Er staan geen vragen open.</div>';
      el.querySelectorAll('button[data-ingang]').forEach(b => b.addEventListener('click', async () => {
        const veld = b.closest('[data-ingangrij]').querySelector('input');
        b.disabled = true;
        try {
          await balieApi('ingang/beslis', { id: b.dataset.ingang, besluit: b.dataset.besluit, reden: veld.value });
          meld(b.dataset.besluit === 'vrijgeven' ? 'Vrijgegeven op uw naam; jongere en ouder krijgen bericht.' : 'Geweigerd op uw naam; de jongere krijgt bericht.');
          laad(el);
        } catch (e) { b.disabled = false; meld(e.message); }
      }));
    } catch (e) { el.innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; }
  }
  return { laad };
};
