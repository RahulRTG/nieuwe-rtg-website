(function (w) {
'use strict';
/* Wat een andere vlucht doet met de rest van de reis, en wat er op de
   bestemming te regelen is. De server rekent en zoekt; dit scherm toont het, en
   een vervanger die meer kost staat pas aan als u hem zelf aanzet. */
w.RTGVluchtGevolgen = function (c) {
  const { $, esc, api, meld, datum, euro, knop, kaart, kies, blijf } = c;
  const KOP = { zelf: 'Dit moet u zelf regelen', keuze: 'RTG kan dit regelen, maar het kost meer', 'gaat-mee': 'RTG regelt dit na uw akkoord', nakijken: 'Kijk dit na', klopt: 'Dit blijft goed' };
  /* De dag en de klok uit dezelfde tijdzone: een rit om half een hoort bij de nieuwe dag. */
  const dagVan = at => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date(at));
  const dagTijd = at => datum(dagVan(at)) + ' ' + new Intl.DateTimeFormat(document.documentElement.lang || 'nl', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }).format(new Date(at)) + ' (NL-tijd)';
  const dagen = x => datum(x.van) + (x.tijd ? ' ' + esc(x.tijd) : '') + (x.tot ? ' tot ' + datum(x.tot) : '');
  const wanneer = r => (r.naarAt ? dagTijd(r.van) + ' wordt ' + dagTijd(r.naarAt) : !r.van ? '' : r.van.length > 10 ? dagTijd(r.van) : dagen(r));
  let LIJST = 0;   // er kunnen twee lijsten tegelijk openstaan; elk vinkje hoort bij de zijne
  const rij = (r, i) => {
    const v = r.vervang, meer = v ? v.totaal - v.was : 0;
    return '<li class="ds-lijst__rij"><span>' + (v ? '<input type="checkbox" data-gv="' + i + '" id="gv' + LIJST + '-' + i + '"' + (meer > 0 ? '' : ' checked') + '>' : '') + '</span><' + (v ? 'label for="gv' + LIJST + '-' + i + '"' : 'span') + '><span class="ds-lijst__titel">' + esc(r.titel) + '</span>' +
      '<span class="ds-lijst__tekst">' + wanneer(r) + '</span>' + (v ? '<span class="ds-lijst__tekst">Wordt: ' + esc(v.titel) + ' · ' + dagen(v) + (v.totaal ? ' · ' + euro(v.totaal) + (meer ? ' (' + (meer > 0 ? '+' : '−') + euro(Math.abs(meer)) + ')' : '') : '') + '</span>' : '') +
      '<span class="ds-lijst__tekst">' + esc(r.uitleg) + (r.kosten ? ' Kosten: ' + euro(r.kosten) + '.' : '') + '</span></' + (v ? 'label' : 'span') + '><span>' + (r.link && ['zelf', 'nakijken'].includes(r.uitkomst) ? '<a class="ds-knop ds-knop--stil" href="' + esc(r.link) + '" aria-label="Open ' + esc(r.titel) + '">Open</a>' : '') + '</span></li>';
  };
  function html(g) {
    if (!g) return '';
    LIJST++;
    const regels = g.regels.map((r, i) => [r, i]);
    return Object.keys(KOP).map(k => { const deel = regels.filter(x => x[0].uitkomst === k); return deel.length ? '<p class="ds-kaart__titel">' + KOP[k] + '</p><ul class="ds-lijst" data-gevolg="' + k + '">' + deel.map(x => rij(x[0], x[1])).join('') + '</ul>' : ''; }).join('') +
      (g.stil.length ? '<p class="ds-meta">Dit konden we nu niet lezen: ' + esc(g.stil.join(', ')) + '. Kijk dat zelf na.</p>' : '') +
      (g.bijkomend ? '<p class="ds-detail__status">Kosten voor uw vervoer: ' + euro(g.bijkomend) + '</p>' : '');
  }
  const keuzes = (vak, g) => [...vak.querySelectorAll('[data-gv]')].filter(x => x.checked).map(x => g.regels[Number(x.dataset.gv)].vervang);
  const GEDAAN = { verplaats: 'Uw vlucht is gewijzigd.', 'verplaats-terug': 'Uw terugreis is gewijzigd.', 'terug-erbij': 'Uw terugreis staat erbij.', 'terug-weg': 'Uw terugreis is geannuleerd.', 'reiziger-weg': 'De reiziger is afgemeld.', annuleer: 'Uw order is geannuleerd.' };
  function verslag(r, wens) {
    const v = r.vervoer || { verzet: 0, mislukt: [] }, h = r.vervangen || { gevraagd: [], hersteld: [], mislukt: [] };
    return (GEDAAN[wens.soort + (wens.soort === 'verplaats' && wens.richting === 'terug' ? '-terug' : '')] || 'Uw order is gewijzigd.') + (h.gevraagd.length ? ' Aangevraagd: ' + h.gevraagd.join('; ') + '.' : '') + (h.hersteld.length ? ' Dit blijft zoals het was: ' + h.hersteld.join('; ') + '.' : '') + (v.mislukt.length || h.mislukt.length ? ' Niet gelukt: ' + v.mislukt.concat(h.mislukt).join(' ') : '');
  }

  /* ---- op de bestemming: alleen wat er echt is ---- */
  const VRAAG = {
    tafel: (x, t, n) => ['/api/reserveer', { supplierCode: x.code, datum: x.datum, tijd: t, personen: n }],
    club: (x, t, n) => ['/api/event/rsvp', { supplierCode: x.code, eventId: x.id, qty: n }],
    shopping: (x, t) => ['/api/booking/request', { supplierCode: x.code, serviceId: x.id, date: x.datum, time: t }],
    verblijf: (x, t, n) => ['/api/verblijf', { supplierCode: x.code, roomId: x.id, aankomst: x.datum, vertrek: x.tot, personen: n }]
  };
  VRAAG.wellness = VRAAG.shopping;
  /* Viel het antwoord weg, dan ligt de aanvraag er misschien al. Tikt u nog eens, dan gaat
     dezelfde sleutel mee en geeft de server het eerste antwoord, en geen tweede aanvraag.
     Dat antwoord is van toen: de zaak kan intussen nee gezegd hebben. Dan staat er dus niet
     dat het nu is aangevraagd. Wie het daarna nog eens vraagt, doet een nieuwe aanvraag. */
  const open = {};
  async function stuur(v, klaar = 'Aangevraagd; de zaak bevestigt.') {
    const wat = JSON.stringify(v), idem = open[wat] = open[wat] || w.RTGIdem('aanvraag');
    try { const r = await api(v[0], Object.assign({ idem }, v[1])); delete open[wat]; if (r.reservering) await w.RTGTafelVooraf.betaal(api, r.reservering); return r.herhaald ? 'Deze aanvraag deed u al. Kijk bij Mijn reizen hoe het ervoor staat.' : klaar; } catch (e) {
      if (e.onbekend) e.message = 'Er kwam geen antwoord. Misschien is het toch gelukt: kijk eerst bij Mijn reizen voordat u iets anders aanvraagt.'; else delete open[wat];
      if (e.data && e.data.code === 'BEVESTIG_AANBETALING') return stuur([v[0], Object.assign({}, v[1], { aanbetalingCenten: w.RTGTafelVooraf.akkoord(e) })], 'Vooraf betaald en aangevraagd; de zaak bevestigt.');
      throw e; }
  }
  async function aanbod(vak, reis) {
    const mijn = vak.beurt = (vak.beurt || 0) + 1; blijf();   // vraagt u het nog eens, dan telt het laatste
    let r; try { r = await api('/api/mob/heelreis/aanbod', reis); } catch (x) { meld(x.message); return; }
    if (mijn !== vak.beurt) return;
    if (!r.soorten.length && !r.stil.length) { vak.innerHTML = ''; meld('Er is op deze dagen niets te regelen in ' + reis.stad + '.'); return; }
    const items = r.soorten.flatMap(s => s.items);
    const id = 'ab' + (++LIJST) + '-'; let n = -1;
    vak.innerHTML = '<section data-aanbod>' + r.soorten.map(s => '<h3 class="ds-kaart__titel">' + esc(s.label) + '</h3><ul class="ds-lijst">' + s.items.map(x => {
      n++; const kan = x.regel === 'vraag';
      return '<li class="ds-lijst__rij"><span>' + (kan ? '<input type="checkbox" id="' + id + n + '" data-ab="' + n + '">' : '') + '</span><span><' + (kan ? 'label for="' + id + n + '"' : 'span') + ' class="ds-lijst__titel">' + esc(x.titel + ' bij ' + x.zaak) + '</' + (kan ? 'label' : 'span') + '><span class="ds-lijst__tekst">' + datum(x.datum) + (x.prijs ? ' · ' + euro(x.prijs) : '') + '</span>' +
        (kan && x.tijden.length > 1 ? '<select class="ds-veld__invoer" data-abt="' + n + '" aria-label="Tijd voor ' + esc(x.titel + ' bij ' + x.zaak) + '">' + x.tijden.map(t => '<option>' + esc(t) + '</option>').join('') + '</select>' : x.tijden.length ? '<span class="ds-lijst__tekst">' + esc(x.tijden[0]) + '</span>' : '') +
        '<span class="ds-lijst__tekst" data-abs="' + n + '" aria-live="polite"></span></span><span>' + (kan ? '' : '<a class="ds-knop ds-knop--stil" href="' + esc(x.link) + '" aria-label="Open ' + esc(x.titel + ' bij ' + x.zaak) + '">Open</a>') + '</span></li>'; }).join('') + '</ul>').join('') +
      (r.stil.length ? '<p class="ds-meta">Dit konden we nu niet lezen: ' + esc(r.stil.join(', ')) + '.</p>' : '') +
      (items.some(x => x.regel === 'vraag') ? knop('Vraag gekozen aan', 'data-ab-ja', 'primair') + '<p class="ds-meta">Elke zaak bevestigt zelf. Vraagt een restaurant vooraf een bedrag, dan ziet u dat eerst.</p>' : '') + '</section>';
    const lijst = vak.firstElementChild, ja = lijst.querySelector('[data-ab-ja]');
    if (ja) ja.addEventListener('click', async () => {
      ja.disabled = true; const klaar = [];
      for (const b of lijst.querySelectorAll('[data-ab]:checked:not(:disabled)')) {
        const i = b.dataset.ab, x = items[i], t = lijst.querySelector('[data-abt="' + i + '"]'), v = VRAAG[x.soort](x, t ? t.value : x.tijden[0], r.personen);
        let tekst; try { tekst = await stuur(v, x.soort === 'club' ? 'U staat op de gastenlijst.' : undefined); b.disabled = true; } catch (e) { tekst = (e.onbekend ? '' : 'Niet gelukt: ') + e.message; }
        lijst.querySelector('[data-abs="' + i + '"]').textContent = tekst; klaar.push(x.zaak + ': ' + tekst);
      }
      if (!lijst.isConnected && klaar.length) meld(klaar.join(' '));   // er staat al een nieuwe lijst
      ja.disabled = false;
    });
  }
  /* Na een nee van een zaak: iets anders op dezelfde dagen, langs dezelfde weg. */
  const vraagAnders = (d, o) => { const [code, id] = o.keuze.split(':'), v = VRAAG[d.soort]({ code, id, datum: o.van, tot: o.tot }, o.tijd, d.personen); return stuur(v); };
  return { html, keuzes, verslag, aanbod, vraagAnders };
};
})(window);
