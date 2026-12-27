  // ---- facturen: automatisch bij elke verkoop, plus de AI-factuurtool ----
  let fact = null, factAiAntwoord = '';   // het laatste AI-antwoord blijft staan over herbouw heen
  async function laadFacturen(){
    if (!API.live) return;
    try { fact = await API.call('/supplier/facturen/mijn', {}); } catch(e){ fact = { verkocht:[], gekocht:[], stats:{} }; }
    renderFacturen();
  }
  /* Open of betaald, en alleen bij een factuur OP REKENING. Een verkoop met een
     betaalwijze (pin, vooraf, via de notaris) zegt die betaalwijze en verder niets; een
     factuur van voor de betaalstand draagt niets, en dan staat er ook niets. Alleen de
     verkoper weet of het geld binnen is, dus alleen bij een verstuurde factuur staat een
     knop. Houdt Werk OS er een deelbetaling, afspraak of herinnering op bij, dan weigert
     de gewone afboeking, en staat dat er in plaats van een knop die niets doet. */
  const opRekening = f => typeof f.betaald === 'boolean' && f.documentSoort !== 'creditnota' && (!f.betaald || !f.methode || f.methode === 'factuur');
  function factStand(f){
    if (!opRekening(f)) return '';
    if (f.betaald) return ' · '+T('fact.betaald','betaald');
    return ' · '+T('fact.open','open')+(f.vervaldatum?', '+T('fact.uiterlijk','te betalen uiterlijk')+' '+esc(f.vervaldatum):'');
  }
  function factBetaalKnop(f, kant){
    if (kant === 'in' || !actor().manager || !opRekening(f)) return '';
    if (f.historie) return ' <span class="ds">'+T('fact.werkos','De betaling hiervan houdt u bij in Werk OS.')+'</span>';
    return ' <button class="obtn" data-factbetaald="'+f.id+'" data-naar="'+(f.betaald?'0':'1')+'">'+
      (f.betaald ? T('fact.tochniet','Toch niet betaald') : T('fact.isbetaald','Betaald'))+'</button>';
  }
  function factBetaalWire(el){
    el.querySelectorAll('[data-factbetaald]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true;
      const id = b.dataset.factbetaald, naar = b.dataset.naar === '1';
      try { await API.call('/supplier/facturen/betaald', { id, betaald: naar });
        toast(naar ? T('fact.klaar','De factuur staat op betaald.') : T('fact.weeropen','De factuur staat weer open.')); await laadFacturen();
        // de lijst is opnieuw opgebouwd: wie met het toetsenbord werkt, staat weer op dezelfde factuur
        const nieuw = $('#factWrap') && $('#factWrap').querySelector('[data-factbetaald="'+id+'"]'); if (nieuw) nieuw.focus(); }
      catch(e){ b.disabled = false; toast(e.message); }
    }));
  }
  function factRij(f, kant){
    return '<div class="mitem"><div class="r1"><span class="nm">'+esc(f.nummer)+' · '+esc(kant==='in'?f.verkoper:f.koper)+'</span><span class="pr">'+geld(f.totaal)+'</span></div>'+
      '<div class="ds">'+esc(f.datum)+' · '+T('fact.soort.'+f.soort, f.soort)+' · '+T('fact.btw','btw')+' '+geld(f.btwBedrag)+(f.methode?' · '+esc(f.methode):'')+factStand(f)+'</div>'+
      '<div class="h-mt35"><button class="obtn" data-factpdf="'+f.id+'" data-nr="'+escAttr(f.nummer)+'">PDF</button>'+factBetaalKnop(f, kant)+'</div></div>';
  }
  function renderFacturen(){
    const el = $('#factWrap'); if (!el) return;
    if (!fact){ el.innerHTML = '<div class="empty">…</div>'; laadFacturen(); return; }
    const canEdit = actor().manager, st = fact.stats || {};
    let html = '';
    html += '<div class="card"><div class="s-1qcxkm">'+
      [[st.verkocht||0, T('fact.verkocht','verkoopfacturen')],[geld(st.omzet||0), T('fact.omzet','omzet')],[geld(st.btwAfdracht||0), T('fact.btwaf','btw')]]
      .map(c => '<div class="s-nzmwiy"><div class="s-1mdjzmx">'+c[0]+'</div><div class="s-1jq4whw">'+c[1]+'</div></div>').join('')+'</div></div>';
