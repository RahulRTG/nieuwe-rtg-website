(() => {
  const $ = s => document.querySelector(s);
  const esc = s => Veilig.esc(String(s == null ? '' : s));
  const DAGEN = ['', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'];

  function tekenGrens(g) {
    if (!g) return;
    $('#grens').innerHTML = '<div class="grens"><b>' + esc(g.kop) + '</b>' +
      '<p>' + esc(g.tekst) + '</p><ul>' + (g.wegen || []).map(w =>
        '<li><b>' + esc(w.naam) + '</b> &middot; ' + esc(w.hoe) + '</li>').join('') + '</ul></div>';
  }

  const dagenTekst = d => (d || []).length ? (d.map(n => DAGEN[n]).join(', ')) : 'geen vaste dagen';

  /* Wat vandaag op schema staat. Geen aansporing en geen teller: er staat wat er
     staat, en of u het al heeft afgetekend. */
  function tekenVandaag(lijst) {
    const el = $('#vandaag');
    if (!lijst.length) {
      el.innerHTML = '<p class="stil">Er staat vandaag niets in uw schema.</p>';
      return;
    }
    el.innerHTML = lijst.map(t => '<div class="tr"><h3>' + esc(t.naam) + '</h3>' +
      '<p class="m">' + (t.duurMin ? esc(t.duurMin) + ' minuten' : 'zonder vaste duur') +
        (t.vanWie ? ' &middot; van ' + esc(t.vanWie) : '') +
        (t.gedaan ? ' &middot; afgetekend' : '') + '</p>' +
      (t.wat ? '<p class="wat">' + esc(t.wat) + '</p>' : '') +
      (t.gedaan ? '' : '<div class="rij"><button class="knop mini" data-ds-actie="Training aftekenen" data-deed="' + esc(t.id) + '">Gedaan</button></div>') +
      '</div>').join('');
    el.querySelectorAll('[data-deed]').forEach(b => b.addEventListener('click', async () => {
      try {
        const d = await RTGTrainingWerkstuk.api('/api/training/deed', { schemaId: b.dataset.deed });
        teken(d);
        Veilig.melding(d.meting && d.meting.uitleg ? d.meting.uitleg : 'Genoteerd.');
      } catch (e) { Veilig.melding(e.message); }
    }));
  }

  function tekenSchema(lijst) {
    const el = $('#schema');
    if (!lijst.length) { el.innerHTML = '<p class="stil">Er staat nog niets in uw schema.</p>'; return; }
    el.innerHTML = lijst.map(t => '<div class="tr"><h3>' + esc(t.naam) + '</h3>' +
      '<p class="m">' + esc(dagenTekst(t.dagen)) +
        (t.duurMin ? ' &middot; ' + esc(t.duurMin) + ' minuten' : '') +
        (t.vanWie ? ' &middot; van ' + esc(t.vanWie) : '') + '</p>' +
      (t.wat ? '<p class="wat">' + esc(t.wat) + '</p>' : '') +
      '<div class="rij"><button class="knop mini" data-weg="' + esc(t.id) + '">Uit mijn schema</button></div>' +
      '</div>').join('');
    el.querySelectorAll('[data-weg]').forEach(b => b.addEventListener('click', async () => {
      if (!window.confirm('Deze training uit uw schema halen?')) return;
      try { teken(await RTGTrainingWerkstuk.api('/api/training/weg', { id: b.dataset.weg })); }
      catch (e) { Veilig.melding(e.message); }
    }));
  }

  function tekenLog(lijst) {
    const el = $('#log');
    if (!lijst.length) { el.innerHTML = '<p class="stil">U heeft nog niets genoteerd.</p>'; return; }
    el.innerHTML = lijst.map(g => '<div class="log">' +
      '<span>' + esc(g.wat) + ' <span class="dag">' + esc(g.op) + '</span></span>' +
      '<span>' + esc(g.duurMin) + ' min ' +
        '<button class="knop mini" data-logweg="' + esc(g.id) + '">Weg</button></span></div>').join('');
    el.querySelectorAll('[data-logweg]').forEach(b => b.addEventListener('click', async () => {
      try {
        const d = await RTGTrainingWerkstuk.api('/api/training/deed-weg', { id: b.dataset.logweg });
        teken(d);
        Veilig.melding(d.meting && d.meting.uitleg ? d.meting.uitleg : 'Weggehaald.');
      } catch (e) { Veilig.melding(e.message); }
    }));
  }

  function teken(d) {
    d = RTGTrainingWerkstuk.project(d);
    if (!d) {
      $('#vandaag').textContent = 'Deze training is niet beschikbaar in uw schema.';
      $('#schema').textContent = ''; $('#log').textContent = ''; return;
    }
    tekenGrens(d.grens);
    tekenVandaag(d.vandaagOpSchema || []);
    tekenSchema(d.schema || []);
    tekenLog(d.gedaan || []);
    if (d.gewaarschuwd) Veilig.melding(d.gewaarschuwd);
    /* Ging het wegschrijven van de beweegmeting mis, dan hoort het lid dat te
       zien: zijn cijfer klopt dan niet, en dat is geen detail. */
    if (d.meting && d.meting.ok === false) Veilig.melding(d.meting.uitleg);
  }

  /* Een voorstel is GEEN schema: het staat hier tot u drukt. De knoppen zeggen
     dat ook -- "in mijn schema zetten" en niet "akkoord" -- want wat er gebeurt
     is precies dat en niets meer. */
  function tekenVoorstellen(d) {
    const el = $('#voorstellen');
    const sec = $('#voorstelVak');
    const lijst = (d && d.voorstellen) || [];
    sec.hidden = lijst.length === 0;
    if (!lijst.length) { el.innerHTML = ''; return; }
    $('#voorstelUit').textContent = d.let || '';
    el.innerHTML = lijst.map(v =>
      '<article class="rij">' +
        '<h3>' + esc(v.naam) + '</h3>' +
        '<p>' + esc(v.wat) + '</p>' +
        '<p class="stil">Van ' + esc(v.van) + (v.door ? ' &middot; ' + esc(v.door) : '') +
          (v.dagen ? ' &middot; ' + esc(v.dagen) : '') +
          (v.duurMin ? ' &middot; ' + esc(String(v.duurMin)) + ' min' : '') + '</p>' +
        '<p><button class="knop mini" data-ja="' + esc(v.id) + '" type="button">In mijn schema zetten</button> ' +
        '<button class="knop mini" data-nee="' + esc(v.id) + '" type="button">Niet doen</button></p>' +
      '</article>').join('');
  }

  async function laadVoorstellen() {
    try { tekenVoorstellen(await Veilig.api('/api/training/voorstellen')); }
    catch (e) { $('#voorstelVak').hidden = true; }
  }

  async function laad() {
    try { teken(await RTGTrainingWerkstuk.api('/api/training')); }
    catch (e) { $('#vandaag').innerHTML = '<p class="stil">' + esc(e.message) + '</p>'; }
    if (!RTGTrainingWerkstuk.selected) await laadVoorstellen();
  }

  function invoer(ids) { return ids.map(id => ({ el: $('#' + id), waarde: $('#' + id).value })); }
  function wisBevestigd(velden) {
    velden.forEach(v => { if (v.el.value === v.waarde) v.el.value = ''; });
  }

  function start() {
    $('#opnieuw').addEventListener('click', laad);
    $('#trainingInvoer').hidden = RTGTrainingWerkstuk.selected;
    $('#trainingInvoer').addEventListener('click', () => {
      if (window.RTGDeel) RTGDeel.open('een-training-erbij');
      $('#tNaam').scrollIntoView({block:'center'}); $('#tNaam').focus();
    });
    if (RTGTrainingWerkstuk.selected) {
      ['#tNaam', '#lWat', '#log', '#voorstellen'].forEach(id => $(id).closest('section').hidden = true);
      const nav = document.createElement('p'), all = document.createElement('a');
      all.href = '/apps/training.html'; all.textContent = 'Hele schema';
      nav.append(all); $('#inhoud').prepend(nav);
      if (window.RTGDeel) RTGDeel.herscan();
    }
    $('#tMaak').addEventListener('click', async () => {
      const ingestuurd = invoer(['tNaam', 'tWat', 'tDagen', 'tDuur', 'tVanWie']);
      try {
        teken(await RTGTrainingWerkstuk.api('/api/training/zet', {
          naam: $('#tNaam').value, wat: $('#tWat').value, dagen: $('#tDagen').value,
          duurMin: $('#tDuur').value, vanWie: $('#tVanWie').value }));
        wisBevestigd(ingestuurd);
        Veilig.melding('Toegevoegd.');
      } catch (e) { Veilig.melding(e.message); }
    });
    $('#lNoteer').addEventListener('click', async () => {
      const ingestuurd = invoer(['lWat', 'lDuur']);
      try {
        const d = await RTGTrainingWerkstuk.api('/api/training/deed',
          { wat: $('#lWat').value, duurMin: $('#lDuur').value });
        wisBevestigd(ingestuurd);
        teken(d);
        Veilig.melding(d.meting && d.meting.uitleg ? d.meting.uitleg : 'Genoteerd.');
      } catch (e) { Veilig.melding(e.message); }
    });
    /* Weigeren vraagt geen reden: die is voor uzelf en gaat niet terug naar de
       afzender, dus hem verplicht stellen zou alleen een drempel zijn. */
    document.addEventListener('click', async ev => {
      const ja = ev.target.closest('[data-ja]'), nee = ev.target.closest('[data-nee]');
      if (!ja && !nee) return;
      try {
        if (ja) {
          const r = await Veilig.api('/api/training/voorstel/aanvaard', { id: ja.dataset.ja });
          Veilig.melding(r.let || 'In uw schema gezet.');
          await laad();
        } else {
          const r = await Veilig.api('/api/training/voorstel/weiger', { id: nee.dataset.nee });
          Veilig.melding(r.let || 'Weg.');
          await laadVoorstellen();
        }
      } catch (e) { Veilig.melding(e.message); }
    });
    laad();
  }

  if (document.readyState !== 'loading') start();
  else window.addEventListener('load', start);
})();
