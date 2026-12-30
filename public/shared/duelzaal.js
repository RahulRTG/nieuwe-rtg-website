/* DE DUELZAAL -- de Arena en de Sociëteit, één keer.

   Beide zalen (apps/foundation) spelen op dezelfde
   spelmotor (/api/rtf/spel/*): dezelfde deur, dezelfde uitnodigingen, dezelfde keuze van
   tegenstanders, hetzelfde wachten en volgen. Een zaal houdt zelf alleen haar sfeer, haar
   duels en haar woorden. Er wordt hier niets bewaard en er is geen ranglijst.

   RTGDuelzaal(z) geeft null zonder gezinssessie; de deur staat er dan al. Verder: z.schermen,
   z.duels { soort: { naam, scherm, toon(), begin?() } } en z.uitslag() { kop, sub, rij(i), na?(el) }. */
(function () {
  'use strict';
  const WACHT = 'We wachten tot iedereen de uitdaging heeft aangenomen...';

  window.RTGDuelzaal = function (z) {
    const $ = s => document.querySelector(s);
    let sess = null;
    try { sess = JSON.parse(localStorage.getItem('rtf_sessie') || 'null'); } catch (e) {}
    // de deur op de zaal zelf, zodat je blijft waar je heen wilde (TAKEN 5.5)
    if (!sess || !sess.token) {
      if (!window.RTGDeur) { location.href = '/apps/foundation/index.html'; return null; }
      setTimeout(() => RTGDeur.toon(document.getElementById('main') || document.body, { soort: 'gezin' }), 0);
      return null;
    }
    const st = { potje: null, soort: Object.keys(z.duels)[0] };
    const gekozen = new Map(); // key -> bron ('vriend' | 'klas' | 'cn:<naam>')
    let klok = null;
    const timers = new Set();
    function later(fn, ms) {
      const t = setTimeout(() => { timers.delete(t); fn(); }, ms);
      timers.add(t); return t;
    }
    function ruimTimers() { for (const t of timers) clearTimeout(t); timers.clear(); }

    async function post(pad, body) {
      const r = await fetch(pad, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ code: sess.code, token: sess.token }, body || {})) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Er ging iets mis.');
      return d;
    }
    const api = (actie, body) => post('/api/rtf/spel/' + actie, body);
    const maak = (soort, klasse, tekst) => { const e = document.createElement(soort); if (klasse) e.className = klasse; if (tekst != null) e.textContent = tekst; return e; };

    function toon(id) {
      ruimTimers();
      document.querySelectorAll('.pad.aan').forEach(p => p.classList.remove('aan'));
      document.querySelectorAll('.fb').forEach(p => { p.className = 'fb'; p.textContent = ''; });
      z.schermen.forEach(s => { $('#' + s).hidden = s !== id; });
      $('#bovenrij').hidden = id === 'sMenu';
      const doel = id === 'sMenu' ? $('[data-start="' + st.soort + '"]') || $('#' + id) : $('#' + id);
      if (doel) { if (doel.tagName !== 'BUTTON') doel.tabIndex = -1; doel.focus({ preventScroll: true }); }
      window.scrollTo({ top: 0, behavior: 'instant' });
      if (id === 'sMenu') { st.potje = null; clearInterval(klok); laadUitnodigingen(); }
    }
    document.querySelectorAll('[data-terug]').forEach(b => b.addEventListener('click', () => toon('sMenu')));
    $('#terugMenu').addEventListener('click', async () => {
      if (st.potje && st.potje.status === 'bezig') { try { await api('opgeven', { id: st.potje.id }); } catch (e) {} }
      toon('sMenu');
    });
    $('#naarhuis').addEventListener('click', () => { location.href = '/apps/foundation/index.html'; });

    async function laadUitnodigingen() {
      const vak = $('#uitnodigingen');
      try {
        const mijn = ((await api('mijn')).uitnodigingen || []).filter(u => z.duels[u.soort]);
        vak.textContent = '';
        for (const u of mijn.slice(0, 4)) {
          const rij = maak('div', 'uitnodiging'), knop = maak('button', '', z.meeKnop);
          knop.type = 'button';
          knop.addEventListener('click', async () => {
            try { await api('antwoord', { id: u.id, akkoord: true }); openPotje(u.id); } catch (e) { rij.remove(); }
          });
          rij.append(maak('span', '', u.van + ' daagt je uit: ' + u.naam), knop); vak.append(rij);
        }
      } catch (e) {}
    }
    setInterval(() => { if (!$('#sMenu').hidden && !document.hidden) laadUitnodigingen(); }, 5000);

    /* ---------- tegenstanders kiezen ---------- */
    function telStart() { $('#kiesStart').disabled = !gekozen.size; if (z.keuzeKlaar) z.keuzeKlaar(st.soort, gekozen.size); }
    function persoon(naam, waar) {
      const rij = maak('button', 'persoon');
      rij.type = 'button'; rij.setAttribute('aria-pressed', 'false');
      rij.append(maak('span', 'vink'), maak('span', 'wie', naam), maak('span', 'waar', waar));
      return rij;
    }
    async function kies(soort) {
      st.soort = soort; gekozen.clear();
      $('#kiesKop').textContent = z.duels[soort].naam + ': wie daag je uit?';
      const lijst = $('#kiesLijst'); lijst.textContent = 'Even laden...';
      if (z.voorKeuze) await z.voorKeuze(soort);
      telStart(); toon('sKies');
      let vrienden = [], klasgenoten = [];
      try { vrienden = (await post('/api/rtf/social/connections')).connections || []; } catch (e) {}
      try { klasgenoten = (await api('klasgenoten')).klasgenoten || []; } catch (e) {}
      lijst.textContent = '';
      const alVriend = new Set(vrienden.map(v => v.key));
      for (const [kop, rijen, bron] of [['Vrienden', vrienden, 'vriend'], ['Klasgenoten', klasgenoten.filter(k => !alVriend.has(k.key)), 'klas']]) {
        if (rijen.length) lijst.append(maak('h3', '', kop));
        for (const p of rijen) {
          const rij = persoon(p.codename || p.codenaam, bron === 'klas' ? (p.klas || 'klasgenoot') : 'vriend');
          rij.addEventListener('click', () => {
            if (gekozen.has(p.key)) gekozen.delete(p.key); else if (gekozen.size < 3) gekozen.set(p.key, bron);
            const aan = gekozen.has(p.key);
            rij.classList.toggle('aan', aan); rij.setAttribute('aria-pressed', String(aan)); rij.querySelector('.vink').textContent = aan ? '✓' : '';
            telStart();
          });
          lijst.append(rij);
        }
      }
      if (!lijst.children.length) lijst.textContent = z.leegTekst;
    }
    /* Uitnodigen op codenaam: alleen in een zaal die daar een veld voor heeft. */
    if ($('#cnVoeg')) $('#cnVoeg').addEventListener('click', () => {
      const naam = $('#cnVeld').value.trim(), key = 'cn:' + naam.toLowerCase();
      if (naam.length < 2 || gekozen.size >= 3 || gekozen.has(key)) return;
      gekozen.set(key, 'cn:' + naam);
      const rij = persoon(naam, 'op codenaam'); rij.setAttribute('aria-label', naam + ' verwijderen'); rij.classList.add('aan'); rij.setAttribute('aria-pressed', 'true'); rij.querySelector('.vink').textContent = '✓';
      rij.addEventListener('click', () => { gekozen.delete(key); rij.remove(); telStart(); });
      $('#kiesLijst').append(rij); $('#cnVeld').value = ''; telStart();
    });
    $('#kiesStart').addEventListener('click', async () => {
      const wie = { vrienden: [], klasgenoten: [], codenamen: [] };
      for (const [key, bron] of gekozen) {
        if (bron === 'vriend') wie.vrienden.push(key); else if (bron === 'klas') wie.klasgenoten.push(key); else wie.codenamen.push(bron.slice(3));
      }
      // een tweede tik is hetzelfde potje
      const knop = $('#kiesStart'); if (!knop.dataset.idem) knop.dataset.idem = RTGIdem('spel-nieuw');
      try {
        const d = await api('nieuw', Object.assign({ soort: st.soort, grootte: gekozen.size + 1, idem: knop.dataset.idem }, wie, z.nieuw ? z.nieuw(st.soort) : {}));
        delete knop.dataset.idem; wacht(d.id);
      } catch (e) { if (z.fout) z.fout(e); else alert(e.message); }
    });

    /* ---------- wachten, spelen, uitslag ---------- */
    function wacht(id) {
      $('#wachtWie').textContent = WACHT; toon('sWacht'); clearInterval(klok);
      klok = setInterval(async () => {
        try { st.potje = (await api('staat', { id })).potje; if (st.potje.status !== 'wacht') verder(id); }
        catch (e) { clearInterval(klok); toon('sMenu'); }
      }, 2000);
    }
    function verder(id) {
      if (st.potje.status === 'bezig') startDuel(); else if (st.potje.status === 'klaar') uitslag(); else if (id) wacht(id);
    }
    async function openPotje(id) {
      try { st.potje = (await api('staat', { id })).potje; st.soort = st.potje.soort; verder(id); } catch (e) { toon('sMenu'); }
    }
    function startDuel() {
      const duel = z.duels[st.soort];
      if (duel.begin) duel.begin();
      toon(duel.scherm); duel.toon(); clearInterval(klok);
      klok = setInterval(async () => {
        if (!st.potje || document.hidden) return;
        try {
          st.potje = (await api('staat', { id: st.potje.id })).potje;
          if (st.potje.status === 'klaar') uitslag(); else duel.toon();
        } catch (e) {}
      }, 2500);
    }
    /* Is het potje met deze zet uit, dan komt de uitslag na `naMs` en is `uit` waar. */
    async function zet(wat, naMs) {
      const r = await api('zet', { id: st.potje.id, zet: wat });
      if (r.potje) st.potje = r.potje;
      if (r.potje && r.potje.status === 'klaar') { r.uit = true; if (naMs) later(uitslag, naMs); else uitslag(); }
      return r;
    }
    function standRijen(el, wat) {
      el.textContent = '';
      if (st.potje) st.potje.spelers.forEach((cn, i) => {
        const rij = maak('div', 'rij' + (i === st.potje.ik ? ' ik' : ''));
        rij.append(maak('b', '', cn), maak('span', 'voortgang', wat(i))); el.append(rij);
      });
    }
    function fb(el, goed, tekst) {
      el.textContent = tekst; el.className = 'fb ' + (goed ? 'goed' : 'fout');
      later(() => { el.textContent = ' '; el.className = 'fb'; }, z.fbMs);
    }
    function uitslag() {
      if (!st.potje) return;
      clearInterval(klok);
      const u = z.uitslag(), el = $('#uitslagStand');
      $('#uitslagKop').textContent = u.kop; $('#uitslagSub').textContent = u.sub + ' Niets wordt bewaard.';
      standRijen(el, i => ((st.potje.staat || {}).stand ? u.rij(i) : '')); if (u.na) u.na(el);
      toon('sUitslag');
    }
    /* Een uitnodiging elders wijst met ?potje= hierheen. */
    function begin() { const id = new URLSearchParams(location.search).get('potje'); if (id) openPotje(id); else laadUitnodigingen(); }
    return { $, api, st, toon, kies, openPotje, standRijen, fb, zet, begin, telStart, later };
  };
})();
