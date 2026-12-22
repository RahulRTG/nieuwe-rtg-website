(function (w) {
'use strict';
/* De hele reis in een keer: vervoer naar de luchthaven, de vlucht en vervoer
   daarna, van losse vervoerders, met een totaal en een knop. Wat vastligt en
   wat nog wacht op een ander (een chauffeur) staat per onderdeel. */
w.RTGHeelReis = function (c) {
  const { $, esc, api, meld, datum, euro, knop, kaart, kies, gevolgen, naarMijn, herlaad } = c;
  const klok = at => new Intl.DateTimeFormat(document.documentElement.lang || 'nl', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }).format(new Date(at));
  let PLEK = [];
  const spec = i => { const p = PLEK[Number(i)]; return !p ? undefined : p.soort === 'favoriet' ? { favoriet: p.code } : p.soort === 'halte' ? { halte: p.code } : { zaak: p.code }; };
  const opties = eerste => '<option value="">' + eerste + '</option>' + PLEK.map((p, i) => '<option value="' + i + '">' + esc(p.naam) + '</option>').join('');

  async function start(v) {
    try { PLEK = (await api('/api/mob/plekken', { limiet: 200 })).plekken.filter(p => p.code !== 'LUCHT'); } catch (x) { meld(x.message); return; }
    const idem = w.RTGIdem('heelreis');
    document.body.dataset.dsSchermtype = 'taak';
    $('#inhoud').innerHTML = '<section class="ds-taak" data-heelreis><p class="ds-label">' + esc(v.nummer) + '</p><h2 class="ds-titel">De hele reis naar ' + esc(v.bestemming) + '</h2>' +
      '<p class="ds-meta">' + datum(v.datum) + ' · vertrek ' + esc(v.tijd) + '</p><div class="ds-velden">' +
      kies('Ik vertrek vanaf', 'id="hrVan"', opties('Ik regel dit zelf')) + kies('Na de landing naar', 'id="hrNaar"', opties('Ik regel dit zelf')) +
      kies('Aantal reizigers', 'id="hrAantal"', [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => '<option>' + n + '</option>').join('')) + '</div>' +
      knop('Bekijk de hele reis', 'id="hrPlan"', 'primair') + '<div id="hrUit" aria-live="polite"></div>' + knop('Terug', 'id="hrTerug"') + '</section>';
    $('#hrTerug').addEventListener('click', herlaad);
    ['hrVan', 'hrNaar', 'hrAantal'].forEach(i => $('#' + i).addEventListener('change', () => { $('#hrUit').innerHTML = ''; }));
    $('#hrPlan').addEventListener('click', async () => {
      const wens = { vluchtId: v.id, aantal: Number($('#hrAantal').value), van: spec($('#hrVan').value || NaN), naar: spec($('#hrNaar').value || NaN) };
      let p; try { p = await api('/api/mob/heelreis/plan', wens); } catch (x) { $('#hrUit').innerHTML = '<p class="ds-status__tekst">' + esc(x.message) + '</p>'; return; }
      toonPlan(p, wens, idem);
    });
  }
  const etappe = e => '<li class="ds-lijst__rij"><span></span><span><span class="ds-lijst__titel">' + esc(e.wijze === 'taxi' ? (e.aantal > 1 ? e.aantal + ' taxi\'s' : 'Taxi') : e.wijze === 'ov' ? e.lijn : 'Lopen') + ' · ' + klok(e.vertrekAt) + '</span><span class="ds-lijst__tekst">' + esc(e.van) + ' → ' + esc(e.naar) + ' · ' + e.minuten + ' min' +
    (e.wijze === 'ov' && !e.vooraf ? ' · u checkt zelf in' : '') + '</span></span><span></span></li>';
  function toonPlan(p, wens, idem) {
    const deel = (kant, titel) => (p[kant] ? '<h3 class="ds-kaart__titel">' + titel + '</h3>' + kies('Vervoer', 'data-hr="' + kant + '"', p[kant].opties.map(o => '<option value="' + esc(o.id) + '">' + esc(o.naam) + ' · ' + o.minuten + ' min · ' + euro(o.prijs) + '</option>').join('')) + '<ul class="ds-lijst" data-hre="' + kant + '"></ul>' : '');
    $('#hrUit').innerHTML = deel('voor', 'Naar de luchthaven') + '<h3 class="ds-kaart__titel">Uw vlucht</h3><p class="ds-meta">' + esc(p.vlucht.nummer) + ' · ' + klok(p.vlucht.vertrekAt) + ' · ' + p.aantal + ' × ' + euro(p.vlucht.prijs) + '</p>' + deel('na', 'Na de landing') +
      '<p class="ds-kaart__titel" id="hrTotaal"></p><p class="ds-meta" id="hrBetaal"></p><button class="ds-knop ds-knop--primair ds-knop--breed ds-taak__actie" type="button" id="hrBoek">Boek alles</button>';
    const keus = () => { const uit = {}; let t = p.vlucht.prijs * p.aantal, nu = 0; for (const k of ['voor', 'na']) if (p[k]) { const o = p[k].opties.find(x => x.id === document.querySelector('[data-hr="' + k + '"]').value); uit[k] = o.id; t += o.prijs;
      nu += o.etappes.filter(e => e.wijze === 'ov' && e.vooraf).reduce((s, e) => s + e.perStuk * e.aantal, 0); document.querySelector('[data-hre="' + k + '"]').innerHTML = o.etappes.map(etappe).join(''); } return Object.assign(uit, { totaal: t, nu }); };
    const tel = () => { const k = keus(); $('#hrTotaal').textContent = 'Totaal ' + euro(k.totaal);
      $('#hrBetaal').textContent = (k.nu ? 'U betaalt nu ' + euro(k.nu) + ' voor uw kaartjes, uit uw RTG-wallet; is er te weinig saldo, dan laadt die automatisch bij. ' : '') + 'Voor de vlucht wordt niets afgerekend: dat deel is een oefenversie. Een taxi betaalt u na de rit. Lukt er een onderdeel niet, dan draaien we alles terug.'; };
    document.querySelectorAll('[data-hr]').forEach(x => x.addEventListener('change', tel)); tel();
    $('#hrBoek').addEventListener('click', async e => {
      e.target.disabled = true; const k = keus();
      try { await api('/api/mob/heelreis/boek', Object.assign({}, wens, { voor: k.voor, na: k.na, totaal: k.totaal, idem: idem + '-' + [k.voor, k.na, k.totaal, $('#hrVan').value, $('#hrNaar').value].join('.') })); meld('Uw hele reis staat in RTG.'); naarMijn(); }
      catch (x) { meld(x.message); e.target.disabled = false; $('#hrBetaal').textContent = x.message; }
    });
  }

  /* ---- onder Mijn reizen ---- */
  const reisKaart = r => '<div data-heel="' + esc(r.id) + '">' + kaart('<p class="ds-label">' + (r.rond ? 'Alles bevestigd' : r.status === 'geboekt' ? 'Nog niet alles bevestigd' : 'Niet afgerond') + '</p><h3 class="ds-kaart__titel">' + esc(r.titel) + '</h3>' +
    (r.uitleg ? '<p class="ds-meta">' + esc(r.uitleg) + '</p>' : '') + '<ul class="ds-lijst">' + r.onderdelen.map(d => '<li class="ds-lijst__rij"><span></span><span><span class="ds-lijst__titel">' + esc(d.titel) + (d.vertrekAt ? ' · ' + klok(d.vertrekAt) : '') + '</span><span class="ds-lijst__tekst">' + (d.van ? esc(d.van) + ' → ' + esc(d.naar) + ' · ' : '') + esc(d.stand) + (d.past ? '' : ' · past niet meer bij uw vlucht') + '</span></span><span></span></li>').join('') + '</ul>' +
    (r.pastNiet ? '<p class="ds-detail__status">Uw vlucht is verschoven. Uw vervoer staat nog op de oude tijd.</p>' + knop('Vervoer bijwerken', 'data-heel-bij', 'primair') : '') + (['bezig', 'herstel'].includes(r.status) ? knop('Afronden', 'data-heel-los', 'primair') : '') + '<div data-heel-uit></div>') + '</div>';
  async function onderMijn(orders) {
    let r; try { r = (await api('/api/mob/heelreis/mijn')).reizen; } catch (x) { meld(x.message); return; }
    const vak = document.createElement('section'), actief = orders.filter(o => o.status === 'actief');
    vak.innerHTML = (r.length ? '<h2 class="ds-kaart__titel">Uw hele reis</h2><div class="ds-collectie__raster">' + r.map(reisKaart).join('') + '</div>' : '') +
      (actief.length ? '<h2 class="ds-kaart__titel">Op uw bestemming</h2>' + actief.map(o => '<div data-best="' + esc(o.id) + '">' + kies('Dagen in ' + esc(o.vlucht.bestemming), 'data-best-n', [1, 2, 3, 4, 5, 7, 10, 14].map(n => '<option' + (n === 3 ? ' selected' : '') + '>' + n + '</option>').join('')) + knop('Kijk wat er is', 'data-best-ja') + '<div data-best-uit></div></div>').join('') : '');
    $('#inhoud').appendChild(vak);
    vak.querySelectorAll('[data-best]').forEach(x => x.querySelector('[data-best-ja]').addEventListener('click', () => {
      const o = actief.find(y => y.id === x.dataset.best), n = Number(x.querySelector('[data-best-n]').value);
      gevolgen.aanbod(x.querySelector('[data-best-uit]'), { stad: o.vlucht.bestemming, van: o.vlucht.datum, tot: new Date(Date.parse(o.vlucht.datum) + n * 86400000).toISOString().slice(0, 10), personen: o.reizigers.filter(y => !y.weg).length });
    }));
    vak.querySelectorAll('[data-heel]').forEach(x => {
      const id = x.dataset.heel, los = x.querySelector('[data-heel-los]'), bij = x.querySelector('[data-heel-bij]');
      if (los) los.addEventListener('click', async () => { los.disabled = true; try { await api('/api/mob/heelreis/loslaten', { id }); meld('Alles is losgelaten.'); herlaad(); } catch (e) { meld(e.message); los.disabled = false; } });
      if (bij) bij.addEventListener('click', async () => {
        let g; try { g = (await api('/api/mob/heelreis/bijwerken', { id })).gevolgen; } catch (e) { meld(e.message); return; }
        const uit = x.querySelector('[data-heel-uit]'); uit.innerHTML = gevolgen.html(Object.assign({ stil: [] }, g)) + knop('Akkoord, werk bij', 'data-heel-ja', 'primair');
        uit.querySelector('[data-heel-ja]').addEventListener('click', async () => { try { const a = await api('/api/mob/heelreis/bijwerken', { id, akkoord: g.bijkomend }); meld(a.mislukt.length ? 'Niet gelukt: ' + a.mislukt.join(' ') : 'Uw vervoer is bijgewerkt.'); herlaad(); } catch (e) { meld(e.message); } });
      });
    });
  }
  return { start, onderMijn };
};
})(window);
