(function (w) {
  'use strict';
  /* PRIVE OF OP REKENING VAN MIJN BEDRIJF. Een vraag bij het boeken, voor wie bij een bedrijf
     werkt; wie dat niet doet, ziet hier niets. Altijd Prive tot het lid zelf iets anders
     kiest, en het blijft nooit staan voor een volgende keer: zakelijk is een keuze per
     aankoop. Vlak boven de bevestigknop staat nog eens op wiens rekening het gaat.

     Of er akkoord nodig is, beslist de server (kern/aankoop). */
  const maak = (tag, klas, tekst) => { const e = document.createElement(tag); if (klas) e.className = klas; if (tekst != null) e.textContent = tekst; return e; };
  w.RTGZakelijkeKeuze = function ({ waar, api, veranderd }) {
    let lijst = [], gekozen = null, vraagNr = 0, kp = null, reden = null, zin = null;
    function veld(label, invoer) { const l = maak('label', 'ds-veldlabel', label); l.appendChild(invoer); return l; }
    function teken() {
      waar.replaceChildren(); kp = reden = zin = null;
      if (!lijst.length) return;
      waar.appendChild(maak('p', 'ds-label', 'Op wiens rekening?'));
      const chips = maak('div', 'ds-chips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Op wiens rekening?');
      for (const x of [null, ...lijst]) { const b = maak('button', 'ds-chip', x ? x.naam : 'Prive'); b.type = 'button'; b.dataset.zakelijk = x ? x.org : '';
        b.setAttribute('aria-pressed', String(gekozen === x)); b.addEventListener('click', () => { gekozen = x; teken(); veranderd(); }); chips.appendChild(b); }
      waar.appendChild(chips);
      if (!gekozen) return;
      reden = maak('input', 'ds-invoer'); reden.maxLength = 120; reden.id = 'zakReden'; reden.placeholder = 'Bijvoorbeeld een beurs of een klantbezoek';
      waar.appendChild(veld('Waarvoor is dit?', reden));
      if (gekozen.kostenplaatsen.length) {
        kp = maak('select', 'ds-invoer');
        if (!gekozen.kostenplaatsVerplicht) kp.appendChild(new Option('Geen kostenplaats', ''));
        for (const k of gekozen.kostenplaatsen) kp.appendChild(new Option(k, k));
      } else { kp = maak('input', 'ds-invoer'); kp.maxLength = 40; }
      kp.id = 'zakKp';
      waar.appendChild(veld(gekozen.kostenplaatsVerplicht ? 'Kostenplaats' : 'Kostenplaats (mag leeg blijven)', kp));
      zin = maak('p', 'ds-meta', gekozen.naam + ' betaalt en ziet deze aankoop, met uw naam, het bedrag en waarvoor hij is. ' +
        (gekozen.manager ? 'Boven het bedrag dat uw bedrijf instelde, kijkt een andere manager mee.' : gekozen.akkoordVanaf === 0 ? 'U heeft geen akkoord nodig.'
          : gekozen.akkoordVanaf == null ? 'Een manager geeft eerst akkoord; daarna gaat de aanvraag naar de verkoper.' : 'Boven het bedrag dat uw bedrijf instelde, geeft een manager eerst akkoord.'));
      waar.appendChild(zin);
    }
    return {
      /* `zaak`: waar het lid koopt; bij de eigen zaak kan het niet op rekening. */
      async open(zaak) {
        const nr = ++vraagNr; lijst = []; gekozen = null; teken();
        try { const r = await api('/api/aankoop/werkgevers', { zaak }); if (nr === vraagNr) { lijst = r.werkgevers || []; teken(); } } catch (e) { /* dan alleen prive */ }
      },
      naam: () => (gekozen ? gekozen.naam : null),
      waarde: () => (gekozen ? { org: gekozen.org, kostenplaats: kp.value.trim(), reden: reden.value.trim() } : undefined)
    };
  };
})(window);
