(function (w) {
'use strict';
/* De hele reis in een keer: vervoer naar de luchthaven, de vlucht en vervoer
   daarna, van losse vervoerders, met een totaal en een knop. Wat vastligt en
   wat nog wacht op een ander (een chauffeur) staat per onderdeel. */
w.RTGHeelReis = function (c) {
  const { $, esc, api, meld, datum, euro, knop, kaart, kies, verbinding, gevolgen, geboekt, herlaad, blijf, scherm } = c;
  const klok = at => new Intl.DateTimeFormat(document.documentElement.lang || 'nl', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }).format(new Date(at)) + ' (NL-tijd)';
  const OVERZICHT = w.RTGReisOverzicht(c);
  let PLEK = [];
  const spec = i => { const p = PLEK[Number(i)]; return !p ? undefined : p.soort === 'favoriet' ? { favoriet: p.code } : p.soort === 'halte' ? { halte: p.code } : { zaak: p.code }; };
  const opties = eerste => '<option value="">' + eerste + '</option>' + PLEK.map((p, i) => '<option value="' + i + '">' + esc(p.naam) + '</option>').join('');

  async function start(v, n) {
    const hier = blijf();
    try { PLEK = (await api('/api/mob/plekken', { limiet: 200 })).plekken.filter(p => p.code !== 'LUCHT'); } catch (x) { meld(x.message); return; }
    if (!hier()) return;
    scherm('taak', '<section class="ds-taak" data-heelreis><p class="ds-label">' + esc(v.nummer) + '</p><h2 class="ds-titel">De hele reis naar ' + esc(v.bestemming) + '</h2>' +
      '<p class="ds-meta">' + datum(v.datum) + ' · vertrek ' + esc(v.tijd) + '</p><div class="ds-velden">' +
      kies('Ik vertrek vanaf', 'id="hrVan"', opties('Ik regel dit zelf')) + kies('Na de landing naar', 'id="hrNaar"', opties('Ik regel dit zelf')) +
      kies('Aantal reizigers', 'id="hrAantal"', [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => '<option>' + n + '</option>').join('')) + '</div>' +
      knop('Bekijk de hele reis', 'id="hrPlan"', 'primair') + '<div id="hrUit" aria-live="polite"></div>' + knop('Terug', 'id="hrTerug"') + '</section>');
    $('#hrAantal').value = String(n || 1);
    $('#hrTerug').addEventListener('click', herlaad);
    /* Verandert het formulier, dan hoort een plan dat nog onderweg is er niet meer bij:
       anders staan er drie reizigers boven een plan voor een. */
    ['hrVan', 'hrNaar', 'hrAantal'].forEach(i => $('#' + i).addEventListener('change', () => { blijf(); $('#hrUit').innerHTML = ''; }));
    $('#hrPlan').addEventListener('click', async () => {
      const wens = { vluchtId: v.id, aantal: Number($('#hrAantal').value), van: spec($('#hrVan').value || NaN), naar: spec($('#hrNaar').value || NaN) }, hier = blijf();
      let p, mis; try { p = await api('/api/mob/heelreis/plan', wens); } catch (x) { mis = x.message; }
      if (!hier() || !$('#hrUit')) return;   // het bord kan er al staan
      if (mis) { $('#hrUit').innerHTML = '<p class="ds-status__tekst">' + esc(mis) + '</p>'; return; }
      /* Een sleutel per plan: na een mislukte boeking is een nieuw plan een nieuwe poging. */
      toonPlan(p, wens, w.RTGIdem('heelreis'));
    });
  }
  const etappe = e => '<li class="ds-lijst__rij"><span></span><span><span class="ds-lijst__titel">' + esc(e.wijze === 'taxi' ? (e.aantal > 1 ? e.aantal + ' taxi\'s' : 'Taxi') : e.wijze === 'ov' ? e.lijn : 'Lopen') + ' · ' + klok(e.vertrekAt) + '</span><span class="ds-lijst__tekst">' + esc(e.van) + ' → ' + esc(e.naar) + ' · ' + e.minuten + ' min' +
    (e.wijze === 'ov' && !e.vooraf ? ' · u checkt zelf in' : '') + '</span></span><span></span></li>';
  function toonPlan(p, wens, idem) {
    p.over = p.over || []; p.over.forEach(o => { if (o.opties.length) p[o.id] = o; }); const KANT = ['voor', ...p.over.map(o => o.id), 'na'];
    const deel = (kant, titel, label) => (p[kant] ? '<h3 class="ds-kaart__titel">' + titel + '</h3>' + kies(label, 'data-hr="' + kant + '"', p[kant].opties.map(o => '<option value="' + esc(o.id) + '">' + esc(o.naam) + ' · ' + o.minuten + ' min · ' + euro(o.prijs) + (o.onderweg ? ' en onderweg ongeveer ' + euro(o.onderweg) : '') + '</option>').join('') + (kant.startsWith('over') ? '<option value="zelf">Ik regel dit zelf</option>' : '')) + '<ul class="ds-lijst" data-hre="' + kant + '"></ul>' : '');
    $('#hrUit').innerHTML = deel('voor', 'Naar de luchthaven', 'Vervoer naar de luchthaven') + '<h3 class="ds-kaart__titel">Uw vlucht</h3><p class="ds-meta">' + esc(p.vlucht.nummer) + ' · ' + klok(p.vlucht.vertrekAt) + ' · ' + p.aantal + ' × ' + euro(p.vlucht.prijs) + '</p><p class="ds-meta">' + esc(p.vlucht.annuleren) + '</p>' + p.over.map(o => (o.opties.length ? deel(o.id, 'Overstap in ' + esc(o.plaats), 'Vervoer bij de overstap in ' + esc(o.plaats)) : '<h3 class="ds-kaart__titel">Overstap in ' + esc(o.plaats) + '</h3><p>Van ' + esc(o.van) + ' naar ' + esc(o.naar) + ' regelt u zelf: ' + esc(o.reden) + '</p>')).join('') + deel('na', 'Na de landing', 'Vervoer na de landing') +
      '<p class="ds-kaart__titel" id="hrTotaal"></p><p class="ds-meta" id="hrBetaal"></p><button class="ds-knop ds-knop--primair ds-knop--breed ds-taak__actie" type="button" id="hrBoek">Boek alles</button>';
    const keus = () => { const uit = {}; let t = p.vlucht.prijs * p.aantal, nu = 0, onderweg = 0; for (const k of KANT) if (p[k]) { const kz = document.querySelector('[data-hr="' + k + '"]').value, o = p[k].opties.find(x => x.id === kz); if (!o) { uit[k] = 'zelf'; document.querySelector('[data-hre="' + k + '"]').innerHTML = ''; continue; } uit[k] = o.id; t += o.prijs; onderweg += o.onderweg || 0;
      nu += o.etappes.filter(e => e.wijze === 'ov' && e.vooraf).reduce((s, e) => s + e.perStuk * e.aantal, 0); document.querySelector('[data-hre="' + k + '"]').innerHTML = o.etappes.map(etappe).join(''); } return Object.assign(uit, { totaal: t, nu, onderweg }); };
    const tel = () => { const k = keus(); $('#hrTotaal').textContent = 'Totaal ' + euro(k.totaal);
      $('#hrBetaal').textContent = (k.nu ? 'U betaalt nu ' + euro(k.nu) + ' voor uw kaartjes, uit uw RTG-wallet; is er te weinig saldo, dan laadt die automatisch bij. ' : '') + (k.onderweg ? 'Onderweg betaalt u zelf nog ongeveer ' + euro(k.onderweg) + '; dat zit niet in dit totaal. ' : '') + 'Voor de vlucht wordt niets afgerekend: dat deel is een oefenversie. Een taxi betaalt u na de rit. Lukt er een onderdeel niet, dan draaien we alles terug.'; };
    document.querySelectorAll('[data-hr]').forEach(x => x.addEventListener('change', tel)); tel();
    $('#hrBoek').addEventListener('click', async e => {
      e.target.disabled = true; const k = keus(), veld = $('#hrBetaal');
      try { await api('/api/mob/heelreis/boek', Object.assign({}, wens, k, { nu: undefined, onderweg: undefined, kenmerk: p.vlucht.kenmerk, idem: idem + '-' + [KANT.map(x => k[x]).join('.'), k.totaal, $('#hrVan').value, $('#hrNaar').value].join('.') })); geboekt(e.target, 'Uw hele reis staat in RTG.'); }
      catch (x) { e.target.disabled = false; veld.textContent = x.message; meld((veld.isConnected ? '' : p.vlucht.nummer + ': ') + x.message); }
    });
  }

  /* ---- onder Mijn reizen ---- */
  async function onderMijn(orders) {
    /* Eerst de plek, dan pas vragen: opent u intussen een ander scherm, dan komt
       het antwoord daar niet tussen te staan. */
    /* Naar RTG Airport zonder terugreis is naar huis; met terugreis verblijft u in de stad van de luchthaven. */
    const vak = document.createElement('section'), actief = orders.filter(o => o.status === 'actief' && (o.terug || o.vlucht.bestemming !== 'RTG Airport')).map(o => ({ o, ter: verbinding.verblijf(o) })).filter(x => x.ter);
    const reis = document.createElement('section'); $('#inhoud').append(reis, vak); await OVERZICHT.toon(reis);
    const DAGEN = [1, 2, 3, 4, 5, 7, 10, 14], keuze = n => DAGEN.find(d => d >= n) || 14;
    vak.innerHTML = (actief.length ? '<h2 class="ds-kaart__titel">Op uw bestemming</h2>' + actief.map(({ o, ter }) => '<div data-best="' + esc(o.id) + '">' + kies('Dagen in ' + esc(o.vlucht.stad || o.vlucht.bestemming), 'data-best-n', DAGEN.map(n => '<option' + (n === keuze(ter.nachten) ? ' selected' : '') + '>' + n + '</option>').join('')) + knop('Kijk wat er is', 'data-best-ja') + '<div data-best-uit></div></div>').join('') : '');
    vak.querySelectorAll('[data-best]').forEach(x => x.querySelector('[data-best-ja]').addEventListener('click', () =>
      gevolgen.aanbod(x.querySelector('[data-best-uit]'), actief.find(y => y.o.id === x.dataset.best).ter.reis(Number(x.querySelector('[data-best-n]').value)))));
  }
  return { start, onderMijn };
};
})(window);
