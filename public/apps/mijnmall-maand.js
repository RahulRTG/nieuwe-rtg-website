'use strict';
/* MIJN MALL, het deel MAANDBEDRAG: wat een artikel van RTG Maison per maand kost, hoe
   u dat betaalt, en opzeggen. De regels en het geld staan in server/kern/mall/winkelmaand.js.
   Opzeggen is een knop en een vraag, zonder omweg. `$`, `api`, `esc`, `euro` en `meld`
   uit ./mijnmall.js; `tekenBestellingen` uit ./mijnmall-mijn.js. */
const maandDag = (v) => new Date(v).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long', year: 'numeric' });

function maandBlok(r) {
  const m = r.maand; if (!m) return '';
  const knop = (doe, label, nr) => '<button class="knop' + (doe === 'betaal' ? '' : ' stil') + '" type="button" data-maand="' + esc(r.id) + '" data-doe="' + doe + '"' + (nr ? ' data-nr="' + nr + '"' : '') +
    ' aria-label="' + esc(label + ', ' + r.titel) + '">' + esc(label) + '</button>';
  const auto = m.wijze === 'automatisch';
  const stand = m.eindigtOp ? (new Date(m.eindigtOp) > new Date() ? 'Opgezegd. Loopt tot ' + maandDag(m.eindigtOp) + '.' : 'Gestopt. Er komt niets meer bij.')
    : (auto ? 'Wordt automatisch afgeschreven van uw RTG Pay.' : 'U krijgt elke maand een betaalverzoek.') +
      (m.volgende ? ' De volgende keer op ' + maandDag(m.volgende) + '.' : ' Begint als u het artikel hebt.');
  return '<div class="rij"><span class="groei meta">' + esc(euro(m.bedrag)) + ' per maand. ' + esc(stand) + '</span>' +
    m.open.map((t) => knop('betaal', (t.onzeker ? 'Controleer ' : 'Betaal ') + euro(t.bedrag), t.nr)).join('') +
    (m.kanOpzeggen ? knop(auto ? 'verzoek' : 'automatisch', auto ? 'Liever een betaalverzoek' : 'Automatisch afschrijven') + knop('opzeggen', 'Opzeggen') : '') + '</div>';
}

function hangMaand(bestellingen) {
  const VRAAG = { opzeggen: () => 'Het maandbedrag opzeggen? Een maand die al begonnen is loopt gewoon af.',
    automatisch: (m) => 'Staat u toe dat wij elke maand ' + euro(m.bedrag) + ' van uw RTG Pay afschrijven? U kunt dit altijd stoppen.' };
  const KLAAR = { betaal: 'De maand is voldaan. De factuur staat bij uw facturen.', opzeggen: 'Het maandbedrag is opgezegd.', automatisch: 'Voortaan schrijven wij het maandbedrag af.', verzoek: 'U krijgt voortaan elke maand een betaalverzoek.' };
  $('#bestellingen').querySelectorAll('[data-maand]').forEach((k) => k.addEventListener('click', async () => {
    const doe = k.dataset.doe, m = bestellingen.find((r) => r.id === k.dataset.maand).maand;
    if (VRAAG[doe] && !confirm(VRAAG[doe](m))) return;
    k.disabled = true;
    try { await api('/api/mall/bestelling/maand', { id: k.dataset.maand, actie: doe, nr: k.dataset.nr, bedrag: m.bedrag }); meld(KLAAR[doe]); }
    catch (e) { meld(e.message); }
    tekenBestellingen();
  }));
}
