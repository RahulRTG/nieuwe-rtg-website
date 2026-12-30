/* de kengetallen van een jachthaven */
    let h = '<div class="s-1ah2knl">'+
      [[k.bezet+' van '+k.ligplaatsen, T('mr.k.bezet','ligplaatsen bezet')],[k.passanten, T('mr.k.pas','passanten')],[k.brandstofOpen, T('mr.k.brand','brandstof open')],[k.serviceOpen, T('mr.k.svc','service open')],[k.conciergeOpen, T('mr.k.con','concierge open')]]
        .map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>';

    // het havenoverzicht: elke steiger een regel
    h += '<div class="st-sec h-mt100">'+esc(d.naam)+' · '+T('mr.plaatsen','de ligplaatsen')+'</div>';
    h += d.ligplaatsen.map(p=>'<div class="s-15d06p3">'+
      '<span class="sub" style="flex:0 0 3.2rem;">'+esc(p.id)+'</span><span class="sub" style="flex:0 0 6.5rem;">tot '+p.lengteMax+' m · '+eur(p.dagprijs)+'/n</span>'+
      (p.boot?'<b class="s-1q6kbkp">'+esc(p.boot.naam)+' ('+p.boot.lengte+' m)</b><span class="sub">'+esc(p.boot.eigenaar)+(p.vast?' · '+T('mr.vast','vaste ligger'):' · tot '+esc(p.boot.tot||''))+'</span>'+(p.vast?knop('data-mrop', esc(p.id), T('mr.opzeg','Zeg op')):knop('data-mrweg', esc(p.id), T('mr.vertrek','Vertrek')))
        :'<span class="sub h-flex1">'+T('mr.vrij','vrij')+'</span>')+'</div>').join('');

    // een passant binnenmelden: de eerste passende plaats
    h += '<div class="st-sec h-mt100">'+T('mr.passant','Passant binnenmelden')+'</div>'+
      '<div class="row-gap"><input id="mrBoot" class="st-in h-flex2" placeholder="'+T('mr.boot','Naam boot')+'" maxlength="60"><input id="mrEig" class="st-in h-flex2" placeholder="'+T('mr.eig','Eigenaar')+'" maxlength="60">'+
      '<input id="mrLen" class="st-in" type="number" step="0.5" min="1" placeholder="m" style="flex:0 0 4.5rem;"><input id="mrNacht" class="st-in" type="number" min="1" value="1" style="flex:0 0 4.5rem;">'+
      '<button id="mrMeld" style="flex:1;'+goud+'">'+T('mr.meld','Wijs plaats toe')+'</button></div>'+
      '<label class="sub"><input type="checkbox" id="mrVast"> '+T('mr.vastvink','Vaste ligger, zonder vertrekdatum')+'</label>';

    // de brandstofsteiger
    h += '<div class="st-sec h-mt100">'+T('mr.brandstof','De brandstofsteiger')+'</div>'+
      '<div class="row-gap"><input id="mrBBoot" class="st-in h-flex2" placeholder="'+T('mr.boot','Naam boot')+'" maxlength="60"><select id="mrBSoort" class="st-in h-flex1"><option value="diesel">diesel</option><option value="benzine">benzine</option></select>'+
      '<input id="mrBLiters" class="st-in h-flex1" type="number" min="1" placeholder="liters"><button id="mrBVraag" style="flex:1;'+goud+'">'+T('mr.tank','Meld aan')+'</button></div>';
    h += (d.brandstof||[]).filter(b=>b.status==='gevraagd').map(b=>'<div class="sub" style="padding:0.3rem 0;">'+esc(b.boot)+' · '+esc(b.soort)+' · '+b.liters+' l '+knop('data-mrbk', b.id, T('mr.getankt','Getankt'), true)+'</div>').join('');

    // service en de hellingbaan
    h += '<div class="st-sec h-mt100">'+T('mr.service','Service en de helling')+'</div>'+
      '<div class="row-gap"><input id="mrSBoot" class="st-in h-flex2" placeholder="'+T('mr.boot','Naam boot')+'" maxlength="60"><select id="mrSSoort" class="st-in h-flex1">'+Object.keys(MR_SVC).map(s=>'<option value="'+s+'">'+MR_SVC[s]+'</option>').join('')+'</select>'+
      '<input id="mrSWens" class="st-in s-1dzu8du" placeholder="'+T('mr.wens','Wat moet er gebeuren?')+'" maxlength="160"><button id="mrSVraag" style="flex:1;'+goud+'">'+T('mr.tank','Meld aan')+'</button></div>';
    h += (d.service||[]).filter(s=>s.status!=='klaar').map(s=>'<div class="s-57bs1i">'+
      '<span class="sub" style="flex:0 0 7rem;">'+MR_SVC[s.soort]+'</span><b class="s-1q6iem4">'+esc(s.boot)+' · '+esc(s.wens)+'</b><span class="sub">'+esc(s.status)+'</span>'+
      (s.status==='open'?knop('data-mrsb', s.id, T('mr.pak','Oppakken'), true):knop('data-mrsk', s.id, T('mr.klaar','Klaar'), true))+'</div>').join('') || '<p class="sub">'+T('mr.svc.geen','Geen open verzoeken op de werf.')+'</p>';

    // de marina-concierge: de jetset op het water
    h += '<div class="st-sec h-mt100">'+T('mr.concierge','De marina-concierge')+'</div>'+
      '<div class="row-gap"><select id="mrCSoort" class="st-in h-flex1">'+Object.keys(MR_CON).map(s=>'<option value="'+s+'">'+MR_CON[s]+'</option>').join('')+'</select>'+
      '<input id="mrCVoor" class="st-in h-flex1" placeholder="'+T('mr.voor','Voor wie')+'" maxlength="60"><input id="mrCWens" class="st-in s-1dzu8du" placeholder="'+T('mr.cwens','De wens (bijv. tender om 12:00 naar de baai)')+'" maxlength="160">'+
      '<button id="mrCVraag" style="flex:1;'+goud+'">'+T('mr.vraag','Vraag aan')+'</button></div>';
    h += (d.concierge||[]).map(c=>'<div class="' + (c.status==='afgerond' ? 's-q8bqou' : 's-dbavhu') + '">'+
      '<div class="s-tbd6xd"><b class="s-1q6kbkp">'+MR_CON[c.soort]+' · '+esc(c.voorWie)+'</b><span class="sub">'+esc(c.status)+'</span></div>'+
      '<div class="sub">'+esc(c.wens)+' · '+esc(c.moment)+(c.notitie?' · '+esc(c.notitie):'')+'</div>'+
      (c.status!=='afgerond'?'<div class="s-1stuony">'+
        (c.status==='aangevraagd'?knop('data-mrcb', c.id, T('mr.bevestig','Bevestig'), true):'')+knop('data-mrca', c.id, T('mr.afgerond','Afgerond'))+'</div>':'')+'</div>').join('');
    h += '<p class="sub h-mt50">'+T('mr.regel','Een charter-transfer is een dienstverzoek aan RTG Charter; de concierge bevestigt pas na overleg, nooit vanzelf.')+'</p>';
    el.innerHTML = h;

    const doe = (sel, pad, body) => el.querySelectorAll('['+sel+']').forEach(b => b.addEventListener('click', async () => {
      try { await API.call(pad, body(b.dataset)); renderMarina(); } catch(e){ toast(e.message); }
    }));
    const bnd = (id, fn) => { const b = el.querySelector('#'+id); if (b) b.addEventListener('click', fn); };
    bnd('mrMeld', async () => { try { const r = await API.call('/supplier/marina/passant', { naam: $('#mrBoot').value, eigenaar: $('#mrEig').value, lengte: $('#mrLen').value, nachten: $('#mrNacht').value, vast: $('#mrVast').checked }); toast(T('mr.toegewezen','Ligplaats')+' '+r.ligplaats.id+(r.prijs == null ? '' : ' · '+eur(r.prijs))); renderMarina(); } catch(e){ toast(e.message); } });
    bnd('mrBVraag', async () => { try { await API.call('/supplier/marina/brandstof', { boot: $('#mrBBoot').value, soort: $('#mrBSoort').value, liters: $('#mrBLiters').value }); renderMarina(); } catch(e){ toast(e.message); } });
    bnd('mrSVraag', async () => { try { await API.call('/supplier/marina/service', { boot: $('#mrSBoot').value, soort: $('#mrSSoort').value, wens: $('#mrSWens').value }); renderMarina(); } catch(e){ toast(e.message); } });
    bnd('mrCVraag', async () => { try { await API.call('/supplier/marina/concierge', { soort: $('#mrCSoort').value, voorWie: $('#mrCVoor').value, wens: $('#mrCWens').value }); renderMarina(); } catch(e){ toast(e.message); } });
    doe('data-mrweg', '/supplier/marina/vertrek', ds => ({ id: ds.mrweg }));
    el.querySelectorAll('[data-mrop]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm(T('mr.opzegvraag','De vaste ligger opzeggen? De plaats komt dan vrij.'))) return;
      try { await API.call('/supplier/marina/vertrek', { id: b.dataset.mrop, opzeggen: true }); renderMarina(); } catch(e){ toast(e.message); }
    }));
    doe('data-mrbk', '/supplier/marina/brandstof/klaar', ds => ({ id: ds.mrbk }));
    doe('data-mrsb', '/supplier/marina/service/status', ds => ({ id: ds.mrsb, status: 'bezig' }));
    doe('data-mrsk', '/supplier/marina/service/status', ds => ({ id: ds.mrsk, status: 'klaar' }));
    doe('data-mrcb', '/supplier/marina/concierge/status', ds => ({ id: ds.mrcb, status: 'bevestigd' }));
    doe('data-mrca', '/supplier/marina/concierge/status', ds => ({ id: ds.mrca, status: 'afgerond' }));
  }

  // ---- weddings en prive-events: het draaiboek over de keten ----
  const PL_GOUD = 'background:var(--gold);color:#000;border:none;border-radius:0;padding:0.45rem;font-weight:600;font-family:inherit;';
  function plKnop(attr, id, tekst, vol){
    return '<button '+attr+'="'+id+'" style="'+(vol?'background:var(--gold);color:#000;border:none;':'background:none;border:1px solid var(--line);color:var(--soft);')+'border-radius:0;padding:0.35rem 0.7rem;font-family:inherit;font-size:0.72rem;'+(vol?'font-weight:600;':'')+'">'+tekst+'</button>';
  }
  async function renderWeddings(){
    const el = $('#wedWrap'); if (!el) return;
    if (!has('weddings')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/weddings'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const k = d.kpi;
