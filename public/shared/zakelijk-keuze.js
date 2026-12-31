(function (w) {
  'use strict';
  /* PRIVE OF OP REKENING VAN MIJN BEDRIJF. Een vraag bij het boeken, voor wie bij een bedrijf
     werkt; wie dat niet doet, ziet hier niets. Altijd Prive tot het lid zelf iets anders
     kiest, en het blijft nooit staan voor een volgende keer: zakelijk is een keuze per
     aankoop. Vlak boven de bevestigknop staat nog eens op wiens rekening het gaat.

     Of er akkoord nodig is en of de verkoper dit bedrijf op rekening laat kopen, beslist de
     server (kern/aankoop). */
  const maak = (tag, klas, tekst) => { const e = document.createElement(tag); if (klas) e.className = klas; if (tekst != null) e.textContent = tekst; return e; };
  /* `knoppen: false`: het scherm heeft zelf al een rij keuzes (hoe betaal je) en zet de
     bedrijven daarin; hier staan dan alleen de vragen erbij. `klas`: de namen van de velden
     op een scherm dat het RTG Design System nog niet draagt. */
  w.RTGZakelijkeKeuze = function ({ waar, api, veranderd, knoppen = true, klas = { veld: 'ds-veldlabel', invoer: 'ds-invoer', tekst: 'ds-meta' } }) {
    let lijst = [], bij = null, gekozen = null, vraagNr = 0, kp = null, reden = null, zin = null;
    function veld(label, invoer) { const l = maak('label', klas.veld, label); l.appendChild(invoer); return l; }
    function teken() {
      waar.replaceChildren(); kp = reden = zin = null;
      if (!lijst.length) return;
      if (knoppen) chipsErbij();
      if (!gekozen) return;
      vragen();
    }
    function chipsErbij() {
      waar.appendChild(maak('p', 'ds-label', 'Op wiens rekening?'));
      const chips = maak('div', 'ds-chips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Op wiens rekening?');
      for (const x of [null, ...lijst]) { const b = maak('button', 'ds-chip', x ? x.naam : 'Prive'); b.type = 'button'; b.dataset.zakelijk = x ? x.org : '';
        b.setAttribute('aria-pressed', String(gekozen === x)); b.addEventListener('click', () => { gekozen = x; teken(); veranderd(); }); chips.appendChild(b); }
      waar.appendChild(chips);
    }
    /* De verkoper kiest per bedrijf of kopen op rekening mag. */
    function geenRekening() {
      const s = gekozen.opRekening;
      waar.appendChild(maak('p', klas.tekst, s === 'gevraagd' ? 'De verkoper besliste nog niet of ' + gekozen.naam + ' op rekening mag kopen. U krijgt bericht. Kiest u Prive, dan kunt u nu al kopen.'
        : s === 'nee' || s === 'ingetrokken' ? 'Deze verkoper verkoopt niet op rekening aan ' + gekozen.naam + '. U kunt wel prive kopen.'
          : gekozen.naam + ' kocht hier nog niet op rekening. De verkoper moet dat eerst goedvinden. U kunt wel prive kopen.'));
      if (!gekozen.kanVragen) return;
      const b = maak('button', klas.knop || 'ds-knop ds-knop--stil', 'Vraag het de verkoper'); b.type = 'button'; b.id = 'zakVraag';
      b.addEventListener('click', async () => {
        b.disabled = true;
        try { const r = await api('/api/aankoop/toestemming', { org: gekozen.org, zaak: bij }); gekozen.opRekening = r.stand; gekozen.kanVragen = false; teken(); }
        catch (e) { b.disabled = false; waar.appendChild(maak('p', klas.tekst, e.message)); }
      });
      waar.appendChild(b);
    }
    function vragen() {
      if (gekozen.opRekening && gekozen.opRekening !== 'ja') return geenRekening();
      reden = maak('input', klas.invoer); reden.maxLength = 120; reden.id = 'zakReden'; reden.placeholder = 'Bijvoorbeeld een beurs of een klantbezoek';
      waar.appendChild(veld('Waarvoor is dit?', reden));
      if (gekozen.kostenplaatsen.length) {
        kp = maak('select', klas.invoer);
        if (!gekozen.kostenplaatsVerplicht) kp.appendChild(new Option('Geen kostenplaats', ''));
        for (const k of gekozen.kostenplaatsen) kp.appendChild(new Option(k, k));
      } else { kp = maak('input', klas.invoer); kp.maxLength = 40; }
      kp.id = 'zakKp';
      waar.appendChild(veld(gekozen.kostenplaatsVerplicht ? 'Kostenplaats' : 'Kostenplaats (mag leeg blijven)', kp));
      zin = maak('p', klas.tekst, gekozen.naam + ' betaalt en ziet deze aankoop, met de naam van wie hem doet, het bedrag en waarvoor hij is. ' +
        (gekozen.manager ? 'Boven het bedrag dat het bedrijf instelde, kijkt een andere manager mee.' : gekozen.akkoordVanaf === 0 ? 'Er is geen akkoord nodig.'
          : gekozen.akkoordVanaf == null ? 'Een manager geeft eerst akkoord; daarna gaat de aanvraag naar de verkoper.' : 'Boven het bedrag dat het bedrijf instelde, geeft een manager eerst akkoord.'));
      waar.appendChild(zin);
    }
    return {
      /* `zaak`: waar het lid koopt; bij de eigen zaak kan het niet op rekening. */
      async open(zaak) {
        const nr = ++vraagNr; bij = zaak; lijst = []; gekozen = null; teken();
        try { const r = await api('/api/aankoop/werkgevers', { zaak }); if (nr === vraagNr) { lijst = r.werkgevers || []; teken(); } } catch (e) { /* dan alleen prive */ }
      },
      lijst: () => lijst,
      kies(org) { const x = lijst.find(l => l.org === org) || null; if (x !== gekozen) { gekozen = x; teken(); } },
      naam: () => (gekozen ? gekozen.naam : null),
      waarde: () => (gekozen ? { org: gekozen.org, kostenplaats: kp ? kp.value.trim() : '', reden: reden ? reden.value.trim() : '' } : undefined)
    };
  };
})(window);
