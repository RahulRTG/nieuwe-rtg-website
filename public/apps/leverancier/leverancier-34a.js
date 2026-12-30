  // ---- facturen aan bedrijven: een kamer of bestelling op rekening van een ander bedrijf (kern/aankoop) ----
  /* De factuur zelf staat gewoon tussen de andere. Hier staat wat er nog bij hoort: het
     bedrijf zegt dat hij niet klopt, een creditnota, en het geld dat binnenkwam of terugging. */
  let factBedrijf = null;
  async function laadFactBedrijf(){
    if (!actor().manager) return;
    try { factBedrijf = (await API.call('/supplier/aankoop/verkocht', {})).verkocht; } catch(e){ factBedrijf = []; }
    const el = $('#factBedrijf'); if (el){ el.innerHTML = factBedrijfHtml(); factBedrijfWire(el); }
  }
  function factBedrijfHtml(){
    if (!factBedrijf || !factBedrijf.length) return '';
    return '<div class="card"><div class="tt-h">'+T('fact.bedrijf','Op rekening van bedrijven')+'</div>'+factBedrijf.map((r, i) => {
      const f = r.factuur, s = f.stand || {}, b = f.bezwaar, knop = (doe, tekst) => ' <button class="obtn" data-fbdoe="'+doe+'" data-fbnr="'+i+'">'+tekst+'</button>';
      return '<div class="mitem"><div class="r1"><span class="nm">'+esc(f.nummer)+' · '+esc(r.bedrijf)+'</span><span class="pr">'+eur(r.centen/100)+'</span></div>'+
        '<div class="ds">'+esc(r.titel)+' · '+esc(r.wanneer)+factStand(f, 'uit')+f.creditnotas.map(n => ' · '+T('fact.bedrijf.cn','creditnota')+' '+esc(n.nummer)+' '+eur(n.centen/100)).join('')+'</div>'+
        (b ? '<div class="ds">'+(b.status === 'open' ? '<b>'+T('fact.bedrijf.vraag','Volgens het bedrijf klopt deze factuur niet:')+'</b> '+esc(b.reden||'') : T('fact.bedrijf.antw','Uw antwoord:')+' '+esc(b.antwoord||''))+'</div>' : '')+
        '<div class="h-mt35">'+(r.restCenten > 0 ? knop('credit', T('fact.bedrijf.credit','Crediteer')) : '')+
          (b && b.status === 'open' ? knop('antwoord', T('fact.bedrijf.klopt','De factuur klopt')) : '')+
          (s.wat === 'open' ? knop('ontvangst', T('fact.bedrijf.binnen','Geld ontvangen')) : '')+
          (s.wat === 'terug' ? knop('terugbetaling', T('fact.bedrijf.terug','Terugbetaald')) : '')+'</div></div>';
    }).join('')+'</div>';
  }
  function factBedrijfWire(el){
    const vraag = zin => (window.prompt(zin) || '').trim();
    el.querySelectorAll('[data-fbdoe]').forEach(k => k.addEventListener('click', async () => {
      const r = factBedrijf[Number(k.dataset.fbnr)], doe = k.dataset.fbdoe, zelf = { soort: r.soort, id: r.id };
      let pad = 'afboeken', body = { ...zelf, wat: doe };
      if (doe === 'antwoord'){
        const antwoord = vraag(T('fact.bedrijf.waarom','Waarom klopt de factuur wel? Het bedrijf leest dit.')); if (!antwoord) return;
        pad = 'antwoord'; body = { ...zelf, antwoord };
      }
      if (doe === 'credit'){
        const euro = vraag(T('fact.bedrijf.hoeveel','Hoeveel euro crediteert u? Er kan nog')+' '+eur(r.restCenten/100)+'.'), centen = Math.round(Number(euro.replace(',', '.'))*100);
        if (!(centen > 0)) return;
        const reden = vraag(T('fact.bedrijf.reden','Waarom? Dit staat op de creditnota.')); if (!reden) return;
        pad = 'credit'; body = { ...zelf, centen, rest: r.restCenten, reden };
      }
      k.disabled = true;
      try { await API.call('/supplier/aankoop/'+pad, body); toast(T('fact.bedrijf.ok','Vastgelegd. Het bedrijf heeft bericht.')); await laadFacturen(); }
      catch(e){ k.disabled = false; toast(e.message); }
    }));
  }

