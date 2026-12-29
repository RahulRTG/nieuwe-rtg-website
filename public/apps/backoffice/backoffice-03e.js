  /* SHARED ASSETS: een lid vraagt een ticket aan of wil zijn geld terug, en daar
     beslist een mens over. Een aanvraag beoordeelt u op naam; de server weigert de
     gedeelde kantoorcode en uw eigen aanvraag. Lukt een uitbetaling niet, dan
     blijft het verzoek hier staan. */
  async function laadSharedAssets(){
    const el = $('#sharedAssets'); if (!el) return;
    let a, o;
    try { a = (await call('/office/asset/aanvragen')).aanvragen; o = (await call('/office/asset/overzicht')).objecten; }
    catch(e){ el.innerHTML = '<div class="empty">'+escHtml(e.message)+'</div>'; return; }
    const geld = n => new Intl.NumberFormat(document.documentElement.lang || undefined, { style:'currency', currency:'EUR', maximumFractionDigits:0 }).format(n);
    const terug = o.flatMap(x => x.terugkoopOpen.map(v => ({ ...v, naam: x.naam })));
    const tel = $('#saTel'); if (tel) tel.textContent = (a.length + terug.length) || '';
    const rij = (id, kop, wie, uitleg, knoppen) => '<div class="vrow" data-sa="'+escHtml(id)+'"><div class="vi"><div class="nm">'+escHtml(kop)+' <span class="bij">· '+escHtml(wie||'-')+'</span></div><div class="uitleg">'+uitleg+'</div></div>'+knoppen+'</div>';
    el.innerHTML = a.map(x => rij(x.id, x.assetNaam, x.codenaam,
        T('bo.sa.vraagt','Vraagt aan')+': '+x.aantal+'× '+escHtml(x.smaak === 'asset' ? 'Asset' : 'Access')+' · '+geld(x.totaal)+' · '+timeAgo(x.at),
        '<button class="vbtn ok" data-sadoe="goedgekeurd">'+T('bo.sa.goed','Keur goed')+'</button><button class="vbtn no" data-sadoe="afgewezen">'+T('bo.sa.af','Wijs af')+'</button>')).join('')+
      terug.map(v => rij(v.id, v.naam, v.codenaam,
        T('bo.sa.terug','Wil zijn ticket terug verkopen')+' · '+geld(v.waarde)+(v.uiterlijk ? ' · '+T('bo.sa.uiterlijk','uiterlijk')+' '+escHtml(v.uiterlijk) : ''),
        '<button class="vbtn ok" data-sadoe="uit">'+T('bo.sa.betaal','Betaal uit')+'</button>')).join('')+
      (a.length || terug.length ? '' : '<div class="empty">'+T('bo.sa.leeg','Geen open aanvragen of terugkopen.')+'</div>')+
      '<p class="uitleg">'+o.map(x => escHtml(x.naam)+': '+x.verkocht+' '+T('bo.sa.verkocht','tickets verkocht')+', '+x.wachtenden+' '+T('bo.sa.wacht','op de wachtlijst')+', '+T('bo.sa.kas','poolkas')+' '+geld(x.kas)).join('<br>')+'</p>';
    el.querySelectorAll('[data-sadoe]').forEach(b => b.addEventListener('click', async () => {
      const id = b.closest('.vrow').dataset.sa, doe = b.dataset.sadoe;
      let reden;
      if (doe === 'afgewezen'){ reden = prompt(T('bo.sa.waarom','Waarom wijst u deze aanvraag af? De reden blijft bij de aanvraag bewaard.')); if (!reden || !reden.trim()) return; }
      if (doe === 'uit' && !confirm(T('bo.sa.zeker','Nu uitbetalen aan dit lid?'))) return;
      b.disabled = true;
      try { await (doe === 'uit' ? call('/office/asset/terugkoop', { verzoekId: id }) : call('/office/asset/aanvraag/beslis', { id, besluit: doe, reden })); }
      catch(e){ alert(e.message); }
      laadSharedAssets();
    }));
  }
