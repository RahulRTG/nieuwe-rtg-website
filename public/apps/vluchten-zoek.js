(function (w) {
'use strict';
/* Een reis zoeken met overstappen en een terugreis. U kiest uit vier
   aanbevelingen of uit de hele lijst; daarna ziet u alles op een rij en boekt u
   heen en terug in een keer. De server zoekt en rekent. */
w.RTGReisZoek = function (c) {
  const { $, esc, api, meld, datum, euro, knop, kaart, kies, naarMijn, herlaad, verbinding } = c;
  const ICOON = '<svg class="ds-veld__icoon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="1"/><path d="M8 3v4m8-4v4M4 10h16"/></svg>';
  const dag = (label, id, waarde) => '<label class="ds-veld">' + ICOON + '<span><span class="ds-veld__label">' + label + '</span><input class="ds-veld__invoer" type="date" id="' + id + '" value="' + (waarde || '') + '"></span><span></span></label>';
  const plaatsen = (rij, eerste) => rij.map(p => '<option value="' + esc(p) + '"' + (p === eerste ? ' selected' : '') + '>' + esc(p) + '</option>').join('');
  const KEUS = [['goedkoopst', 'Goedkoopst'], ['snelst', 'Snelst'], ['comfortabelst', 'Comfortabelst'], ['betrouwbaarst', 'Betrouwbaarst']];

  async function start() {
    let p; try { p = await api('/api/member/vluchten/zoek'); } catch (x) { meld(x.message); return; }
    document.body.dataset.dsSchermtype = 'taak';
    const thuis = p.vertrekpunten.find(x => x === 'RTG Airport') || p.vertrekpunten[0];
    $('#inhoud').innerHTML = '<section class="ds-taak" data-reiszoek><p class="ds-label">Uw reis</p><h2 class="ds-titel">Zoek een reis</h2>' + (p.bestemmingen.length
      ? '<div class="ds-velden">' + kies('Van', 'id="rzVan"', plaatsen(p.vertrekpunten, thuis)) + kies('Naar', 'id="rzNaar"', plaatsen(p.bestemmingen.filter(x => x !== thuis))) + dag('Heen', 'rzHeen', new Date(Date.now() + 86400000).toISOString().slice(0, 10)) + dag('Terug (mag leeg)', 'rzTerug') +
        kies('Aantal reizigers', 'id="rzAantal"', [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => '<option>' + n + '</option>').join('')) + kies('Hoogstens overstappen', 'id="rzOver"', [0, 1, 2, 3, 4, 5, 6, 7].map(n => '<option value="' + n + '"' + (n === 7 ? ' selected' : '') + '>' + (n || 'Geen') + '</option>').join('')) + '</div>' + knop('Zoek', 'id="rzZoek"', 'primair')
      : '<p>Er staat nu geen reis te koop.</p>') + '<p class="ds-meta">' + esc(p.bron) + '</p><div id="rzUit" aria-live="polite"></div>' + knop('Terug naar het bord', 'id="rzWeg"') + '</section>';
    $('#rzWeg').addEventListener('click', herlaad);
    if (p.bestemmingen.length) $('#rzZoek').addEventListener('click', zoek);
  }
  async function zoek() {
    const wens = { van: $('#rzVan').value, naar: $('#rzNaar').value, datum: $('#rzHeen').value, terugDatum: $('#rzTerug').value || undefined, aantal: Number($('#rzAantal').value), overstappen: Number($('#rzOver').value) };
    let r; try { r = await api('/api/member/vluchten/zoek', wens); } catch (x) { $('#rzUit').innerHTML = '<p class="ds-status__tekst">' + esc(x.message) + '</p>'; return; }
    toon(r, 'heen', null);
  }
  /* Een richting tegelijk: eerst heen, dan terug, dan het geheel. */
  function toon(r, kant, heen) {
    const d = r[kant], vak = $('#rzUit');
    if (!d.routes.length) {
      vak.innerHTML = '<h3 class="ds-kaart__titel">' + (kant === 'heen' ? 'Geen heenreis' : 'Geen terugreis') + ' op ' + datum(d.datum) + '</h3><p>' + (d.anders.length ? 'Het kan wel op ' + d.anders.map(datum).join(', ') + '.' : 'Ook in de dagen eromheen is er niets te koop.') + '</p>' + (heen ? knop('Verder met alleen heen', 'data-rz-enkel') : '');
      if (heen) vak.querySelector('[data-rz-enkel]').addEventListener('click', () => geheel(r, heen, null));
      return;
    }
    const per = new Map(); for (const [k, naam] of KEUS) if (d.keuzes[k]) per.set(d.keuzes[k], (per.get(d.keuzes[k]) || []).concat(naam));
    const route = (x, n) => '<div data-route="' + esc(x.id) + '">' + kaart((per.has(x.id) ? '<p class="ds-label">' + per.get(x.id).join(' · ') + '</p>' : '') + '<h4 class="ds-kaart__titel">' + esc(x.tijd) + ' → ' + (x.aankomst ? esc(x.aankomst.tijd) + (x.aankomst.datum !== x.datum ? ' op ' + datum(x.aankomst.datum) : '') : 'aankomst onbekend') + ' · ' + euro(x.prijs) + '</h4><p class="ds-meta">' + verbinding.kort(x) + '</p>' +
      '<details><summary class="ds-lijst__tekst">Bekijk elk deel van de reis</summary>' + verbinding.lijst(x) + '</details>' + knop('Kies deze ' + (kant === 'heen' ? 'heenreis' : 'terugreis'), 'data-rz-kies="' + esc(x.id) + '"', n ? 'stil' : 'primair')) + '</div>';
    const aan = d.routes.filter(x => per.has(x.id)), rest = d.routes.filter(x => !per.has(x.id));
    vak.innerHTML = '<h3 class="ds-kaart__titel">' + (kant === 'heen' ? 'Kies uw heenreis' : 'Kies uw terugreis') + ' · ' + datum(d.datum) + '</h3><p class="ds-meta">Prijzen per persoon. Betrouwbaar kijkt naar bescherming en ruimte bij het overstappen; cijfers over vertragingen hebben we niet.</p>' + aan.map(route).join('') +
      (rest.length ? '<details><summary class="ds-kaart__titel">Meer mogelijkheden (' + rest.length + ')</summary>' + rest.map(x => route(x, 1)).join('') + '</details>' : '');
    vak.querySelectorAll('[data-rz-kies]').forEach(b => b.addEventListener('click', () => { const x = d.routes.find(y => y.id === b.dataset.rzKies); if (kant === 'heen' && r.terug) toon(r, 'terug', x); else geheel(r, heen || x, heen ? x : null); }));
    vak.scrollIntoView({ block: 'start' });
  }
  function geheel(r, heen, terug) {
    const prijs = heen.prijs + (terug ? terug.prijs : 0), idem = w.RTGIdem('vluchtorder'), vak = $('#rzUit');
    vak.innerHTML = '<div data-geheel>' + kaart('<p class="ds-label">Uw reis</p><h3 class="ds-kaart__titel">' + esc(heen.van) + ' → ' + esc(heen.naar) + (terug ? ' en terug' : '') + '</h3><h4 class="ds-kaart__titel">Heen</h4><p class="ds-meta">' + verbinding.kort(heen) + '</p>' + verbinding.lijst(heen) +
      (terug ? '<h4 class="ds-kaart__titel">Terug</h4><p class="ds-meta">' + verbinding.kort(terug) + '</p>' + verbinding.lijst(terug) : '') + '<p class="ds-kaart__titel">Totaal ' + euro(prijs * r.aantal) + ' voor ' + r.aantal + (r.aantal === 1 ? ' reiziger' : ' reizigers') + '</p><p class="ds-meta">Dit is een oefenversie: er wordt niets afgerekend en u krijgt geen echt ticket. Lukt er een deel niet, dan boeken we niets.</p>' +
      knop('Boek deze reis', 'id="rzBoek"', 'primair') + knop('Kies iets anders', 'id="rzAnders"')) + '</div>';
    vak.scrollIntoView({ block: 'start' });
    $('#rzAnders').addEventListener('click', () => toon(r, 'heen', null));
    $('#rzBoek').addEventListener('click', async e => {
      e.target.disabled = true;
      try { await api('/api/member/vluchten/order/maak', { id: heen.id, terug: terug ? terug.id : undefined, aantal: r.aantal, prijs, idem }); meld('Uw hele reis staat klaar. Er is niets afgerekend.'); naarMijn(); }
      catch (x) { meld(x.message); e.target.disabled = false; }
    });
  }
  return { start };
};
})(window);
