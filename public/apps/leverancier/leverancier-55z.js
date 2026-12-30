  /* ---------- Inrichting: wat de zaak zelf invult ----------

     Een nieuwe zaak begint leeg. Boven haar scherm staat wat er nog ontbreekt
     en waar ze het invult; daarna klapt het dicht en blijft het bereikbaar.
     Alleen een manager past aan. Bron: /supplier/inrichting. */
  // een prijs die nog niet is ingevuld is geen nul euro
  const inEur = x => (x == null ? T('in.nog','nog invullen') : eur(x));
  let inrichtOpen = {}, inrichtMeld = '';
  const inVeld = (v, waarde, id) => '<label class="sub h-mt45">'+esc(v.label)+(v.mag ? ' ('+T('in.mag','mag leeg')+')' : '')+
    (v.soort === 'keuze'
      ? '<select class="st-in" id="'+id+'" data-inv="'+esc(v.sleutel)+'"><option value="">'+T('in.kies','Kies')+'</option>'+
        v.opties.map(o => '<option'+(o === waarde ? ' selected' : '')+'>'+esc(o)+'</option>').join('')+'</select>'
      : '<input class="st-in" id="'+id+'" data-inv="'+esc(v.sleutel)+'" value="'+esc(waarde == null ? '' : waarde)+'" maxlength="'+(v.max || 80)+'" type="'+
        ({ tijd: 'time', datum: 'date' }[v.soort] || 'text')+'"'+(v.soort === 'getal' ? ' inputmode="decimal"' : '')+'>')+'</label>';
  const inRij = (l, r) => '<details class="s-q8bqou"><summary><b>'+esc(r ? (r.waarden.naam || r.id) : T('in.nieuw','Toevoegen'))+'</b>'+
    (r ? ' <span class="sub">'+esc(l.velden.filter(v => !['naam','nr'].includes(v.sleutel)).filter(v => r.waarden[v.sleutel] != null && r.waarden[v.sleutel] !== '').map(v => v.label.replace(/ \(.*/, '')+': '+r.waarden[v.sleutel]).join(' · '))+'</span>' : '')+'</summary>'+
    '<div data-inform="'+esc(l.sleutel)+'" data-inid="'+esc(r ? r.id : '')+'">'+
    l.velden.map((v, i) => inVeld(v, r ? r.waarden[v.sleutel] : '', 'in-'+l.sleutel+'-'+(r ? l.rijen.indexOf(r) : 'n')+'-'+i)).join('')+
    '<div class="row-gap h-mt50"><button class="obtn primary" type="button" data-inbewaar>'+(r ? T('in.bewaar','Bewaar') : T('in.voeg','Voeg toe'))+'</button>'+
    (r ? '<button class="obtn warn" type="button" data-inweg>'+T('in.weg','Haal weg')+'</button>' : '')+'</div></div></details>';

  async function renderInrichting(){
    const plekken = [...document.querySelectorAll('[data-inricht]')].filter(p => has(p.dataset.inricht));
    if (!plekken.length || !API.live) return;
    let d; try { d = await API.call('/supplier/inrichting', {}); }
    catch(e){ plekken.forEach(p => { p.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; }); return; }
    for (const p of plekken){
      const o = d.onderdelen.find(x => x.cap === p.dataset.inricht);
      if (o) tekenInrichting(p, o, d.magAanpassen);
    }
  }
  function tekenInrichting(p, o, mag){
    const mist = o.mist.length ? T('in.mist','Nog in te vullen')+': '+o.mist.join(', ')+'.' : T('in.klaar','Alles is ingevuld.');
    if (!mag){ p.innerHTML = o.mist.length ? '<div class="card"><p class="sub">'+esc(mist)+' '+T('in.manager','Een manager vult dit in.')+'</p></div>' : ''; return; }
    const open = inrichtOpen[o.cap] == null ? o.mist.length > 0 : inrichtOpen[o.cap];
    p.innerHTML = '<details class="card" data-inkaart'+(open ? ' open' : '')+'><summary><b>'+T('in.titel','Inrichting')+'</b> <span class="sub">'+esc(mist)+'</span></summary>'+
      '<p class="sub" role="status" data-inmeld>'+esc(inrichtMeld)+'</p>'+
      (o.basis.length ? '<div class="st-sec h-mt100">'+T('in.basis','Basis')+'</div><div data-inform="">'+o.basis.map((v, i) => inVeld(v, v.waarde, 'in-basis-'+o.cap+'-'+i)).join('')+
        '<div class="row-gap h-mt50"><button class="obtn primary" type="button" data-inbewaar>'+T('in.bewaar','Bewaar')+'</button></div></div>' : '')+
      o.lijsten.map(l => '<div class="st-sec h-mt100">'+esc(l.label)+'</div>'+l.rijen.map(r => inRij(l, r)).join('')+inRij(l, null)).join('')+'</details>';
    inrichtMeld = '';
    p.querySelector('[data-inkaart]').addEventListener('toggle', e => { if (e.target.matches('[data-inkaart]')) inrichtOpen[o.cap] = e.target.open; });
    const stuur = async (knop, pad, body, klaar) => {
      knop.disabled = true;
      try { await API.call(pad, Object.assign({ cap: o.cap }, body)); inrichtMeld = klaar; inrichtOpen[o.cap] = true; await renderInrichting(); inrichtHerteken(o.cap); }
      catch(e){ p.querySelector('[data-inmeld]').textContent = e.message; toast(e.message); knop.disabled = false; }
    };
    p.querySelectorAll('[data-inform]').forEach(f => {
      const lijst = f.dataset.inform, id = f.dataset.inid || null;
      f.querySelector('[data-inbewaar]').addEventListener('click', e => {
        const waarden = Object.fromEntries([...f.querySelectorAll('[data-inv]')].map(x => [x.dataset.inv, x.value]));
        stuur(e.target, lijst ? '/supplier/inrichting/rij' : '/supplier/inrichting/basis', lijst ? { lijst, id, waarden } : { waarden }, T('in.bewaard','Bewaard.'));
      });
      const weg = f.querySelector('[data-inweg]');
      if (weg) weg.addEventListener('click', () => { if (confirm(T('in.zeker','Dit weghalen?'))) stuur(weg, '/supplier/inrichting/rij/weg', { lijst, id }, T('in.weggehaald','Weggehaald.')); });
    });
  }
  function inrichtHerteken(cap){
    ({ alpine: renderAlpine, marina: renderMarina, gebouw: renderGebouw, golf: renderGolf, fitclub: renderFitclub, petcare: renderPetcare,
      beauty: renderBeauty, opvang: renderOpvang, weddings: renderWeddings, advies: renderAdvies, polis: renderPolis, reservations: renderTafels })[cap]();
  }
