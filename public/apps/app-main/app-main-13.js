/* het ticketkanaal: partners, activiteiten en hun tijden */
    for (const p of tkPartners){
      html += '<div class="card"><b>'+esc(p.name)+'</b> <span class="soft-sm">\u00B7 '+esc(p.city||'')+'</span>';
      for (const a of p.activiteiten){
        const open = tkOpen === p.code + ':' + a.id;
        html += '<div class="s-1yg9rkb">'+
          '<div style="display:flex;justify-content:space-between;gap:0.5rem;"><div class="h-flex1"><div class="s-2tzag1">'+esc(a.name)+'</div>'+
          (a.desc?'<div class="soft-sm">'+esc(a.desc)+(a.duur?' \u00B7 '+esc(a.duur):'')+'</div>':'')+'</div>'+
          '<span class="s-17lyjl">'+eur(a.prijs)+' p.p.</span></div>';
        if (open){
          const k = tkKeuze;
          const dagen = [];
          for (let d = 0; d < 7; d++){ const dt = new Date(Date.now() + d * 86400000).toISOString().slice(0, 10); dagen.push(dt); }
          html += '<div class="h-mt50">'+
            '<div style="display:flex;gap:0.35rem;flex-wrap:wrap;">'+dagen.map(d =>
              '<button class="bz-btn'+(k.datum===d?' on':'')+'" data-tkd="'+d+'">'+(d===dagen[0]?T('tk.vandaag','vandaag'):d.slice(8)+'/'+d.slice(5,7))+'</button>').join('')+'</div>'+
            '<div style="display:flex;gap:0.35rem;flex-wrap:wrap;margin-top:0.5rem;">'+(a.tijden||[]).map(t2 =>
              '<button class="bz-btn'+(k.tijd===t2?' on':'')+'" data-tkt="'+t2+'">'+t2+'</button>').join('')+'</div>'+
            '<div style="display:flex;align-items:center;gap:0.6rem;margin-top:0.5rem;">'+
            '<span class="s-1m8ehf5">'+T('tk.personen','Personen')+'</span>'+
            '<button class="bz-btn s-qk3yxe" data-tkp="-1">\u2212</button><b>'+k.personen+'</b><button class="bz-btn s-qk3yxe" data-tkp="1">+</button></div>'+
            '<button class="bz-groot h-mt70" id="tkKoop" aria-label="'+T('tk.koop','Koop tickets')+'"'+(k.tijd?'':' disabled')+'>'+T('tk.koop','Koop tickets')+' \u00B7 '+eur(a.prijs * k.personen)+'</button></div>';
        } else {
          html += '<button class="bz-btn h-mt45" data-tkopen="'+p.code+':'+a.id+'">'+T('tk.kies','Kies datum en tijd')+'</button>';
        }
        html += '</div>';
      }
      html += '</div>';
    }
    el.innerHTML = html;
    document.querySelectorAll('[data-tkopen]').forEach(b => b.addEventListener('click', () => {
      tkOpen = b.dataset.tkopen;
      tkKeuze = { datum: new Date().toISOString().slice(0, 10), tijd: null, personen: 2 };
      renderTkAanbod();
    }));
    document.querySelectorAll('[data-tkd]').forEach(b => b.addEventListener('click', () => { tkKeuze.datum = b.dataset.tkd; renderTkAanbod(); }));
    document.querySelectorAll('[data-tkt]').forEach(b => b.addEventListener('click', () => { tkKeuze.tijd = b.dataset.tkt; renderTkAanbod(); }));
    document.querySelectorAll('[data-tkp]').forEach(b => b.addEventListener('click', () => {
      tkKeuze.personen = Math.min(10, Math.max(1, tkKeuze.personen + Number(b.dataset.tkp))); renderTkAanbod();
    }));
    const koop = document.getElementById('tkKoop');
    if (koop) koop.addEventListener('click', async () => {
      const [code, actId] = tkOpen.split(':');
      try {
        const t = await API.call('/ticket/koop', { supplierCode: code, activiteitId: actId, datum: tkKeuze.datum, tijd: tkKeuze.tijd, personen: tkKeuze.personen });
        await API.call('/booking/pay', { ref: t.ticket.ref });
        toast(T('tk.ok','Betaald! Uw entreecode: ') + t.ticket.code);
        tkOpen = null; tkKeuze = null;
        laadTickets();
      } catch(e){ toast(e.message); }
    });
  }

  /* ---------- Toren 4: Zorg & welzijn (RTG Care) ----------
     Een eigen tab: mijn boekingen, mijn intake-delingen, herstelpakketten
     en het aanbod van spa's, wellness en klinieken. Boeken kiest een dag en
     tijdslot bij een behandelaar; betalen loopt via RTG Pay. Het zorgprofiel
     reist automatisch mee; medische context deelt het lid apart en per
     aanbieder, met een einddatum en altijd te stoppen. */
  let careOv = null, careOpen = null, careKeuze = null, careIntakeTekst = {};
  let carePak = [], carePakMijn = [], carePakOpen = null, carePakKeuze = null;
  const careSoort = { spa: 'Spa', wellness: 'Wellness', kliniek: 'Kliniek' };
  async function laadCare(){
    if (!API.live) return;
    const view = document.querySelector('.view[data-view="zorg"]');
    if (view) view.setAttribute('aria-busy', 'true');
    try {
      try { careOv = await API.call('/api/care', {}); } catch(e){ careOv = null; }
      let mijn = [], terug = [];
      try { const r = await API.call('/api/care/mijn', {}); mijn = r.boekingen || []; terug = r.terug || []; } catch(e){}
      try { carePak = (await API.call('/api/care/pakketten', {})).pakketten || []; } catch(e){ carePak = []; }
      try { carePakMijn = (await API.call('/api/care/pakket/mijn', {})).pakketten || []; } catch(e){ carePakMijn = []; }
      renderCareMijn(mijn, terug);
      renderCareIntakes();
      await laadCareKeuzes();
      renderCarePakketten();
      renderCareAanbod();
      await laadVerzorging(); // de kapper en de barbier, apart gehouden van de zorg
    } finally {
      if (view) view.removeAttribute('aria-busy');
    }
  }
  function renderCareMijn(mijn, terug){
    const el = $('#careMijn'); if (!el) return;
    if (!mijn.length && !terug.length){ el.innerHTML = ''; return; }
    el.innerHTML = '<div style="font-size:0.66rem;letter-spacing:0.14em;text-transform:uppercase;color:var(--soft);margin:0 0 0.5rem;">'+T('care.mijn','Mijn afspraken')+'</div>'+
      mijn.map(b => '<div class="card s-1poinxc">'+
        '<div class="s-1p9m2ch">'+esc(b.aanbiederNaam)+'</div>'+
        '<div class="s-g18z7m"><b>'+esc(b.behandelingNaam)+'</b>'+(b.behandelaarNaam?' · '+esc(b.behandelaarNaam):'')+'</div>'+
        '<div class="soft-sm h-mt15">'+b.datum+' · '+b.tijd+' · '+eur(b.prijs)+' · '+
          (b.paid ? '<span class="s-muqwc6">'+T('care.betaald','betaald')+'</span>' : '<span class="s-1poh6kx">'+T('care.tebetalen','nog te betalen')+'</span>')+'</div>'+
        '<div style="display:flex;gap:0.4rem;margin-top:0.5rem;">'+
          (b.paid ? '' : '<button class="bz-groot h-flex1" data-care-pay="'+esc(b.ref)+'">'+T('care.betaal','Betaal')+' · '+eur(b.prijs)+'</button>')+
          (b.status === 'nietVerschenen' ? '<span class="soft-sm">'+T('care.gemist','Niet verschenen')+'</span>' : b.status === 'afgerond' ? '<span class="soft-sm">'+T('care.geweest','Afgerond')+'</span>' :
          '<button class="bz-btn" data-care-annul="'+esc(b.ref)+'">'+T('care.annuleer','Annuleer')+'</button>')+
        '</div>'+(b.paid && b.status === 'geboekt' ? '<div class="soft-sm h-mt15">'+careGeldZin(b)+'</div>' : '')+'</div>').join('')+careTerugKaart(terug);
    el.querySelectorAll('[data-care-pay]').forEach(x => x.addEventListener('click', async () => {
      try { await API.call('/api/care/betaal', { ref: x.dataset.carePay }); toast(T('care.paytoast','Betaald. Tot uw afspraak.')); laadCare(); }
      catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-care-annul]').forEach(x => x.addEventListener('click', async () => {
      const b = mijn.find(m => m.ref === x.dataset.careAnnul);
      if (b.paid && !confirm(T('care.annulvraag','Deze afspraak annuleren?')+' '+careGeldZin(b))) return;
      try {
        const r = await API.call('/api/care/annuleer', { ref: x.dataset.careAnnul });
        toast(T('care.annultoast','Afspraak geannuleerd.')+(r.teruggave ? ' '+careTerugZin(r.teruggave) : '')); laadCare();
      }
      catch(e){ toast(e.message); }
    }));
  }
  function renderCareIntakes(){
    const el = $('#careIntakes'); if (!el) return;
    const list = (careOv && careOv.intakes) || [];
    if (!list.length){ el.innerHTML = ''; return; }
    el.innerHTML = '<div class="card s-1jm0yoj">'+
      '<div class="s-e1dreu">'+T('care.intakes','Gedeelde medische context')+'</div>'+
      list.map(i => '<div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-top:0.5rem;">'+
        '<div class="s-2txdhg">'+esc(i.aanbiederNaam)+'<div class="soft-sm">'+(i.stopOnbevestigd ? T('care.stoponbevestigd','Lokaal geblokkeerd. Opslag van intrekking nog niet bevestigd.') : T('care.tot','tot')+' '+i.vervaltOp)+'</div></div>'+
        '<button class="bz-btn" data-care-intakestop="'+esc(i.id)+'">'+(i.stopOnbevestigd ? T('care.stopopnieuw','Intrekking opnieuw proberen') : T('care.stopdelen','Stop delen'))+'</button></div>').join('')+
      '</div>';
    el.querySelectorAll('[data-care-intakestop]').forEach(x => x.addEventListener('click', async () => {
      try { await API.call('/api/care/intake/stop', { id: x.dataset.careIntakestop }); toast(T('care.stopbevestigd','Intrekking bevestigd.')); laadCare(); }
      catch(e){ toast(e.message); laadCare(); }
    }));
  }
  function renderCareAanbod(){
    const el = $('#careAanbod'); if (!el) return;
    const aanb = (careOv && careOv.aanbieders) || [];
    if (!aanb.length){ el.innerHTML = ''; return; }
    const dagen = [];
    for (let d = 0; d < 7; d++){ dagen.push(new Date(Date.now() + d * 86400000).toISOString().slice(0, 10)); }
    let html = '<div class="s-llzgco">'+T('care.aanbod','Spa’s, wellness en klinieken')+'</div>';
