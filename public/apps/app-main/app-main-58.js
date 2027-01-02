/* de knoppen onder een Salon-bericht */
      const shareBtn = el.querySelector('.js-share');
      if (shareBtn) shareBtn.addEventListener('click', () => openShare(post.id));
      const volgBtn = el.querySelector('.js-volg');
      if (volgBtn) volgBtn.addEventListener('click', async () => {
        try {
          const d = await API.call('/salon/volg', { code: volgBtn.dataset.code });
          toast(d.volgIk ? '✦ ' + T('sal.volgok','U volgt') + ' ' + post.author + '.' : T('sal.ontvolgd','Niet meer gevolgd.'));
          await refreshState();
          renderSalon();
        } catch(e){ toast(e.message); }
      });
      const claimBtn = el.querySelector('.js-claim');
      if (claimBtn) claimBtn.addEventListener('click', async () => {
        try {
          const d = await API.call('/salon/deal/claim', { postId: post.id,
            idem: RTGIdem('salon-claim') });
          toonSalonCode(d.code);
          await refreshState();
          renderSalon();
        } catch(e){ toast(e.message); }
      });
      const roteerBtn = el.querySelector('.js-claim-rotate');
      if (roteerBtn) roteerBtn.addEventListener('click', async () => {
        try {
          const d = await API.call('/salon/deal/claim/roteer', { postId: post.id,
            idem: RTGIdem('salon-claim-rotate') });
          toonSalonCode(d.code);
          await refreshState();
          renderSalon();
        } catch(e){ toast(e.message); }
      });
      const trekBtn = el.querySelector('.js-claim-revoke');
      if (trekBtn) trekBtn.addEventListener('click', async () => {
        if (!confirm(T('sal.intrekvraag','Deze claimcode direct ongeldig maken?'))) return;
        try {
          await API.call('/salon/deal/claim/intrek', { postId: post.id,
            idem: RTGIdem('salon-claim-revoke') });
          await refreshState();
          renderSalon();
          toast(T('sal.ingetrokken','Claimcode ingetrokken.'));
        } catch(e){ toast(e.message); }
      });
      const etaBtn = el.querySelector('.js-etalage');
      if (etaBtn) etaBtn.addEventListener('click', () => openEtalage(etaBtn.dataset.code));
      el.querySelectorAll('.js-stem').forEach(sb => sb.addEventListener('click', async () => {
        try {
          await API.call('/salon/poll/stem', { postId: post.id, optie: Number(sb.dataset.optie) });
          await refreshState();
          renderSalon();
        } catch(e){ toast(e.message); }
      }));
      const commBtn = el.querySelector('.js-comm');
      commBtn.addEventListener('click', () => {
        if (commBtn.disabled) return;
        el.querySelector('.comments').classList.toggle('open');
      });
      el.querySelectorAll('.pa:disabled').forEach(b => {
        b.style.pointerEvents = 'auto';
        b.addEventListener('click', e => {
          e.preventDefault();
          toast(post.beperkt ? T('app.salon.beperkt','De maker heeft reacties beperkt.') : user.tier === 'rtg'
            ? T('app.salon.rtgnote','Met de RTG Pass reageert u met RTG-leden, of met wie u eerst aanspreekt.')
            : T('app.salon.nocomment','Reageren is hier niet beschikbaar.'));
        });
      });
      el.querySelectorAll('.js-cweg').forEach(b => b.addEventListener('click', async () => {
        b.disabled = true;
        try { await API.call('/api/salon/reactie-weg', {id: post.id, reactieId: Number(b.dataset.id)}); await refreshState(); renderSalon(); }
        catch(e){ b.disabled = false; toast(e.message); }
      }));
      el.querySelector('.cform button').addEventListener('click', async () => {
        const inp = el.querySelector('.cform input');
        if (!inp.value.trim()) return;
        let c = {who: user.codename || user.full, text: inp.value.trim()};
        if (API.live){
          // een sleutel per reactie: een tweede tik of een nieuwe poging is dezelfde
          if (!inp.dataset.idem) inp.dataset.idem = RTGIdem('salon-reactie');
          try { c = (await API.call('/api/comment', {postId: post.id, text: c.text, idem: inp.dataset.idem})).comment; }
          catch (e) { toast(e.message || T('app.salon.notallowed','Reageren niet toegestaan.')); return; }
          // intussen hertekend: het nieuwe veld draagt nog de verstuurde tekst, en de lijst komt van de server
          if (!el.isConnected){
            const nu = document.querySelector('#feed .post[data-post="' + post.id + '"] .cform input');
            if (nu && nu.dataset.idem === inp.dataset.idem){ nu.value = ''; delete nu.dataset.idem; }
            await refreshState().catch(() => {}); renderSalon();
            toast(T('app.salon.posted','Reactie geplaatst.')); return;
          }
          delete inp.dataset.idem;
        }
        post.comments.push(c);
        const d = document.createElement('div');
        d.className = 'comment';
        d.innerHTML = '<b>' + escT(c.who) + '</b>, ' + escT(c.text);
        el.querySelector('.clist').appendChild(d);
        inp.value = '';
        commBtn.textContent = T('app.salon.comment','Reageren') + ' (' + post.comments.length + ')';
        toast(T('app.salon.posted','Reactie geplaatst.'));
      });
    });
  }

  /* ================= Salon-ontmoetingen (wederzijdse connecties in de buurt) =
     Elk lid zet dit zelf aan/uit. Aan: de app stuurt af en toe de positie mee;
     een verbonden vriend die ook aanstaat en vlakbij is levert een voorstel op.
     Beiden kiezen een activiteit (of niets = afwijzen); bij een match tekenen ze
     een veiligheidscontract, waarna RTG-kantoor live meekijkt tot het klaar is.
     Bij een SOS gaat de camera aan en kijkt kantoor mee (WebRTC). */
  let ontmoetState = null, ontmoetTimer = null, ontmoetSosPc = null, ontmoetSosDate = null, ontmoetPending = null;

  async function laadOntmoet(){
    const el = $('#ontmoetPaneel'); if (!el) return;
    if (!API.live || !user || !user.account){ el.style.display = 'none'; stopOntmoetTimer(); return; }
    try { ontmoetState = await API.call('/ontmoeten/state'); }
    catch(e){ el.style.display = 'none'; return; }
    renderOntmoet();
    beheerOntmoetTimer();
  }
  function stopOntmoetTimer(){ if (ontmoetTimer){ clearInterval(ontmoetTimer); ontmoetTimer = null; } }
  // terwijl de functie aanstaat (of er een afspraak loopt) periodiek de positie sturen
  function beheerOntmoetTimer(){
    const s = ontmoetState;
    const loopt = s && (s.aan || (s.dates && s.dates.some(d => d.status === 'actief' || d.status === 'noodgeval')));
    if (loopt && !ontmoetTimer){ ontmoetTick(); ontmoetTimer = setInterval(ontmoetTick, 20000); }
    else if (!loopt) stopOntmoetTimer();
  }
  function ontmoetPositie(){
    return new Promise(res => {
      // De GPS-schakelaar wint van deze lus: zonder deze poort vroeg de tick
      // elke twintig seconden om een positie, ook op het beginscherm. De STAND
      // komt van shared/plek.js en niet meer uit localStorage -- die sleutel
      // heeft een eigenaar. Vragen doet een timer niet.
      if (!(window.RTGPlek && window.RTGPlek.aan())) return res(null);
      if (!navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => res(null), { maximumAge: 15000, timeout: 8000 });
    });
  }
  async function ontmoetTick(){
    const s = ontmoetState; if (!s) return;
    const pos = await ontmoetPositie();
    try {
      if (s.aan){ const r = await API.call('/ontmoeten/hier', pos || {}); ontmoetState = r.state; renderOntmoet(); }
      // live-positie voor lopende afspraken naar kantoor
      for (const d of (ontmoetState.dates || [])) if (d.status === 'actief' || d.status === 'noodgeval'){
        try { await API.call('/ontmoeten/hier-date', { dateId: d.id, lat: pos ? pos.lat : undefined, lng: pos ? pos.lng : undefined }); } catch(e){}
      }
    } catch(e){}
  }

  function ontmoetActBtns(voorstelId){
    return (ontmoetState.activiteiten || []).map(a =>
      '<button class="js-oa" data-v="' + voorstelId + '" data-a="' + a.id + '" style="flex:1;min-width:5.5rem;background:none;border:1px solid var(--gold);border-radius:0;padding:0.6rem 0.4rem;color:var(--txt);font-family:inherit;cursor:pointer;text-align:center;">' +
      '<span style="font-size:1.3rem;display:block;">' +RTGGlyf.tekst(a.icon)+ '</span><b class="s-2tfhuo">' + escT(a.label) + '</b>' +
      '<span style="display:block;font-size:0.6rem;color:var(--muted);">' + escT(a.tekst) + '</span></button>').join('');
  }
  function renderOntmoet(){
    const el = $('#ontmoetPaneel'); const s = ontmoetState;
    if (!s){ el.style.display = 'none'; return; }
    el.style.display = 'block';
    const kaart = (inner) => '<div class="s-b2r6ud">' + inner + '</div>';
    let h = '';
    // kop met aan/uit
    const uit = !s.aan;
    h += '<div style="display:flex;align-items:flex-start;gap:0.7rem;">' +
      '<span class="s-prn3gf"></span>' +
      '<div class="h-flex1"><b class="s-papaze">' + T('ont.titel','Ontmoetingen') + '</b>' +
      '<span style="display:block;font-size:0.68rem;color:var(--muted);">' + T('ont.sub','Connecties die vlakbij zijn kunnen samen afspreken. Alleen jij bepaalt of dit aanstaat.') + '</span></div>' +
      (s.mag
        ? '<button id="ontToggle" role="switch" aria-checked="' + (s.aan ? 'true' : 'false') + '" style="flex-shrink:0;width:52px;height:30px;border-radius:0;border:1px solid var(--gold);background:' + (s.aan ? 'var(--gold)' : 'none') + ';position:relative;cursor:pointer;" aria-label="' + T('ont.toggle','Ontmoetingen aan of uit') + '"><span style="position:absolute;top:3px;left:' + (s.aan ? '25px' : '3px') + ';width:22px;height:22px;border-radius:50%;background:' + (s.aan ? '#000' : 'var(--gold)') + ';transition:left .15s;"></span></button>'
        : '') +
      '</div>';
    if (!s.mag){
      h += '<div class="s-1pvkitr">' + escT(s.reden || T('ont.magniet','Nog niet beschikbaar.')) + '</div>';
      el.innerHTML = kaart(h);
      bindOntmoet();
      return;
    }
    if (uit){
      el.innerHTML = kaart(h);
      bindOntmoet();
      return;
    }
    // lopende afspraken (tekenen / actief / noodgeval)
    let blokken = '';
