(function (w) {
'use strict';
/* Hoe een reis met overstappen eruitziet: elk stuk met de tijd ter plaatse, en
   tussen twee stukken wat u daar moet doen. Toont alleen wat de server zei. */
w.RTGVerbinding = function (c) {
  const { esc, datum, euro, knop } = c;
  const duur = m => (m == null ? 'reistijd onbekend' : (Math.floor(m / 60) ? Math.floor(m / 60) + ' uur ' : '') + (m % 60 ? m % 60 + ' min' : '')).trim();
  const tijd = (t, dag) => (!t ? 'tijd onbekend' : esc(t.tijd) + (t.nlTijd ? ' (NL-tijd)' : '') + (t.datum !== dag ? ' op ' + datum(t.datum) : ''));
  const WIJZE = { vlucht: '', trein: 'Trein ', bus: 'Bus ', boot: 'Boot ' };
  const rij = (kop, regels, meer) => '<li class="ds-lijst__rij"><span></span><span><span class="ds-lijst__titel">' + kop + '</span>' + regels.filter(Boolean).map(t => '<span class="ds-lijst__tekst">' + t + '</span>').join('') + (meer || '') + '</span><span></span></li>';
  const overstappen = n => (n ? n + (n === 1 ? ' overstap' : ' overstappen') : 'rechtstreeks');

  function overstap(d, voor, personen) {
    const o = d.overstap, van = voor.aankomst && voor.aankomst.datum, tot = d.vertrek.datum;
    const dagNa = d => new Date(Date.parse(d) + 86400000).toISOString().slice(0, 10);
    if (o.teKort) return rij('Overstap in ' + esc(o.plaats) + ' · niet meer te halen', [o.minuten > 0 ? 'Er blijft ' + duur(o.minuten) + ' over; wij rekenen met minstens ' + duur(o.minimaal) + '.' : 'De volgende vertrekt voordat u er bent.',
      o.beschermd ? 'Beschermd: de airline zorgt voor een volgende vlucht.' : 'Zelfstandig: een nieuwe vlucht betaalt u zelf. Vraag uw reisverzekering of dit gedekt is.']);
    return rij('Overstap in ' + esc(o.plaats) + ' · ' + duur(o.minuten), [
      o.beschermd ? 'Beschermd: mist u hem door vertraging, dan zorgt de airline voor de volgende vlucht.' : 'Zelfstandig: mist u hem, dan betaalt u zelf een nieuwe vlucht. Vraag uw reisverzekering of dit gedekt is.',
      o.krap ? 'Let op: dit is krap. Wij rekenen met minstens ' + duur(o.minimaal) + '.' : '',
      o.bagage === 'door' ? 'Uw koffer gaat meestal door. Controleer het label bij het inchecken.' : 'Haal uw koffer op en lever hem opnieuw in.',
      o.wissel ? 'U moet zelf van ' + esc(o.wissel.van) + ' naar ' + esc(o.wissel.naar) + '.' : '', o.papier ? esc(o.papier) : ''],
    o.nacht && van ? '<span class="ds-lijst__tekst">U wacht hier een nacht.</span>' + (personen ? knop('Kijk naar hotels en eten', 'data-nacht data-stad="' + esc(o.plaats) + '" data-van="' + van + '" data-tot="' + (tot > van ? tot : dagNa(van)) + '" data-n="' + personen + '"') + '<div data-nacht-uit></div>' : '') : '');
  }
  /* De hele rij stukken; `personen` erbij geeft de knoppen voor een nacht. */
  function lijst(vb, personen) {
    const nl = vb.delen.some(d => d.vertrek.nlTijd || (d.aankomst && d.aankomst.nlTijd));
    return (nl ? '<p class="ds-meta">Van sommige plaatsen kennen we de tijdzone niet. Daar staat NL-tijd bij: de Nederlandse tijd.</p>' : '') + '<ul class="ds-lijst">' + vb.delen.map((d, i) => (d.overstap ? overstap(d, vb.delen[i - 1], personen) : '') +
      rij(tijd(d.vertrek, vb.datum) + ' ' + esc(d.van) + ' → ' + tijd(d.aankomst, vb.datum) + ' ' + esc(d.naar), [WIJZE[d.wijze] + esc(d.nummer) + (d.airline ? ' · ' + esc(d.airline) : '') + (d.halteVan && d.halteVan !== d.van ? ' · vanaf ' + esc(d.halteVan) : ''),
        d.valuta ? 'De vervoerder vraagt ' + esc(d.valuta.code + ' ' + d.valuta.bedrag) + '; in RTG geldt ' + euro(d.prijs) + '.' : '', d.status === 'geannuleerd' ? 'Dit deel gaat niet door.' : ''])).join('') + '</ul>';
  }
  const kort = vb => datum(vb.datum) + ' · ' + esc(vb.tijd) + ' · ' + overstappen(vb.overstappen) + ' · ' + duur(vb.minuten);
  function koppel(vak, aanbod) {
    vak.querySelectorAll('[data-nacht]').forEach(b => b.addEventListener('click', () => { const s = b.dataset; aanbod(b.parentNode.querySelector('[data-nacht-uit]'), { stad: s.stad, van: s.van, tot: s.tot, personen: Number(s.n) }); }));
  }
  return { lijst, kort, koppel, overstappen, duur };
};
})(window);
