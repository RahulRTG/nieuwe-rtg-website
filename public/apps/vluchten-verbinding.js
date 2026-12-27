(function (w) {
'use strict';
/* Hoe een reis met overstappen eruitziet: elk stuk met de tijd ter plaatse, en
   tussen twee stukken wat u daar moet doen. Toont alleen wat de server zei. */
w.RTGVerbinding = function (c) {
  const { esc, datum, euro, knop } = c;
  const duur = m => (m == null ? 'reistijd onbekend' : (Math.floor(m / 60) ? Math.floor(m / 60) + ' uur ' : '') + (m % 60 ? m % 60 + ' min' : '')).trim();
  const tijd = (t, dag) => (!t ? 'tijd onbekend' : esc(t.tijd) + (t.datum !== dag ? ' op ' + datum(t.datum) : ''));
  const WIJZE = { vlucht: '', trein: 'Trein ', bus: 'Bus ', boot: 'Boot ' };
  const rij = (kop, regels, meer) => '<li class="ds-lijst__rij"><span></span><span><span class="ds-lijst__titel">' + kop + '</span>' + regels.filter(Boolean).map(t => '<span class="ds-lijst__tekst">' + t + '</span>').join('') + (meer || '') + '</span><span></span></li>';
  const overstappen = n => (n ? n + (n === 1 ? ' overstap' : ' overstappen') : 'rechtstreeks');

  function overstap(d, voor, personen) {
    const o = d.overstap, van = voor.aankomst && voor.aankomst.datum, tot = d.vertrek.datum;
    return rij('Overstap in ' + esc(o.plaats) + ' · ' + duur(o.minuten), [
      o.beschermd ? 'Beschermd: mist u hem door vertraging, dan zorgt de airline voor de volgende vlucht.' : 'Zelfstandig: mist u hem, dan betaalt u zelf een nieuwe vlucht. Vraag uw reisverzekering of dit gedekt is.',
      o.krap ? 'Let op: dit is krap. Wij rekenen met minstens ' + duur(o.minimaal) + '.' : '',
      o.bagage === 'door' ? 'Uw koffer gaat meestal door. Controleer het label bij het inchecken.' : 'Haal uw koffer op en lever hem opnieuw in.',
      o.wissel ? 'U moet zelf van ' + esc(o.wissel.van) + ' naar ' + esc(o.wissel.naar) + '.' : '', o.papier ? esc(o.papier) : ''],
    o.nacht && van ? '<span class="ds-lijst__tekst">U wacht hier een nacht.</span>' + (personen ? knop('Kijk naar hotels en eten', 'data-nacht="' + esc([o.plaats, van, tot > van ? tot : van, personen].join('|')) + '"') + '<div data-nacht-uit></div>' : '') : '');
  }
  /* De hele rij stukken; `personen` erbij geeft de knoppen voor een nacht. */
  function lijst(vb, personen) {
    const nl = vb.delen.some(d => d.vertrek.nlTijd || (d.aankomst && d.aankomst.nlTijd));
    return (nl ? '<p class="ds-meta">Van sommige plaatsen kennen we de tijdzone niet. Die tijden staan in Nederlandse tijd.</p>' : '') + '<ul class="ds-lijst">' + vb.delen.map((d, i) => (d.overstap ? overstap(d, vb.delen[i - 1], personen) : '') +
      rij(tijd(d.vertrek, vb.datum) + ' ' + esc(d.van) + ' → ' + tijd(d.aankomst, vb.datum) + ' ' + esc(d.naar), [WIJZE[d.wijze] + esc(d.nummer) + (d.airline ? ' · ' + esc(d.airline) : '') + (d.halteVan && d.halteVan !== d.van ? ' · vanaf ' + esc(d.halteVan) : ''),
        d.valuta ? 'De vervoerder vraagt ' + esc(d.valuta.code + ' ' + d.valuta.bedrag) + '; in RTG geldt ' + euro(d.prijs) + '.' : '', d.status === 'geannuleerd' ? 'Dit deel gaat niet door.' : ''])).join('') + '</ul>';
  }
  const kort = vb => datum(vb.datum) + ' · ' + esc(vb.tijd) + ' · ' + overstappen(vb.overstappen) + ' · ' + duur(vb.minuten);
  function koppel(vak, aanbod) {
    vak.querySelectorAll('[data-nacht]').forEach(b => b.addEventListener('click', () => { const [stad, van, tot, n] = b.dataset.nacht.split('|'); aanbod(b.parentNode.querySelector('[data-nacht-uit]'), { stad, van, tot, personen: Number(n) }); }));
  }
  return { lijst, kort, koppel, overstappen, duur };
};
})(window);
