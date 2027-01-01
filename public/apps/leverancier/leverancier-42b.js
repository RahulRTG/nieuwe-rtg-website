/* de veilige bezorgdienst van een modezaak */
  // ---- mode-bezorging: veilig laten bezorgen, in een tik op te zetten ----
  async function renderModeBezorg(){
    const el = $('#modeBezorgWrap'); if (!el) return;
    if (!has('retail')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/mode/bezorg/overzicht'); } catch(e){ el.innerHTML=''; return; }
    const ins = d.instellingen || { aan:false };
    let h = '<div class="st-sec h-mt140">'+T('mb.h','Veilige bezorgdienst')+'</div>';
    h += '<div class="s-1sjhzq7">'+
      '<label class="s-86dceh"><input type="checkbox" id="mbAan"'+(ins.aan?' checked':'')+'> '+T('mb.aan','Bezorgen aan (met bezorgcode, foto-bewijs en live volgen)')+'</label>'+
      '<div class="row-gap h-mt50"><input id="mbKosten" class="st-in h-flex1" type="number" step="0.5" placeholder="'+T('mb.kosten','Kosten €')+'" value="'+(ins.kosten!=null?ins.kosten:'')+'"><input id="mbGratis" class="st-in h-flex1" type="number" placeholder="'+T('mb.gratis','Gratis vanaf €')+'" value="'+(ins.gratisVanaf!=null?ins.gratisVanaf:'')+'"><input id="mbId" class="st-in h-flex1" type="number" placeholder="'+T('mb.idgrens','ID vanaf €')+'" value="'+(ins.waardegrensId!=null?ins.waardegrensId:'')+'"></div>'+
      '<label class="s-86dceh h-mt50"><input type="checkbox" id="mbPost"'+(ins.post?' checked':'')+'> '+T('mb.post','Ook per post versturen')+'</label>'+
      '<div class="row-gap h-mt50"><input id="mbPostKosten" class="st-in h-flex1" type="number" step="0.05" min="0" aria-label="'+T('mb.postkosten','Verzendkosten €')+'" placeholder="'+T('mb.postkosten','Verzendkosten €')+'" value="'+(ins.postKosten!=null?ins.postKosten:'')+'"></div>'+
      '<p class="sub">'+T('mb.online','Met een van beide aan kunnen leden uw collectie direct bestellen en betalen in de Mall. Reageer binnen 14 dagen; daarna krijgt het lid zijn geld terug.')+'</p>'+
      '<button id="mbSave" class="s-ie5m1d">'+T('mb.opslaan','Opslaan')+'</button></div>';
    // bezorgbord
    h += '<div class="st-sec">'+T('mb.bord','Bezorgingen')+' · '+T('mb.omzet','omzet')+' '+eur(d.omzet||0)+'</div>';
    h += (d.open||[]).length ? (d.open||[]).map(mbKaart).join('') : '<p class="sub">'+T('mb.geen','Geen open bezorgingen.')+'</p>';
    if ((d.afgerond||[]).length) h += '<details class="h-mt50"><summary class="sub">'+T('mb.afgerond','Afgerond')+' ('+d.afgerond.length+')</summary>'+d.afgerond.map(mbKaart).join('')+'</details>';
    el.innerHTML = h;
    const save = $('#mbSave'); if (save) save.addEventListener('click', async () => {
      try { await API.call('/supplier/mode/bezorg/setup', { aan: $('#mbAan').checked, kosten:$('#mbKosten').value, gratisVanaf:$('#mbGratis').value, waardegrensId:$('#mbId').value, post: $('#mbPost').checked, postKosten:$('#mbPostKosten').value }); toast(T('mb.opgeslagen','Bezorgdienst bijgewerkt.')); renderModeBezorg(); } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-mbneem]').forEach(b => b.addEventListener('click', async () => { try { await API.call('/supplier/mode/bezorg/neem', { ref:b.dataset.mbneem }); renderModeBezorg(); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-mbpost]').forEach(b => b.addEventListener('click', async () => {
      const vervoerder = prompt(T('mb.vervoerder','Met welke vervoerder verstuurt u het pakket?')); if (!vervoerder) return;
      const volgcode = prompt(T('mb.volgcode','Wat is de volgcode? (mag leeg)')); if (volgcode === null) return;
      try { await API.call('/supplier/mode/bezorg/verstuur', { ref:b.dataset.mbpost, vervoerder, volgcode }); toast(T('mb.verstuurd','Verstuurd. Het lid heeft bericht.')); renderModeBezorg(); } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-mbretour]').forEach(b => b.addEventListener('click', async () => { const r = prompt(T('mb.retourreden','Reden van retour?'),'Past niet'); if (r===null) return; try { const t = await API.call('/supplier/mode/bezorg/retour', { ref:b.dataset.mbretour, reden:r }); if (t.terugCenten) toast(T('mb.terug','Terugbetaald aan het lid:')+' '+eur(t.terugCenten/100)); renderModeBezorg(); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-mbaf]').forEach(b => b.addEventListener('click', async () => {
      const code = prompt(T('mb.vraagcode','Bezorgcode van de klant (uit de app):')); if (!code) return;
      try { await API.call('/supplier/mode/bezorg/overhandig', { ref:b.dataset.mbaf, bezorgcode:code.trim(), idOk:true }); toast(''+T('mb.afgeleverd','Veilig afgeleverd.')); renderModeBezorg(); } catch(e){ toast(e.message); }
    }));
  }
  function mbKaart(b){
    const done = ['afgeleverd','retour','geannuleerd'].includes(b.status);
    return '<div class="' + (b.status==='onderweg' ? 's-18tbc4' : 's-1aizwhk') + '">'+
      '<div class="s-1x93s7l"><b class="s-1q6kbkp">'+esc(b.codenaam)+' · '+eur(b.waarde)+(b.kosten?' + '+eur(b.kosten):'')+'</b>'+
      '<span class="sub">'+esc(b.status)+(b.betaald?' · '+T('mb.betaald','betaald'):'')+'</span></div>'+
      '<div class="sub">'+b.items.map(i=>i.aantal+'× '+esc(i.naam)+(i.maat?' ('+esc(i.maat)+')':'')).join(', ')+' · '+esc(b.adres)+'</div>'+
      (b.koerier?'<div class="sub">'+T('mb.koerier','koerier')+': '+esc(b.koerier)+'</div>':'')+
      (b.zending?'<div class="sub">'+T('mb.met','verstuurd met')+' '+esc(b.zending.vervoerder)+(b.zending.volgcode?' · '+esc(b.zending.volgcode):'')+'</div>':'')+
      (b.nietOntvangen&&!done?'<div class="sub"><b>'+T('mb.nietaan','Het lid meldt dat het pakket niet is aangekomen.')+'</b></div>':'')+
      (!done ? '<div class="s-1e47xc3">'+
        (b.wijze==='post' ? (b.status==='onderweg' ? '' : '<button data-mbpost="'+b.ref+'" class="s-7o62ce">'+T('mb.verstuur','Verstuurd')+'</button>') : b.status==='onderweg' ? '<button data-mbaf="'+b.ref+'" class="s-7o62ce">'+T('mb.afronden','Afronden (code)')+'</button>' :
          '<button data-mbneem="'+b.ref+'" class="s-7o62ce">'+T('mb.aannemen','Aannemen')+'</button>')+
        '<button data-mbretour="'+b.ref+'" class="s-1gth2jo">'+(b.wijze==='post'||b.status!=='onderweg' ? T('mb.terugbetalen','Terugbetalen') : T('mb.retour','Retour'))+'</button></div>' : '')+'</div>';
  }

  // ---- autoverkoop: showroom + proefritten + koopaanvragen ----
  let vkAutoBewerk = null;
  async function renderVerkoop(){
    const el = $('#verkoopWrap'); if (!el) return;
    if (!has('huur')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/verkoop/overzicht'); } catch(e){ el.innerHTML=''; return; }
    let h = '<div class="s-fjc5rs"><label class="s-86dceh"><input type="checkbox" id="vkAan"'+(d.aan?' checked':'')+'> '+T('vk.aan','Autoverkoop aan (exclusieve showroom voor leden)')+'</label></div>';
    // open aanvragen
    h += '<div class="st-sec">'+T('vk.aanvragen','Aanvragen')+'</div>';
    h += (d.open||[]).length ? (d.open||[]).map(vkDeal).join('') : '<p class="sub">'+T('vk.geen','Geen open aanvragen.')+'</p>';
    // showroom
    h += '<div class="st-sec h-mt100">'+T('vk.showroom','Showroom')+' <button class="js-vknew s-2vt4hk">+ '+T('vk.nieuw','Auto toevoegen')+'</button></div><div id="vkForm"></div>';
    h += (d.showroom||[]).map(a => '<div class="s-wx1jrq">'+
      '<div class="h-flex1"><b class="s-2txdhg">'+(a.vip?'':'')+esc(a.naam)+'</b><span class="sub"> · '+eur(a.prijs)+' · '+a.km.toLocaleString('nl-NL')+' km · '+esc(a.brandstof)+'</span>'+
      '<div class="sub">'+esc(a.status)+(a.garantieMnd?' · '+a.garantieMnd+' mnd garantie':'')+'</div></div>'+
      '<button class="js-vkedit s-nvw2hz" data-id="'+a.id+'">'+T('vk.bewerk','Bewerk')+'</button></div>').join('');
    el.innerHTML = h;
    const aan = $('#vkAan'); if (aan) aan.addEventListener('change', async () => { try { await API.call('/supplier/verkoop/aan', { aan: aan.checked }); renderVerkoop(); } catch(e){ toast(e.message); } });
    el.querySelectorAll('[data-vkplan]').forEach(b => b.addEventListener('click', async () => { const m = prompt(T('vk.moment','Wanneer? (bv. za 10:00)')); if(m===null) return; try { await API.call('/supplier/verkoop/deal', { ref:b.dataset.vkplan, actie:'plan', moment:m }); renderVerkoop(); } catch(e){ toast(e.message); } }));
