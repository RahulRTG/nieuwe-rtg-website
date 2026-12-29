/* de meldkamer: korps, medische receptie en eerste hulp */
  /* ---------- de meldkamer op de PDA: het korps in de binnenzak ----------
     Voor de hulpdiensten (politie, brandweer, ambulance, special forces) de
     open meldingen met de veld-knoppen (ter plaatse, afronden); voor de
     zorg-zaken de medische receptie en de eerste hulp. De tab verschijnt
     alleen als de zaak een korps of zorg-zaak is. */
  let mkHulp = null, mkZorg = null, mkKeten = null, mkKanaal = 'keten', mkGesprek = null;
  async function laadMeldkamerPda(){
    if (!API.token) return;
    try { mkHulp = await API.call('/supplier/hulp/overzicht'); } catch(e){ mkHulp = null; }
    try { mkZorg = await API.call('/supplier/zorg/overzicht'); } catch(e){ mkZorg = null; }
    try { mkKeten = await API.call('/supplier/keten/status'); } catch(e){ mkKeten = null; }
    if (mkKeten && (mkKeten.kanalen || []).length){
      if (!mkKeten.kanalen.some(k => k.id === mkKanaal)) mkKanaal = mkKeten.kanalen[0].id;
      try { mkGesprek = await API.call('/supplier/keten/gesprek', { kanaal: mkKanaal }); } catch(e){ mkGesprek = null; }
    } else mkGesprek = null;
    renderMeldkamerPda();
  }
  function renderMeldkamerPda(){
    const tabBtn = document.getElementById('tabMeldkamer');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !(mkHulp || mkZorg));
    const wrap = $('#meldkamerWrap');
    if (!wrap) return;
    if (!mkHulp && !mkZorg){ wrap.innerHTML = ''; return; }
    let html = '';
    if (mkHulp){
      const open = [...(mkHulp.bijstand || []), ...(mkHulp.meldingen || []).filter(m => m.status !== 'afgerond')];
      html += '<div class="card"><div class="k">'+esc(mkHulp.korps.naam)+' · '+(mkHulp.open || 0)+' '+T('pd.mk.open','open')+'</div>'+
        (open.length ? open.map(m =>
          '<div class="task"><span class="ic">'+(m.prio === 1 ? '' : m.prio === 2 ? '' : '')+'</span><div class="t"><b>'+esc(m.tekst)+'</b>'+
          '<span>'+(m.plek ? esc(m.plek)+' · ' : '')+esc(m.status)+'</span></div>'+
          '<button class="abtn ghost" data-mkst="ter-plaatse" data-mkm="'+m.id+'">'+T('pd.mk.tp','Ter plaatse')+'</button>'+
          '<button class="abtn" data-mkst="afgerond" data-mkm="'+m.id+'">'+T('pd.mk.af','Rond af')+'</button></div>').join('')
        : '<div class="s-7a7ief">'+T('pd.mk.rustig','Geen open meldingen; rustig op het bord.')+'</div>')+
        '<div class="s-1h98ifv">'+(mkHulp.eenheden || []).map(e => e.naam+' ('+e.status+')').join(' · ')+'</div></div>';
    }
    if (mkZorg && mkZorg.receptie){
      html += '<div class="card"><div class="k">'+T('pd.mk.receptie','Medische receptie')+'</div>'+
        (mkZorg.receptie.length ? mkZorg.receptie.map(p =>
          '<div class="task"><span class="ic"></span><div class="t"><b>'+esc(p.aanduiding)+'</b><span>'+esc(p.status)+(p.kamer ? ' ('+esc(p.kamer)+')' : '')+'</span></div>'+
          (p.status === 'wacht' ? '<button class="abtn" data-mkroep="'+p.id+'">'+T('pd.mk.roep','Roep op')+'</button>' : '')+
          '<button class="abtn ghost" data-mkpk="'+p.id+'">'+T('pd.mk.klaar','Klaar')+'</button></div>').join('')
        : '<div class="s-7a7ief">'+T('pd.mk.wkleeg','De wachtkamer is leeg.')+'</div>')+'</div>';
    }
    if (mkZorg && mkZorg.seh){
      html += '<div class="card"><div class="k">'+T('pd.mk.seh','Eerste hulp')+' · '+mkZorg.seh.length+' '+T('pd.mk.inrij','in de rij')+'</div>'+
        mkZorg.seh.slice(0, 6).map(p => '<div class="task"><span class="ic">'+({rood:'',oranje:'',geel:'',groen:'',blauw:''}[p.triage]||'')+'</span><div class="t"><b>'+esc(p.klacht)+'</b><span>'+esc(p.status)+' · via '+esc(p.via)+'</span></div></div>').join('')+'</div>';
    }
    // de ketenchat: het gedeelde kanaal en de eigen besloten groepen
