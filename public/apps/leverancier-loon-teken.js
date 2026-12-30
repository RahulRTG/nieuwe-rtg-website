/* De loonrun waar de enige manager zelf in staat: iemand anders tekent voor de zaak.

   Hoort bij leverancier-loon.js, dat de runs toont en de klik doorgeeft. Wie er mag
   tekenen, het bedrag en de code komen van de server (routes/payroll-os-vervanger.js). */
(function(){
  'use strict';
  let code = null;   // alleen direct na het maken te lezen; de server kent hem daarna niet meer
  const WIE = { eigenaar: ['hl.w.eigenaar', 'de eigenaar'], accountant: ['hl.w.accountant', 'uw accountant'], rtg: ['hl.w.rtg', 'RTG'] };
  const zin = t => '<div class="tkc-who">' + t + '</div>';
  const knop = (wat, tekst, extra) => '<button class="obtn" data-hlwie="' + wat + '"' + (extra || '') + '>' + tekst + '</button>';

  function kaart(r, t, T, esc, geld){
    const kop = zin(T('hl.zelfin', 'U staat zelf in deze loonrun. Niemand tekent zijn eigen loon.'));
    if (!t.nodig) return kop + zin(T('hl.anderman', 'Een andere manager van uw zaak kan hem tekenen.'));
    const v = t.vervanger && !t.vervanger.verlopen ? t.vervanger : null, p = t.prijs;
    let stand = '';
    if (v){
      const w = T(...WIE[v.soort]);
      stand = '<div id="hlWacht">' + zin(T('hl.wachtop', 'Wacht op') + ' ' + w + '.' +
        (v.prijs ? ' ' + T('hl.afgesproken', 'U ging akkoord met') + ' ' + geld(v.prijs.totaalCenten) + '.' : '') +
        (v.tot ? ' ' + T('hl.codetot', 'De code werkt tot en met') + ' ' + new Date(v.tot).toLocaleDateString(document.documentElement.lang || undefined) + '.' : '')) +
        (code && code.run === r.id ? '<label>' + T('hl.code', 'Code, eenmalig te zien') + '<input class="st-in" id="hlCode" readonly value="' + esc(code.code) + '"></label>' +
          zin(T('hl.codeuitleg', 'Geef deze code zelf door. Hij opent alleen deze loonrun, bij Mijn loon in het eigen RTG-account.')) : '') +
        knop('intrekken', T('hl.trekin', 'Intrekken'), ' data-run="' + esc(r.id) + '"') + '</div>';
    }
    const id = ' data-run="' + esc(r.id) + '"';
    return kop + stand + (v && v.soort === 'rtg' ? '' : zin(T('hl.wietekent', 'Wie tekent er voor uw zaak?')) +
      knop('eigenaar', T('hl.k.eigenaar', 'Code voor de eigenaar'), id) + knop('accountant', T('hl.k.accountant', 'Code voor de accountant'), id) +
      (p ? zin(T('hl.rtgprijs', 'RTG kan ook tekenen. Dat kost per keer') + ' ' + geld(p.centen) + ' ' + T('hl.exbtw', 'zonder btw') +
          (p.btwCenten ? ', ' + geld(p.totaalCenten) + ' ' + T('hl.inbtw', 'met btw') : '') + '. ' + T('hl.rtgfactuur', 'U krijgt pas een factuur als RTG heeft getekend.')) +
        knop('rtg', T('hl.k.rtg', 'Laat RTG tekenen voor') + ' ' + geld(p.totaalCenten), id)
        : zin(T('hl.rtgnee', 'RTG kan nu niet tekenen: voor uw land is nog niet vastgesteld welke btw geldt.'))));
  }

  async function klik(b, t, ctx, T, opnieuw){
    const wat = b.dataset.hlwie, runId = b.dataset.run;
    b.disabled = true;
    try {
      const r = await ctx.api('/supplier/payroll/vervanger', wat === 'intrekken' ? { runId, intrekken: true }
        : { runId, soort: wat, ...(wat === 'rtg' ? { akkoordCenten: t.prijs.totaalCenten } : {}) });
      code = r.code ? { run: runId, code: r.code } : null;
      ctx.toast(wat === 'intrekken' ? T('hl.ingetrokken', 'Ingetrokken.') : wat === 'rtg' ? T('hl.rtggevraagd', 'RTG is gevraagd om te tekenen. U krijgt bericht.') : T('hl.codeklaar', 'De code staat klaar.'));
    } catch(e){ ctx.toast(e.message); }
    b.disabled = false;
    await opnieuw();
  }

  window.RTGLoonTeken = { kaart, klik };
})();
