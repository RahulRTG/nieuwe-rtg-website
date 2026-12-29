/* DE MELDINGEN VAN LEDEN -- de wachtrij op de Ledenbalie, bij
   /api/office/moderatie (server/kern/moderatie.js).

   Een lid meldt een persoon of een bericht. Drie meldingen verbergen een
   bericht voor iedereen "tot het kantoor kijkt"; hier kijkt het kantoor. De
   medewerker zet het bericht terug of haalt het weg, met een reden, op zijn
   eigen naam; de schrijver krijgt bericht. Wie er meldde, staat hier niet.

   Gebruik: RTGModeratie({ api, meld, esc }).laad(element). */
window.RTGModeratie = function (o) {
  'use strict';
  const { api, meld, esc } = o;
  const NAAM = { salon: 'De Salon', pulse: 'Pulse', persoon: 'Persoon gemeld' };

  function regel(m) {
    const k = esc(m.soort) + '|' + esc(m.id);
    const knoppen = m.soort === 'persoon'
      ? '<button class="knop" type="button" data-mod="' + k + '" data-besluit="afgehandeld">Afgehandeld</button>'
      : '<button class="knop" type="button" data-mod="' + k + '" data-besluit="terugzetten">' + (m.verborgen ? 'Terugzetten' : 'Laten staan') + '</button>' +
        '<button class="knop stil" type="button" data-mod="' + k + '" data-besluit="weghalen">Weghalen</button>';
    return '<div class="betaal-waarschuwing"><strong>' + esc(NAAM[m.soort] || m.soort) + '</strong> · ' +
      esc(m.codenaam || 'onbekend') + ' · ' + esc(String(m.melders)) + (m.melders === 1 ? ' melding' : ' meldingen') +
      (m.verborgen ? ' · nu verborgen voor iedereen' : '') +
      (m.eerderBesluit ? ' · eerder beoordeeld: ' + esc(m.eerderBesluit) : '') +
      (m.tekst ? '<p class="stil">' + esc(m.tekst) + '</p>' : '') +
      (m.redenen && m.redenen.length ? '<p class="stil">Opgegeven reden: ' + m.redenen.map(esc).join(' · ') + '</p>' : '') +
      // de reden op een eigen regel: naast twee knoppen past er op een telefoon geen zin in
      '<input class="veld" maxlength="300" data-modreden="' + k + '" aria-label="Reden van uw besluit" ' +
        'placeholder="Uw reden, minstens tien tekens">' +
      '<div class="taakrij">' + knoppen +
      '</div></div>';
  }

  async function laad(el) {
    if (!el) return;
    try {
      const d = await api('moderatie');
      el.innerHTML = d.wachtrij.length ? d.wachtrij.map(regel).join('')
        : '<div class="leeg">Er staan geen meldingen van leden open.</div>';
      el.querySelectorAll('button[data-mod]').forEach(b => b.addEventListener('click', async () => {
        const [soort, id] = b.dataset.mod.split('|');
        const veld = el.querySelector('input[data-modreden="' + b.dataset.mod + '"]');
        b.disabled = true;
        try {
          await api('moderatie/beslis', { soort, id, besluit: b.dataset.besluit, reden: veld ? veld.value : '' });
          meld('Vastgelegd op uw naam' + (soort === 'persoon' ? '.' : '; de schrijver krijgt bericht.'));
          laad(el);
        } catch (e) { b.disabled = false; meld(e.message); }
      }));
    } catch (e) { el.innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; }
  }
  return { laad };
};
