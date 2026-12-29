  /* LEDENPRIJSGARANTIE: hier ligt een melding als de zaak haar betwist, als de zaak
     niet antwoordt, en als zij erkend is en het verschil nog recht moet. Het bedrag
     staat vast sinds het melden; het kantoor kan het niet wijzigen. */
  const PG_STAND = { GEMELD:'wacht op de zaak', BETWIST:'betwist', ERKEND:'erkend, nog recht te zetten', RECHTGEZET:'goedgekeurd, nog niet bijgeschreven bij het lid', AFGEWEZEN:'afgewezen' };
  async function laadPrijsgarantie(){
    const el = $('#prijsgarantie'); if (!el) return;
    let d;
    try { d = await call('/office/prijsgarantie', { open: true }); }
    catch(e){ el.innerHTML = '<div class="empty">'+escHtml(e.message)+'</div>'; return; }
    const geld = n => new Intl.NumberFormat(document.documentElement.lang || undefined, { style:'currency', currency:'EUR' }).format(n);
    const tel = $('#pgTel'); if (tel) tel.textContent = d.meldingen.length || '';   // ook te zien als het paneel dicht is
    el.innerHTML = d.meldingen.length ? d.meldingen.map(m =>
      '<div class="vrow" data-pm="'+escHtml(m.id)+'"><div class="vi"><div class="nm">'+escHtml(m.zaak)+' <span class="bij">· '+escHtml(m.codenaam||'-')+'</span></div>'+
      '<div class="uitleg">'+escHtml(m.omschrijving)+(m.aantal>1?' · '+m.aantal+'×':'')+' · betaald '+geld(m.betaald)+', gezien '+geld(m.gezien)+' · '+timeAgo(m.at)+
        '<br><b>'+escHtml(T('bo.pg.'+m.status, PG_STAND[m.status]||m.status))+(m.boekfout?': '+escHtml(m.boekfout):'')+'</b>'+
        (m.bewijs?'<br>Lid: '+escHtml(m.bewijs):'')+(m.reden?'<br>Zaak: '+escHtml(m.reden):'')+'</div></div>'+
      (m.status==='ERKEND'
        ? '<button class="vbtn ok" data-pg="rechtzetten">'+T('bo.pg.recht','Zet recht')+' '+geld(m.verschil)+'</button>'
        : m.status==='RECHTGEZET' ? '' : '<button class="vbtn ok" data-pg="erken">'+T('bo.pg.erken','Lid krijgt gelijk')+'</button><button class="vbtn no" data-pg="afwijzen">'+T('bo.pg.af','Wijs af')+'</button>')+
      '</div>').join('') : '<div class="empty">'+T('bo.pg.leeg','Geen open prijsmeldingen.')+'</div>';
    el.querySelectorAll('[data-pg]').forEach(b => b.addEventListener('click', async () => {
      const body = { id: b.closest('.vrow').dataset.pm };
      if (b.dataset.pg === 'afwijzen'){
        body.reden = prompt(T('bo.pg.waarom','Waarom wijst u deze melding af? Het lid leest uw reden.'));
        if (!body.reden || !body.reden.trim()) return;
      }
      b.disabled = true;
      try { await call('/office/prijsgarantie/' + b.dataset.pg, body); } catch(e){ alert(e.message); }
      laadPrijsgarantie();
    }));
  }
