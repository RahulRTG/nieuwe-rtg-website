/* DE REGEL VAN EEN WERELD -- Kantoor en Sociaal tekenen dezelfde rij, dezelfde poorten en
   dezelfde iconen. Eén keer hier; een wereld geeft alleen haar woorden en haar poorten.

   RTGWereldregel({ soort, open, onder(x), poorten }) geeft { regel, poorten, naam,
   opDeKlok, tijdlijn }. Er wordt niets verzonnen: zonder datum staat er een streep en geen dag, en een
   feit staat er alleen als het domein het weet. */
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  /* Eén iconenset, 24x24 grid, één lijndikte (ONTWERP.md par. 13): inline SVG en geen
     emoji, want een emoji ziet er op elk toestel anders uit. */
  const ICO = {
    klok: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    lijst: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    blad: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/>',
    map: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.6-.8L9.4 3.8A2 2 0 0 0 7.8 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/>',
    mens: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'
  };
  const ic = (naam, n) => '<svg width="' + (n || 16) + '" height="' + (n || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICO[naam] + '</svg>';
  const WD = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
  const MND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  const VANDAAG = new Date().toISOString().slice(0, 10);

  function dag(d, tijd) {
    if (!d) return '<span class="mnd">&mdash;</span>';
    const x = new Date(d + 'T00:00:00'), goed = !isNaN(x);
    // twee cijfers, want 06 en 29 horen in een kolom even breed te zijn
    return '<span class="wd">' + (goed ? WD[x.getDay()] : '') + '</span><span class="nr rtg-datum">' + (goed ? String(x.getDate()).padStart(2, '0') : esc(d)) + '</span>'
      + (d === VANDAAG && tijd ? '<span class="uur">' + esc(tijd) + '</span>' : '<span class="mnd">' + (goed ? MND[x.getMonth()] : '') + '</span>');
  }

  window.RTGWereldregel = function (w) {
    const naam = x => x.titel || w.soort[x.soort] || 'Regel';
    function regel(x) {
      const sig = x.sig ? ' data-sig="' + esc(x.sig) + '"' : '', feiten = [];
      if (x.open) feiten.push('<span class="open">' + ic('lijst') + esc(x.open) + ' ' + w.open + '</span>');
      if (x.door) feiten.push('<span>' + ic('mens') + esc(x.door) + '</span>');
      return '<a class="reis" href="' + esc(x.link) + '"' + sig + '><span class="stip"></span><span class="doos"><span class="dag">' + dag(x.wanneer, x.tijd) + '</span>'
        + '<span class="kern"><h3>' + esc(naam(x)) + '</h3>'
        + (x.status ? '<span class="status"><span class="rtg-status"' + sig + ' data-teken="' + esc(x.teken || '·') + '">' + esc(x.status) + '</span></span>' : '')
        + (feiten.length ? '<span class="feiten">' + feiten.join('<span aria-hidden="true">·</span>') + '</span>' : '')
        + '<span class="onder">' + (x.kenmerk ? '<button class="rtg-ref" type="button" data-ref="' + esc(x.kenmerk) + '" title="Kopieer kenmerk">' + esc(x.kenmerk) + '</button>' : '')
        + (w.onder ? w.onder(x) : '') + '<span class="bron">' + esc(x.app) + '</span></span></span></span><span class="pijl" aria-hidden="true">&rsaquo;</span></a>';
    }
    /* De poorten zijn LINKS naar volwaardige producten, geen vervangingen (PLATFORM.md). */
    const poorten = () => w.poorten.map(([n, zin, href, icoon]) => '<a class="poort" href="' + href + '"><span class="ic">' + ic(icoon, 22) + '</span><b>' + esc(n) + '</b><span>' + esc(zin) + '</span></a>').join('');
    /* Alleen wat vandaag een UUR heeft hoort op een lijn die op tijd loopt; de rest blijft in
       het register. De toelichting zegt alleen wat het domein weet. */
    const opDeKlok = x => x.wanneer === VANDAAG && !!x.tijd;
    function tijdlijn(regels) {
      const punten = regels.filter(opDeKlok).sort((a, b) => String(a.tijd).localeCompare(String(b.tijd)));
      document.querySelector('#vandaagVak').hidden = !punten.length;
      document.querySelector('#telVandaag').textContent = punten.length ? punten.length + (punten.length === 1 ? ' moment' : ' momenten') : '';
      return { punten, el: punten.length ? RTGCanvas.lijn('#vandaag', punten.map(x => ({ uur: x.tijd, titel: naam(x), sig: x.sig,
        toe: x.status ? x.app + ' · ' + x.status : x.app, href: x.link }))) : null };
    }
    return { regel, poorten, naam, opDeKlok, tijdlijn };
  };
  window.RTGWereldregel.VANDAAG = VANDAAG;

  /* Een kenmerk is met een klik mee te nemen. Op data-ref en niet op de klasse: `rtg-ref` is
     een vorm, en er staan knoppen in die vorm die geen kenmerk dragen. */
  document.addEventListener('click', e => {
    const b = e.target.closest('.rtg-ref[data-ref]');
    if (!b) return;
    e.preventDefault();
    try {
      navigator.clipboard.writeText(b.dataset.ref);
      const oud = b.textContent; b.textContent = 'gekopieerd';
      setTimeout(() => { b.textContent = oud; }, 1200);
    } catch (err) {}
  });
})();
