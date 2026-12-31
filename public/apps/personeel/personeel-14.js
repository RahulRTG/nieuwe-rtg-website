/* de flitszoeker */
    if (pkfs) pkfs.addEventListener('click', () => {
      const inp = document.getElementById('pkFlIn');
      const q = (inp.value || '').trim();
      inp.value = '';
      pkFlVraag(q);
    });
    // spreek de vraag in via de gedeelde spraakmotor: handig met een
    // dienblad in de ene hand
    if (window.Spraak) Spraak.koppel(document.getElementById('pkFlMic'), {
      opTekst: zin => {
        const inp = document.getElementById('pkFlIn');
        if (inp) inp.value = zin;
        pkFlVraag(zin);
      },
      kanNiet: () => toast(T('pd.fl.micniet','Spraak werkt niet op dit toestel; typen kan altijd.'))
    });
    document.querySelectorAll('[data-eh]').forEach(el => el.addEventListener('click', () => {
      const i = Number(el.dataset.eh);
      hulpOpen = hulpOpen === i ? null : i;
      renderHulp();
    }));
    document.querySelectorAll('[data-ctteken]').forEach(b => b.addEventListener('click', async () => {
      const naam = prompt(T('pd.ct.tekenvraag','Typ uw naam om digitaal te ondertekenen:'));
      if (!naam) return;
      try { await API.call('/supplier/contract/teken', { ref: b.dataset.ctteken, naam, akkoord: true }); toast(T('pd.ct.tekenok','Ondertekend.')); await laadZaken(); renderHulp(); }
      catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-ctweiger]').forEach(b => b.addEventListener('click', async () => {
      const reden = prompt(T('pd.ct.weigervraag','Dit contract weigeren? U mag erbij zetten waarom.'));
      if (reden === null) return;
      try { await API.call('/supplier/contract/weiger', { ref: b.dataset.ctweiger, reden }); toast(T('pd.ct.weigerok','Geweigerd. Uw manager krijgt bericht.')); await laadZaken(); renderHulp(); }
      catch(e){ toast(e.message); }
    }));
    const ea = document.getElementById('ehboAlarm');
    if (ea) ea.addEventListener('click', () => sendSOS('EHBO nodig', ''+T('pd.eh.gestuurd','EHBO-alarm verstuurd. Het team is gealarmeerd.')));
    const ts = document.getElementById('tpSend');
    if (ts) ts.addEventListener('click', async () => {
      const inp = document.getElementById('tpText');
      const text = (inp.value || '').trim();
      if (!text) return;
      try {
        const d = await API.call('/staff/trust/send', { text, anon: document.getElementById('tpAnon').checked });
        if (zaken) zaken.trust = d.trust;
        toast(''+T('pd.tp.sent','Vertrouwelijk verstuurd. Alleen RTG leest dit.'));
        renderHulp();
        openTab('hulp');
      } catch(e){ toast(e.message); }
    });
    const zb = document.getElementById('ziekBtn');
    if (zb) zb.addEventListener('click', async () => {
      if (!ziekArm){ ziekArm = true; renderHulp(); openTab('hulp'); return; }
      ziekArm = false;
      try {
        await API.call('/staff/leave/request', { soort: 'ziek' });
        toast(''+T('pd.ad.ziekok','Ziekmelding doorgegeven. Beterschap!'));
        await laadZaken(); renderHulp(); openTab('hulp');
      } catch(e){ toast(e.message); renderHulp(); }
    });
    const bb = document.getElementById('beterBtn');
    if (bb) bb.addEventListener('click', async () => {
      try {
        await API.call('/staff/leave/beter', {});
        toast(''+T('pd.ad.beterok','Je bent beter gemeld. Welkom terug!'));
        await laadZaken(); renderHulp(); openTab('hulp');
      } catch(e){ toast(e.message); }
    });
    const vg = document.getElementById('vlGo');
    if (vg) vg.addEventListener('click', async () => {
      const van = document.getElementById('vlVan').value, tot = document.getElementById('vlTot').value;
      if (!van || !tot){ toast(T('pd.ad.datum','Kies een begin- en einddatum.')); return; }
      try {
        await API.call('/staff/leave/request', { soort: 'verlof', van, tot });
        toast(''+T('pd.ad.gevraagd','Verlof aangevraagd; de manager beslist in het Kantoor.'));
        await laadZaken(); renderHulp(); openTab('hulp');
      } catch(e){ toast(e.message); }
    });
    // De trainingskaart tekent zichzelf met Util.el (eigen handlers); vullen volstaat.
    vulTrainingKaart();
  }

  // Ritten: chauffeurs en crew van vervoerspartners (taxi en jet) werken hun
  // ritten volledig vanuit de zak af: nemen, stap voor stap rijden, verdiensten.
  const NEXT_RIDE = { 'aangevraagd':'geaccepteerd', 'geaccepteerd':'onderweg', 'onderweg':'aangekomen', 'aangekomen':'aan-boord', 'aan-boord':'afgerond', 'rijdt':'afgerond', 'gearriveerd':null };
  const RIDE_LBL = { 'geaccepteerd':['pd.r.accept','Accepteer'], 'onderweg':['pd.r.go','Ik rijd'], 'aangekomen':['pd.r.atpickup','Ik sta voor'], 'aan-boord':['pd.r.board','Aan boord'], 'afgerond':['pd.r.done','Afronden'] };
  const RIT_ST = { 'aangevraagd':['pd.rs.new','nieuw'], 'geaccepteerd':['pd.rs.acc','geaccepteerd'], 'onderweg':['pd.rs.go','onderweg'], 'aangekomen':['pd.rs.at','staat voor'], 'aan-boord':['pd.rs.board','gast aan boord'], 'rijdt':['pd.rs.board','gast aan boord'] };
  const RIT_KLAAR = st => st === 'gearriveerd' || st === 'afgerond' || st === 'geweigerd';
  const heeftRitten = () => heeftModule('ritten');
  function renderRitten(){
    const aan = heeftRitten();
    const tabBtn = document.getElementById('tabRitten');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !aan);
    const wrap = $('#rittenWrap');
    if (!aan){ if (wrap) wrap.innerHTML = ''; return; }
    const jet = state.supplier && state.supplier.type === 'jet';
    const ritten = state.rides || [];
    const mijn = ritten.filter(r => !RIT_KLAAR(r.status) && r.driver && r.driver.staffId === me.staffId);
    const straks = r => r.plannedFor && (new Date(r.plannedFor) - Date.now()) > 45 * 60000;
    const alleOpen = ritten.filter(r => r.status === 'aangevraagd' && !r.driver);
    const open = alleOpen.filter(r => !straks(r));
    const gepland = alleOpen.filter(straks);
    const vandaag = new Date().toISOString().slice(0, 10);
    const klaar = ritten.filter(r => (r.status === 'afgerond' || r.status === 'gearriveerd') && r.driver && r.driver.staffId === me.staffId && String(r.finishedAt || r.at).slice(0, 10) === vandaag);
    const omzet = klaar.reduce((s, r) => s + (r.quote || 0), 0);
    const regel = r => (r.from || '') + ' → ' + (r.to || T('pd.r.opendest','open bestemming')) + (r.passengers ? ' · ' + r.passengers + 'p' : '') + (r.quote ? ' · ' + eur(r.quote) : '');
    wrap.innerHTML =
      '<div class="card"><div class="k">'+T('pd.r.mijn','Uw rit')+' ('+mijn.length+')</div>'+
      (mijn.length ? mijn.map(r => {
        const nxt = NEXT_RIDE[r.status];
        const st = RIT_ST[r.status];
        return '<div class="task"><span class="ic">'+(jet?'':'')+'</span><div class="t"><b>'+esc(r.customerCodename)+(st?' · '+T(st[0], st[1]):'')+'</b><span>'+esc(regel(r))+(r.note?' ·  '+esc(r.note):'')+(r.zorg?'<span class="s-12agxa1">'+esc(pkZorg(r.zorg))+'</span>':'')+'</span></div>'+
          (nxt ? '<button class="abtn" data-pdgo="'+r.ref+'" data-st="'+nxt+'">'+T(RIDE_LBL[nxt][0], RIDE_LBL[nxt][1])+'</button>' : '')+
          (r.status === 'aangekomen' ? '<button class="abtn" data-pdgo="'+r.ref+'" data-st="niet-gekomen">'+T('pd.r.noshow','Niet gekomen')+'</button>' : '')+'</div>';
      }).join('') : '<div class="s-1sydj7f">'+T('pd.r.geen','Geen actieve rit. Neem hieronder een open rit aan.')+'</div>')+'</div>'+
      '<div class="card"><div class="k">'+T('pd.r.openh','Open aanvragen')+' ('+open.length+')</div>'+
      (open.length ? open.map(r =>
        '<div class="task"><span class="ic"></span><div class="t"><b>'+esc(r.customerCodename)+'</b><span>'+esc(regel(r))+'</span></div><button class="abtn" data-pdneem="'+r.ref+'">'+T('pd.r.neem','Neem')+'</button></div>'
      ).join('') : '<div class="s-1sydj7f">'+T('pd.r.geenopen','Geen open aanvragen. Nieuwe ritten verschijnen hier vanzelf.')+'</div>')+'</div>'+
      (gepland.length ? '<div class="card"><div class="k">'+T('pd.r.gepland','Gepland')+' ('+gepland.length+')</div>'+
        gepland.map(r => '<div class="task"><span class="ic"></span><div class="t"><b>'+esc(r.customerCodename)+'</b><span>'+esc((r.when || '') + ' · ' + regel(r))+'</span></div><button class="abtn" data-pdneem="'+r.ref+'">'+T('pd.r.neem','Neem')+'</button></div>').join('')+'</div>' : '')+
      '<div class="card"><div class="k">'+T('pd.r.vandaag','Vandaag')+'</div>'+
      '<div class="task"><span class="ic"></span><div class="t"><b>'+klaar.length+' '+T('pd.r.klaar','rit(ten) afgerond')+' · '+eur(omzet)+'</b><span>'+T('pd.r.netto','Bedrag voor aftrek van kosten; de afrekening staat bij het management.')+'</span></div></div></div>';
    document.querySelectorAll('[data-pdgo]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/ride/status', { ref: b.dataset.pdgo, status: b.dataset.st }); await refresh(); openTab('ritten'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-pdneem]').forEach(b => b.addEventListener('click', async () => {
      try {
        const s = await API.call('/supplier/ride/suggest', { ref: b.dataset.pdneem });
        await API.call('/supplier/ride/assign', { ref: b.dataset.pdneem, self: true, vehicleId: s.vehicleId });
        toast(T('pd.r.genomen','De rit is van u.') + (s.vehicleName ? ' · ' + s.vehicleName : ''));
        await refresh(); openTab('ritten');
      } catch(e){ toast(e.message); }
    }));
  }

  /* ---- bezorgen: ritten op naam, GPS, navigatie en AI-hulp ---- */
  let gpsWatch = null, gpsLaatst = 0, gpsPos = null;
  const heeftBezorg = () => !!(state && state.bezorg && state.bezorg.bezorgen);
  function kaartLink(o){
    // geen derde partij: een neutrale geo:-URI opent de EIGEN kaart-app van het
    // toestel (Android/OSMand/Apple Maps naar keuze), wij sturen niets naar Google.
    if (o.geo && Number.isFinite(o.geo.lat)) return 'geo:' + o.geo.lat + ',' + o.geo.lng + '?q=' + o.geo.lat + ',' + o.geo.lng;
    return 'geo:0,0?q=' + encodeURIComponent(o.adres || '');
  }
  function afstandNaar(o){
