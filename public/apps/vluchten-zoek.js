(function (w) {
'use strict';
/* Een reis zoeken met overstappen en een terugreis. U kiest uit vier
   aanbevelingen of uit de hele lijst; daarna ziet u alles op een rij en boekt u
   heen en terug in een keer. De server zoekt en rekent. */
w.RTGReisZoek = function (c) {
  const { $, esc, api, meld, datum, euro, knop, kaart, kies, geboekt, herlaad, verbinding, heel, blijf, scherm } = c;
  const ICOON = '<svg class="ds-veld__icoon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="1"/><path d="M8 3v4m8-4v4M4 10h16"/></svg>';
  const dag = (label, id, waarde) => '<label class="ds-veld">' + ICOON + '<span><span class="ds-veld__label">' + label + '</span><input class="ds-veld__invoer" type="date" id="' + id + '" value="' + (waarde || '') + '"></span><span></span></label>';
  const plaatsen = (rij, eerste) => rij.map(p => '<option value="' + esc(p) + '"' + (p === eerste ? ' selected' : '') + '>' + esc(p) + '</option>').join('');
  const KEUS = [['goedkoopst', 'Goedkoopst'], ['snelst', 'Snelst'], ['comfortabelst', 'Comfortabelst'], ['betrouwbaarst', 'Betrouwbaarst']];
  const LOS = 'Mist u deze terugreis doordat u te laat landt, dan betaalt u zelf een nieuwe. ';

  /* Verandert het formulier, dan horen de gevonden reizen er niet meer bij; ook niet
     als het antwoord nog onderweg is. */
  const wis = () => { blijf(); $('#rzUit').innerHTML = ''; };
  const fout = t => '<p class="ds-status__tekst" role="alert">' + esc(t) + '</p>';

  async function start() {
    const hier = blijf();
    let p; try { p = await api('/api/member/vluchten/zoek'); } catch (x) { meld(x.message); return; }
    if (!hier()) return;
    const thuis = p.vertrekpunten.find(x => x === 'RTG Airport') || p.vertrekpunten[0];
    scherm('taak', '<section class="ds-taak" data-reiszoek><p class="ds-label">Uw reis</p><h2 class="ds-titel">Zoek een reis</h2>' + (p.bestemmingen.length
      ? '<div class="ds-velden">' + kies('Van', 'id="rzVan"', plaatsen(p.vertrekpunten, thuis)) + kies('Naar', 'id="rzNaar"', '') + dag('Heen', 'rzHeen', new Date(Date.now() + 86400000).toISOString().slice(0, 10)) + dag('Terug (mag leeg)', 'rzTerug') +
        kies('Aantal reizigers', 'id="rzAantal"', [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => '<option>' + n + '</option>').join('')) + kies('Hoogstens overstappen', 'id="rzOver"', [0, 1, 2, 3, 4, 5, 6, 7].map(n => '<option value="' + n + '"' + (n === 7 ? ' selected' : '') + '>' + (n || 'Geen') + '</option>').join('')) + '</div>' + knop('Zoek', 'id="rzZoek"', 'primair')
      : '<p>Er staat nu geen reis te koop.</p>') + '<p class="ds-meta">' + esc(p.bron) + '</p><div id="rzUit"></div>' + knop('Terug naar het bord', 'id="rzWeg"') + '</section>');
    $('#rzWeg').addEventListener('click', herlaad);
    if (!p.bestemmingen.length) return;
    /* Naar kan alles zijn behalve waar u vertrekt, dus ook de eigen luchthaven. */
    const naar = () => { const van = $('#rzVan').value, was = $('#rzNaar').value; $('#rzNaar').innerHTML = plaatsen(p.bestemmingen.filter(x => x !== van), was); };
    $('#rzVan').addEventListener('change', naar); naar();
    ['Van', 'Naar', 'Heen', 'Terug', 'Aantal', 'Over'].forEach(x => $('#rz' + x).addEventListener('change', wis));
    $('#rzZoek').addEventListener('click', zoek);
  }
  async function zoek() {
    const wens = { van: $('#rzVan').value, naar: $('#rzNaar').value, datum: $('#rzHeen').value, terugDatum: $('#rzTerug').value || undefined, aantal: Number($('#rzAantal').value), overstappen: Number($('#rzOver').value) }, hier = blijf();
    let r, mis; try { r = await api('/api/member/vluchten/zoek', wens); } catch (x) { mis = x.message; }
    if (!hier() || !$('#rzUit')) return;   // het bord kan er al staan
    if (mis) { $('#rzUit').innerHTML = fout(mis); return; }
    r.wens = wens; toon(r, 'heen', null);
  }
  /* De terugreis hangt af van de heenreis: de server zoekt opnieuw wat daarna kan. */
  async function naHeen(r, x) {
    const hier = blijf();
    try { r.terug = (await api('/api/member/vluchten/zoek', Object.assign({ heenId: x.id }, r.wens))).terug; } catch (e) { meld(e.message); return; }
    if (hier() && $('#rzUit')) toon(r, 'terug', x);
  }
  /* Een richting tegelijk: eerst heen, dan terug, dan het geheel. */
  const naHeenKnoppen = heen => (heen ? knop('Verder met alleen heen', 'data-rz-enkel') + knop('Andere heenreis', 'data-rz-heen') : '');
  function koppelNaHeen(vak, r, heen) {
    if (!heen) return;
    vak.querySelector('[data-rz-enkel]').addEventListener('click', () => geheel(r, heen, null));
    vak.querySelector('[data-rz-heen]').addEventListener('click', () => toon(r, 'heen', null));
  }
  /* De titel in beeld, en niet achter de vaste kop. Ook wie met het toetsenbord of een
     schermlezer werkt, gaat daar verder. */
  function naarKop(vak) { const kop = vak.querySelector('.ds-kaart__titel'); kop.tabIndex = -1; kop.focus({ preventScroll: true }); kop.scrollIntoView({ block: 'center' }); }
  const gekozen = heen => (heen ? '<p class="ds-meta">Uw heenreis: ' + esc(heen.van) + ' naar ' + esc(heen.naar) + ' · ' + verbinding.kort(heen) + ' · ' + euro(heen.prijs) + '</p>' : '');
  function toon(r, kant, heen) {
    const d = r[kant], vak = $('#rzUit'); blijf();
    if (!d.routes.length) {
      vak.innerHTML = '<h3 class="ds-kaart__titel" data-rz-kant="' + kant + '">' + (kant === 'heen' ? 'Geen heenreis' : 'Geen terugreis') + ' op ' + datum(d.datum) + '</h3><p>' + (d.anders.length ? 'Het kan wel op ' + d.anders.map(datum).join(', ') + '.' : 'Ook in de dagen eromheen is er niets te koop.') + '</p>' + gekozen(heen) + naHeenKnoppen(heen);
      koppelNaHeen(vak, r, heen); naarKop(vak);
      return;
    }
    const per = new Map(); for (const [k, naam] of KEUS) if (d.keuzes[k]) per.set(d.keuzes[k], (per.get(d.keuzes[k]) || []).concat(naam));
    const route = (x, n) => '<div data-route="' + esc(x.id) + '">' + kaart((per.has(x.id) ? '<p class="ds-label">' + per.get(x.id).join(' · ') + '</p>' : '') + '<h4 class="ds-kaart__titel">' + verbinding.vanTot(x) + ' · ' + euro(x.prijs) + '</h4><p class="ds-meta">' + verbinding.kort(x) + '</p>' + (x.los ? '<p class="ds-meta">Hoort niet bij uw heenreis. ' + LOS + '</p>' : '') +
      '<details><summary class="ds-lijst__tekst">Bekijk elk deel van de reis</summary>' + verbinding.lijst(x) + '</details>' + knop('Kies deze ' + (kant === 'heen' ? 'heenreis' : 'terugreis'), 'data-rz-kies="' + esc(x.id) + '" aria-label="Kies deze ' + (kant === 'heen' ? 'heenreis' : 'terugreis') + ' van ' + esc(x.tijd) + ' met ' + esc(x.nummer) + '"', n ? 'stil' : 'primair')) + '</div>';
    const aan = d.routes.filter(x => per.has(x.id)), rest = d.routes.filter(x => !per.has(x.id));
    vak.innerHTML = '<h3 class="ds-kaart__titel" data-rz-kant="' + kant + '">' + (kant === 'heen' ? 'Kies uw heenreis' : 'Kies uw terugreis') + ' · ' + datum(d.datum) + '</h3><p class="ds-meta">Prijzen per persoon. Betrouwbaar kijkt naar bescherming en ruimte bij het overstappen; cijfers over vertragingen hebben we niet. Een route die drie keer zo lang duurt als de snelste raden we niet aan.</p>' + gekozen(heen) + aan.map(route).join('') +
      (rest.length ? '<details><summary class="ds-kaart__titel">Meer mogelijkheden (' + rest.length + ')</summary>' + rest.map(x => route(x, 1)).join('') + '</details>' : '') +
      (d.meer ? '<p class="ds-meta">Er zijn nog ' + d.meer + ' mogelijkheden die we hier niet tonen. Kies minder overstappen of een andere dag om ze te zien.</p>' : '') + naHeenKnoppen(heen);
    koppelNaHeen(vak, r, heen);
    vak.querySelectorAll('[data-rz-kies]').forEach(b => b.addEventListener('click', () => { const x = d.routes.find(y => y.id === b.dataset.rzKies); if (kant === 'heen' && r.terug) naHeen(r, x); else geheel(r, heen || x, heen ? x : null); }));
    naarKop(vak);
  }
  function geheel(r, heen, terug) {
    /* De hele reis, met vervoer van deur tot deur, kan nu alleen heen en vanaf onze luchthaven. */
    const helemaal = !terug && heen.van === 'RTG Airport';
    const prijs = heen.prijs + (terug ? terug.prijs : 0), idem = w.RTGIdem('vluchtorder'), vak = $('#rzUit'); blijf();
    vak.innerHTML = '<div data-geheel>' + kaart('<p class="ds-label">Uw reis</p><h3 class="ds-kaart__titel">' + esc(heen.van) + ' → ' + esc(heen.naar) + (terug ? ' en terug' : '') + '</h3><h4 class="ds-kaart__titel">Heen</h4><p class="ds-meta">' + verbinding.kort(heen) + '</p>' + verbinding.lijst(heen) + '<p class="ds-meta">' + esc(heen.annuleren) + '</p>' +
      (terug ? '<h4 class="ds-kaart__titel">Terug</h4><p class="ds-meta">' + verbinding.kort(terug) + '</p>' + verbinding.lijst(terug) + '<p class="ds-meta">' + (terug.los ? LOS : '') + esc(terug.annuleren) + '</p>' : '') + '<p class="ds-kaart__titel">Totaal ' + euro(prijs * r.aantal) + ' voor ' + r.aantal + (r.aantal === 1 ? ' reiziger' : ' reizigers') + '</p><p class="ds-meta">Dit is een oefenversie: er wordt niets afgerekend en u krijgt geen echt ticket. Lukt er een deel niet, dan boeken we niets.</p><div id="rzFout"></div>' +
      knop('Boek deze reis', 'id="rzBoek"', 'primair') + (helemaal ? knop('Boek de hele reis, met vervoer erbij', 'id="rzHeel"') : '') + knop('Kies iets anders', 'id="rzAnders"')) + '</div>';
    naarKop(vak); const veld = $('#rzFout'); let oud = false;   // klopte de prijs niet meer, dan zoeken we opnieuw
    $('#rzAnders').addEventListener('click', () => (oud ? zoek() : toon(r, 'heen', null)));
    if (helemaal) $('#rzHeel').addEventListener('click', () => heel().start({ id: heen.id, nummer: heen.nummer, bestemming: heen.naar, datum: heen.datum, tijd: heen.tijd }, r.aantal));
    $('#rzBoek').addEventListener('click', async e => {
      e.target.disabled = true;
      try { await api('/api/member/vluchten/order/maak', { id: heen.id, terug: terug ? terug.id : undefined, aantal: r.aantal, prijs, kenmerk: heen.kenmerk, terugKenmerk: terug ? terug.kenmerk : undefined, idem }); geboekt(e.target, 'Uw hele reis staat klaar. Er is niets afgerekend.'); }
      catch (x) { oud = true; e.target.disabled = false; if (veld.isConnected) veld.innerHTML = fout(x.message); else meld(heen.nummer + ': ' + x.message); }
    });
  }
  return { start };
};
})(window);
