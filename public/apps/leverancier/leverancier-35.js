/* de AI-factuurtool */
    if (canEdit){
      html += '<div class="card"><div class="tt-h">'+T('fact.ai','AI-factuurtool')+'</div>'+
        '<p class="sub h-mt30">'+T('fact.ai.sub','Vraag iets, of maak een factuur in gewone taal: "maak een factuur voor [codenaam], 3 uur advies a 90 euro" (een prijs is inclusief btw).')+'</p>'+
        '<div id="factAiOut" class="h-mt50"></div>'+
        '<div class="s-1stuony"><input id="factAiIn" placeholder="'+T('fact.ai.ph','Vraag of opdracht...')+'" class="s-15cxk9r"><button class="obtn primary" id="factAiGo">'+T('fact.ai.go','Vraag')+'</button></div></div>';
    }
    html += '<div id="factBedrijf">'+factBedrijfHtml()+'</div>';
    html += '<div class="card"><div class="tt-h">'+T('fact.uit','Verstuurde facturen')+' ('+(st.verkocht||0)+')</div>'+
      ((fact.verkocht||[]).length ? factLijst(fact.verkocht, 'uit', st.verkocht) : '<div class="ds h-mt50">'+T('fact.geenuit','Nog geen facturen. Bij elke kassaverkoop komt hier automatisch een factuur.')+'</div>')+'</div>';
    if (canEdit) html += '<div class="card"><div class="tt-h">'+T('fact.zakelijk','Kopen op rekening van uw zaak')+'</div><p class="sub h-mt30">'+T('fact.zakelijk.sub','Akkoord geven, zien wat uw medewerkers bestelden en welke factuur erbij hoort.')+'</p><a class="obtn" href="/apps/zakelijk.html">'+T('fact.zakelijk.open','Open Zakelijk')+'</a></div>';
    if ((fact.gekocht||[]).length) html += '<div class="card"><div class="tt-h">'+T('fact.in','Ontvangen facturen')+' ('+st.gekocht+')</div>'+
      factLijst(fact.gekocht, 'in', st.gekocht)+'</div>';
    el.innerHTML = html;
    // het laatste AI-antwoord terugzetten, zodat een tussentijdse herbouw (bijv.
    // door de sync-SSE van de nieuwe factuur) het niet wegveegt
    const outHerstel = $('#factAiOut'); if (outHerstel && factAiAntwoord) outHerstel.innerHTML = factAiAntwoord;
    el.querySelectorAll('[data-factpdf]').forEach(b => b.addEventListener('click', () => dlBestand('/supplier/facturen/pdf', { id: b.dataset.factpdf }, (b.dataset.nr||'factuur')+'.pdf')));
    factBetaalWire(el); factMeerWire(el); factBedrijfWire(el);
    const weer = stondOp && el.querySelector(stondOp); if (weer) weer.focus({ preventScroll: true });
    const aiGo = $('#factAiGo'); if (aiGo){
      const doe = async () => { const opdracht = $('#factAiIn').value.trim(); if (!opdracht) return; factAiAntwoord = '<div class="ds">…</div>'; const out = $('#factAiOut'); out.innerHTML = factAiAntwoord;
        try { let r = await API.call('/supplier/facturen/ai', { opdracht });
          /* Een factuur maken gaat langs de marketingbalie: pas goedkeuren boekt (MARKETING.md par. 6.6a). */
          if (r.naarBalie) r = await API.call('/supplier/marketing/finance/factuur', { opdracht });
          factAiAntwoord = '<div class="mitem"'+(r.gedaan?' style="border-left:3px solid #7EE0A3;"':'')+'><div class="ds s-pcf0s6">'+esc(r.antwoord)+'</div></div>';
          if (r.overzicht){ fact = r.overzicht; }
          renderFacturen(); }
        catch(e){ factAiAntwoord = '<div class="ds s-14n40hq">'+esc(e.message)+'</div>'; const o2 = $('#factAiOut'); if (o2) o2.innerHTML = factAiAntwoord; } };
      aiGo.addEventListener('click', doe);
      const i2 = $('#factAiIn'); if (i2) i2.addEventListener('keydown', e => { if (e.key==='Enter') doe(); });
    }
  }

  // ---- De Salon: de zaak verkoopt (optioneel) op de gezinsmarktplaats ----
  let rtfmData = null, rtfmCats = [], rtfmStaatVar = 'gebruikt', rtfmBusy = false;
  async function laadRtfm(){
    if (rtfmBusy) return; rtfmBusy = true;
    try { rtfmData = await API.call('/supplier/markt/mijn', {}); if (rtfmData.categorieen) rtfmCats = rtfmData.categorieen; }
    catch(e){ rtfmData = { ads: [], postvak: [] }; }
    rtfmBusy = false; renderRtfMarkt();
  }
  function rtfmCatNaam(c){ return ({kleding:'Kleding',kids:'Kids & baby',wonen:'Wonen',elektronica:'Elektronica','vrije-tijd':'Vrije tijd',tuin:'Tuin',vervoer:'Vervoer',boeken:'Boeken',sport:'Sport',overig:'Overig'}[c])||c; }
  function renderRtfMarkt(){
    const el = $('#mktWrap'); if (!el) return;
    if (!rtfmData){ el.innerHTML = '<div class="empty">…</div>'; laadRtfm(); return; }
    const canEdit = actor().manager;
    let html = '';
    if (canEdit){
      html += '<div class="card"><div class="tt-h">'+T('mkt.plaats','Plaats een advertentie')+'</div>'+
        '<input id="mktTitel" placeholder="'+T('mkt.titel','Titel, bijv. Etalagepop tweedehands')+'" style="width:100%;background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.6rem 0.7rem;color:var(--txt);margin-top:0.5rem;">'+
        '<div class="s-1s2zw02">'+
          '<select id="mktCat" style="flex:1;min-width:8rem;background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.55rem 0.6rem;color:var(--txt);">'+rtfmCats.map(c=>'<option value="'+c+'">'+rtfmCatNaam(c)+'</option>').join('')+'</select>'+
          '<select id="mktStaat" style="flex:1;min-width:8rem;background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.55rem 0.6rem;color:var(--txt);"><option value="gebruikt">Gebruikt</option><option value="zgan">Zo goed als nieuw</option><option value="nieuw">Nieuw</option></select>'+
          '<input id="mktPrijs" type="number" inputmode="numeric" placeholder="€" class="s-fy7ta8">'+
        '</div>'+
        '<textarea id="mktOms" placeholder="'+T('mkt.oms','Omschrijving')+'" style="width:100%;min-height:4rem;background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.6rem 0.7rem;color:var(--txt);margin-top:0.4rem;"></textarea>'+
        '<div class="s-1s2zw02">'+
          '<input id="mktPlaats" placeholder="'+T('mkt.plaatsnaam','Plaats')+'" style="flex:1;min-width:6rem;background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.55rem 0.6rem;color:var(--txt);">'+
          '<button class="obtn" id="mktAiOms">'+T('mkt.omshulp','Omschrijving opzetten')+'</button>'+
          '<button class="obtn" id="mktAiPrijs">'+T('mkt.prijshulp','Prijs indiceren')+'</button>'+
        '</div>'+
        '<div id="mktAiUit" class="sub" style="margin-top:0.35rem;color:var(--rtg-leesgoud,var(--gold));"></div>'+
        '<label class="s-dpwh9n"><input type="checkbox" id="mktAkkoord" class="h-mt20"><span>'+T('mkt.akkoord','Ik bied alleen toegestane waar aan en houd het netjes en respectvol.')+'</span></label>'+
        '<button class="obtn primary" id="mktPlaatsBtn" style="width:100%;">'+T('mkt.plaatsbtn','Zet in De Salon')+'</button>'+
        '<div id="mktMelding" class="sub h-mt40"></div></div>';
    }
    const ads = rtfmData.ads || [];
    html += '<div class="card"><div class="tt-h">'+T('mkt.mijn','Mijn advertenties')+' ('+ads.length+')</div>'+
      (ads.length ? ads.map(a =>
        '<div class="mitem s-t1pes8"><div><b>'+esc(a.titel)+'</b><div class="ds">'+(a.prijs>0?'€ '+a.prijs:'Gratis')+' · '+a.status+(a.meldingen?' · '+a.meldingen+' melding(en)':'')+'</div></div>'+
        '<div class="s-1x92i8j">'+(canEdit?(a.status!=='verkocht'?'<button class="obtn" data-mktverk="'+a.id+'">'+T('mkt.verkocht','Verkocht')+'</button>':'<button class="obtn" data-mktheropen="'+a.id+'">'+T('mkt.heropen','Te koop')+'</button>')+'<button class="obtn warn" data-mktdel="'+a.id+'">'+T('mkt.del','Verwijder')+'</button>':'')+'</div></div>'
      ).join('') : '<div class="ds h-mt50">'+T('mkt.geen','Nog niets geplaatst. Zet uw eerste advertentie hierboven.')+'</div>')+'</div>';
    const pv = rtfmData.postvak || [];
    if (pv.length) html += '<div class="card"><div class="tt-h">'+T('mkt.berichten','Berichten')+' ('+pv.length+')</div>'+
      pv.map(c => '<div class="mitem"><b>'+esc(c.adTitel)+'</b><div class="ds">'+esc(c.metNaam)+': '+esc(c.laatste)+'</div></div>').join('')+'</div>';
    el.innerHTML = html;
    const uit = $('#mktAiUit');
    const aiOms = $('#mktAiOms'); if (aiOms) aiOms.addEventListener('click', async () => {
      const titel = $('#mktTitel').value.trim(); if (!titel){ uit.textContent = T('mkt.eerst','Vul eerst een titel in.'); return; }
      try { const r = await API.call('/supplier/markt/ai', { soort:'beschrijving', titel, beschrijving:$('#mktOms').value.trim(), categorie:$('#mktCat').value, staat:$('#mktStaat').value }); if (r.tekst) $('#mktOms').value = r.tekst; uit.textContent = r.ai === false ? 'Vaste invulhulp · bron: '+(r.bron||'ingevoerde velden')+'. Controleer de omschrijving zelf.' : ''; } catch(e){}
    });
    const aiPr = $('#mktAiPrijs'); if (aiPr) aiPr.addEventListener('click', async () => {
      try { const r = await API.call('/supplier/markt/ai', { soort:'prijs', titel:$('#mktTitel').value.trim(), categorie:$('#mktCat').value, staat:$('#mktStaat').value }); if (r.prijs && !$('#mktPrijs').value) $('#mktPrijs').value = r.prijs.midden; uit.textContent = (r.ai === false ? 'Lokale prijsregel · bron: '+(r.bron||'richtprijsregels')+'. ' : '')+(r.tekst||''); } catch(e){}
    });
