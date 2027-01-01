/* Een besluit over iets van het lid zelf, en een keer bezwaar (server/kern/moderatie-bezwaar.js).
   In de gids, want die staat op elk scherm: de melding opent `#bezwaar=<soort>.<nummer>` op het
   scherm waar het over gaat. Rauw vervolg van basis-02c. */
    function besluitGids(soort, id) {
      openGids({});
      var eigen = sheet, blok = el('section', 'bss-zaak');
      if (!eigen) return;
      blok.dataset.besluit = soort + '.' + id;
      blok.setAttribute('aria-label', 'Het besluit over uw bericht');
      eigen.insertBefore(blok, eigen.querySelector('.bss-wat'));
      function er() { return sheet === eigen && blok.isConnected; }
      function regel(kop, tekst) { if (tekst) { blok.appendChild(el('b', null, kop)); blok.appendChild(el('p', null, tekst)); } }
      function vraag(pad, extra) {
        return fetch(pad, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok() },
          body: JSON.stringify(Object.assign({ soort: soort, id: id }, extra || {})) }).then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (d) {
            if (!r.ok || !d.besluit) throw new Error(d.error || 'Dit is nu niet beschikbaar. Probeer het zo opnieuw.');
            return d.besluit;
          });
        });
      }
      /* Een besluit over het lid zelf (server/kern/moderatie-maatregel.js): wat geldt er, en tot wanneer. */
      function maatregel(b, terug) {
        var m = b.maatregel, op = function (d) { return new Date(d).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long', year: 'numeric' }); };
        blok.appendChild(el('h3', null, terug ? 'Dit besluit is ingetrokken' : b.naam));
        if (terug) return;
        if (m.soort === 'dicht' || m.account) { blok.appendChild(el('p', null, m.soort === 'dicht'
          ? 'U kunt niet plaatsen, reageren of een gesprek beginnen. Er is geen einddatum. Lezen, boeken, betalen en hulp vragen kan wel.'
          : m.uitgevoerd ? 'Uw account is beëindigd. Uw geld, facturen en lopende bestellingen blijven bereikbaar.'
            : 'Twee medewerkers besloten dit. ' + (b.bezwaar && !b.uitkomst ? 'Zolang uw bezwaar loopt, gaat uw account niet dicht.' : 'Op ' + op(m.uitvoerAt) + ' gaat uw account dicht. Uw geld, facturen en lopende bestellingen blijven bereikbaar.'))); return; }
        blok.appendChild(el('p', null, m.soort === 'beeindigen'
          ? (m.uitgevoerd ? 'Uw lidmaatschap is opgezegd en loopt tot ' + op(m.uitgevoerd) + '.'
            : 'Twee medewerkers besloten dit. ' + (b.bezwaar && !b.uitkomst ? 'Zolang uw bezwaar loopt, zeggen wij niets op.' : 'Op ' + op(m.uitvoerAt) + ' zeggen wij uw lidmaatschap op, met de gewone opzegtermijn.'))
          : !m.loopt ? 'Dit liep tot ' + op(m.tot) + ' en is voorbij.'
            : m.soort === 'schorsing' ? 'Tot ' + op(m.tot) + ' kunt u niet plaatsen, reageren of een gesprek beginnen. Lezen, boeken, betalen en hulp vragen kan wel. Daarna gaat het vanzelf weer open.'
              : 'Deze waarschuwing geldt tot ' + op(m.tot) + ' en vervalt dan vanzelf.'));
      }
      function toon(b) {
        if (!er()) return;
        blok.textContent = '';
        var terug = b.uitkomst && b.uitkomst.teruggezet;
        if (b.gezin) { // een melding over een kind; de ouder leest mee (server/kern/moderatie-gezin.js)
          blok.appendChild(el('h3', null, terug ? 'Dit besluit is ingetrokken' : b.naam));
          if (!terug) blok.appendChild(el('p', null, b.gezin.weggehaald ? 'Een medewerker haalde een verhaal van uw kind weg.' : 'De melding klopte. Er is niets weggehaald.'));
          blok.appendChild(el('p', null, 'Hulp nodig? Vraag het hieronder aan een medewerker, of kijk in de Hulpwijzer.'));
          var hulp = el('a', null, 'Hulpwijzer openen'); hulp.href = '/apps/foundation/hulpwijzer.html'; blok.appendChild(hulp);
        }
        else if (b.maatregel) maatregel(b, terug);
        else {
          blok.appendChild(el('h3', null, terug ? 'Dit staat er weer' : 'Dit is weggehaald'));
          blok.appendChild(el('p', null, b.naam + ': ' + b.tekst));
        }
        regel('Waarom', b.reden);
        if (b.bezwaar) regel('Uw bezwaar', b.bezwaar.tekst);
        if (b.uitkomst) return regel('Een andere medewerker keek opnieuw', b.uitkomst.reden);
        if (b.bezwaar) { blok.appendChild(el('p', null, 'Een andere medewerker kijkt opnieuw. U krijgt bericht.')); return; }
        if (!b.magBezwaar) return;
        var veld = el('textarea', 'bss-veld'), melding = el('p');
        veld.rows = 3; veld.maxLength = 1000; veld.setAttribute('aria-label', 'Waarom bent u het er niet mee eens?');
        veld.placeholder = 'Waarom bent u het er niet mee eens?';
        melding.setAttribute('role', 'status');
        blok.appendChild(el('p', null, 'Niet mee eens? Dan kijkt een andere medewerker opnieuw. Dit kan een keer.'));
        blok.appendChild(veld);
        var stuur = knop('bss-ja', 'Bezwaar versturen', function () {
          stuur.disabled = true;
          vraag('/api/bezwaar', { tekst: veld.value.trim() }).then(toon).catch(function (e) {
            if (er()) { stuur.disabled = false; melding.textContent = e.message; }
          });
        });
        blok.appendChild(stuur); blok.appendChild(melding);
      }
      blok.appendChild(el('p', null, 'Even ophalen…'));
      vraag('/api/bezwaar/stand').then(toon).catch(function (e) { if (er()) { blok.textContent = ''; blok.appendChild(el('p', null, e.message)); } });
    }

