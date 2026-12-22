(function (w) {
'use strict';
/* Een order op het scherm: de heenreis, de terugreis, en wat u eraan kunt
   veranderen. Een wijziging gaat in twee stappen: eerst het voorstel van de
   server, daarna pas uw akkoord. Dit bestand rekent niets uit. */
w.RTGOrderKaart = function (c) {
  const { esc, api, meld, datum, euro, knop, kaart, kies, herlaad, verbinding, GEVOLG } = c;
  const STAND = { actief: 'actief', geannuleerd: 'geannuleerd', 'vlucht-vervallen': 'uw vlucht gaat niet door', 'overstap-gemist': 'uw overstap wordt te kort' };
  const mis = s => s === 'vlucht-vervallen' || s === 'overstap-gemist';
  const optie = a => '<option value="' + esc(a.id) + '">' + (a.nieuw.eerste ? '' : 'Vanaf ' + esc(a.nieuw.van) + ': ') + datum(a.nieuw.datum) + ' · ' + esc(a.nieuw.tijd) + ' · ' + esc(a.nummer) + (a.overstappen ? ' · ' + verbinding.overstappen(a.overstappen) : '') + '</option>';

  /* Een andere vlucht kiezen, voor een richting. */
  function anders(o, richting) {
    const terug = richting === 'terug', lijst = terug ? o.terugAlternatieven : o.alternatieven, stand = terug ? o.terugStatus : o.status;
    if (lijst.length) return kies(mis(stand) ? 'Omboeken naar' : terug ? 'Andere terugreis' : 'Andere vlucht', 'data-or-naar="' + richting + '"', lijst.map(optie).join('')) + knop(terug ? 'Bekijk deze terugreis' : 'Bekijk deze vlucht', 'data-or-wens="verplaats" data-richting="' + richting + '"', mis(stand) ? 'primair' : 'stil');
    return mis(stand) ? '<p class="ds-meta">We zien nu geen andere vlucht waar iedereen op past. De balie van de airline helpt u verder.</p>' : '';
  }
  function deel(vb, o, personen) {
    const terug = vb === o.terug, stand = terug ? o.terugStatus : o.status;
    return '<h4 class="ds-kaart__titel">' + (terug ? 'Terug' : 'Heen') + '</h4><p class="ds-meta">' + verbinding.kort(vb) + '</p>' + (mis(stand) ? '<p class="ds-detail__status">' + STAND[stand] + '</p>' : '') + (vb.overstappen || mis(stand) ? verbinding.lijst(vb, personen) : '');
  }
  function html(o) {
    const v = o.vlucht || {}, actief = o.status !== 'geannuleerd', levend = o.reizigers.filter(r => !r.weg), n = levend.length;
    let h = '<p class="ds-label">Order · ' + esc(v.nummer) + '</p><h3 class="ds-kaart__titel">' + esc(v.bestemming) + (o.terug ? ' en terug' : '') + '</h3><p class="ds-meta">' + datum(v.datum) + ' · ' + esc(v.tijd) + ' · ' + n + (n === 1 ? ' reiziger' : ' reizigers') + ' · ' + euro(o.totaal) + '</p><p class="ds-detail__status">' + (STAND[o.status] || esc(o.status)) + '</p><p class="ds-meta">' + esc(o.betaling) + '</p>';
    if (actief) {
      if (o.heen && (o.heen.overstappen || o.terug)) h += deel(o.heen, o, n);
      h += anders(o, 'heen');
      if (o.terug) h += deel(o.terug, o, n) + anders(o, 'terug') + knop('Terugreis annuleren', 'data-or-wens="terug-weg"');
      else if (o.terugOpties.length) h += kies('Ook terug?', 'data-or-naar="erbij"', o.terugOpties.map(optie).join('')) + knop('Bekijk deze terugreis', 'data-or-wens="terug-erbij"');
      if (n > 1) h += kies('Iemand gaat niet mee', 'data-or-nr', levend.map(r => '<option value="' + r.nr + '">Reiziger ' + r.nr + '</option>').join('')) + knop('Afmelden', 'data-or-wens="reiziger-weg"');
      h += knop('Order annuleren', 'data-or-wens="annuleer"');
    }
    return '<div data-order="' + esc(o.id) + '">' + kaart(h) + '</div>';
  }
  function voorstelKaart(p) {
    const naar = p.naar && esc(p.naar.nummer) + (p.naar.nieuw.eerste ? '' : ', vanaf ' + esc(p.naar.nieuw.van)) + ' op ' + datum(p.naar.nieuw.datum) + ' om ' + esc(p.naar.nieuw.tijd);
    const per = p.terug && p.terug.per.length > 1 ? '<ul class="ds-lijst" data-terug-per>' + p.terug.per.map(x => '<li class="ds-lijst__rij"><span></span><span><span class="ds-lijst__titel">' + esc(x.nummer) + '</span><span class="ds-lijst__tekst">' +
      ['terug ' + euro(x.zeker), x.kwijt ? 'niet terug ' + euro(x.kwijt) : '', x.onbekend ? 'nog niet bekend ' + euro(x.onbekend) : ''].filter(Boolean).join(' · ') + '</span></span><span></span></li>').join('') + '</ul>' : '';
    const titel = { verplaats: 'Naar ' + naar, 'terug-erbij': 'Terug met ' + naar, 'terug-weg': 'De terugreis annuleren', annuleer: 'De hele order annuleren', 'reiziger-weg': 'Reiziger ' + p.reizigers[0] + ' afmelden' }[p.soort];
    return kaart('<p class="ds-label">Voorstel · er is nog niets gewijzigd</p><h3 class="ds-kaart__titel">' + titel + '</h3><p class="ds-meta">Was ' + euro(p.oudTotaal) + ', wordt ' + euro(p.nieuwTotaal) + '</p>' +
      (p.toelichting ? '<p class="ds-meta">' + esc(p.toelichting) + '</p>' : '') + per + (p.naar && p.naar.overstappen ? verbinding.lijst(p.naar) : '') + GEVOLG.html(p.gevolgen) +
      '<p class="ds-meta">' + esc(p.betaling) + '</p>' + knop('Akkoord, wijzig', 'data-or-ja', 'primair') + knop('Laat zoals het is', 'data-or-nee'));
  }
  function koppel(vak, o) {
    verbinding.koppel(vak, GEVOLG.aanbod);
    vak.querySelectorAll('[data-or-wens]').forEach(b => b.addEventListener('click', async () => {
      const wens = { id: o.id, soort: b.dataset.orWens };
      if (wens.soort === 'verplaats') { wens.richting = b.dataset.richting; wens.vluchtId = vak.querySelector('[data-or-naar="' + wens.richting + '"]').value; }
      if (wens.soort === 'terug-erbij') wens.vluchtId = vak.querySelector('[data-or-naar="erbij"]').value;
      if (wens.soort === 'reiziger-weg') wens.nr = Number(vak.querySelector('[data-or-nr]').value);
      let p; try { p = (await api('/api/member/vluchten/order/voorstel', wens)).voorstel; } catch (x) { meld(x.message); return; }
      vak.innerHTML = voorstelKaart(p);
      const idem = w.RTGIdem('orderwijziging'), ja = vak.querySelector('[data-or-ja]');
      vak.querySelector('[data-or-nee]').addEventListener('click', herlaad);
      ja.addEventListener('click', async () => {
        ja.disabled = true;
        try { meld(GEVOLG.verslag(await api('/api/member/vluchten/order/wijzig', Object.assign({ versie: p.versie, verschil: p.verschil, bijkomend: p.gevolgen.bijkomend, vervang: GEVOLG.keuzes(vak, p.gevolgen), idem }, wens)))); } catch (x) { meld(x.message); }
        herlaad();
      });
      ja.focus();
    }));
  }
  return { html, koppel };
};
})(window);
