/* DE KNOPPEN NAAST HET BOUWDOEK -- blok kiezen, beeld kiezen en uploaden, kleuren en
   thema, versie per toestel. Zie bouwdoek.js voor het doek zelf.

   De knoppen staan in het scherm (daar vindt Rahul ze), hier staat wat ze doen. Een
   scherm dat een knop niet heeft, slaat dat deel over: de redactie heeft geen vrije
   kleuren. `fotos()` en `upload(dataUrl, bestand)` zijn van het scherm, want elk
   scherm bewaart zijn foto's bij zijn eigen eigenaar. */
(function () {
  'use strict';
  const B = window.RTGBouwblok, $ = s => document.querySelector(s);
  const op = (kies, wat, doe) => { const e = $(kies); if (e) e.addEventListener(wat, doe); };
  const lees = bestand => new Promise((goed, fout) => {
    const f = new FileReader(); f.onload = () => goed(f.result); f.onerror = () => fout(new Error('Dit bestand kon niet worden gelezen.')); f.readAsDataURL(bestand);
  });

  window.RTGBouwdoek.paneel = function (doek, o) {
    const D = o.ontwerp; let eigen = [], salon = [];
    const knop = (doel, fn) => { const b = B.el('button'); b.type = 'button'; b.addEventListener('click', fn); doel.appendChild(b); return b; };

    function blokken() {
      const g = $('#blokkies'); if (!g) return; g.textContent = ''; g.className = 'ds-bouwdoek-keuze';
      doek.types.forEach(t => {
        const b = knop(g, () => {
          doek.voegToe(t.t); $('#blokSheet').close();
          setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 40);
        });
        b.setAttribute('data-contextactie', ''); b.setAttribute('data-stand', 'blok-' + t.t);
        const k = B.el('span', 'k'); k.textContent = t.k; b.append(t.n, k);
      });
    }
    /* Eigen foto's eerst, daarna Uit De Salon met naam; zonder Salon het campagnebeeld. */
    function beelden() {
      const g = $('#beeldgrid'); if (!g) return; g.textContent = ''; g.className = 'ds-bouwdoek-beelden';
      const tegel = (src, titel) => { const b = knop(g, () => doek.kies(src)), i = document.createElement('img'); b.title = titel; i.src = src; i.alt = titel; b.appendChild(i); };
      eigen.forEach(src => tegel(src, 'Eigen foto'));
      (salon.length ? salon : B.BEELDEN.map(src => ({ src, naam: 'RTG-campagne' }))).forEach(f => tegel(f.src, f.naam ? 'Uit De Salon · ' + f.naam : 'Uit De Salon'));
    }
    function kleuren() {
      const d = D(), k = d.kleuren || {}, basis = B.THEMA_KLEUR[d.thema] || B.THEMA_KLEUR.donker;
      [['#kAcc', d.accent || '#7F1634'], ['#kBg', k.bg || basis.bg], ['#kTxt', k.txt || basis.txt], ['#kCard', k.card || basis.card]]
        .forEach(([kies, waarde]) => { const e = $(kies); if (e) e.value = waarde; });
      if ($('#themaKnop')) $('#themaKnop').textContent = d.thema === 'licht' ? 'Licht' : 'Donker';
      const g = $('#swatches'); if (!g) return; g.textContent = '';
      B.ACCENTEN.forEach(c => {
        const b = knop(g, () => { D().accent = c; kleuren(); doek.render(); });
        b.className = 'swatch ds-werkos-kleurstaal' + (c === d.accent ? ' actief' : ''); b.style.background = c; b.title = c; b.setAttribute('aria-label', 'Accentkleur ' + c);
      });
    }
    const kleur = naam => e => { const d = D(); d.kleuren = d.kleuren || {}; d.kleuren[naam] = e.target.value; doek.render(); };

    op('#blokKnop', 'click', () => $('#blokSheet').showModal());
    op('#bewerkKnop', 'click', () => doek.zetBewerk(!doek.st.bewerk));
    op('#themaKnop', 'click', () => { const d = D(); d.thema = d.thema === 'donker' ? 'licht' : 'donker'; kleuren(); doek.render(); });
    op('#kAcc', 'input', e => { D().accent = e.target.value; kleuren(); doek.render(); });
    op('#kBg', 'input', kleur('bg')); op('#kTxt', 'input', kleur('txt')); op('#kCard', 'input', kleur('card'));
    op('#kReset', 'click', () => { D().kleuren = {}; kleuren(); doek.render(); });
    op('#uploadKnop', 'click', () => $('#fotoIn').click());
    op('#fotoIn', 'change', async e => {
      const f = e.target.files && e.target.files[0], zeg = t => { $('#uploadStatus').textContent = t; };
      e.target.value = ''; if (!f) return;
      if (f.size > 2.2 * 1024 * 1024) { zeg('Te groot (max ~2 MB).'); return; }
      zeg('Scannen en opslaan…');
      try { eigen = (await o.upload(await lees(f), f)) || eigen; beelden(); zeg('Toegevoegd. Klik de foto om hem te plaatsen.'); }
      catch (err) { zeg(err.message || 'Uploaden mislukt.'); }
    });
    document.querySelectorAll('#apparaten button').forEach(b => b.addEventListener('click', () => doek.zetApparaat(b.dataset.a)));
    document.querySelectorAll('.sheet').forEach(s => s.addEventListener('click', e => { if (e.target === s) s.close(); }));

    blokken(); beelden(); kleuren();
    if (o.fotos) o.fotos().then(l => { eigen = l || eigen; beelden(); }).catch(() => {});
    if (o.salon) o.salon().then(l => { salon = l || salon; beelden(); }).catch(() => {});
    return { kleuren };
  };
})();
