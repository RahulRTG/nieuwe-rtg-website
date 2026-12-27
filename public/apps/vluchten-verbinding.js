(function (w) {
'use strict';
/* Hoe een reis met overstappen eruitziet: elk stuk met de tijd ter plaatse, en
   tussen twee stukken wat u daar moet doen. Toont alleen wat de server zei. */
w.RTGVerbinding = function (c) {
  const { esc, datum, euro, knop } = c;
  const duur = m => (m == null ? 'reistijd onbekend' : (Math.floor(m / 60) ? Math.floor(m / 60) + ' uur ' : '') + (m % 60 ? m % 60 + ' min' : '')).trim();
  const nl = t => (t && t.nlTijd ? ' (NL-tijd)' : '');
  const tijd = (t, dag) => (!t ? 'tijd onbekend' : esc(t.tijd) + nl(t) + (t.datum !== dag ? ' op ' + datum(t.datum) : ''));
  /* Tijd, pijl en plaats staan in elke taal in deze volgorde, ook van rechts naar links. */
  const reeks = t => '<bdi dir="ltr">' + t + '</bdi>';
  const vanTot = x => reeks(esc(x.tijd) + nl(x.delen[0].vertrek) + ' → ' + (x.aankomst ? tijd(x.aankomst, x.datum) : 'aankomst onbekend'));
  const WIJZE = { vlucht: '', trein: 'Trein ', bus: 'Bus ', boot: 'Boot ' };
  const rij = (kop, regels, meer) => '<li class="ds-lijst__rij"><span></span><span><span class="ds-lijst__titel">' + kop + '</span>' + regels.filter(Boolean).map(t => '<span class="ds-lijst__tekst">' + t + '</span>').join('') + (meer || '') + '</span><span></span></li>';
  const overstappen = n => (n ? n + (n === 1 ? ' overstap' : ' overstappen') : 'rechtstreeks');

  const dagen = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10), moment = t => t.datum + ' ' + t.tijd;
  const vandaag = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date());
  /* Wie voor zes uur 's morgens landt, heeft de nacht ervoor een kamer nodig. */
  const eersteNacht = t => (t.tijd < '06:00' ? dagen(t.datum, -1) : t.datum);
  function overstap(d, voor, personen) {
    const o = d.overstap, van = voor.aankomst && eersteNacht(voor.aankomst), tot = d.vertrek.datum;
    if (o.teKort) return rij('Overstap in ' + esc(o.plaats) + ' · niet meer te halen', [o.minuten > 0 ? 'Er blijft ' + duur(o.minuten) + ' over; wij rekenen met minstens ' + duur(o.minimaal) + '.' : 'De volgende vertrekt voordat u er bent.',
      o.beschermd ? 'Beschermd: de vervoerder zorgt voor een volgende verbinding.' : 'Zelfstandig: een nieuw kaartje betaalt u zelf. Vraag uw reisverzekering of dit gedekt is.']);
    return rij('Overstap in ' + esc(o.plaats) + ' · ' + duur(o.minuten), [
      o.beschermd ? 'Beschermd: mist u hem door vertraging, dan zorgt de vervoerder voor de volgende.' : 'Zelfstandig: mist u hem, dan betaalt u zelf een nieuw kaartje. Vraag uw reisverzekering of dit gedekt is.',
      o.krap ? 'Let op: dit is krap. Wij rekenen met minstens ' + duur(o.minimaal) + '.' : '',
      o.bagage === 'door' ? 'Uw koffer gaat meestal door. Controleer het label bij het inchecken.' : o.bagage === 'zelf' ? 'Uw bagage gaat hier niet vanzelf door. Neem die zelf mee.' : 'Haal uw koffer op en lever hem opnieuw in.',
      o.wissel ? 'U moet zelf van ' + esc(o.wissel.van) + ' naar ' + esc(o.wissel.naar) + '.' : '', o.papier ? esc(o.papier) : ''],
    o.nacht && van ? '<span class="ds-lijst__tekst">U wacht hier een nacht.</span>' + (personen ? knop('Kijk naar hotels en eten', 'data-nacht data-stad="' + esc(o.plaats) + '" data-van="' + van + '" data-tot="' + (tot > van ? tot : dagen(van, 1)) + '" data-geland="' + moment(voor.aankomst) + '" data-weg="' + moment(d.vertrek) + '" data-n="' + personen + '"') + '<div data-nacht-uit></div>' : '') : '');
  }
  /* De hele rij stukken; `personen` erbij geeft de knoppen voor een nacht. */
  function lijst(vb, personen) {
    const nl = vb.delen.some(d => d.vertrek.nlTijd || (d.aankomst && d.aankomst.nlTijd));
    return (nl ? '<p class="ds-meta">Van sommige plaatsen kennen we de tijdzone niet. Daar staat NL-tijd bij: de Nederlandse tijd.</p>' : '') + '<ul class="ds-lijst">' + vb.delen.map((d, i) => (d.overstap ? overstap(d, vb.delen[i - 1], personen) : '') +
      rij(reeks(tijd(d.vertrek, vb.datum) + ' ' + esc(d.van) + ' → ' + tijd(d.aankomst, vb.datum) + ' ' + esc(d.naar)), [WIJZE[d.wijze] + esc(d.nummer) + (d.airline ? ' · ' + esc(d.airline) : '') + (d.halteVan && d.halteVan !== d.van ? ' · vanaf ' + esc(d.halteVan) : ''),
        d.valuta ? 'De vervoerder vraagt ' + esc(d.valuta.code + ' ' + d.valuta.bedrag) + '; in RTG geldt ' + euro(d.prijs) + '.' : '', d.status === 'geannuleerd' ? 'Dit deel gaat niet door.' : ''])).join('') + '</ul>';
  }
  const kort = vb => datum(vb.datum) + ' · ' + esc(vb.tijd) + nl(vb.delen[0].vertrek) + ' · ' + overstappen(vb.overstappen) + ' · ' + duur(vb.minuten);
  /* De dagen op de bestemming: vanaf de eerste nacht, of vanaf vandaag als u er al
     bent, en nooit langer dan tot de terugreis. Is die geweest, dan niets. */
  function verblijf(o) {
    const aan = o.heen && o.heen.aankomst, nacht = aan ? eersteNacht(aan) : o.vlucht.landt || o.vlucht.datum, weg = o.terug && o.terug.delen[0].vertrek, van = nacht > vandaag() ? nacht : vandaag();
    if (weg && weg.datum < van) return null;
    return { nachten: weg ? Math.round((Date.parse(weg.datum) - Date.parse(van)) / 86400000) : 3, reis: n => ({ stad: o.vlucht.bestemming, van, tot: weg && weg.datum < dagen(van, n) ? weg.datum : dagen(van, n),
      geland: aan ? moment(aan) : undefined, weg: weg ? moment(weg) : undefined, personen: o.reizigers.filter(x => !x.weg).length }) };
  }
  function koppel(vak, aanbod) {
    vak.querySelectorAll('[data-nacht]').forEach(b => b.addEventListener('click', () => { const s = b.dataset; aanbod(b.parentNode.querySelector('[data-nacht-uit]'), { stad: s.stad, van: s.van, tot: s.tot, geland: s.geland, weg: s.weg, personen: Number(s.n) }); }));
  }
  return { lijst, kort, vanTot, koppel, overstappen, duur, verblijf, eersteNacht };
};
})(window);
