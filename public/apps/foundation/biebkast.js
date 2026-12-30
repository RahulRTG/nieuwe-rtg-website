/* DE BIBLIOTHEEKKAST -- bieb.html (de apps) en geloofbieb.html (de teksten) bladeren,
   zoeken, installeren en opruimen op dezelfde manier. Dat staat hier één keer; een
   bibliotheek geeft alleen haar route, haar filters, haar tegel en haar woorden mee.

   RTGBiebkast(b): b.route, b.lijst (veld met de eigen titels in het antwoord van /mijn),
   b.filters { elementId: veld }, b.intro(totaal), b.keuzes(d, vul), b.tegel(a, esc) geeft
   { boven, knoppen }, b.neem(id) = de knop, b.leeg, b.eenheid, b.naTeken(grid),
   b.uitvoer(rijen, mijn). Geeft { api, esc, $ }, of null zonder gezinssessie. */
(function () {
  'use strict';
  window.RTGBiebkast = function (b) {
    const $ = s => document.querySelector(s);
    const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    if (!window.Sessie || !Sessie.eisProfiel()) return null;
    Sessie.balk($('#balk'), { terug: 'index.html' });
    const sess = Sessie.huidig(), nl = n => n.toLocaleString(document.documentElement.lang || 'nl');
    const st = { zoek: '', pagina: 1, mijn: false };
    let rijen = [], klok, tekenVersie = 0;
    if ($('#zoekBegin')) $('#zoekBegin').onclick = () => $('#bZoek').focus();

    async function api(pad, body) {
      const r = await fetch(b.route + pad, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ code: sess.code, token: sess.token }, body || {})) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Er ging iets mis.');
      return d;
    }

    /* De bibliothecaris: advies uit de echte catalogus, en hij zegt het erbij als er geen
       model aan te pas kwam. */
    $('#bibGo').addEventListener('click', async () => {
      const knop = $('#bibGo'), uit = $('#bibUit');
      knop.disabled = true; uit.textContent = 'De bibliothecaris zoekt…';
      try {
        const d = await api('/ai', { vraag: $('#bibVraag').value });
        uit.innerHTML = (d.ai === false && d.modus === 'catalogusregels'
          ? '<p class="intro">Vaste catalogusselectie op zoekwoorden; geen modelantwoord.</p>' : '') + esc(d.antwoord)
          + (d.aanraders && d.aanraders.length ? '<ul class="s-16mvxxl">' + d.aanraders.map(a => '<li><b>' + esc(a.naam) + '</b> <span>· ' + esc(a.bieb) + '</span></li>').join('') + '</ul>' : '');
      } catch (e) { uit.textContent = e.message; }
      knop.disabled = false;
    });

    /* Meenemen (shared/uitvoer.js): de lijst die nu op het scherm staat. */
    if (window.RTGUitvoer) RTGUitvoer.bron(() => (rijen.length ? b.uitvoer(rijen, st.mijn) : null));

    function kaart(a, vanMij) {
      const t = b.tegel(a, esc);
      return '<div class="kaart app"><span class="cat">' + t.boven + '</span><b>' + esc(a.naam) + '</b>'
        + (a.uitleg ? '<small class="s-15vclsu">' + esc(a.uitleg) + '</small>' : '')
        + '<small>voor ' + esc(a.doelgroepLabel) + '</small><div class="rij">' + t.knoppen
        + (vanMij ? '<button class="knop stil bweg" data-id="' + esc(a.id) + '">Opruimen</button>'
          : b.neem(esc(a.id))) + '</div></div>';
    }
    function blader(d) {
      $('#bBlader').innerHTML = !d || d.paginas <= 1 ? '' : '<button class="knop stil" id="bVorig" aria-label="Vorige pagina"' + (d.pagina <= 1 ? ' disabled' : '') + '>←</button>'
        + '<span>pagina ' + nl(d.pagina) + ' van ' + nl(d.paginas) + (b.eenheid ? ' · ' + nl(d.totaal) + ' ' + b.eenheid : '') + '</span>'
        + '<button class="knop stil" id="bVolgend" aria-label="Volgende pagina"' + (d.pagina >= d.paginas ? ' disabled' : '') + '>→</button>';
      for (const [id, stap] of [['#bVorig', -1], ['#bVolgend', 1]]) if ($(id)) $(id).addEventListener('click', () => { st.pagina += stap; teken(); });
    }
    const doe = (knop, pad) => knop.addEventListener('click', async () => {
      knop.disabled = true;
      try { await api(pad, { id: knop.dataset.id }); await teken(); }
      catch (e) {
        knop.disabled = false;
        $('#bStatus').textContent = e.message + (pad === '/weg' ? ' Verwijderen is niet bevestigd.' : ' Controleer je verzameling voordat je opnieuw probeert.');
      }
    });
    async function teken() {
      const grid = $('#bGrid'), versie = ++tekenVersie, staat = { ...st };
      rijen = []; $('#bBlader').replaceChildren(); $('#bStatus').textContent = '';
      $('#bMijn').classList.toggle('aan', staat.mijn);
      $('#bMijn').setAttribute('aria-pressed', String(staat.mijn));
      try {
        const mijn = (await api('/mijn'))[b.lijst], ids = mijn.map(a => a.id);
        if (versie !== tekenVersie) return;
        const d = staat.mijn ? null : await api('/catalogus', Object.assign({}, staat, { mijn: undefined }));
        if (versie !== tekenVersie) return;
        rijen = d ? d.items : mijn;
        grid.innerHTML = rijen.map(a => kaart(a, staat.mijn || ids.includes(a.id))).join('') || '<div class="leeg">' + (staat.mijn ? b.leeg : 'Niets gevonden.') + '</div>';
        blader(d);
        grid.querySelectorAll('.bin').forEach(k => doe(k, '/installeer'));
        grid.querySelectorAll('.bweg').forEach(k => doe(k, '/weg'));
        if (b.naTeken) b.naTeken(grid);
      } catch (e) { if (versie !== tekenVersie) return; rijen = []; grid.innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; }
    }
    const zoekop = (veld, waarde) => { st[veld] = waarde; st.pagina = 1; st.mijn = false; teken(); };
    for (const [id, veld] of Object.entries(b.filters)) { st[veld] = ''; $('#' + id).addEventListener('change', e => zoekop(veld, e.target.value)); }
    $('#bZoek').addEventListener('input', () => { clearTimeout(klok); klok = setTimeout(() => zoekop('zoek', $('#bZoek').value), 300); });
    $('#bMijn').addEventListener('click', () => { st.mijn = !st.mijn; st.pagina = 1; teken(); });

    const vul = (id, alles, lijst) => { $('#' + id).innerHTML = '<option value="">' + alles + '</option>' + lijst.map(([w, t]) => '<option value="' + esc(w) + '">' + esc(t) + '</option>').join(''); };
    (async () => {
      try { const d = await api(''); $('#biebIntro').textContent = b.intro(nl(d.totaal)); b.keuzes(d, vul); }
      catch (e) { $('#bGrid').innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; return; }
      teken();
    })();
    return { api, esc, $ };
  };
})();
