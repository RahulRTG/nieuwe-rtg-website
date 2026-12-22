/* Makersproeven bedienen en het eigen proefdossier downloaden. */
  function bindCreatorGroei(el){
    async function verzend(pad, body, knop){
      const sleutel = JSON.stringify([pad,body]);
      if (!crHerhalingen.has(sleutel)) crHerhalingen.set(sleutel,RTGIdem('creator'));
      knop.disabled = true;
      try { const r = await API.call('/supplier/creator/'+pad,{...body,idem:crHerhalingen.get(sleutel)}); crHerhalingen.delete(sleutel); crDoelEdit=null; crWaarnemingEdit=null; crToe(r); }
      catch(e){ const m=knop.closest('form')?.querySelector('[data-crmelding]'); if(m) m.textContent=e.message; else toast(e.message); }
      finally { knop.disabled=false; }
    }
    el.querySelectorAll('[data-crdoeledit]').forEach(b=>b.addEventListener('click',()=>{ crDoelEdit=b.dataset.crdoeledit; renderCreator(); }));
    el.querySelectorAll('[data-crwaaredit]').forEach(b=>b.addEventListener('click',()=>{ crWaarnemingEdit=b.dataset.crwaaredit; renderCreator(); }));
    el.querySelectorAll('[data-crform]').forEach(f=>f.addEventListener('submit',e=>{
      e.preventDefault(); const b=Object.fromEntries(new FormData(f)), soort=f.dataset.crform;
      for(const k of ['uitgangswaarde','streefwaarde','capaciteitUren','maxUren','minimumWaarnemingen','waarde','bestedeUren','verwachteVersie']) if(k in b) b[k]=b[k]===''?null:Number(b[k]);
      for(const k of ['uitgangsdatum','start','einde','waargenomenOp']) if(k in b) b[k]=b[k]?new Date(b[k]).toISOString():null;
      if(b.uitgangsbronref==='') b.uitgangsbronref=null;
      if(soort==='proef') b.doelVersie=cr.groei.doelen.find(d=>d.id===b.doelId).versie;
      if(soort==='stop') b.actie='stop';
      verzend(soort==='stop'?'proef':soort,b,f.querySelector('[type="submit"]'));
    }));
    el.querySelectorAll('[data-creval]').forEach(b=>b.addEventListener('click',()=>verzend('evaluatie',{proefId:b.dataset.creval},b)));
    const ex=el.querySelector('#crExport'); if(ex) ex.addEventListener('click',async()=>{
      try { const d=await API.call('/supplier/creator/export',{}), url=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'})), a=document.createElement('a'); a.href=url; a.download='rtg-eigen-proefdossier.json'; a.click(); URL.revokeObjectURL(url); }
      catch(e){toast(e.message);}
    });
  }

  // ---- samenwerken: creators <-> leveranciers, met EGn knop ----
  let sw = null, swLijst = null;
  const kortN = n => n >= 1000 ? (Math.round(n/100)/10)+'K' : String(n);
  async function laadSamenwerking(){
    if (!API.live) return;
    try { sw = await API.call('/supplier/samenwerking/mijn', {}); } catch(e){ sw = null; return laadMislukt('#swWrap', 'empty', e, laadSamenwerking); }
    try { swLijst = { creators: (await API.call('/supplier/samenwerking/creators', {})).creators };
      if (sw && sw.isCreator) swLijst.leveranciers = (await API.call('/supplier/samenwerking/leveranciers', {})).leveranciers;
    } catch(e){ swLijst = {}; }
    renderSamenwerking();
  }
  function renderSamenwerking(){
    const el = $('#swWrap'); if (!el) return;
    if (!sw){ el.innerHTML = '<div class="empty">…</div>'; laadSamenwerking(); return; }
    const canEdit = actor().manager, mk = sw.isCreator;
    const st = 'style="background:var(--card);border:1px solid var(--line);border-radius:0;padding:0.5rem 0.6rem;color:var(--txt);"';
    const kaartAnder = a => a.niche != null || a.bereik != null
      ? '<b>'+esc(a.name)+'</b>'+(a.niche?' · '+esc(a.niche):'')+(a.opgegevenVolgers?' · '+kortN(a.opgegevenVolgers)+' opgegeven volgers (geen uniek bereik)':'')
      : (a.icon||'')+' <b>'+esc(a.name)+'</b>'+(a.typeLabel?' · '+esc(a.typeLabel):'');
    const statusKl = { 'voorgesteld':'var(--gold)', 'geaccepteerd':'#7EE0A3', 'afgewezen':'#E0736A' };
    let html = '';
    // lopende samenwerkingen (in + uit)
    const inl = (sw.voorstellen&&sw.voorstellen.in)||[], uitl = (sw.voorstellen&&sw.voorstellen.uit)||[];
    html += '<div class="card"><div class="tt-h">'+T('sw.mijn','Mijn samenwerkingen')+'</div>'+
      (inl.length||uitl.length ? [].concat(inl,uitl).map(x => '<div class="mitem" style="border-left:3px solid '+(statusKl[x.status]||'var(--soft)')+';"><div class="r1"><span class="nm">'+kaartAnder(x.ander)+'</span><span class="pr" style="color:'+(statusKl[x.status]||'var(--soft)')+';">'+T('sw.st.'+x.status, x.status)+'</span></div>'+
        (x.bericht?'<div class="ds">'+esc(x.bericht)+(x.budget?' · € '+x.budget:'')+(x.soort?' · '+esc(x.soort):'')+'</div>':'')+
        (x.richting==='in'&&x.status==='voorgesteld'&&canEdit ? '<div class="s-fnxhcu"><button class="obtn primary" data-swja="'+x.id+'">'+T('sw.accept','Accepteren')+'</button><button class="obtn" data-swnee="'+x.id+'">'+T('sw.afwijs','Afwijzen')+'</button></div>' : '')+
        '</div>').join('')
        : '<div class="ds h-mt50">'+T('sw.geen','Nog geen samenwerkingen. Start er hieronder een.')+'</div>')+'</div>';
