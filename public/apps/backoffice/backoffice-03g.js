  /* DE MALL OP HET KANTOOR: bestellingen van het eigen merk, en vragen van leden
     waar geen enkele zaak op reageerde. */
  async function laadMallwerk(){
    const el = $('#mallwerk'); if (!el) return;
    let d;
    try { d = await call('/office/mall/bestellingen'); }
    catch(e){ el.innerHTML = '<div class="empty">'+escHtml(e.message)+'</div>'; return; }
    const KNOP = { aanvaard:T('bo.ml.aan','Neem aan'), klaar:T('bo.ml.klaar','Staat klaar'), afrond:T('bo.ml.af','Afgerond'), weiger:T('bo.ml.weiger','Weiger') };
    el.innerHTML = (d.open.length ? d.open.map(b =>
      '<div class="vrow" data-mallorder="'+escHtml(b.id)+'"><div class="vi"><div class="nm">'+b.aantal+'× '+escHtml(b.product)+' <span class="bij">· '+escHtml(b.statusLabel)+'</span></div><div class="uitleg">'+escHtml(b.codenaam)+' · '+timeAgo(b.at)+(b.note?' · '+escHtml(b.note):'')+'</div></div>'+
      b.acties.map(a => '<button class="vbtn '+(a==='weiger'?'no':'ok')+'" data-ml="'+a+'">'+KNOP[a]+'</button>').join('')+'</div>').join('')
      : '<div class="empty">'+T('bo.ml.leeg','Geen open bestellingen van het eigen merk.')+'</div>')+
      '<p class="uitleg">'+T('bo.ml.vragen','Vragen zonder reactie')+'</p>'+
      (d.onbeantwoord.length ? d.onbeantwoord.map(a =>
      '<div class="vrow" data-mallvraag="'+escHtml(a.id)+'"><div class="vi"><div class="nm">'+escHtml(a.wat)+'</div><div class="uitleg">'+escHtml(a.codenaam)+(a.plek?' · '+escHtml(a.plek):'')+' · '+a.dagen+' '+T('bo.ml.dagen','dag(en) open')+' · '+
        (a.passendeZaken ? a.passendeZaken+' '+T('bo.ml.past','passende zaken') : T('bo.ml.geen','geen zaak past hierbij'))+'</div></div></div>').join('')
      : '<div class="empty">'+T('bo.ml.vleeg','Elke open vraag heeft een reactie.')+'</div>');
    el.querySelectorAll('[data-ml]').forEach(b => b.addEventListener('click', async () => {
      const actie = b.dataset.ml; let reden = '';
      if (actie === 'weiger'){ reden = (prompt(T('bo.ml.waarom','Waarom gaat dit niet door? Het lid leest dit.')) || '').trim(); if (!reden) return; }
      b.disabled = true;
      try { await call('/office/mall/bestelling', { id: b.closest('.vrow').dataset.mallorder, actie, reden }); } catch(e){ alert(e.message); }
      laadMallwerk();
    }));
  }
