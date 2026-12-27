  // ---- facturen: automatisch bij elke verkoop, plus de AI-factuurtool ----
  let fact = null, factAiAntwoord = '';   // het laatste AI-antwoord blijft staan over herbouw heen
  async function laadFacturen(){
    if (!API.live) return;
    try { fact = await API.call('/supplier/facturen/mijn', {}); } catch(e){ fact = { verkocht:[], gekocht:[], stats:{} }; }
    renderFacturen();
  }
  /* De stand komt van de server (server/kern/facturatie/stand.js): lid, zaak en pdf zeggen
     hetzelfde. Is er direct afgerekend (pin, vooraf, via de notaris), dan staat die betaalwijze
     er en verder niets; een factuur van voor de betaalstand draagt niets, en dan staat er ook
     niets. `kant` 'in' is een factuur die deze zaak zelf kreeg. */
  function factStand(f, kant){
    const s = f.stand; if (!s || s.direct) return '';
    const met = (zin, bedrag) => zin.replace('{bedrag}', eur(bedrag)), tot = s.uiterlijk ? esc(s.uiterlijk) : '';
    if (s.wat === 'betaald') return ' · '+T('fact.betaald','betaald');
    if (s.wat === 'verrekend') return ' · '+T('fact.verrekend','verrekend met een creditnota');
    if (s.wat === 'terug') return ' · '+met(kant === 'in' ? T('fact.terug.u','u krijgt nog {bedrag} terug') : T('fact.terug.klant','de klant krijgt nog {bedrag} terug'), s.bedrag)+
      (tot?', '+T('fact.terug.tot','uiterlijk')+' '+tot:'');
    return ' · '+(s.deels ? met(T('fact.opendeel','nog {bedrag} open'), s.bedrag) : T('fact.open','open'))+
      (s.termijn ? ', '+met(T('fact.termijn','eerstvolgende termijn {bedrag} uiterlijk'), s.termijn)+' '+tot : tot ? ', '+T('fact.uiterlijk','te betalen uiterlijk')+' '+tot : '')+
      (s.voldaanGemeld ? ' · '+(kant === 'in' ? T('fact.gemeld.u','door u als voldaan gemeld op {dag}, de verkoper boekt hem nog af') : T('fact.gemeld.koper','de koper meldt voldaan op {dag}')).replace('{dag}', esc(s.voldaanGemeld)) : '');
  }
  /* Alleen de verkoper weet of het geld binnen is, dus alleen bij een verstuurde factuur staat
     een knop. Houdt Werk OS er een deelbetaling, afspraak of herinnering op bij, dan weigert
     de gewone afboeking, en staat dat er in plaats van een knop die niets doet. Meldde de koper
     dat hij heeft voldaan, dan kan de verkoper ook zeggen van niet: dan vervalt die melding. */
  function factBetaalKnop(f, kant){
    if (kant === 'in' || !actor().manager || !f.stand || f.stand.direct || f.stand.wat === 'verrekend') return '';
    const knop = (naar, tekst) => ' <button class="obtn" data-factbetaald="'+f.id+'" data-naar="'+naar+'">'+tekst+'</button>';
    const niet = () => knop('0', T('fact.tochniet','Toch niet betaald')), gemeld = f.stand.voldaanGemeld ? niet() : '';
    if (f.historie) return ' <span class="ds">'+T('fact.werkos','De betaling hiervan houdt u bij in Werk OS.')+'</span>'+gemeld;
    return f.stand.wat === 'betaald' ? niet() : knop('1', T('fact.isbetaald','Betaald'))+gemeld;
  }
  function factBetaalWire(el){
    el.querySelectorAll('[data-factbetaald]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true;
      const id = b.dataset.factbetaald, naar = b.dataset.naar === '1';
      try { await API.call('/supplier/facturen/betaald', { id, betaald: naar });
        toast(naar ? T('fact.klaar','De factuur staat op betaald.') : T('fact.isopen','De factuur staat open.')); await laadFacturen();
        // de lijst is opnieuw opgebouwd: wie met het toetsenbord werkt, staat weer op dezelfde factuur
        const nieuw = $('#factWrap') && $('#factWrap').querySelector('[data-factbetaald="'+id+'"]'); if (nieuw) nieuw.focus(); }
      catch(e){ b.disabled = false; toast(e.message); }
    }));
  }
  function factRij(f, kant){
    return '<div class="mitem"><div class="r1"><span class="nm">'+esc(f.nummer)+' · '+esc(kant==='in'?f.verkoper:f.koper)+'</span><span class="pr">'+geld(f.totaal)+'</span></div>'+
      '<div class="ds">'+esc(f.datum)+' · '+T('fact.soort.'+f.soort, f.soort)+' · '+T('fact.btw','btw')+' '+geld(f.btwBedrag)+(f.methode?' · '+esc(f.methode):'')+factStand(f, kant)+'</div>'+
      '<div class="h-mt35"><button class="obtn" data-factpdf="'+f.id+'" data-nr="'+escAttr(f.nummer)+'">PDF</button>'+factBetaalKnop(f, kant)+'</div></div>';
  }
  function renderFacturen(){
    const el = $('#factWrap'); if (!el) return;
    if (!fact){ el.innerHTML = '<div class="empty">…</div>'; laadFacturen(); return; }
    const canEdit = actor().manager, st = fact.stats || {};
    // elk seintje van de server bouwt deze lijst opnieuw op: wie op een factuur staat, staat daar daarna weer
    const stondOp = el.contains(document.activeElement) ? document.activeElement.dataset.factbetaald : null;
    let html = '';
    html += '<div class="card"><div class="s-1qcxkm">'+
      [[st.verkocht||0, T('fact.verkocht','verkoopfacturen')],[geld(st.omzet||0), T('fact.omzet','omzet')],[geld(st.btwAfdracht||0), T('fact.btwaf','btw')]]
      .map(c => '<div class="s-nzmwiy"><div class="s-1mdjzmx">'+c[0]+'</div><div class="s-1jq4whw">'+c[1]+'</div></div>').join('')+'</div></div>';
