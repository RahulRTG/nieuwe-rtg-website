/* Uren nakijken en de loonrun tekenen, in de personeelskamer van de zaak.

   Twee stapels die op een mens wachten:
     uren     wie vergat uit te klokken (routes/staff/klok-herstel.js): een
              doorgegeven eindtijd nakijken, of zelf een dienst afsluiten/bijboeken
     loonrun  de handtekening van de manager; de tweede zet het loonkantoor. Staat hij
              er zelf in, dan tekent een ander (leverancier-loon-teken.js).

   Los script naast de bundel: deel 16z zet de wortel neer, deel 22a de context. */
(function(){
  'use strict';
  let ctx = null, uren = null, runs = null, bev = {}, tek = {}, open = null, bezig = false, fout = '';
  const T = (k, nl) => (ctx && ctx.T) ? ctx.T(k, nl) : nl;
  const esc = s => ctx.esc(s == null ? '' : s);
  const op = iso => new Date(iso).toLocaleString(document.documentElement.lang || undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const geld = (centen, munt) => { try { return new Intl.NumberFormat(document.documentElement.lang || undefined, { style: 'currency', currency: munt || 'EUR' }).format((centen || 0) / (munt === 'JPY' ? 1 : 100)); } catch(e){ return String((centen || 0) / 100); } };
  // de klok van dit toestel, niet UTC
  const lokaal = iso => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  const veld = id => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
  const alsIso = v => { const d = new Date(v); return isNaN(d) ? '' : d.toISOString(); };

  async function laad(){
    if (bezig || !ctx) return;
    bezig = true; fout = '';
    try {
      uren = (await ctx.api('/staff/klok/overzicht', {})).rows || [];
      runs = (await ctx.api('/supplier/payroll/runs', {})).runs || [];
    } catch(e){ fout = e.message; }
    bezig = false;
    teken();
  }

  function kaartUren(){
    const wacht = [], openstaand = [];
    for (const r of uren){
      (r.teKeuren || []).forEach(e => wacht.push({ ...e, naam: r.name }));
      if (r.openDienst) openstaand.push({ ...r.openDienst, staffId: r.id, naam: r.name });
    }
    const rijen = wacht.map(e =>
      '<div class="st-row"><span>' + esc(e.naam) + '<span class="sub">' + op(e.in) + ' ' + T('hl.tot', 'tot') + ' ' + op(e.out) + '</span></span>' +
      '<span class="acts"><button class="obtn primary" data-hlgoed="' + esc(e.id) + '">' + T('hl.goed', 'Klopt') + '</button>' +
      '<button class="obtn" data-hlopen="' + esc(e.id) + '">' + T('hl.anders', 'Klopt niet') + '</button></span></div>' +
      (open === e.id ? '<div class="st-form"><label>' + T('hl.eind', 'Andere eindtijd') + '<input class="st-in" type="datetime-local" id="hlUit" value="' + lokaal(e.out) + '"></label>' +
        '<label>' + T('hl.reden', 'Waarom? De medewerker leest dit.') + '<input class="st-in" id="hlReden" maxlength="200"></label>' +
        '<button class="obtn primary" data-hlanders="' + esc(e.id) + '">' + T('hl.pasaan', 'Met deze eindtijd goedkeuren') + '</button>' +
        '<button class="obtn" data-hlnee="' + esc(e.id) + '">' + T('hl.afwijs', 'Afwijzen') + '</button></div>' : '')).join('');
    const los = openstaand.map(e =>
      '<div class="st-row"><span>' + esc(e.naam) + '<span class="sub">' + T('hl.sinds', 'ingeklokt sinds') + ' ' + op(e.in) + '</span></span>' +
      '<button class="obtn" data-hlopen="' + esc(e.id) + '">' + T('hl.sluit', 'Dienst afsluiten') + '</button></div>' +
      (open === e.id ? '<div class="st-form"><label>' + T('hl.eindtijd', 'Eindtijd') + '<input class="st-in" type="datetime-local" id="hlUit" value="' + lokaal(new Date()) + '"></label>' +
        '<button class="obtn primary" data-hlsluit="' + esc(e.id) + '" data-wie="' + e.staffId + '">' + T('hl.legvast', 'Leg vast') + '</button></div>' : '')).join('');
    return '<div class="tkc" id="hrUren"><h3>' + T('hl.kop', 'Uren nakijken') + (wacht.length ? ' (' + wacht.length + ')' : '') + '</h3>' +
      '<div class="tkc-who">' + T('hl.uitleg', 'Wie vergat uit te klokken, geeft zelf een eindtijd door. Uren tellen pas mee voor het loon als u ze hebt nagekeken.') + '</div>' +
      (rijen || '<div class="tkc-who">' + T('hl.leeg', 'Er wacht niets op u.') + '</div>') + los +
      (open === 'bij' ? '<div class="st-form h-mt50"><label>' + T('hl.wie', 'Medewerker') + '<select class="st-in" id="hlWie">' +
          uren.map(r => '<option value="' + r.id + '">' + esc(r.name) + '</option>').join('') + '</select></label>' +
          '<label>' + T('hl.begin', 'Begin') + '<input class="st-in" type="datetime-local" id="hlIn"></label>' +
          '<label>' + T('hl.eindtijd', 'Eindtijd') + '<input class="st-in" type="datetime-local" id="hlUit"></label>' +
          '<button class="obtn primary" id="hlBijZet">' + T('hl.legvast', 'Leg vast') + '</button></div>'
        : '<button class="obtn ghost h-mt50" data-hlopen="bij">' + T('hl.bij', 'Vergeten dienst toevoegen') + '</button>') + '</div>';
  }

  const STAND = { concept: ['hl.s.concept', 'wacht op uw goedkeuring'], administrateur: ['hl.s.admin', 'door het loonkantoor getekend, wacht op u'],
    manager: ['hl.s.man', 'door u getekend, wacht op het loonkantoor'], definitief: ['hl.s.def', 'definitief'], vervallen: ['hl.s.weg', 'teruggestuurd'] };

  function kaartRuns(){
    const rij = r => {
      const s = STAND[r.stand] || ['', r.stand], magKeur = ['concept', 'administrateur'].includes(r.stand), getekend = r.stand === 'manager';
      const lijst = bev[r.id] || [];
      return '<div class="st-row"><span>' + esc(r.periode) + (r.correctieVan ? ' · ' + T('hl.correctie', 'correctie') : '') +
        '<span class="sub">' + T(s[0], s[1]) + ' · ' + r.aantal + ' ' + T('hl.stroken', 'loonstroken') + ' · ' +
        (r.correctieVan ? T('hl.verschil', 'verschil') + ' ' + geld(r.totaalVerschilCenten, r.valuta) : T('hl.netto', 'netto') + ' ' + geld(r.totaalNettoCenten, r.valuta)) +
        (r.vervallen ? ' · ' + esc(r.vervallen.reden) : r.reden ? ' · ' + esc(r.reden) : '') + '</span></span>' +
        '<button class="obtn" data-hlrun="' + esc(r.id) + '">' + (open === r.id ? T('hl.dicht', 'Sluit') : T('hl.bekijk', 'Bekijk')) + '</button></div>' +
        (open === r.id ? '<div class="st-form">' +
          (lijst.length ? lijst.map(b => '<div class="tkc-who">' + esc(b.uitleg) + (b.status !== 'open' ? ' (' + esc(b.verklaring || b.status) + ')' : '') + '</div>').join('')
            : '<div class="tkc-who">' + T('hl.geenbev', 'Er zijn geen bijzonderheden gevonden.') + '</div>') +
          (magKeur && tek[r.id] && tek[r.id].zelfInRun ? window.RTGLoonTeken.kaart(r, tek[r.id], T, esc, geld) : magKeur ? '<div class="tkc-who">' + T('hl.vierogen', 'U tekent voor de zaak. Het loonkantoor zet de tweede handtekening; daarna is de loonrun definitief.') + '</div>' +
            '<button class="obtn primary" data-hlkeur="' + esc(r.id) + '">' + T('hl.keur', 'Goedkeuren') + '</button>' : '') +
          (magKeur || getekend ? '<label>' + T('hl.watmis', 'Klopt er iets niet? Schrijf wat.') + '<input class="st-in" id="hlTerug" maxlength="300"></label>' +
            '<button class="obtn" data-hlterug="' + esc(r.id) + '">' + T('hl.terug', 'Terugsturen') + '</button>' : '') + '</div>' : '');
    };
    return '<div class="tkc" id="hrLoonruns"><h3>' + T('hl.loonkop', 'Loonrun') + '</h3>' +
      (runs.length ? runs.slice(0, 12).map(rij).join('') : '<div class="tkc-who">' + T('hl.geenrun', 'Er is nog geen loonrun. Het loonkantoor opent hem; u krijgt dan bericht.') + '</div>') + '</div>';
  }

  function teken(){
    const w = document.getElementById('hrLoonWortel');
    if (!w) return;
    w.innerHTML = fout ? '<div class="tkc"><div class="tkc-who">' + esc(fout) + '</div></div>' : uren && runs ? kaartUren() + kaartRuns() : '';
  }

  async function doe(knop, pad, body, klaar){
    knop.disabled = true;
    try { const r = await ctx.api(pad, body); open = null; ctx.toast(r.let || klaar); await laad(); }
    catch(e){ knop.disabled = false; ctx.toast(e.message); }
  }

  async function bekijk(id){ const r = await ctx.api('/supplier/payroll/bevindingen', { runId: id }); bev[id] = r.bevindingen || []; tek[id] = r.tekenen; }

  async function klik(e){
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.hlwie) return window.RTGLoonTeken.klik(b, tek[open], ctx, T, () => bekijk(open).then(teken));
    if (d.hlopen){ open = open === d.hlopen ? null : d.hlopen; return teken(); }
    if (d.hlrun){
      if (open === d.hlrun){ open = null; return teken(); }
      try { await bekijk(d.hlrun); open = d.hlrun; } catch(err){ ctx.toast(err.message); }
      return teken();
    }
    if (d.hlgoed) return doe(b, '/staff/klok/beoordeel', { id: d.hlgoed, besluit: 'goed' }, T('hl.ok', 'Goedgekeurd. De medewerker krijgt bericht.'));
    if (d.hlanders) return doe(b, '/staff/klok/beoordeel', { id: d.hlanders, besluit: 'anders', uit: alsIso(veld('hlUit')), reden: veld('hlReden') }, T('hl.ok', 'Goedgekeurd. De medewerker krijgt bericht.'));
    if (d.hlnee) return doe(b, '/staff/klok/beoordeel', { id: d.hlnee, besluit: 'afwijzen', reden: veld('hlReden') }, T('hl.nee', 'Afgewezen. De medewerker krijgt bericht.'));
    if (d.hlsluit) return doe(b, '/staff/klok/correctie', { klokId: d.hlsluit, staffId: Number(d.wie), uit: alsIso(veld('hlUit')) }, T('hl.vast', 'Vastgelegd. De medewerker krijgt bericht.'));
    if (b.id === 'hlBijZet') return doe(b, '/staff/klok/correctie', { staffId: Number(veld('hlWie')), in: alsIso(veld('hlIn')), uit: alsIso(veld('hlUit')) }, T('hl.vast', 'Vastgelegd. De medewerker krijgt bericht.'));
    if (d.hlkeur) return doe(b, '/supplier/payroll/keur', { runId: d.hlkeur }, T('hl.getekend', 'Getekend. Het loonkantoor maakt de loonrun definitief.'));
    if (d.hlterug) return doe(b, '/supplier/payroll/terug', { runId: d.hlterug, reden: veld('hlTerug') }, T('hl.teruggestuurd', 'Teruggestuurd naar het loonkantoor.'));
  }

  window.RTGZaakLoon = {
    bind: function(el, c){
      ctx = c || ctx;
      const w = el.querySelector('#hrLoonWortel');
      if (!w || w.dataset.gebonden) return;
      w.dataset.gebonden = '1'; w.addEventListener('click', klik);
      teken(); laad();
    }
  };
})();
