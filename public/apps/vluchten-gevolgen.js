(function (w) {
'use strict';
/* Wat een andere vlucht doet met de rest van de reis, en wat er op de
   bestemming te regelen is. De server rekent en zoekt; dit scherm toont het, en
   een vervanger die meer kost staat pas aan als u hem zelf aanzet. */
w.RTGVluchtGevolgen = function (c) {
  const { $, esc, api, meld, datum, euro, knop, kaart, kies } = c;
  const KOP = { zelf: 'Dit moet u zelf regelen', keuze: 'RTG kan dit regelen, maar het kost meer', 'gaat-mee': 'RTG regelt dit na uw akkoord', nakijken: 'Kijk dit na', klopt: 'Dit blijft goed' };
  const dagTijd = at => datum(at.slice(0, 10)) + ' ' + new Intl.DateTimeFormat(document.documentElement.lang || 'nl', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }).format(new Date(at));
  const wanneer = r => (r.naarAt ? dagTijd(r.van) + ' wordt ' + dagTijd(r.naarAt) : !r.van ? '' : r.van.length > 10 ? dagTijd(r.van) : datum(r.van) + (r.tijd ? ' ' + esc(r.tijd) : ''));
  const rij = (r, i) => {
    const v = r.vervang, meer = v ? v.totaal - v.was : 0;
    return '<li class="ds-lijst__rij"><span>' + (v ? '<input type="checkbox" data-gv="' + i + '" id="gv' + i + '"' + (meer > 0 ? '' : ' checked') + '>' : '') + '</span><' + (v ? 'label for="gv' + i + '"' : 'span') + '><span class="ds-lijst__titel">' + esc(r.titel) + '</span>' +
      '<span class="ds-lijst__tekst">' + wanneer(r) + '</span>' + (v ? '<span class="ds-lijst__tekst">Wordt: ' + esc(v.titel) + ' · ' + datum(v.van) + (v.tijd ? ' ' + esc(v.tijd) : '') + (v.totaal ? ' · ' + euro(v.totaal) + (meer ? ' (' + (meer > 0 ? '+' : '−') + euro(Math.abs(meer)) + ')' : '') : '') + '</span>' : '') +
      '<span class="ds-lijst__tekst">' + esc(r.uitleg) + (r.kosten ? ' Kosten: ' + euro(r.kosten) + '.' : '') + '</span></' + (v ? 'label' : 'span') + '><span>' + (r.link && r.uitkomst === 'zelf' ? '<a class="ds-knop ds-knop--stil" href="' + esc(r.link) + '" aria-label="Open ' + esc(r.titel) + '">Open</a>' : '') + '</span></li>';
  };
  function html(g) {
    if (!g) return '';
    const regels = g.regels.map((r, i) => [r, i]);
    return Object.keys(KOP).map(k => { const deel = regels.filter(x => x[0].uitkomst === k); return deel.length ? '<p class="ds-kaart__titel">' + KOP[k] + '</p><ul class="ds-lijst" data-gevolg="' + k + '">' + deel.map(x => rij(x[0], x[1])).join('') + '</ul>' : ''; }).join('') +
      (g.stil.length ? '<p class="ds-meta">Dit konden we nu niet lezen: ' + esc(g.stil.join(', ')) + '. Kijk dat zelf na.</p>' : '') +
      (g.bijkomend ? '<p class="ds-detail__status">Kosten voor uw vervoer: ' + euro(g.bijkomend) + '</p>' : '');
  }
  const keuzes = (vak, g) => [...vak.querySelectorAll('[data-gv]')].filter(x => x.checked).map(x => g.regels[Number(x.dataset.gv)].vervang);
  function verslag(r) {
    const v = r.vervoer || { verzet: 0, mislukt: [] }, h = r.vervangen || { gevraagd: [], mislukt: [] };
    return 'Uw vlucht is gewijzigd.' + (h.gevraagd.length ? ' Aangevraagd: ' + h.gevraagd.join('; ') + '.' : '') + (v.mislukt.length || h.mislukt.length ? ' Niet gelukt: ' + v.mislukt.concat(h.mislukt).join(' ') : '');
  }

  /* ---- op de bestemming: alleen wat er echt is ---- */
  const VRAAG = {
    tafel: (x, t, n) => ['/api/reserveer', { supplierCode: x.code, datum: x.datum, tijd: t, personen: n }],
    club: (x, t, n) => ['/api/event/rsvp', { supplierCode: x.code, eventId: x.id, qty: n }],
    shopping: (x, t) => ['/api/booking/request', { supplierCode: x.code, serviceId: x.id, date: x.datum, time: t }],
    verblijf: (x, t, n) => ['/api/verblijf', { supplierCode: x.code, roomId: x.id, aankomst: x.datum, vertrek: x.tot, personen: n }]
  };
  VRAAG.wellness = VRAAG.shopping;
  async function aanbod(vak, reis) {
    let r; try { r = await api('/api/mob/heelreis/aanbod', reis); } catch (x) { meld(x.message); return; }
    if (!r.soorten.length && !r.stil.length) { vak.innerHTML = ''; meld('Er is op deze dagen niets te regelen in ' + reis.stad + '.'); return; }
    const items = r.soorten.flatMap(s => s.items);
    let n = -1;
    vak.innerHTML = '<section data-aanbod>' + r.soorten.map(s => '<h3 class="ds-kaart__titel">' + esc(s.label) + '</h3><ul class="ds-lijst">' + s.items.map(x => {
      n++; const kan = x.regel === 'vraag';
      return '<li class="ds-lijst__rij"><span>' + (kan ? '<input type="checkbox" id="ab' + n + '" data-ab="' + n + '">' : '') + '</span><span><' + (kan ? 'label for="ab' + n + '"' : 'span') + ' class="ds-lijst__titel">' + esc(x.titel) + '</' + (kan ? 'label' : 'span') + '><span class="ds-lijst__tekst">' + esc(x.zaak) + ' · ' + datum(x.datum) + (x.prijs ? ' · ' + euro(x.prijs) : '') + '</span>' +
        (kan && x.tijden.length > 1 ? '<select class="ds-veld__invoer" data-abt="' + n + '" aria-label="Tijd voor ' + esc(x.titel) + '">' + x.tijden.map(t => '<option>' + esc(t) + '</option>').join('') + '</select>' : x.tijden.length ? '<span class="ds-lijst__tekst">' + esc(x.tijden[0]) + '</span>' : '') +
        '<span class="ds-lijst__tekst" data-abs="' + n + '" aria-live="polite"></span></span><span>' + (kan ? '' : '<a class="ds-knop ds-knop--stil" href="' + esc(x.link) + '">Open</a>') + '</span></li>'; }).join('') + '</ul>').join('') +
      (r.stil.length ? '<p class="ds-meta">Dit konden we nu niet lezen: ' + esc(r.stil.join(', ')) + '.</p>' : '') +
      (items.some(x => x.regel === 'vraag') ? knop('Vraag gekozen aan', 'data-ab-ja', 'primair') + '<p class="ds-meta">Elke zaak bevestigt zelf. Aanvragen kost nu niets.</p>' : '') + '</section>';
    const ja = vak.querySelector('[data-ab-ja]');
    if (ja) ja.addEventListener('click', async () => {
      ja.disabled = true;
      for (const b of vak.querySelectorAll('[data-ab]:checked:not(:disabled)')) {
        const i = b.dataset.ab, x = items[i], t = vak.querySelector('[data-abt="' + i + '"]'), v = VRAAG[x.soort](x, t ? t.value : x.tijden[0], r.personen);
        let tekst; try { await api(v[0], v[1]); tekst = x.soort === 'club' ? 'U staat op de gastenlijst.' : 'Aangevraagd; de zaak bevestigt.'; b.disabled = true; } catch (e) { tekst = 'Niet gelukt: ' + e.message; }
        vak.querySelector('[data-abs="' + i + '"]').textContent = tekst;
      }
      ja.disabled = false;
    });
  }
  /* Na een nee van een zaak: iets anders op dezelfde dagen, langs dezelfde weg. */
  const vraagAnders = (d, o) => { const [code, id] = o.keuze.split(':'), v = VRAAG[d.soort]({ code, id, datum: o.van, tot: o.tot }, o.tijd, d.personen); return api(v[0], v[1]); };
  return { html, keuzes, verslag, aanbod, vraagAnders };
};
})(window);
