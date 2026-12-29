(function (w) {
'use strict';
/* Een order op het scherm: de heenreis, de terugreis, en wat u eraan kunt
   veranderen. Een wijziging gaat in twee stappen: eerst het voorstel van de
   server, daarna pas uw akkoord, met het kenmerk van precies dat voorstel. Dit
   bestand rekent niets uit. */
w.RTGOrderKaart = function (c) {
  const { esc, api, meld, datum, euro, knop, kaart, kies, herlaad, ververs, verbinding, GEVOLG, blijf } = c;
  const STAND = { actief: 'actief', geannuleerd: 'geannuleerd', 'vlucht-vervallen': 'uw reis gaat niet door zoals geboekt', 'overstap-gemist': 'uw overstap wordt te kort', 'terugreis-gemist': 'u landt te laat voor uw terugreis' };
  const uur = (t, nl) => esc(t) + (nl ? ' (NL-tijd)' : '');
  const mis = s => ['vlucht-vervallen', 'overstap-gemist', 'terugreis-gemist'].includes(s);
  const optie = (a, prijs) => '<option value="' + esc(a.id) + '">' + (a.nieuw.eerste ? '' : 'Vanaf ' + esc(a.nieuw.van) + ': ') + datum(a.nieuw.datum) + ' · ' + uur(a.nieuw.tijd, a.nieuw.nlTijd) + ' · ' + esc(a.nummer) + (a.overstappen ? ' · ' + verbinding.overstappen(a.overstappen) : '') + (prijs ? ' · ' + euro(a.prijs) : '') + '</option>';

  /* Een andere vlucht kiezen, voor een richting. */
  function anders(o, richting) {
    const terug = richting === 'terug', lijst = terug ? o.terugAlternatieven : o.alternatieven, stand = terug ? o.terugStatus : o.status;
    if (lijst.length) return kies(mis(stand) ? 'Omboeken naar' : terug ? 'Andere terugreis' : 'Andere vlucht', 'data-or-naar="' + richting + '"', lijst.map(a => optie(a)).join('')) + knop(terug ? 'Bekijk deze terugreis' : 'Bekijk deze vlucht', 'data-or-wens="verplaats" data-richting="' + richting + '"', mis(stand) || o.eerstTerug ? 'primair' : 'stil');
    const uitleg = !mis(stand) ? (o.balie.includes(richting) ? 'Er is al iemand ingecheckt. Een andere vlucht kiezen kan alleen aan de balie.' : '')
      : o.eerstTerug ? 'Bij uw terugreis past nu geen andere heenreis. Kies hieronder eerst een latere terugreis; daarna ziet u hier de vluchten die passen.' : 'We zien nu niets anders waar iedereen op past. De vervoerder helpt u verder.';
    return uitleg ? '<p class="ds-meta">' + uitleg + '</p>' : '';
  }
  function deel(vb, o, personen) {
    const terug = vb === o.terug, stand = terug ? o.terugStatus : o.status;
    return '<h4 class="ds-kaart__titel">' + (terug ? 'Terug' : 'Heen') + '</h4><p class="ds-meta">' + (terug ? esc(vb.nummer) + ' · ' : '') + verbinding.kort(vb) + '</p>' + (mis(stand) ? '<p class="ds-detail__status">' + STAND[stand] + '</p>' : '') + (vb.overstappen || mis(stand) ? verbinding.lijst(vb, personen) : '');
  }
  function html(o) {
    const v = o.vlucht || {}, actief = o.status !== 'geannuleerd', levend = o.reizigers.filter(r => !r.weg), n = levend.length;
    let h = '<p class="ds-label">Order · ' + esc(v.nummer) + '</p><h3 class="ds-kaart__titel">' + esc(v.bestemming) + (o.terug ? ' en terug' : '') + '</h3><p class="ds-meta">' + datum(v.datum) + ' · ' + uur(v.tijd, o.heen && o.heen.delen[0].vertrek.nlTijd) + ' · ' + n + (n === 1 ? ' reiziger' : ' reizigers') + ' · ' + euro(o.totaal) + '</p><p class="ds-detail__status">' + (STAND[o.status] || esc(o.status)) + '</p><p class="ds-meta">' + esc(o.betaling) + '</p>';
    if (actief) {
      if (o.heen && (o.heen.overstappen || o.terug)) h += deel(o.heen, o, n);
      h += anders(o, 'heen');
      if (o.terug) h += deel(o.terug, o, n) + anders(o, 'terug') + knop('Terugreis annuleren', 'data-or-wens="terug-weg"');
      else if (o.terugOpties.length) h += kies('Ook terug? (prijs per persoon)', 'data-or-naar="erbij"', o.terugOpties.map(a => optie(a, true)).join('')) + knop('Bekijk deze terugreis', 'data-or-wens="terug-erbij"');
      if (n > 1) h += kies('Iemand gaat niet mee', 'data-or-nr', levend.map(r => '<option value="' + r.nr + '">Reiziger ' + r.nr + '</option>').join('')) + knop('Afmelden', 'data-or-wens="reiziger-weg"');
      h += knop('Order annuleren', 'data-or-wens="annuleer"');
    }
    return '<div data-order="' + esc(o.id) + '">' + kaart(h) + '</div>';
  }
  function voorstelKaart(p) {
    const naar = p.naar && esc(p.naar.nummer) + (p.naar.nieuw.eerste ? '' : ', vanaf ' + esc(p.naar.nieuw.van)) + ' op ' + datum(p.naar.nieuw.datum) + ' om ' + uur(p.naar.nieuw.tijd, p.naar.nieuw.nlTijd);
    const per = p.terug && p.terug.per.length > 1 ? '<ul class="ds-lijst" data-terug-per>' + p.terug.per.map(x => '<li class="ds-lijst__rij"><span></span><span><span class="ds-lijst__titel">' + esc(x.nummer) + '</span><span class="ds-lijst__tekst">' +
      [x.zeker || !x.onbekend ? 'terug ' + euro(x.zeker) : '', x.kwijt ? 'niet terug ' + euro(x.kwijt) : '', x.onbekend ? 'nog niet bekend ' + euro(x.onbekend) : ''].filter(Boolean).join(' · ') + '</span></span><span></span></li>').join('') + '</ul>' : '';
    const titel = { verplaats: (p.richting === 'terug' ? 'Terug met ' : 'Naar ') + naar, 'terug-erbij': 'Terug met ' + naar, 'terug-weg': 'De terugreis annuleren', annuleer: 'De hele order annuleren', 'reiziger-weg': 'Reiziger ' + p.reizigers[0] + ' afmelden' }[p.soort];
    return kaart('<p class="ds-label">Voorstel · er is nog niets gewijzigd</p><h3 class="ds-kaart__titel">' + titel + '</h3><p class="ds-meta">Was ' + euro(p.oudTotaal) + ', wordt ' + euro(p.nieuwTotaal) + '</p>' +
      [p.toelichting, p.annuleren].filter(Boolean).map(z => '<p class="ds-meta">' + esc(z) + '</p>').join('') + per + (p.naar && p.naar.overstappen ? verbinding.lijst(p.naar) : '') + GEVOLG.html(p.gevolgen) +
      '<p class="ds-meta">' + esc(p.betaling) + '</p>' + knop('Akkoord, wijzig', 'data-or-ja', 'primair') + knop('Laat zoals het is', 'data-or-nee'));
  }
  function koppel(vak, o) {
    verbinding.koppel(vak, GEVOLG.aanbod);
    vak.querySelectorAll('[data-or-wens]').forEach(b => b.addEventListener('click', async () => {
      const wens = { id: o.id, soort: b.dataset.orWens }, mijn = vak.beurt = (vak.beurt || 0) + 1; blijf();
      if (wens.soort === 'verplaats') { wens.richting = b.dataset.richting; wens.vluchtId = vak.querySelector('[data-or-naar="' + wens.richting + '"]').value; }
      if (wens.soort === 'terug-erbij') wens.vluchtId = vak.querySelector('[data-or-naar="erbij"]').value;
      if (wens.soort === 'reiziger-weg') wens.nr = Number(vak.querySelector('[data-or-nr]').value);
      let p; try { p = (await api('/api/member/vluchten/order/voorstel', wens)).voorstel; } catch (x) { meld(x.message); return; }
      if (mijn !== vak.beurt) return;   // u koos intussen iets anders bij deze order
      vak.innerHTML = voorstelKaart(p);
      const idem = w.RTGIdem('orderwijziging'), ja = vak.querySelector('[data-or-ja]');
      vak.querySelector('[data-or-nee]').addEventListener('click', herlaad);
      ja.addEventListener('click', async () => {
        ja.disabled = true; let tekst;
        try { tekst = GEVOLG.verslag(await api('/api/member/vluchten/order/wijzig', Object.assign({ versie: p.versie, verschil: p.verschil, kenmerk: p.kenmerk, bijkomend: p.gevolgen.bijkomend, vervang: GEVOLG.keuzes(vak, p.gevolgen), idem }, wens)), wens); } catch (x) { tekst = x.message; }
        /* Het voorstel is voorbij, ook als het tabblad nog niet ververst. */
        meld(tekst); vak.innerHTML = kaart('<p class="ds-detail__status">' + esc(tekst) + '</p>'); ververs('mijn');
      });
      /* Eerst het voorstel, dan de knop: ook wie het laat voorlezen hoort wat er verandert. */
      const kop = vak.querySelector('.ds-kaart__titel'); kop.tabIndex = -1; kop.focus();
    }));
  }
  return { html, koppel };
};
})(window);
