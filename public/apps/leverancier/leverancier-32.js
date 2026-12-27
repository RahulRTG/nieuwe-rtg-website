/* de boerderij-AI: een vraag over het bedrijf */
    const aiGo = $('#boerAiGo'); if (aiGo){
      const doeAi = async () => { const vraag = $('#boerAiIn').value.trim(); if (!vraag) return; const out = $('#boerAiOut'); out.innerHTML = '<div class="ds">'+T('boer.aidenkt','Even denken...')+'</div>';
        try { const r = await API.call('/supplier/boerderij/ai', { vraag }); out.innerHTML = '<div class="mitem"'+(r.gedaan?' style="border-left:3px solid #7EE0A3;"':'')+'><div class="ds s-pcf0s6">'+esc(r.antwoord)+'</div></div>'; $('#boerAiIn').value=''; if (r.overzicht){ boer = r.overzicht; } if (r.gedaan) renderBoerderij(); }
        catch(e){ out.innerHTML = '<div class="ds s-14n40hq">'+esc(e.message)+'</div>'; } };
      aiGo.addEventListener('click', doeAi);
      const aiIn = $('#boerAiIn'); if (aiIn) aiIn.addEventListener('keydown', e => { if (e.key==='Enter') doeAi(); });
    }
  }

  // ---- content creator: de carriere-backoffice ----
  let cr = null;
  let crDoelEdit = null, crWaarnemingEdit = null;
  const crHerhalingen = new Map();
  const PLAT_ICO = { instagram:'', tiktok:'', youtube:'▶', x:'𝕏', twitch:'', podcast:'', blog:'' };
  async function laadCreator(){
    if (!has('creator') || !API.live) return;
    try { cr = await API.call('/supplier/creator/overzicht', {}); } catch(e){ cr = null; return laadMislukt('#creatorWrap', 'empty', e, laadCreator); }
    renderCreator();
  }
  function crToe(r){ if (r && r.overzicht) cr = r.overzicht; else if (r && r.stats) cr = r; renderCreator(); }
  function renderCreator(){
    const el = $('#creatorWrap'); if (!el) return;
    if (!has('creator')){ el.innerHTML = ''; return; }
    if (!cr){ el.innerHTML = '<div class="empty">…</div>'; laadCreator(); return; }
    const canEdit = actor().manager, o = cr, st = o.stats || {};
    const inp = 'class="rtg-veld"';
    const kort = n => n >= 1000 ? (Math.round(n/100)/10)+'K' : String(n);
    let html = '';
    // profiel
    html += '<div class="card"><div class="tt-h">'+T('cr.profiel','Profiel')+'</div>'+
      (canEdit ? '<div class="s-1o01ub"><input id="crNiche" aria-label="Specialisme" placeholder="Specialisme" value="'+escAttr(o.niche||'')+'" '+inp+'><textarea id="crBio" aria-label="Korte bio" placeholder="'+T('cr.bio','Korte bio')+'" '+inp+' rows="2">'+esc(o.bio||'')+'</textarea><fieldset><legend>Vakgebieden, ook zonder AI</legend>'+ (o.vakkeuze||[]).map(v => '<label><input type="checkbox" name="crVak" value="'+escAttr(v.id)+'"'+((o.vakken||[]).includes(v.id)?' checked':'')+'> '+esc(v.naam)+'</label>').join(' ')+'</fieldset><button class="obtn primary" id="crProfielOp">'+T('cr.opslaan','Opslaan')+'</button></div>'
        : '<div class="h-mt40"><b>'+esc(o.niche||'')+'</b><div class="ds">'+esc(o.bio||'')+'</div></div>')+'</div>';
    // stats
    const tiles = [[kort(st.zelfOpgegevenVolgers||0), T('cr.zelfvolgers','zelf opgegeven volgers')],[st.platforms||0, T('cr.platforms','platforms')],[st.teProduceren||0, T('cr.productie','in productie')],[st.gepost||0, T('cr.gepostzelf','gepost: eigen opgave')],['€ '+(st.gemTarief||0), T('cr.gemtarief','gem. tarief')],[st.portfolio||0, T('cr.portfolio','portfolio')]];
    html += '<div class="card"><div class="s-1qcxkm">'+
      tiles.map(c => '<div class="s-nzmwiy"><div class="s-mfl5gt">'+c[0]+'</div><div class="s-1jq4whw">'+c[1]+'</div></div>').join('')+'</div><p class="ds">'+esc(st.bereikToelichting||'Geen gemeten bereik.')+'</p></div>';
    // platforms
    html += '<div class="card"><div class="tt-h">'+T('cr.platformzelf','Platforms & eigen opgaven')+'</div>'+
      (o.platforms||[]).map(p => '<div class="mitem"><div class="r1"><span class="nm">'+(PLAT_ICO[p.platform]||'')+' '+esc(p.handle||p.platform)+'</span><span class="pr">'+kort(p.volgers||0)+'</span></div>'+
        '<div class="ds">Zelf verklaard · '+esc(p.verklaardOp||'datum onbekend')+'</div>'+
        (canEdit?'<div class="s-18zj5ot"><input aria-label="Zelf opgegeven volgers" type="number" min="0" data-pfvin="'+p.id+'" value="'+(p.volgers||0)+'" class="s-b6g00f"><button class="obtn" data-pfvset="'+p.id+'">'+T('cr.volgersbewaar','Opgave bewaren')+'</button><button class="rr-del" data-pfdel="'+p.id+'">✕</button></div>':'')+'</div>').join('')+
      (canEdit ? '<div class="s-m6o005"><select id="crPfPlat" class="s-1h2i3jg">'+o.platformkeuze.map(p=>'<option value="'+p+'">'+(PLAT_ICO[p]||'')+' '+p+'</option>').join('')+'</select><input id="crPfHandle" placeholder="@handle" '+inp+'><input id="crPfVolg" type="number" min="0" placeholder="'+T('cr.volgers','volgers')+'" class="s-18q0949"><button class="obtn primary" id="crPfAdd">+</button></div>' : '')+'</div>';
    // tarieven
    html += '<div class="card"><div class="tt-h">'+T('cr.tarieven','Tarieven')+'</div>'+
      (o.tarieven||[]).map(t => '<div class="mitem"><div class="r1"><span class="nm">'+esc(t.soort)+'</span><span class="pr">€ '+(t.prijs||0)+(canEdit?' <button class="rr-del" data-trdel="'+t.id+'">✕</button>':'')+'</span></div></div>').join('')+
      (canEdit ? '<div class="s-m6o005"><select id="crTrSoort" class="s-1h2i3jg">'+(o.werksoortkeuze||[]).map(x=>'<option value="'+x.id+'">'+esc(x.naam)+'</option>').join('')+'</select><input id="crTrPrijs" type="number" min="0" placeholder="€" class="s-18q0949"><button class="obtn primary" id="crTrAdd">+</button></div>' : '')+'</div>';
    // content-kalender
    html += '<div class="card"><div class="tt-h">'+T('cr.kalender','Content-kalender')+'</div>'+
      (o.ideeen||[]).map(i => '<div class="mitem"><div class="r1"><span class="nm">'+esc(i.tekst)+'</span>'+(i.voor?'<span class="pr s-1pv2lmv">'+esc(i.voor)+'</span>':'')+'</div>'+
        '<div class="ds">'+(i.status==='gepost'?'Gepost volgens eigen verklaring; niet bevestigd door een platform':T('cr.status.'+i.status, i.status))+(i.script?' ·  '+T('cr.heeftscript','script klaar'):'')+'</div>'+
        (canEdit?'<div class="s-15zpg3n">'+
          (i.status!=='productie'?'<button class="obtn" data-ideest="'+i.id+'" data-st="productie">▶ '+T('cr.naarprod','In productie')+'</button>':'')+
          (i.status!=='gepost'?'<button class="obtn primary" data-ideest="'+i.id+'" data-st="gepost">'+T('cr.gepostverklaar','Verklaar als gepost')+'</button>':'')+
          (i.script?'<button class="obtn" data-ideescript="'+i.id+'">'+T('cr.bekijkscript','Script')+'</button>':'')+
          '<button class="rr-del" data-ideedel="'+i.id+'">✕</button></div>':'')+
        '<div class="crScript ds s-pcf0s6" data-scriptbox="'+i.id+'" hidden>'+esc(i.script||'')+'</div></div>').join('')+
      (canEdit ? '<div class="s-1l9czlq"><input id="crIdTekst" placeholder="'+T('cr.nieuwidee','Nieuw idee')+'" '+inp+'><input id="crIdVoor" type="date" '+inp+'><button class="obtn primary" id="crIdAdd">+</button></div>' : '')+'</div>';
    if (canEdit && o.groei) html += creatorGroeiHtml(o.groei);
    // AI content-helper
    if (canEdit){
      html += '<div class="card"><div class="tt-h">'+T('cr.ai','AI content-helper')+'</div>'+
        '<p class="sub h-mt30">'+T('cr.ai.voorstel','Ideeën en bewerkbare scripts, ook via lokale sjablonen. Geen gemeten of gegarandeerde groei. Publiceren gebeurt hier niet.')+'</p>'+
        '<div id="crAiOut" class="h-mt50"></div>'+
        '<div class="s-1stuony"><input id="crAiIn" placeholder="'+T('cr.ai.ph','Vraag of opdracht...')+'" '+inp+'><button class="obtn primary" id="crAiGo">'+T('cr.ai.go','Vraag')+'</button></div></div>';
    }
    el.innerHTML = html;
    // wiring
    const pOp = $('#crProfielOp'); if (pOp) pOp.addEventListener('click', async () => { try { crToe(await API.call('/supplier/creator/profiel', { niche: $('#crNiche').value, bio: $('#crBio').value, vakken: [...el.querySelectorAll('[name="crVak"]:checked')].map(v=>v.value) })); toast(T('cr.profielok','Profiel opgeslagen.')); } catch(e){ toast(e.message); } });
    el.querySelectorAll('[data-pfvset]').forEach(b => b.addEventListener('click', async () => { const i2 = el.querySelector('[data-pfvin="'+b.dataset.pfvset+'"]'); try { crToe(await API.call('/supplier/creator/platform', { id: b.dataset.pfvset, volgers: i2?Number(i2.value):0 })); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-pfdel]').forEach(b => b.addEventListener('click', async () => { try { crToe(await API.call('/supplier/creator/platform', { weg: true, id: b.dataset.pfdel })); } catch(e){ toast(e.message); } }));
