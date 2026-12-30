  /* DE LEDENPRIJSGARANTIE. Het lid meldt, de zaak reageert, en hier beslist een
     mens. Rechtzetten kan pas na gelijk; het bedrag ligt vast op de melding en de
     commerciele ronde maakt het over. Server: routes/member/prijsgarantie.js. */
  async function renderPrijsmeldingen(){
    const el = $('#pgList'); if (!el) return;
    let rij; try { rij = (await call('/office/prijsgarantie', { open: true })).meldingen || []; }
    catch(e){ el.innerHTML = '<div class="empty">'+escHtml(e.message)+'</div>'; return; }
    const eu = n => '\u20AC\u00A0'+Number(n).toLocaleString(document.documentElement.lang || undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const stand = { GEMELD: T('bo.pg.gemeld','wacht op de zaak'), ERKEND: T('bo.pg.erkend','gelijk gegeven'), BETWIST: T('bo.pg.betwist','niet eens') };
    el.innerHTML = rij.length ? rij.map(m => '<div class="row" data-pg="'+escHtml(m.id)+'"><div class="r1"><div><div class="nm">'+escHtml(m.zaak)+' <span class="pill '+(m.status === 'ERKEND' ? 'klaar' : 'bereiding')+'">'+(stand[m.status] || '')+'</span></div>'+
      '<div class="sub">'+escHtml(m.codenaam || '')+' \u00B7 '+escHtml(m.omschrijving)+' \u00B7 '+timeAgo(m.at)+'</div>'+
      '<div class="sub">'+T('bo.pg.betaald','betaald')+' '+eu(m.betaald)+' \u00B7 '+T('bo.pg.gezien','gezien')+' '+eu(m.gezien)+' \u00B7 '+T('bo.pg.verschil','verschil')+' '+eu(m.verschil)+'</div>'+
      (m.bewijs ? '<div class="sub">'+T('bo.pg.lid','Het lid')+': '+escHtml(m.bewijs)+'</div>' : '')+
      (m.reden ? '<div class="sub">'+T('bo.pg.zaak','De zaak')+': '+escHtml(m.reden)+'</div>' : '')+'</div></div>'+
      '<div class="s-mif44q ds-inhoud-mt50">'+(m.status === 'ERKEND' ? '<button class="vbtn ok" data-pgdoe="rechtzetten">'+T('bo.pg.recht','Zet recht')+'</button>'
        : '<button class="vbtn ok" data-pgdoe="erken">'+T('bo.pg.ja','Lid heeft gelijk')+'</button>')+'<button class="vbtn" data-pgdoe="afwijzen">'+T('bo.pg.nee','Afwijzen')+'</button></div></div>').join('')
      : '<div class="empty">'+T('bo.pg.leeg','Geen openstaande prijsmeldingen.')+'</div>';
    el.querySelectorAll('[data-pgdoe]').forEach(b => b.addEventListener('click', async () => {
      const doe = b.dataset.pgdoe, body = { id: b.closest('[data-pg]').dataset.pg };
      if (doe === 'afwijzen'){ body.reden = prompt(T('bo.pg.reden','Waarom wijst u dit af? Het lid leest deze reden.')); if (!body.reden) return; }
      b.disabled = true;
      try { await call('/office/prijsgarantie/'+doe, body); } catch(e){ alert(e.message); }
      renderPrijsmeldingen();
    }));
  }
