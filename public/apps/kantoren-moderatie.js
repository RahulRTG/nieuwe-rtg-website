/* DE MELDINGEN VAN LEDEN -- de wachtrij op de Ledenbalie, bij
   /api/office/moderatie (server/kern/moderatie.js).

   Een lid meldt een persoon of een bericht. Drie meldingen verbergen een
   bericht voor iedereen "tot het kantoor kijkt"; hier kijkt het kantoor. De
   medewerker zet het bericht terug of haalt het weg, met een reden, op zijn
   eigen naam; de schrijver krijgt bericht. Wie er meldde, staat hier niet.

   Clips, Theater, Podium en Vonk staan er ook in. Een bezwaar van een maker staat bovenaan
   en is voor een andere medewerker dan wie het eerste besluit nam (server/kern/moderatie-bezwaar.js).

   Gebruik: RTGModeratie({ api, meld, esc }).laad(element). */
window.RTGModeratie = function (o) {
  'use strict';
  const { api, meld, esc } = o;
  const NAAM = { salon: 'De Salon', pulse: 'Pulse', persoon: 'Persoon gemeld' };

  const REDEN = k => '<input class="veld" maxlength="300" data-modreden="' + k + '" aria-label="Reden van uw besluit" ' +
    'placeholder="Uw reden; de maker leest dit bij weghalen">';

  function regel(m) {
    const k = esc(m.soort) + '|' + esc(m.id);
    const kop = '<strong>' + (m.bezwaar ? 'Bezwaar · ' : '') + esc(m.naam || NAAM[m.soort] || m.soort) + '</strong> · ' + esc(m.codenaam || 'onbekend');
    if (m.bezwaar) {
      const tekst = (m.tekst ? '<p class="stil">' + esc(m.tekst) + '</p>' : '') + '<p class="stil">Eerste besluit: ' + esc(m.bezwaar.eersteReden) +
        '</p><p class="stil">De maker is het er niet mee eens: ' + esc(m.bezwaar.tekst) + '</p>';
      if (m.nietVoorU) return '<div class="betaal-waarschuwing">' + kop + tekst + '<p class="stil">U nam het eerste besluit. Een andere medewerker bekijkt dit bezwaar.</p></div>';
      return '<div class="betaal-waarschuwing">' + kop + tekst + REDEN(k) + '<div class="taakrij">' +
        '<button class="knop" type="button" data-mod="' + k + '" data-besluit="terugzetten">Terugzetten</button>' +
        '<button class="knop stil" type="button" data-mod="' + k + '" data-besluit="weghalen">Blijft weg</button></div></div>';
    }
    const knoppen = m.soort === 'persoon' || m.persoon
      ? '<button class="knop" type="button" data-mod="' + k + '" data-besluit="afgehandeld">Afgehandeld</button>'
      : '<button class="knop" type="button" data-mod="' + k + '" data-besluit="terugzetten">' + (m.verborgen ? 'Terugzetten' : 'Laten staan') + '</button>' +
        (m.weg ? '' : '<button class="knop stil" type="button" data-mod="' + k + '" data-besluit="weghalen">Weghalen</button>');
    return '<div class="betaal-waarschuwing">' + kop + ' · ' + esc(String(m.melders)) + (m.melders === 1 ? ' melding' : ' meldingen') +
      (m.verborgen ? ' · nu verborgen voor iedereen' : '') +
      (m.eerderBesluit ? ' · eerder beoordeeld: ' + esc(m.eerderBesluit) : '') +
      (m.tekst ? '<p class="stil">' + esc(m.tekst) + '</p>' : '') +
      (m.redenen && m.redenen.length ? '<p class="stil">Opgegeven reden: ' + m.redenen.map(esc).join(' · ') + '</p>' : '') +
      // de reden op een eigen regel: naast twee knoppen past er op een telefoon geen zin in
      REDEN(k) +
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
          meld('Vastgelegd op uw naam' + (soort === 'persoon' || soort === 'vonk' ? '; de melder krijgt bericht.' : '; wie het aangaat krijgt bericht.'));
          laad(el);
        } catch (e) { b.disabled = false; meld(e.message); }
      }));
    } catch (e) { el.innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; }
  }
  return { laad };
};
