/* de statusknoppen van een vrachtzending */
    const toegang = z.volgtoegang || null;
    const actief = !!(toegang && toegang.stand === 'actief');
    const codeStand = actief
      ? T('vr.codeactief','Klantlink actief')+' · '+T('vr.tot','tot')+' '+new Date(toegang.expires_at).toLocaleDateString('nl-NL')+' · '+toegang.gebruik+'/'+toegang.max_gebruik+' '+T('vr.bekeken','keer bekeken')
      : T('vr.codegesloten','Geen actieve klantlink');
    if (z.status==='onderweg') acties += '<button data-vret="'+z.id+'" class="s-7o62ce">'+T('vr.etklaar','Etappe klaar')+'</button>';
    if (z.status==='douane') acties += '<button data-vrdouane="'+z.id+'" class="s-7o62ce">'+T('vr.douane','Douane heeft ingeklaard')+'</button>';
    if (z.status==='aangekomen') acties += '<button data-vraf="'+z.id+'" class="s-7o62ce">'+T('vr.afleveren','Afleveren')+'</button>';
    if (z.status!=='afgeleverd' && z.status!=='retour') acties += '<button data-vrmeld="'+z.id+'" class="s-1gth2jo">'+T('vr.melding','Melding')+'</button>';
    acties += '<button data-vrcode="'+z.id+'" data-vrcode-actief="'+(actief?'1':'0')+'" class="obtn">'+(actief?T('vr.codevernieuw','Nieuwe volgcode'):T('vr.codeuitgeven','Volgcode uitgeven'))+'</button>';
    if (actief) acties += '<button data-vrcode-weg="'+z.id+'" class="obtn warn">'+T('vr.codeintrek','Volgcode intrekken')+'</button>';
    return '<div class="' + (z.status==='afgeleverd' ? 's-1aizwhk' : 's-18tbc4') + '">'+
      '<div class="s-tbd6xd"><b class="s-1q6kbkp">'+esc(z.ref)+' · '+esc(z.klant)+'</b>'+
      '<span class="s-1sa9p48">'+esc(T('vr.st.'+z.status, VR_STATUS[z.status]||z.status))+'</span></div>'+
      '<div class="sub">'+esc(z.inhoud)+' · '+z.gewichtKg.toLocaleString('nl-NL')+' kg · '+z.colli+' colli · '+esc(z.incoterm)+'</div>'+
      '<div class="sub">'+esc(z.van.plaats)+' ('+esc(z.van.land)+') → '+esc(z.naar.plaats)+' ('+esc(z.naar.land)+') · ETA '+esc(z.eta)+'</div>'+
      vrTijdlijn(z)+
      '<div class="sub h-mt40">'+T('vr.docs','Documenten')+': '+docs+' · '+esc(codeStand)+'</div>'+
      vrOntvanger(z)+
      (z.gebeurtenissen.length ? '<details class="h-mt35"><summary class="sub" style="cursor:pointer;">'+T('vr.logboek','Logboek')+' ('+z.gebeurtenissen.length+')</summary>'+
        z.gebeurtenissen.map(g=>'<div class="sub">'+new Date(g.at).toLocaleString('nl-NL')+' · '+esc(g.tekst)+'</div>').join('')+'</details>' : '')+
      (acties ? '<div class="s-1e47xc3">'+acties+'</div>' : '')+'</div>';
  }

  async function renderVracht(){
    const el = $('#vrWrap'); if (!el) return;
    if (!has('vracht')){ el.innerHTML = ''; return; }
    let d; try { d = await API.call('/supplier/vracht'); } catch(e){ el.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; return; }
    const k = d.kpi;
    let h = '<div class="s-1ah2knl">'+
      [[k.onderweg, T('vr.k.onderweg','onderweg')],[k.douane, T('vr.k.douane','bij douane')],[k.afgeleverd, T('vr.k.af','afgeleverd')],[k.kilosOnderweg.toLocaleString('nl-NL')+' kg', T('vr.k.kg','onderweg in kilo’s')]]
        .map(x=>'<div class="s-1fk9glc"><b class="s-123kxff">'+x[0]+'</b><span class="sub">'+x[1]+'</span></div>').join('')+'</div>';
    h += '<div class="sub h-mt50">'+T('vr.permod','Actieve etappes per modaliteit')+': '+Object.keys(VR_MOD).map(m=>T('vr.mod.'+m, VR_MOD[m].label)+' '+(k.perModaliteit[m]||0)).join(' · ')+'</div>';

    // nieuwe zending: klant, lading, herkomst/bestemming en de etappe-bouwer
    h += '<div class="st-sec h-mt100">'+T('vr.nieuw','Nieuwe zending')+'</div>'+
      '<div class="s-owx58s">'+
      '<div class="row-gap"><input id="vrKlant" class="st-in h-flex2" placeholder="'+T('vr.klant','Klant')+'" maxlength="60"><input id="vrInhoud" class="st-in s-1dzu8du" placeholder="'+T('vr.inhoud','Wat gaat er mee (lading)')+'" maxlength="120"></div>'+
      '<div class="row-gap h-mt40"><input id="vrGewicht" class="st-in h-flex1" type="number" min="1" placeholder="'+T('vr.gewicht','Gewicht (kg)')+'"><input id="vrColli" class="st-in h-flex1" type="number" min="1" placeholder="'+T('vr.colli','Colli')+'">'+
      '<select id="vrIncoterm" class="st-in h-flex1">'+(d.incoterms||[]).map(t=>'<option'+(t==='DAP'?' selected':'')+'>'+t+'</option>').join('')+'</select></div>'+
      '<div class="row-gap h-mt40"><input id="vrVanPlaats" class="st-in h-flex1" placeholder="'+T('vr.vanplaats','Van: plaats')+'" maxlength="60"><input id="vrVanLand" class="st-in h-flex1" placeholder="'+T('vr.vanland','Van: land')+'" maxlength="40"><input id="vrNaarPlaats" class="st-in h-flex1" placeholder="'+T('vr.naarplaats','Naar: plaats')+'" maxlength="60"><input id="vrNaarLand" class="st-in h-flex1" placeholder="'+T('vr.naarland','Naar: land')+'" maxlength="40"></div>'+
      '<div class="sub h-mt55">'+T('vr.route','De route, etappe voor etappe; het juiste vervoersdocument (AWB, B/L, CMR, CIM, CMNI) regelt de app per etappe:')+'</div>'+
      '<div id="vrEtappes">'+vrEtappeRijen()+'</div>'+
      '<div class="s-1stuony">'+
      '<button id="vrEtPlus" class="s-14oztf5">+ '+T('vr.etplus','Etappe')+'</button>'+
      '<button id="vrBoek" class="s-ytc7pj">'+T('vr.boek','Zending boeken')+'</button></div></div>';

    // de zendingen zelf: lopend eerst, afgeleverd inklapbaar
    const klaar = z => (z.status==='afgeleverd' || z.status==='retour') && !vrSchadeOpen(z);   // een open melding blijft in beeld
    const lopend = d.zendingen.filter(z=>!klaar(z)), af = d.zendingen.filter(klaar);
    h += '<div class="st-sec h-mt100">'+T('vr.lopend','Lopende zendingen')+'</div>';
    h += lopend.length ? lopend.map(vrKaart).join('') : '<p class="sub">'+T('vr.geen','Geen lopende zendingen.')+'</p>';
    if (af.length) h += '<details class="h-mt60"><summary class="sub" style="cursor:pointer;">'+T('vr.afgerond','Afgerond')+' ('+af.length+')</summary>'+af.map(vrKaart).join('')+'</details>';
    el.innerHTML = h;
    vrOntvangerBind(el);

    // de etappe-bouwer onthoudt wat er al getypt is voordat hij opnieuw tekent
    const leesEtappes = () => {
      el.querySelectorAll('.js-vrmod').forEach(x=>{ vrEtappes[+x.dataset.i].modaliteit = x.value; });
      el.querySelectorAll('.js-vrvan').forEach(x=>{ vrEtappes[+x.dataset.i].van = x.value; });
      el.querySelectorAll('.js-vrnaar').forEach(x=>{ vrEtappes[+x.dataset.i].naar = x.value; });
    };
    const bindEtWeg = () => { el.querySelectorAll('.js-vretweg').forEach(b => b.addEventListener('click', () => { leesEtappes(); vrEtappes.splice(+b.dataset.i,1); $('#vrEtappes').innerHTML = vrEtappeRijen(); bindEtWeg(); })); };
    bindEtWeg();
    const plus = el.querySelector('#vrEtPlus'); if (plus) plus.addEventListener('click', () => {
      leesEtappes();
      if (vrEtappes.length>=8) { toast(T('vr.max8','Tot 8 etappes per zending.')); return; }
      vrEtappes.push({ modaliteit:'weg', van:'', naar:'' }); $('#vrEtappes').innerHTML = vrEtappeRijen(); bindEtWeg();
    });
    const boek = el.querySelector('#vrBoek'); if (boek) boek.addEventListener('click', async () => {
      leesEtappes();
      try {
        const d = await API.call('/supplier/vracht/maak', {
          idem: RTGIdem('vracht-maak'),
          klant: $('#vrKlant').value, inhoud: $('#vrInhoud').value, gewichtKg: $('#vrGewicht').value, colli: $('#vrColli').value,
          incoterm: $('#vrIncoterm').value,
          van: { plaats: $('#vrVanPlaats').value, land: $('#vrVanLand').value },
          naar: { plaats: $('#vrNaarPlaats').value, land: $('#vrNaarLand').value },
          etappes: vrEtappes
        });
        vrEtappes = [{ modaliteit:'weg', van:'', naar:'' }];
        vrToonCode(d.zending && d.zending.volgcode, T('vr.codekopnieuw','Nieuwe volgcode voor de klant'));
        toast(T('vr.geboekt','Zending geboekt; de eerste etappe loopt.')); renderVracht();
      } catch(e){ toast(e.message); }
    });
    el.querySelectorAll('[data-vret]').forEach(b => b.addEventListener('click', async () => { try { await API.call('/supplier/vracht/etappe', { id:b.dataset.vret, idem:RTGIdem('vracht-etappe') }); renderVracht(); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-vrdouane]').forEach(b => b.addEventListener('click', async () => { try { await API.call('/supplier/vracht/douane', { id:b.dataset.vrdouane, idem:RTGIdem('vracht-douane') }); renderVracht(); } catch(e){ toast(e.message); } }));
    el.querySelectorAll('[data-vraf]').forEach(b => b.addEventListener('click', async () => { try { await API.call('/supplier/vracht/afleveren', { id:b.dataset.vraf, idem:RTGIdem('vracht-afleveren') }); toast(''+T('vr.klaar','Afgeleverd en getekend.')); renderVracht(); } catch(e){ toast(e.message); } }));
