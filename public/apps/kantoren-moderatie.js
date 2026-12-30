/* DE MELDINGEN VAN LEDEN -- de wachtrij op de Ledenbalie, bij
   /api/office/moderatie (server/kern/moderatie.js).

   Een lid meldt een persoon of een bericht. Drie meldingen verbergen een
   bericht voor iedereen "tot het kantoor kijkt"; hier kijkt het kantoor. De
   medewerker zet het bericht terug of haalt het weg, met een reden, op zijn
   eigen naam; de schrijver krijgt bericht. Wie er meldde, staat hier niet.

   Clips, Theater, Podium en Vonk staan er ook in. Een bezwaar van een maker staat bovenaan
   en is voor een andere medewerker dan wie het eerste besluit nam (server/kern/moderatie-bezwaar.js).

   Is een melding gegrond, dan kan de medewerker er iets tegen het lid zelf bij kiezen
   (server/kern/moderatie-maatregel.js). De keuzes komen van de server en er staat niets vooraf aan.

   Gebruik: RTGModeratie({ api, meld, esc }).laad(element). */
window.RTGModeratie = function (o) {
  'use strict';
  const { api, meld, esc } = o;
  const NAAM = { salon: 'De Salon', pulse: 'Pulse', persoon: 'Persoon gemeld' };

  const REDEN = k => '<input class="veld" maxlength="300" data-modreden="' + k + '" aria-label="Reden van uw besluit" ' +
    'placeholder="Uw reden; het lid leest dit bij weghalen of een maatregel">';

  /* Wat er met het lid gebeurt, los van de inhoud. Bij een gezinsprofiel kan dit niet. */
  const GELDT = { waarschuwing: 'waarschuwing', schorsing: 'sociale deel dicht', beeindigen: 'wordt opgezegd' };
  const op = d => new Date(d).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long' });
  const loopt = m => (m.maatregelen || []).length ? '<p class="stil">Loopt al: ' + m.maatregelen.map(x => esc(GELDT[x.soort] || x.soort) + ' tot ' + esc(op(x.tot))).join(' · ') + '</p>' : '';
  function maatregel(m, k, keuzes) {
    if (m.gezin) return '<p class="stil">Dit is een profiel uit een gezin. Waarschuwen of schorsen kan hier niet; neem contact op met de ouder.</p>';
    if (!keuzes.length || m.weg) return '';
    return '<select class="veld" data-modmaat="' + k + '" aria-label="Maatregel tegen het lid"><option value="">Geen maatregel tegen het lid</option>' +
      keuzes.map(s => s.dagen ? s.dagen.map(d => '<option value="' + esc(s.id) + '|' + d + '">' + esc(s.naam) + ', ' + d + (d === 1 ? ' dag' : ' dagen') + '</option>').join('')
        : '<option value="' + esc(s.id) + '">Voorstel: ' + esc(s.naam.toLowerCase()) + ' (tweede medewerker beslist)</option>').join('') + '</select>';
  }

  function voorstel(m, k, kop) {
    const uit = kop + '<p class="stil">Reden van het voorstel: ' + esc(m.eersteReden) + '</p>' + loopt(m);
    if (m.nietVoorU) return '<div class="betaal-waarschuwing">' + uit + '<p class="stil">U deed dit voorstel. Een andere medewerker beslist.</p></div>';
    return '<div class="betaal-waarschuwing">' + uit + '<p class="stil">Bevestigt u dit, dan krijgt het lid bericht en veertien dagen voor bezwaar. Daarna wordt het lidmaatschap opgezegd met de gewone opzegtermijn.</p>' +
      REDEN(k) + '<div class="taakrij"><button class="knop" type="button" data-mod="' + k + '" data-besluit="afwijzen">Niet doen</button>' +
      '<button class="knop stil" type="button" data-mod="' + k + '" data-besluit="bevestigen">Bevestigen</button></div></div>';
  }

  function regel(m, keuzes) {
    const k = esc(m.soort) + '|' + esc(m.id);
    const kop = '<strong>' + (m.bezwaar ? 'Bezwaar · ' : '') + esc(m.naam || NAAM[m.soort] || m.soort) + '</strong> · ' + esc(m.codenaam || 'onbekend');
    if (m.voorstel) return voorstel(m, k, kop);
    if (m.bezwaar) {
      const tekst = (m.tekst ? '<p class="stil">' + esc(m.tekst) + '</p>' : '') + '<p class="stil">Eerste besluit: ' + esc(m.bezwaar.eersteReden) +
        '</p><p class="stil">' + (m.maatregel ? 'Het lid' : 'De maker') + ' is het er niet mee eens: ' + esc(m.bezwaar.tekst) + '</p>';
      if (m.nietVoorU) return '<div class="betaal-waarschuwing">' + kop + tekst + '<p class="stil">U nam het eerste besluit. Een andere medewerker bekijkt dit bezwaar.</p></div>';
      return '<div class="betaal-waarschuwing">' + kop + tekst + REDEN(k) + '<div class="taakrij">' +
        '<button class="knop" type="button" data-mod="' + k + '" data-besluit="terugzetten">' + (m.maatregel ? 'Intrekken' : 'Terugzetten') + '</button>' +
        '<button class="knop stil" type="button" data-mod="' + k + '" data-besluit="weghalen">' + (m.maatregel ? 'Blijft staan' : 'Blijft weg') + '</button></div></div>';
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
      loopt(m) + REDEN(k) + maatregel(m, k, keuzes) +
      '<div class="taakrij">' + knoppen +
      '</div></div>';
  }

  async function laad(el) {
    if (!el) return;
    try {
      const d = await api('moderatie');
      el.innerHTML = d.wachtrij.length ? d.wachtrij.map(m => regel(m, d.maatregelen || [])).join('')
        : '<div class="leeg">Er staan geen meldingen van leden open.</div>';
      el.querySelectorAll('button[data-mod]').forEach(b => b.addEventListener('click', async () => {
        const [soort, id] = b.dataset.mod.split('|');
        const veld = el.querySelector('input[data-modreden="' + b.dataset.mod + '"]');
        const maat = el.querySelector('select[data-modmaat="' + b.dataset.mod + '"]'), [wat, dagen] = (maat ? maat.value : '').split('|');
        b.disabled = true;
        try {
          await api('moderatie/beslis', Object.assign({ soort, id, besluit: b.dataset.besluit, reden: veld ? veld.value : '' },
            wat ? { maatregel: { soort: wat, dagen: Number(dagen) || undefined } } : {}));
          meld('Vastgelegd op uw naam' + ((soort === 'persoon' || soort === 'vonk') && !wat ? '; de melder krijgt bericht.' : '; wie het aangaat krijgt bericht.'));
          laad(el);
        } catch (e) { b.disabled = false; meld(e.message); }
      }));
    } catch (e) { el.innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; }
  }
  return { laad };
};
