/* HOE U BINNENKOMT EN TERUGKOMT -- de tweede factor, het herstelnummer en het
   e-mailadres, op het scherm "Waar ben ik aanwezig" (apps/mijn-sessies.html).

   De motor stond er al (server/routes/member/tweefactor.js en
   herstelkanaal.js) en de inlog vroeg al om de code, maar geen enkel scherm kon
   hem AANZETTEN, en de bevestigingslink voor een nieuw e-mailadres kwam nergens
   uit. Dit bestand tekent alleen; de server beslist alles.

   HET GEHEIM BLIJFT OP DEZE PAGINA. De QR komt uit onze eigen codec
   (/shared/qr.js), niet van een dienst: een beeld-URL zou het geheim aan een
   vreemde geven. Het staat ook nooit in localStorage of in een adres.

   GEEN HUIDIGE GEGEVENS IN BEELD. Dit scherm draagt geen e-mailadres en geen
   nummer (test/mijn-sessies-scherm.e2e.js), dus er staat alleen dat u ze kunt
   wijzigen, niet wat ze nu zijn. */
(function (w, d) {
  'use strict';
  var M = w.RTGMijn, vak = d.getElementById('beveiliging');
  if (!M || !vak) return;
  var api = M.api, zeg = M.zeg, maak = M.maak, tekst = M.tekst;

  function kop(t) { return tekst(maak('h2'), t); }
  function kaart(titel) {
    var k = maak('div', 'sessie'), t = maak('div', 'sessiekop');
    t.appendChild(tekst(maak('span', 'titel'), titel));
    k.appendChild(t);
    return k;
  }
  var teller = 0;
  function regel(t, klas) { return tekst(maak('p', klas || 'stil'), t); }
  function knop(t, klas, doe) {
    var b = maak('button', 'knop' + (klas ? ' ' + klas : ''));
    b.type = 'button'; b.textContent = t;
    b.addEventListener('click', function () { doe(b); });
    return b;
  }
  function rij() {
    var r = maak('div', 'acties');
    for (var i = 0; i < arguments.length; i++) r.appendChild(arguments[i]);
    return r;
  }
  var WACHTWOORD = { naam: 'huidig', label: 'Huidig wachtwoord', type: 'password', vul: 'current-password' };
  var CODE = { naam: 'code', label: 'Code uit uw authenticator, of een herstelcode', vul: 'one-time-code' };

  /* Een formulier met labels, een hoofdknop en een foutregel eronder. De fout
     staat BIJ het veld en blijft staan; een melding die na vier tellen verdwijnt
     is geen antwoord op "waarom lukt dit niet". */
  function formulier(velden, knoptekst, doe, stoppen) {
    var f = maak('form'), fout = regel('', 'let weg'), invoer = {};
    fout.setAttribute('role', 'alert');
    velden.forEach(function (v) {
      var l = tekst(maak('label', 'stil'), v.label), i = maak('input');
      i.name = v.naam; i.id = 'bv' + (++teller); l.htmlFor = i.id;
      i.type = v.type || 'text'; i.required = true; i.autocomplete = v.vul || 'off';
      if (v.modus) i.inputMode = v.modus;
      invoer[v.naam] = i;
      f.appendChild(l); f.appendChild(i);
    });
    var ok = maak('button', 'knop vol'); ok.type = 'submit'; ok.textContent = knoptekst;
    f.appendChild(fout);
    f.appendChild(rij(ok, knop('Annuleer', '', stoppen || teken)));
    f.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (ok.disabled) return;
      ok.disabled = true;
      var lijf = {};
      velden.forEach(function (v) { lijf[v.naam] = invoer[v.naam].value.trim(); });
      if (invoer.huidig) lijf.huidig = invoer.huidig.value;   // een wachtwoord mag met een spatie eindigen
      var bericht = null;
      try { var r = await doe(lijf); if (r && r.body.error) bericht = r.body.error; }
      catch (x) { bericht = 'De verbinding viel weg. Er is mogelijk niets gewijzigd; kijk het na en probeer het opnieuw.'; }
      ok.disabled = false;
      if (bericht) { tekst(fout, bericht); fout.classList.remove('weg'); }
    });
    return f;
  }
  function vervang(el) {
    var plek = d.getElementById('bvTweede');
    plek.textContent = '';
    plek.appendChild(el);
    var i = el.querySelector('input'); if (i) i.focus();
  }

  function toonCodes(body) {
    var k = kaart('Uw herstelcodes');
    k.appendChild(regel(body.let, 'let'));
    var l = maak('ol'); l.id = 'bvCodes';
    body.herstelcodes.forEach(function (c) { l.appendChild(tekst(maak('li'), c)); });
    k.appendChild(l);
    k.appendChild(rij(
      knop('Kopieer', '', async function () {
        try { await navigator.clipboard.writeText(body.herstelcodes.join('\n')); zeg('Gekopieerd. Plak ze op een veilige plek.'); }
        catch (e) { zeg('Kopiëren lukte niet; schrijf ze over.'); }
      }),
      knop('Ik heb ze bewaard', 'vol', teken)));
    vervang(k);
  }

  function toonGeheim(body) {
    var k = kaart('Koppel uw authenticator');
    k.appendChild(regel(body.uitleg));
    try {
      var cv = w.RTGQRteken.teken(body.uri, { schaal: 5, ecc: 'L' });
      cv.setAttribute('role', 'img');
      cv.setAttribute('aria-label', 'QR-code voor uw authenticator-app. De sleutel staat er ook als tekst onder.');
      k.appendChild(cv);
    } catch (e) { /* zonder beeld blijft de sleutel hieronder genoeg */ }
    k.appendChild(regel('Kunt u niet scannen? Typ deze sleutel over in uw app:'));
    var s = tekst(maak('p', 'samen'), body.geheim.replace(/(.{4})(?=.)/g, '$1 ')); s.id = 'bvGeheim';
    k.appendChild(s);
    var authenticatorLink = document.createElement('a'); authenticatorLink.href = body.uri;
    authenticatorLink.className = 'stil'; authenticatorLink.textContent = 'Of open hem in de app op dit toestel';
    k.appendChild(authenticatorLink);
    k.appendChild(formulier([{ naam: 'code', label: 'De code van zes cijfers die uw app nu toont', vul: 'one-time-code', modus: 'numeric' }],
      'Zet aan', async function (lijf) {
        var r = await api('/api/mijn/tweefactor/bevestig', lijf);
        if (!r.body.error) toonCodes(r.body);
        return r;
      }));
    vervang(k);
  }

  function vraag(titel, uitleg, velden, knoptekst, pad, klaar) {
    var k = kaart(titel);
    k.appendChild(regel(uitleg));
    k.appendChild(formulier(velden, knoptekst, async function (lijf) {
      var r = await api(pad, lijf);
      if (!r.body.error) klaar(r.body);
      return r;
    }));
    vervang(k);
  }

  function tweedeKaart(stand) {
    var k = kaart(stand.aan ? 'Staat aan' : 'Staat uit');
    k.appendChild(regel(stand.aan
      ? 'Inloggen vraagt uw wachtwoord en een code. U heeft nog ' + stand.herstelcodesOver + ' van de ' + stand.herstelcodesTotaal + ' herstelcodes.'
      : 'Alleen uw wachtwoord staat tussen een ander en uw account. Met een code uit een authenticator-app erbij is een gestolen wachtwoord niet genoeg.'));
    if (stand.aan && stand.let) k.appendChild(regel(stand.let, 'let'));
    k.appendChild(stand.aan ? rij(
      knop('Nieuwe herstelcodes', '', function () {
        vraag('Nieuwe herstelcodes', 'Uw oude herstelcodes werken daarna niet meer.', [WACHTWOORD, CODE], 'Maak nieuwe codes',
          '/api/mijn/tweefactor/codes', toonCodes);
      }),
      knop('Zet uit', 'rood', function () {
        vraag('Tweestapsverificatie uitzetten', 'Daarna is uw wachtwoord weer genoeg om in te loggen.', [WACHTWOORD, CODE], 'Zet uit',
          '/api/mijn/tweefactor/uit', function (b) { zeg(b.gevolg); teken(); });
      })) : rij(knop('Zet aan', 'vol', function () {
      vraag('Tweestapsverificatie aanzetten', 'U heeft een authenticator-app nodig. Bevestig eerst dat u het bent.', [WACHTWOORD], 'Ga verder',
        '/api/mijn/tweefactor/begin', toonGeheim);
    })));
    return k;
  }

  /* De twee wegen terug. Het gevolg komt van de server en blijft staan. */
  function wijzig(titel, veld, pad) {
    var det = maak('details', 'sessie');
    det.appendChild(tekst(maak('summary'), titel));
    var uit = maak('div');
    function open() {
      uit.textContent = '';
      uit.appendChild(formulier([veld, WACHTWOORD], 'Wijzig', async function (lijf) {
        var r = await api(pad, lijf);
        if (!r.body.error) { uit.textContent = ''; uit.appendChild(regel(r.body.gevolg, 'let')); }
        return r;
      }, function () { det.open = false; }));
    }
    det.addEventListener('toggle', function () { if (det.open) open(); else uit.textContent = ''; });
    det.appendChild(uit);
    return det;
  }

  async function teken() {
    var r = await api('/api/mijn/tweefactor');
    var plek = d.getElementById('bvTweede');
    if (r.status !== 200) {            // geen eigen account of geen sessie: hier valt niets te beheren
      if (plek) { plek.textContent = ''; plek.appendChild(regel(r.body.error || 'Dit is nu niet op te halen.')); }
      return;
    }
    if (!plek) {
      vak.appendChild(kop('Tweestapsverificatie'));
      plek = maak('div'); plek.id = 'bvTweede'; vak.appendChild(plek);
      vak.appendChild(kop('Hoe u terugkomt'));
      vak.appendChild(regel('Raakt u uw wachtwoord kwijt, dan gaan de herstellink en de code hierheen. Uw huidige gegevens tonen wij op dit scherm niet.'));
      vak.appendChild(wijzig('E-mailadres wijzigen', { naam: 'email', label: 'Nieuw e-mailadres', type: 'email', vul: 'email' }, '/api/mijn/herstelkanaal/email'));
      vak.appendChild(wijzig('Telefoonnummer wijzigen', { naam: 'telefoon', label: 'Nieuw telefoonnummer', type: 'tel', vul: 'tel' }, '/api/mijn/herstelkanaal/telefoon'));
    }
    vervang(tweedeKaart(r.body));
  }

  /* DE LINK UIT DE MAIL. Hij werkt zonder sessie: hij bewijst dat iemand bij de
     nieuwe mailbox kan. Een knop en geen vanzelf, want mailprogramma's openen
     links vooraf. Het bewijs gaat meteen uit de adresbalk en de geschiedenis. */
  function mailwissel() {
    var tok = new URLSearchParams(location.search).get('mailwissel');
    if (!tok) return;
    history.replaceState(null, '', location.pathname);
    var k = kaart('Nieuw e-mailadres bevestigen'); k.id = 'bvMail';
    var uitleg = regel('Vanaf dat moment logt u in met dit adres.');
    k.appendChild(uitleg);
    var acties = rij(knop('Bevestig dit adres', 'vol', async function (b) {
      b.disabled = true;
      try {
        var r = await api('/api/mijn/herstelkanaal/email/bevestig', { token: tok });
        tekst(uitleg, r.body.error || r.body.gevolg);
        acties.remove();
      } catch (e) { b.disabled = false; tekst(uitleg, 'De verbinding viel weg. Probeer het opnieuw.'); }
    }));
    k.appendChild(acties);
    var m = d.querySelector('main'); m.insertBefore(k, m.firstChild);
  }

  mailwissel();
  teken().catch(function () { /* zonder verbinding blijft de sessielijst staan */ });
})(window, document);
