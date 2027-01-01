/* 18 GEWORDEN, EN DE OUDER WERKT NIET MEE -- op de Ledenbalie, bij
   /api/office/balie/ingang (server/foundation/gezinachttien-hulp.js).

   De medewerker ziet de codenaam van de jongere en of de gegevens kloppen, en niets uit
   het gezin. Vrijgeven vraagt een reden; de jongere en de ouder krijgen bericht. De jongere
   hoort nooit of er een profiel is: ook een vraag zonder treffer staat hier, voor een mens.

   Gebruik: RTGIngangrij({ balieApi, meld, esc }).laad(element). */
window.RTGIngangrij = function (o) {
  'use strict';
  const { balieApi, meld, esc } = o;
  const dag = d => new Date(d).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long' });
  function stand(v) {
    if (!v.gecontroleerd) return 'De identiteitscontrole geldt niet meer. Vrijgeven kan niet.';
    if (!v.gevonden) return 'Identiteit gecontroleerd. Er is geen profiel gevonden met deze gegevens.';
    if (v.datumKlopt) return 'Identiteit gecontroleerd. De geboortedatum van het document hoort bij het profiel.';
    return 'Identiteit gecontroleerd. De datum klopt niet: op het profiel staat een andere geboortedatum dan op het document. ' + esc(v.verschil || '') +
      (v.stap ? ' Op papier is dit gezinslid nog geen 18: twee medewerkers beslissen, en de ouder kan 14 dagen bezwaar maken.' : '') +
      (v.kanVrij && v.stap !== 'eerste' ? ' Bij vrijgeven telt de datum van het document.' : '');
  }
  function regel(v) {
    const id = esc(v.id);
    return '<div class="betaal-waarschuwing" data-ingangrij="' + id + '"><strong>Eigen ingang</strong> · ' + esc(v.codenaam || 'onbekend') + ' · gevraagd op ' + esc(dag(v.at)) +
      '<p class="stil">' + stand(v) + '</p>' +
      (v.gecontroleerd && v.gevonden && v.dicht ? '<p class="stil">Vrijgeven kan niet. ' + esc(v.dicht) + '</p>' : '') +
      (v.stap === 'tweede' ? '<p class="stil">Bezwaar kan tot ' + esc(dag(v.bezwaarTot)) + '. ' + (v.bezwaar ? 'De ouder maakt bezwaar: ' + esc(v.bezwaar) : 'Er is geen bezwaar.') + '</p>' : '') +
      '<p class="stil">' + (v.naamKlopt ? 'De genoemde voornaam staat in de naam van dit account.' : 'De genoemde voornaam staat niet in de naam van dit account. Vraag de jongere waarom.') + '</p>' +
      (v.nietVoorU ? '<p class="stil">U hoort bij dit gezin. Een andere medewerker beslist.</p>'
        : '<p class="stil">Schrijf bij weigeren niet of er een profiel is.</p>' +
          '<input class="veld" maxlength="300" aria-label="Reden van uw besluit" placeholder="Uw reden; de jongere leest dit bij weigeren">' +
          '<div class="taakrij">' + (v.kanVrij ? '<button class="knop" type="button" data-ingang="' + id + '" data-besluit="vrijgeven">' + (v.stap === 'eerste' ? 'Akkoord, ouder informeren' : 'Vrijgeven') + '</button>' : '') +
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
          const r = await balieApi('ingang/beslis', { id: b.dataset.ingang, besluit: b.dataset.besluit, reden: veld.value });
          meld(r.stand === 'bezwaar' ? 'Vastgelegd op uw naam. De ouder heeft 14 dagen; daarna beslist een andere medewerker.' : b.dataset.besluit === 'vrijgeven' ? 'Vrijgegeven op uw naam; jongere en ouder krijgen bericht.' : 'Geweigerd op uw naam; de jongere krijgt bericht.');
          laad(el);
        } catch (e) { b.disabled = false; meld(e.message); }
      }));
    } catch (e) { el.innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; }
  }
  return { laad };
};
