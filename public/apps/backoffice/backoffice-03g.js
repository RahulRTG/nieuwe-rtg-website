  /* DE MALL OP HET KANTOOR: bestellingen van het eigen merk, en vragen van leden
     waar geen enkele zaak op reageerde. */
  function mallRetour(r){
    const K = (doe, tekst, nee) => '<button class="vbtn '+(nee?'no':'ok')+'" data-mr="'+doe+'">'+tekst+'</button>', b = r.besluit || {};
    const knoppen = r.stand === 'gevraagd' ? K('aanvaard', T('bo.ml.rneem','Neem terug'))+K('afgewezen', T('bo.ml.rnee','Wijs af'), 1)
      : r.stand === 'onderweg' ? K('beoordeeld:ongebruikt', T('bo.ml.rheel','Ontvangen, ongebruikt'))+K('beoordeeld:beschadigd', T('bo.ml.rstuk','Ontvangen, beschadigd'))
      : r.stand === 'beoordeeld' ? K('afgehandeld::geld-terug', T('bo.ml.rgeld','Geld terug'))+K('afgehandeld::vervanging', T('bo.ml.rnieuw','Stuur een nieuw exemplaar'))+K('afgehandeld::niets', T('bo.ml.rniets','Geen tegemoetkoming'), 1)
      : r.stand === 'afgehandeld' && b.geldTerug && !b.uitgevoerd ? K('terugbetaald', T('bo.ml.rbetaal','Betaal terug')) : '';
    return '<div class="vrow" data-mallretour="'+escHtml(r.id)+'"><div class="vi"><div class="nm">'+(r.aantal||1)+'× '+escHtml(r.titel)+' <span class="bij">· '+escHtml(r.standLabel)+'</span></div><div class="uitleg">'+
      escHtml(r.grondLabel)+(r.toelichting?' · '+escHtml(r.toelichting):'')+(b.geldTerug?' · € '+(b.centen/100).toFixed(2)+(b.uitgevoerd?' '+T('bo.ml.rterug','terugbetaald'):''):'')+'</div></div>'+knoppen+'</div>';
  }
  async function laadMallwerk(){
    const el = $('#mallwerk'); if (!el) return;
    let d;
    try { d = await call('/office/mall/bestellingen'); }
    catch(e){ el.innerHTML = '<div class="empty">'+escHtml(e.message)+'</div>'; return; }
    const KNOP = { aanvaard:T('bo.ml.aan','Neem aan'), klaar:T('bo.ml.klaar','Staat klaar'), afrond:T('bo.ml.af','Afgerond'), weiger:T('bo.ml.weiger','Weiger') };
    el.innerHTML = (d.open.length ? d.open.map(b =>
      '<div class="vrow" data-mallorder="'+escHtml(b.id)+'"><div class="vi"><div class="nm">'+b.aantal+'× '+escHtml(b.product)+' <span class="bij">· '+escHtml(b.statusLabel)+'</span></div><div class="uitleg">'+escHtml(b.codenaam)+(b.totaalCenten?' · € '+(b.totaalCenten/100).toFixed(2)+' '+(b.betaald?T('bo.ml.betaald','betaald'):T('bo.ml.nietbet','niet betaald')):'')+' · '+timeAgo(b.at)+(b.note?' · '+escHtml(b.note):'')+'</div></div>'+
      b.acties.map(a => '<button class="vbtn '+(a==='weiger'?'no':'ok')+'" data-ml="'+a+'">'+KNOP[a]+'</button>').join('')+'</div>').join('')
      : '<div class="empty">'+T('bo.ml.leeg','Geen open bestellingen van het eigen merk.')+'</div>')+
      '<p class="uitleg">'+T('bo.ml.vragen','Vragen zonder reactie')+'</p>'+
      (d.onbeantwoord.length ? d.onbeantwoord.map(a =>
      '<div class="vrow" data-mallvraag="'+escHtml(a.id)+'"><div class="vi"><div class="nm">'+escHtml(a.wat)+'</div><div class="uitleg">'+escHtml(a.codenaam)+(a.plek?' · '+escHtml(a.plek):'')+' · '+a.dagen+' '+T('bo.ml.dagen','dag(en) open')+' · '+
        (a.passendeZaken ? a.passendeZaken+' '+T('bo.ml.past','passende zaken') : T('bo.ml.geen','geen zaak past hierbij'))+'</div></div></div>').join('')
      : '<div class="empty">'+T('bo.ml.vleeg','Elke open vraag heeft een reactie.')+'</div>')+
      ((d.retouren||[]).length ? '<p class="uitleg">'+T('bo.ml.retour','Retouren van het eigen merk')+'</p>'+d.retouren.map(mallRetour).join('') : '');
    el.querySelectorAll('[data-mr]').forEach(b => b.addEventListener('click', async () => {
      const [naar, staat, uitkomst] = b.dataset.mr.split(':'); let reden = '';
      if (naar === 'afgewezen' || uitkomst === 'niets'){ reden = (prompt(T('bo.ml.rwaarom','Waarom? Het lid leest dit.')) || '').trim(); if (!reden) return; }
      b.disabled = true;
      try { await call('/office/mall/retour', { id: b.closest('.vrow').dataset.mallretour, naar, staat, uitkomst, reden }); } catch(e){ alert(e.message); }
      laadMallwerk();
    }));
    el.querySelectorAll('[data-ml]').forEach(b => b.addEventListener('click', async () => {
      const actie = b.dataset.ml; let reden = '';
      if (actie === 'weiger'){ reden = (prompt(T('bo.ml.waarom','Waarom gaat dit niet door? Het lid leest dit.')) || '').trim(); if (!reden) return; }
      b.disabled = true;
      try { await call('/office/mall/bestelling', { id: b.closest('.vrow').dataset.mallorder, actie, reden }); } catch(e){ alert(e.message); }
      laadMallwerk();
    }));
  }
