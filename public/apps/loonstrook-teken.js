/* Mijn loon: een loonrun tekenen als eigenaar of accountant van een zaak.

   De zaak geeft een code voor precies een loonrun. Die code gaat bij elke stap mee; er
   blijft geen toegang achter op dit account (routes/payroll-os-vervanger.js). */
(function(){
  'use strict';
  window.RTGLoonrunTeken = function({ wortel, api, esc }){
    let code = '', run = null, melding = '';
    const ALS = { eigenaar: 'eigenaar', accountant: 'accountant' };
    const geld = c => { try { return new Intl.NumberFormat(document.documentElement.lang || 'nl', { style: 'currency', currency: run.valuta || 'EUR' }).format((c || 0) / (run.valuta === 'JPY' ? 1 : 100)); } catch (e) { return String((c || 0) / 100); } };
    const rij = (l, r, dik) => '<div class="rij' + (dik ? ' dik' : '') + '"><span class="lbl">' + esc(l) + '</span><span>' + esc(r) + '</span></div>';

    const veld = (id, label, max) => '<label class="ds-veld loon-regels"><span></span><span><span class="ds-veld__label">' + label + '</span><input class="ds-veld__invoer" id="' + id + '" autocomplete="off" maxlength="' + max + '"></span></label>';

    function teken(){
      const kop = melding ? '<p class="uitleg let" id="ltMelding" role="status">' + esc(melding) + '</p>' : '';
      if (!api){ wortel.innerHTML = '<p class="stil">Log eerst in via de leden-app.</p>'; return; }
      if (!run){
        wortel.innerHTML = kop + '<p class="stil">Bent u eigenaar of accountant van een zaak en kreeg u een code om een loonrun te tekenen? Vul hem hier in. U ziet eerst waar u voor tekent.</p>' +
          veld('ltCode', 'Code van de zaak', 60) +
          '<button class="knop" id="ltOpen" type="button">Bekijk de loonrun</button>';
        wortel.querySelector('#ltCode').value = code;   // na een weigering hoeft niemand de code over te typen
        return;
      }
      wortel.innerHTML = kop + '<div class="strookkop"><b>' + esc(run.zaak) + '<br><span class="stil">Loonrun ' + esc(run.periode) + (run.correctie ? ', correctie' : '') + '</span></b></div>' +
        rij('Netto samen', geld(run.totaalNettoCenten), true) + rij('Kosten voor de zaak', geld(run.totaalKostenCenten)) +
        (run.opDemoTabellen ? '<p class="uitleg let">Deze berekening staat op belastingtabellen die nog niet tegen de officiële bron zijn gelegd.</p>' : '') +
        run.stroken.map(s => '<details><summary>' + esc(s.naam) + ': netto ' + esc(geld(s.nettoCenten)) + '</summary>' +
          s.regels.map(r => rij(r.naam + (r.aantal != null ? ' (' + r.aantal + ')' : ''), geld(r.centen))).join('') +
          rij('Bruto', geld(s.brutoCenten), true) + '</details>').join('') +
        (run.bevindingen.length ? '<h2>Bijzonderheden</h2>' + run.bevindingen.map(b => '<p class="spoor">' + esc(b.uitleg) + (b.verklaring ? '<br><span class="stil">' + esc(b.verklaring) + '</span>' : '') + '</p>').join('') : '<p class="stil">Er zijn geen bijzonderheden gevonden.</p>') +
        '<p class="uitleg">U tekent als ' + esc(ALS[run.als]) + ' voor ' + esc(run.zaak) + '. Onder de handtekening staat uw codenaam. Het loonkantoor zet daarna de tweede handtekening.</p>' +
        '<button class="knop" id="ltTeken" type="button">Tekenen</button>' +
        veld('ltReden', 'Klopt er iets niet? Schrijf wat.', 300) + '<div>' +
        '<button class="knop" id="ltTerug" type="button">Terugsturen</button> <button class="knop" id="ltSluit" type="button">Sluiten</button></div>';
    }

    async function doe(knop, fn){
      knop.disabled = true; melding = '';
      try { await fn(); } catch (e) { melding = e.message; }
      teken();
    }
    wortel.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'ltOpen'){ code = wortel.querySelector('#ltCode').value.trim(); return doe(b, async () => { run = (await api('/api/member/loonrun/open', { code })).run; }); }
      if (b.id === 'ltSluit'){ run = null; code = ''; melding = ''; return teken(); }
      if (b.id !== 'ltTeken' && b.id !== 'ltTerug') return;
      const terug = b.id === 'ltTerug', reden = wortel.querySelector('#ltReden').value.trim();
      doe(b, async () => {
        const r = await api('/api/member/loonrun/teken', { code, ...(terug ? { terug: true, reden } : {}) });
        run = null; code = '';
        melding = r.getekend ? 'Getekend. Het loonkantoor zet de tweede handtekening.' : 'Teruggestuurd naar het loonkantoor.';
      });
    });
    teken();
  };
})();
