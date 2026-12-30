/* de boerderij: bestellingen uit de Mall aannemen, klaarzetten, afronden of weigeren */
  async function laadBoerMall(){
    const el = $('#boerMall'); if (!el) return;
    let d;
    try { d = await API.call('/supplier/boerderij/bestellingen', {}); }
    catch(e){ return laadMislukt('#boerMall', 'empty', e, laadBoerMall); }
    const KNOP = { aanvaard:T('boer.m.aan','Aannemen'), klaar:T('boer.m.klaar','Staat klaar'), afrond:T('boer.m.af','Opgehaald en betaald'), weiger:T('boer.m.weiger','Weigeren') };
    const rij = b => '<div class="mitem" data-mallorder="'+escAttr(b.id)+'"><div class="r1"><span class="nm">'+b.aantal+'× '+esc(b.product)+'</span><span class="pr">'+esc(b.statusLabel)+'</span></div>'+
      '<div class="ds">'+esc(b.codenaam)+' · € '+(Number(b.prijs)*b.aantal).toFixed(2).replace('.',',')+(b.note?' · '+esc(b.note):'')+(b.reden?' · '+esc(b.reden):'')+'</div>'+
      (b.acties.length?'<div class="s-15zpg3n">'+b.acties.map(a=>'<button class="obtn'+(a==='weiger'?'':' primary')+'" data-mallstap="'+a+'">'+KNOP[a]+'</button>').join('')+'</div>':'')+'</div>';
    el.innerHTML = '<p class="sub h-mt30">'+T('boer.m.sub','De koper volgt elke stap in Mijn Mall en rekent bij u af. Reageert u niet binnen twee weken, dan vervalt de bestelling.')+'</p>'+
      (d.open.length ? d.open.map(rij).join('') : '<div class="ds h-mt50">'+T('boer.m.leeg','Geen open bestellingen.')+'</div>')+
      (d.klaar.length ? '<details><summary class="sub">'+T('boer.m.oud','Eerdere bestellingen')+'</summary>'+d.klaar.map(rij).join('')+'</details>' : '');
    el.querySelectorAll('[data-mallstap]').forEach(b => b.addEventListener('click', async () => {
      const actie = b.dataset.mallstap; let reden = '';
      if (actie === 'weiger'){ reden = (prompt(T('boer.m.waarom','Waarom kunt u niet leveren? De koper leest dit.')) || '').trim(); if (!reden) return; }
      b.disabled = true;
      try { await API.call('/supplier/boerderij/bestelling', { id: b.closest('[data-mallorder]').dataset.mallorder, actie, reden }); } catch(e){ toast(e.message); }
      laadBoerMall();
    }));
  }

