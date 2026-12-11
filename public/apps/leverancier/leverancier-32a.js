/* portfolio en trajecten van een creator */
    bindCreatorGroei(el);
    const pfAdd = $('#crPfAdd'); if (pfAdd) pfAdd.addEventListener('click', async () => { try { crToe(await API.call('/supplier/creator/platform', { platform: $('#crPfPlat').value, handle: $('#crPfHandle').value, volgers: Number($('#crPfVolg').value)||0 })); } catch(e){ toast(e.message); } });
    el.querySelectorAll('[data-trdel]').forEach(b => b.addEventListener('click', async () => { try { crToe(await API.call('/supplier/creator/tarief', { weg: true, id: b.dataset.trdel })); } catch(e){ toast(e.message); } }));
    const trAdd = $('#crTrAdd'); if (trAdd) trAdd.addEventListener('click', async () => { try { crToe(await API.call('/supplier/creator/tarief', { soort: $('#crTrSoort').value, prijs: Number($('#crTrPrijs').value)||0 })); } catch(e){ toast(e.message); } });
    el.querySelectorAll('[data-ideest]').forEach(b => b.addEventListener('click', async () => { try { crToe(await API.call('/supplier/creator/idee', { id: b.dataset.ideest, status: b.dataset.st })); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-ideedel]').forEach(b => b.addEventListener('click', async () => { try { crToe(await API.call('/supplier/creator/idee', { weg: true, id: b.dataset.ideedel })); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-ideescript]').forEach(b => b.addEventListener('click', () => { const box = el.querySelector('[data-scriptbox="'+b.dataset.ideescript+'"]'); if (box) box.hidden = !box.hidden; }));
    const idAdd = $('#crIdAdd'); if (idAdd) idAdd.addEventListener('click', async () => { const tekst = $('#crIdTekst').value.trim(); if (!tekst) return; try { crToe(await API.call('/supplier/creator/idee', { tekst, voor: $('#crIdVoor').value })); } catch(e){ toast(e.message); } });
    const aiGo = $('#crAiGo'); if (aiGo){
      const doe = async () => { const opdracht = $('#crAiIn').value.trim(); if (!opdracht) return; const out = $('#crAiOut'); out.innerHTML = '<div class="ds">'+T('cr.aidenkt','Even denken...')+'</div>';
        try { const r = await API.call('/supplier/creator/ai', { opdracht }); out.innerHTML = '<div class="mitem"><div class="ds">'+esc(r.bron||'Voorstel')+'</div><div class="ds s-pcf0s6">'+esc(r.antwoord)+'</div></div>'; $('#crAiIn').value=''; if (r.overzicht){ cr = r.overzicht; } if (r.gedaan) renderCreator(); }
        catch(e){ out.innerHTML = '<div class="ds s-14n40hq">'+esc(e.message)+'</div>'; } };
      aiGo.addEventListener('click', doe);
      const aiIn = $('#crAiIn'); if (aiIn) aiIn.addEventListener('keydown', e => { if (e.key==='Enter') doe(); });
    }
  }

  function crLokaleTijd(iso){ const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16); }
  function creatorGroeiHtml(g){
    const veld = (naam, label, type, waarde, keuzes, optioneel) => '<label>'+esc(label)+
      (keuzes ? '<select class="rtg-veld" name="'+naam+'">'+keuzes.map(x=>'<option value="'+escAttr(x.id)+'"'+(x.id===waarde?' selected':'')+'>'+esc(x.naam)+'</option>').join('')+'</select>'
        : '<input class="rtg-veld" name="'+naam+'" type="'+type+'"'+(type==='number'?' step="any"':'')+(optioneel?'':' required')+' value="'+escAttr(waarde == null ? '' : waarde)+'">')+'</label>';
    const formulier = (soort, titel, inhoud) => '<form class="card" data-crform="'+soort+'"><h3>'+esc(titel)+'</h3>'+inhoud+'<button class="obtn primary" type="submit">Vastleggen</button><p class="ds" role="status" data-crmelding></p></form>';
    const verborgen = (naam, waarde) => '<input type="hidden" name="'+naam+'" value="'+escAttr(String(waarde))+'">';
    let h = '<section><h2>Eigen doel en proef</h2><p class="ds">'+esc(g.grens)+'</p><p class="ds">Privé voor de managers van dit account. Meetmethode: een vaste stand in de gekozen eenheid, niet de som van losse metingen. De eindstand hoort bij het exacte eindmoment van de proef. Een stopregel in woorden beoordeelt u zelf.</p><button class="obtn" id="crExport">Exporteer eigen dossier en historie</button>';
    if (!g.beschikbaar) return h+'<p class="ds">Duurzame opslag is niet aangesloten; schrijven is niet beschikbaar.</p></section>';
    h += g.doelen.map(d=>'<div class="mitem"><b>'+esc(d.titel)+'</b><p class="ds">Versie '+d.versie+' · '+esc(d.richting)+' '+d.streefwaarde+' '+esc(d.meeteenheid)+' · '+d.capaciteitUren+' uur beschikbaar</p><button class="obtn" data-crdoeledit="'+d.id+'">Nieuwe doelversie</button></div>').join('');
    const d = g.doelen.find(x=>x.id===crDoelEdit) || {};
    h += formulier('doel', d.id?'Doel bijstellen; eerdere versies blijven bewaard':'Een doel kiezen',
      (d.id?verborgen('id',d.id)+verborgen('verwachteVersie',d.versie)+veld('reden','Waarom bijstellen?','text',''):'')+
      veld('titel','Doel','text',d.titel)+veld('uitgangssituatie','Uitgangssituatie','text',d.uitgangssituatie)+
      veld('meeteenheid','Eenheid','',d.meeteenheid,g.meeteenheden.map(id=>({id,naam:id})))+
      veld('uitgangswaarde','Uitgangswaarde (mag onbekend blijven)','number',d.uitgangswaarde,null,true)+
      veld('uitgangsbronref','Bronverwijzing uitgangswaarde','text',d.uitgangsbronref,null,true)+
      veld('uitgangsdatum','Meetmoment uitgangswaarde','datetime-local',d.uitgangsdatum?crLokaleTijd(d.uitgangsdatum):'',null,true)+
      veld('richting','Vergelijking','',d.richting,[{id:'minstens',naam:T('cr.minimaal','Minstens')},{id:'hoogstens',naam:T('cr.maximaal','Hoogstens')}])+
      veld('streefwaarde','Streefwaarde','number',d.streefwaarde)+veld('capaciteitUren','Beschikbare uren voor de proef','number',d.capaciteitUren));
    if (d.id) h += '<button class="obtn" data-crdoeledit="">Nieuw doel in plaats van bijstellen</button>';
    if (g.doelen.length) h += formulier('proef','Een begrensde proef vastleggen',
      veld('doelId','Doel','',null,g.doelen.map(x=>({id:x.id,naam:x.titel+' · versie '+x.versie})))+
      veld('hypothese','Hypothese','text','')+veld('aanpak','Welke handeling probeert u?','text','')+
      veld('start','Begin','datetime-local',crLokaleTijd(Date.now()+60000))+
      veld('einde','Einde (maximaal 90 dagen)','datetime-local',crLokaleTijd(Date.now()+7*86400000))+
      veld('maxUren','Urenlimiet','number','')+veld('minimumWaarnemingen','Benodigd aantal standen, inclusief eindstand','number',1)+veld('stopregel','Wanneer stopt u eerder?','text',''));
    h += g.proeven.map(p=>'<div class="card"><h3>'+esc(p.hypothese)+'</h3><p class="ds">'+esc(p.start)+' tot '+esc(p.einde)+' · maximaal '+p.maxUren+' uur · doelversie '+p.doelVersie+'</p><p>'+esc(p.stopregel)+'</p>'+
      (p.gestoptOp?'<p>Gestopt: '+esc(p.stopreden)+'</p>':Date.parse(p.einde)>Date.now()?formulier('stop','Proef stoppen',verborgen('id',p.id)+verborgen('verwachteVersie',p.versie)+veld('reden','Stopreden','text','')):'')+
      '<button class="obtn" data-creval="'+p.id+'">Evaluatie vastleggen</button></div>').join('');
    if (g.proeven.length){
      const w = g.waarnemingen.find(x=>x.id===crWaarnemingEdit) || {}, p = g.proeven.find(x=>x.id===w.proefId) || g.proeven.at(-1);
      h += formulier('waarneming',w.id?'Waarneming corrigeren met behoud van historie':'Zelf verklaarde waarneming',
        (w.id?verborgen('id',w.id)+verborgen('verwachteVersie',w.versie)+veld('reden','Correctiereden','text',''):'')+
        veld('proefId','Proef','',p.id,g.proeven.map(x=>({id:x.id,naam:x.hypothese})))+
        veld('waarde','Stand in de gekozen eenheid','number',w.waarde)+veld('bestedeUren','Tot en met dit meetmoment bestede uren','number',w.bestedeUren)+
        veld('waargenomenOp','Meetmoment (eindstand: exact het einde)','datetime-local',crLokaleTijd(w.waargenomenOp || (Date.parse(p.einde)<Date.now()?p.einde:Date.now())))+
        veld('bronref','Eigen bronverwijzing; niet door RTG geverifieerd','text',w.bronref)+veld('toelichting','Toelichting','text',w.toelichting,null,true));
      h += g.waarnemingen.map(x=>'<p class="ds">'+esc(x.waargenomenOp)+' · '+x.waarde+' · '+esc(x.bronref)+' · zelf verklaard · versie '+x.versie+' <button class="obtn" data-crwaaredit="'+x.id+'">Corrigeren</button></p>').join('');
      if (w.id) h += '<button class="obtn" data-crwaaredit="">Nieuwe waarneming</button>';
    }
    h += g.evaluaties.slice(-10).reverse().map(e=>'<details class="card"><summary>'+esc(e.uitslag.replaceAll('_',' '))+' · '+esc(e.at)+'</summary><p>'+esc(e.grens)+'</p><p>'+esc(e.redenen.join(', '))+'</p><pre>'+esc(JSON.stringify({ bronnen:e.bronnen, laatsteWaarde:e.laatsteWaarde, verschil:e.verschil, meeteenheid:e.meeteenheid },null,2))+'</pre></details>').join('');
    return h+'</section>';
  }
