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

  const REDEN = (k, tekst) => '<input class="veld" maxlength="300" data-modreden="' + k + '" aria-label="Reden van uw besluit" ' +
    'placeholder="' + (tekst || 'Uw reden; het lid leest dit bij weghalen of een maatregel') + '">';

  /* Wat er met het lid gebeurt, los van de inhoud. Bij een gezinsprofiel kan dit niet. */
  const GELDT = { waarschuwing: 'waarschuwing', schorsing: 'sociale deel dicht', dicht: 'sociale deel dicht' };
  const op = d => new Date(d).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long' });
  const loopt = m => (m.maatregelen || []).length ? '<p class="stil">Loopt al: ' + m.maatregelen.map(x => esc(GELDT[x.soort] || x.soort) + (x.tot ? ' tot ' + esc(op(x.tot)) : ', zonder einddatum')).join(' · ') + '</p>' : '';
  function maatregel(m, k, keuzes) {
    if (m.gezin) return '<p class="stil">Dit is een profiel uit een gezin. Waarschuwen of schorsen kan hier niet. Is de melding gegrond, dan krijgt de ouder bericht. Schrijf in uw reden niet wie er meldde.</p>' +
      (m.verhaal ? '<p class="stil">Het verhaal van nu: ' + esc(m.verhaal) + '</p>' : '') +
      '<label class="stil"><input type="checkbox" data-modbetrokken="' + k + '"> Een volwassene uit het gezin is betrokken, of er loopt een beschermzaak. Dan gaat er geen bericht uit en beslist een medewerker.</label>';
    if (!keuzes.length || m.weg) return '';
    return '<select class="veld" data-modmaat="' + k + '" aria-label="Maatregel tegen het lid"><option value="">Geen maatregel tegen het lid</option>' +
      keuzes.map(s => s.dagen ? s.dagen.map(d => '<option value="' + esc(s.id) + '|' + d + '">' + esc(s.naam) + ', ' + d + (d === 1 ? ' dag' : ' dagen') + '</option>').join('')
        : '<option value="' + esc(s.id) + '">Voorstel: ' + esc(s.naam.toLowerCase()) + ' (tweede medewerker beslist)</option>').join('') + '</select>';
  }

  function voorstel(m, k, kop) {
    const uit = kop + '<p class="stil">Reden van het voorstel: ' + esc(m.eersteReden) + '</p>' + loopt(m);
    const GEVOLG = { dicht: 'Bevestigt u dit, dan gaat het sociale deel meteen dicht, zonder einddatum. Het lid krijgt bericht en kan bezwaar maken. De rest van de app blijft werken.',
      account: 'Dit is een gratis account. Bevestigt u dit, dan krijgt het lid bericht en veertien dagen voor bezwaar. Daarna gaat het account dicht. Geld, facturen en lopende bestellingen blijven bereikbaar.' };
    if (m.nietVoorU) return '<div class="betaal-waarschuwing">' + uit + '<p class="stil">U deed dit voorstel. Een andere medewerker beslist.</p></div>';
    return '<div class="betaal-waarschuwing">' + uit + '<p class="stil">' + (GEVOLG[m.wat] || 'Bevestigt u dit, dan krijgt het lid bericht en veertien dagen voor bezwaar. Daarna wordt het lidmaatschap opgezegd met de gewone opzegtermijn.') + '</p>' +
      REDEN(k) + '<div class="taakrij"><button class="knop" type="button" data-mod="' + k + '" data-besluit="afwijzen">Niet doen</button>' +
      '<button class="knop stil" type="button" data-mod="' + k + '" data-besluit="bevestigen">Bevestigen</button></div></div>';
  }

  // geen automatisch bericht aan de ouder: een mens kiest
  function gezinstaak(m, k, kop) {
    return '<div class="betaal-waarschuwing">' + kop + '<p class="stil">De melding is gegrond' + (m.weggehaald ? ' en het verhaal is weggehaald' : '') + '. De ouder weet nog van niets.</p>' +
      m.waarom.map(w => '<p class="stil">' + esc(w) + '</p>').join('') + '<p class="stil">Eerste besluit: ' + esc(m.eersteReden) + '</p><p class="stil">Stuurt u bericht, dan leest de ouder alleen de reden die u nu schrijft.</p>' + REDEN(k, 'Uw reden') +
      '<div class="taakrij"><button class="knop" type="button" data-mod="' + k + '" data-besluit="geenbericht">Geen bericht</button>' +
      '<button class="knop stil" type="button" data-mod="' + k + '" data-besluit="bericht">Ouder bericht sturen</button></div></div>';
  }

  function regel(m, keuzes) {
    const k = esc(m.soort) + '|' + esc(m.id);
    const kop = '<strong>' + (m.bezwaar ? 'Bezwaar · ' : '') + esc(m.naam || NAAM[m.soort] || m.soort) + '</strong> · ' + esc(m.codenaam || 'onbekend');
    if (m.taak) return gezinstaak(m, k, kop);
    if (m.voorstel) return voorstel(m, k, kop);
    if (m.bezwaar) {
      const besluit = m.maatregel || m.soort === 'gezin';
      const tekst = (m.tekst ? '<p class="stil">' + esc(m.tekst) + '</p>' : '') + '<p class="stil">Eerste besluit: ' + esc(m.bezwaar.eersteReden) +
        '</p><p class="stil">' + (m.soort === 'gezin' ? 'De ouder' : m.maatregel ? 'Het lid' : 'De maker') + ' is het er niet mee eens: ' + esc(m.bezwaar.tekst) + '</p>';
      if (m.nietVoorU) return '<div class="betaal-waarschuwing">' + kop + tekst + '<p class="stil">U nam het eerste besluit. Een andere medewerker bekijkt dit bezwaar.</p></div>';
      return '<div class="betaal-waarschuwing">' + kop + tekst + REDEN(k) + '<div class="taakrij">' +
        '<button class="knop" type="button" data-mod="' + k + '" data-besluit="terugzetten">' + (besluit ? 'Intrekken' : 'Terugzetten') + '</button>' +
        '<button class="knop stil" type="button" data-mod="' + k + '" data-besluit="weghalen">' + (besluit ? 'Blijft staan' : 'Blijft weg') + '</button></div></div>';
    }
    const knoppen = m.soort === 'persoon' || m.persoon
      ? '<button class="knop" type="button" data-mod="' + k + '" data-besluit="afgehandeld">' + (m.gezin ? 'Niet gegrond' : 'Afgehandeld') + '</button>' +
        (m.gezin ? '<button class="knop stil" type="button" data-mod="' + k + '" data-besluit="gegrond">Gegrond</button>' : '') +
        (m.heeftVerhaal ? '<button class="knop stil" type="button" data-mod="' + k + '" data-besluit="weghalen">Gegrond, verhaal weghalen</button>' : '')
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
          const vink = el.querySelector('input[data-modbetrokken="' + b.dataset.mod + '"]');
          const r = await api('moderatie/beslis', Object.assign({ soort, id, besluit: b.dataset.besluit, reden: veld ? veld.value : '', betrokken: !!(vink && vink.checked) },
            wat ? { maatregel: { soort: wat, dagen: Number(dagen) || undefined } } : {}));
          if (soort === 'gezin' || r.ouder) meld('Vastgelegd op uw naam' + (r.ouder === 'verteld' || b.dataset.besluit === 'bericht' ? '; de ouder krijgt bericht.' : r.ouder ? '. De ouder krijgt geen bericht; de taak staat in deze lijst.' : '. De ouder krijgt geen bericht.'));
          else meld('Vastgelegd op uw naam' + ((soort === 'persoon' || soort === 'vonk') && !wat ? '; de melder krijgt bericht.' : '; wie het aangaat krijgt bericht.'));
          laad(el);
        } catch (e) { b.disabled = false; meld(e.message); }
      }));
    } catch (e) { el.innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; }
  }
  return { laad };
};
