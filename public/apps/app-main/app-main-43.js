    if (user.account) loadSocial(); else { const c = $('#homeContacts'); if (c) c.style.display='none'; }
  }
  // Betaalgeschiedenis van de gratis gebruiker: wat is besteld en betaald.
  async function loadGuestHistory(){
    const el = $('#homePay'); if (!el) return;
    let orders = [];
    try { orders = (await API.call('/api/orders/mine')).orders || []; } catch(e){}
    /* Drie bakken en geen twee. Een teruggestorte bon IS betaald geweest, dus
       `!o.paid` vangt hem niet -- zonder de derde bak stond hij in de som van
       wat je hebt betaald, terwijl het geld terug is. */
    const betaald = orders.filter(o => o.paid && !o.refunded);
    const som = betaald.reduce((s,o) => s + o.total, 0);
    const open = orders.filter(o => !o.paid && !o.refunded);
    const retour = orders.filter(o => o.refunded);
    el.innerHTML = '<div class="label">'+T('app.guest.history','Mijn bestellingen en betalingen')+'</div>'+
      (orders.length
        ? '<div class="big s-hdxayl">'+eur(som)+' <span class="s-vhujod">'+T('app.guest.paid','betaald')+'</span></div>'+
          '<div class="meta s-11qe8p2">'+betaald.length+' '+T('app.guest.paidorders','betaalde bestelling(en)')+(open.length?(' · '+open.length+' '+T('app.guest.open','open')):'')+(retour.length?(' · '+retour.length+' '+T('app.guest.refunded','teruggestort')):'')+'</div>'+
          '<div style="display:flex;flex-direction:column;gap:.45rem;">'+orders.slice(0,6).map(o=>{
            const kleur = o.refunded ? 'var(--soft)' : o.paid ? 'var(--green,#4CAF7D)' : 'var(--gold)';
            const st = o.refunded ? T('app.guest.refunded','teruggestort')
              : o.paid ? T('app.guest.ok','betaald') : T('app.guest.te','te betalen');
            return '<div style="display:flex;justify-content:space-between;align-items:center;gap:0.6rem;font-size:0.78rem;color:var(--muted);">'+
              '<span>'+escT(o.supplierName)+' · '+o.items.reduce((n,i)=>n+i.qty,0)+' '+T('app.items','item(s)')+' · '+timeAgo(o.at)+'</span>'+
              '<span style="flex-shrink:0;white-space:nowrap;">'+eur(o.total)+' · <span style="color:'+kleur+';">'+st+'</span>'+
              (o.paid||o.refunded?'':' <button class="pa s-1ddhxfb" data-guestpay="'+o.ref+'">'+T('app.guest.paynow','betaal')+'</button>')+'</span></div>';
          }).join('')+'</div>'
        : '<div class="meta">'+T('app.guest.none','Je hebt nog niets besteld. Betaal bij een partner via Ter plaatse.')+'</div>');
    el.querySelectorAll('[data-guestpay]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/api/order/pay', { ref: b.dataset.guestpay }); toast(T('app.guest.paid2','Betaald.')); loadGuestHistory(); }
      catch(e){ toast(e.message); }
    }));
  }

  /* ---------- RTFoundation: eigen gezinsruimte voor gekoppelde oppas/opa/oma ---------- */
  let grtInit=false, grtActief=null, grtContext='', grtEpoch=0, grtChatLaad=0, grtInfoLaad=0, grtThreadLaad=0;
  function gezinSleutel(){
    const g=rtf.gekoppeld||[];
    return user && user.account && API.token && g.length ? JSON.stringify([user.id,API.token,g.map(x=>[x.code,x.profielId])]) : '';
  }
  function syncGezinContext(){
    const g=user && user.account && API.token ? (rtf.gekoppeld||[]) : [];
    rtf.gekoppeld=g; rtf.meldingen=(rtf.meldingen||[]).filter(x=>g.some(y=>y.code===x.code));
    const sleutel=gezinSleutel(); if(sleutel===grtContext) return;
    grtContext=sleutel; grtEpoch++; verwerpOudeState(); grtInit=false; grtActief=null;
    if(window.GezinRT) GezinRT.stop();
    for(const id of ['homeFoundation','gezinFamilies','gezinFeed','gezinInfo','gezinChat']){ const el=$('#'+id); if(el) el.replaceChildren(); }
    const chat=$('#gezinChat'); if(chat) chat.style.display='none';
    for(const id of ['tabGezin','tabGezinDot']){ const el=$('#'+id); if(el) el.classList.add('h-weg'); }
  }
  function gezinGeldig(epoch){ return !!grtContext && epoch===grtEpoch && grtContext===gezinSleutel(); }
  function esc(t){ return String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
  function renderFoundation(){
    syncGezinContext();
    const homeEl = $('#homeFoundation'), tab = $('#tabGezin'), dot = $('#tabGezinDot');
    if (!user || !user.account){ if(homeEl) homeEl.style.display='none'; if(tab) tab.classList.add('h-weg'); return; }
    const g = (rtf.gekoppeld || []), m = (rtf.meldingen || []);
    const ongelezen = m.filter(x=>!x.gelezen).length;
    if (tab) tab.classList.toggle('h-weg', !g.length);
    if (dot) dot.classList.toggle('h-weg', !(g.length && ongelezen));
    // compacte ingang op Home
    if (homeEl){
      homeEl.style.display='';
      if (!g.length){
        homeEl.innerHTML = '<div class="label">RTFoundation</div>'+
          '<div class="big s-m03fy7">Ben je oppas, opa of oma?</div>'+
          '<div class="meta s-x8hihn">Volg een RTFoundation-gezin met je pas, dan krijg je hun meldingen hier op je telefoon, zonder een extra app.</div>'+
          '<button class="go" id="rtfKoppelBtn">Koppel een gezin →</button>';
      } else {
        homeEl.innerHTML = '<div class="label">Je gezinsruimte'+(ongelezen?' · <span class="s-12itpbj">'+ongelezen+' nieuw</span>':'')+'</div>'+
          '<div class="big s-hdxayl">'+g.map(x=>esc(x.gezinNaam)).join(', ')+'</div>'+
          '<div class="meta s-x8hihn">'+(ongelezen? ongelezen+' nieuwe melding'+(ongelezen>1?'en':'') : 'Alles gelezen')+'</div>'+
          '<button class="go" data-goto="gezin">Open je gezinsruimte →</button>';
      }
      const kb = $('#rtfKoppelBtn'); if (kb) kb.addEventListener('click', rtfKoppelStart);
      homeEl.querySelectorAll('[data-goto]').forEach(b=> b.addEventListener('click', ()=> openTab(b.dataset.goto)));
    }
    renderGezin();
  }
  function rtfBerichtHtml(x){
    return '<div style="padding:.55rem .7rem;border:1px solid var(--line);border-radius:0;margin:.4rem 0;'+(x.gelezen?'':'border-color:var(--burgundy,#C23A5E);')+(x.soort==='hulp'?'background:rgba(194,58,94,.08);':'')+'">'+
      '<div class="s-g7amkl">'+(x.soort==='hulp'?'':(x.soort==='reis'?'':''))+esc(x.gezin)+' · '+esc(x.van||'')+'</div>'+
      '<div class="s-1qms1gn">'+esc(x.tekst)+'</div></div>';
  }
  function renderGezin(){
    syncGezinContext();
    const fam = $('#gezinFamilies'), feed = $('#gezinFeed'); if (!fam || !feed) return;
    const g = (rtf.gekoppeld || []), m = (rtf.meldingen || []);
    $('#gezinSub').textContent = g.length ? 'De RTFoundation-gezinnen die je als oppas of familie volgt.' : 'Je volgt nog geen gezin.';
    fam.innerHTML = '<div class="label">Gevolgde gezinnen</div>'+
      (g.length ? g.map(x=>'<div style="display:flex;align-items:center;gap:.6rem;padding:.5rem 0;border-bottom:1px solid var(--line);"><b class="h-flex1">'+esc(x.gezinNaam)+'</b><span class="meta">als '+esc(x.profielNaam)+'</span><button class="go s-5dbscx" data-los="'+x.code+'|'+x.profielId+'">Ontkoppel</button></div>').join('') : '<div class="meta">Nog geen gezin gekoppeld.</div>')+
      '<div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:0.75rem;"><button class="go" id="rtfKoppelBtn2">Koppel een gezin →</button><button class="go s-2k7uh7" id="rtfPushBtn">Meldingen op mijn telefoon</button></div>';
    feed.innerHTML = '<div class="label">Meldingen van het gezin</div>'+
      (m.length ? m.slice(0,30).map(rtfBerichtHtml).join('') : '<div class="meta">Nog geen meldingen. Zodra het gezin iets deelt, zie je het hier en op je telefoon.</div>')+
      (g.length ? '<div style="display:flex;gap:.5rem;margin-top:.8rem;"><input id="rtfReplyIn" placeholder="Antwoord het gezin..." style="flex:1;background:var(--card2,#1B1817);border:1px solid var(--line);border-radius:0;padding:.6rem .8rem;color:var(--txt);"><button class="go" id="rtfReplyBtn">Stuur</button></div>' : '');
    fam.querySelectorAll('[data-los]').forEach(b=> b.addEventListener('click', ()=> rtfOntkoppel(b.dataset.los)));
    const kb=$('#rtfKoppelBtn2'); if(kb) kb.addEventListener('click', rtfKoppelStart);
    const pb=$('#rtfPushBtn'); if(pb) pb.addEventListener('click', ()=> ensurePush(true));
    const rb=$('#rtfReplyBtn'); if(rb) rb.addEventListener('click', rtfReply);
    const ri=$('#rtfReplyIn'); if(ri) ri.addEventListener('keydown', e=>{ if(e.key==='Enter') rtfReply(); });
    if (m.filter(x=>!x.gelezen).length) API.call('/api/rtf/meldingen/gelezen').catch(()=>{});
    if (g.length){ laadGezinInfo(); laadGezinChat(); }
  }
  async function laadGezinChat(){
    const box=$('#gezinChat'); if(!box) return;
    const epoch=grtEpoch, nummer=++grtChatLaad, geldig=()=>gezinGeldig(epoch)&&nummer===grtChatLaad;
    const g=(rtf.gekoppeld||[]); if(!geldig()) return;
    box.style.display='';
    let kan; try{ kan=await API.call('/api/rtf/kanaal',{ code:g[0].code }); }catch(e){ if(geldig()) box.innerHTML='<div class="meta">Chat is nu niet beschikbaar.</div>'; return; }
    if(!geldig() || kan.code!==g[0].code || kan.profielId!==g[0].profielId) return;
    if (!grtInit && window.GezinRT){ GezinRT.init({ base:'/api/foundation', code:kan.code, token:kan.token, mijnId:kan.profielId, mijnNaam:'ik', leden:kan.leden, onChat:m=>{if(gezinGeldig(epoch)) onGrtChat(m);} }); grtInit=true; }
    else if (window.GezinRT){ GezinRT.setLeden(kan.leden); if (GezinRT.setToken) GezinRT.setToken(kan.token); }
    let chats=[]; try{ chats=(await GezinRT.chats()).chats||[]; }catch(e){}
    if(!geldig()) return;
    const byId={}; chats.forEach(c=> byId[c.id]=c);
/* het gezinsblok: chatten en bellen met het gezin */
