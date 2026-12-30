/* het alarm: trillen en tonen */
    setTimeout(() => el.classList.remove('on'), 8000);
  }

  function showAlarm(d){
    if (navigator.vibrate) navigator.vibrate([500,150,500,150,800]);
    let el = document.getElementById('alarmOverlay');
    if (!el){
      el = document.createElement('div');
      el.id = 'alarmOverlay';
      document.getElementById('shell').appendChild(el);
      el.addEventListener('click', () => el.classList.remove('on'));
    }
    const locTxt = d.loc ? (d.label ? d.label + ' · ' : '') + d.loc.lat.toFixed(4) + ', ' + d.loc.lng.toFixed(4) : T('pd.noloc','locatie onbekend');
    el.innerHTML = '<div class="bz"><div class="bz-ic"></div><b>'+esc(d.from)+'</b><span>'+(d.note?esc(d.note):T('pd.needs','heeft direct assistentie nodig'))+'</span>'+
      '<span class="s-w1gbnz">'+esc(locTxt)+'</span><i>'+T('pd.buzzclose','Tik om te bevestigen')+'</i></div>';
    el.classList.add('on');
  }

  // SOS en EHBO-alarm: locatie meesturen als die er is, direct het hele bedrijf
  // alarmeren. Een noodknop mag nooit blijven hangen: als de locatievraag niet
  // (op tijd) beantwoord wordt, gaat het alarm zonder locatie de deur uit.
  async function sendSOS(note, melding){
    let klaar = false;
    const fire = async (lat, lng) => {
      if (klaar) return;
      klaar = true;
      try { await API.call('/supplier/security', { lat, lng, note: note || '' }); toast(melding || (''+T('pd.sossent','Noodoproep verstuurd. Het team en RTG zijn gealarmeerd.'))); }
      catch(e){ toast(e.message); }
    };
    if (navigator.geolocation){
      navigator.geolocation.getCurrentPosition(
        pos => fire(pos.coords.latitude, pos.coords.longitude),
        () => fire(undefined, undefined),
        { timeout: 2500 }
      );
      setTimeout(() => fire(undefined, undefined), 3200);
    } else fire(undefined, undefined);
  }

  /* ---------- de zorgbalie: de behandelaar-agenda (spa of kliniek) ----------
     Alleen zaken die als zorgaanbieder gekoppeld zijn (bijv. Zenith, Clara)
     krijgen deze tab; de agenda toont per behandelaar wie er komt, met de
     zorgcontext (allergenen, intake) die het lid met toestemming deelt. */
  let zbData = null, zbDatum = null, zbGemist = null, zbMeet = null, zbInvoer = {};
  async function laadZorgbalie(){
    if (!API.token) return;
    try { zbData = await API.call('/supplier/care/agenda', zbDatum ? { datum: zbDatum } : {}); }
    catch(e){ zbData = null; }
    try { zbGemist = zbData ? await API.call('/supplier/care/gemist', {}) : null; } catch(e){ zbGemist = null; }
    renderZorgbalie();
  }
  function renderZorgbalie(){
    const tabBtn = document.getElementById('tabZorgbalie');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !zbData);
    const wrap = $('#zorgbalieWrap');
    if (!wrap) return;
    if (!zbData){ wrap.innerHTML = ''; return; }
    const dagen = [];
    for (let i = 0; i < 7; i++){
      const dt = new Date(Date.now() + i * 86400000).toISOString().slice(0, 10);
      const aan = dt === zbData.datum;
      dagen.push('<button class="abtn ghost" data-zbdag="'+dt+'" style="padding:0.4rem 0.7rem;'+(aan?'border-color:var(--gold);color:var(--rtg-leesgoud,var(--gold));':'')+'"'+(aan?' aria-current="date"':'')+'>'+
        (i===0 ? T('pd.zb.vandaag','vandaag') : dt.slice(8)+'/'+dt.slice(5,7))+'</button>');
    }
    const perBehandelaar = (zbData.behandelaars || []).map(b => {
      const eigen = (zbData.afspraken || []).filter(a => a.behandelaarId === b.id);
      return '<div class="card"><div class="k">'+esc(b.naam)+' · '+esc(b.functie)+'</div>'+
        (eigen.length ? eigen.map(a =>
          '<div class="task"><span class="ic">'+(a.soort==='medisch'?'':'')+'</span><div class="t">'+
            '<b class="s-167v99s">'+esc(a.tijd)+' · '+esc(a.behandelingNaam)+'</b>'+
            '<span>'+T('pd.zb.gast','Gast')+': '+esc(a.codenaam || '')+' · '+a.duurMin+' min · '+eur(a.prijs)+'</span>'+
            (a.zorg ? '<span class="s-12agxa1">'+esc(pkZorg(a.zorg))+'</span>' : '')+
            (a.intake ? '<span class="s-12agxa1">'+esc(a.intake)+'</span>' : '')+
          '</div>'+
          (a.status === 'afgerond' ? '<span class="pill g">'+T('pd.zb.klaar','Afgerond')+'</span>'
            : a.status === 'nietVerschenen' ? '<span class="pill">'+T('pd.zb.gemist','Niet verschenen')+'</span>'
            : zbData.datum > new Date().toISOString().slice(0, 10) ? '' : '<button class="abtn" data-zbklaar="'+esc(a.ref)+'">'+T('pd.zb.afronden','Afronden')+'</button>')+
          '</div>'+zbExtra(a)).join('')
        : '<div class="s-121iqeb">'+T('pd.zb.leeg','Geen afspraken op deze dag.')+'</div>')+
      '</div>';
    }).join('');
    wrap.innerHTML = '<div class="card"><div class="k">'+esc(zbData.aanbieder || '')+'</div>'+
      '<div class="row s-171yguq">'+dagen.join('')+'</div></div>' + perBehandelaar + zbGeldKaart() + zbGemistKaart();
    koppelZbExtra(wrap);
    koppelZbGeld(wrap);
    wrap.querySelectorAll('[data-zbdag]').forEach(b => b.addEventListener('click', () => { zbDatum = b.dataset.zbdag; laadZorgbalie(); }));
    wrap.querySelectorAll('[data-zbklaar]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/care/afronden', { ref: b.dataset.zbklaar }); toast(T('pd.zb.klaar','Afgerond') + ' '); laadZorgbalie(); }
      catch(e){ toast(e.message); }
    }));
  }
  /* Onder een afspraak die er al is (vandaag of eerder): niet verschenen, en een
     meting vastleggen als het lid dat aan deze aanbieder heeft toegestaan. */
  const zbExtra = a => zbNu(a) + zbTerug(a);
  function zbNu(a){
    if (zbData.datum > new Date().toISOString().slice(0, 10) || a.status === 'nietVerschenen') return '';
    const weg = a.status === 'afgerond' ? '' : '<button class="abtn ghost" data-zbweg="'+esc(a.ref)+'">'+T('pd.zb.weg','Niet verschenen')+'</button>';
    if (!a.vastleggen) return weg ? '<div class="row s-171yguq">'+weg+'</div>' : '';
    if (zbMeet !== a.ref) return '<div class="row s-171yguq">'+weg+'<button class="abtn ghost" data-zbmeet="'+esc(a.ref)+'">'+T('pd.zb.meting','Meting vastleggen')+'</button></div>';
    return '<form class="row s-171yguq" data-zbform="'+esc(a.ref)+'">'+
      '<select name="onderwerp" class="vlin h-flex1" aria-label="'+T('pd.zb.wat','Wat u meet')+'">'+(zbData.metingen || []).map(m =>
        '<option value="'+esc(m.id)+'"'+(m.id === (zbInvoer.onderwerp || 'gewicht') ? ' selected' : '')+'>'+esc(m.label)+' ('+esc(m.eenheid)+')</option>').join('')+'</select>'+
      '<input name="waarde" class="vlin h-flex1" inputmode="decimal" autocomplete="off" required value="'+esc(zbInvoer.waarde || '')+'" aria-label="'+T('pd.zb.waarde','Waarde')+'" placeholder="'+T('pd.zb.waarde','Waarde')+'">'+
      '<button class="abtn">'+T('pd.zb.vastleg','Leg vast')+'</button></form>';
  }
  function zbGemistKaart(){
    if (!zbGemist || !zbGemist.aantal) return '';
    return '<div class="card"><div class="k">'+T('pd.zb.gemistkop','Niet verschenen')+' · '+zbGemist.aantal+'</div>'+
      zbGemist.gemist.map(g => '<div class="task"><div class="t"><b class="s-167v99s">'+esc(g.datum)+' · '+esc(g.tijd)+'</b><span>'+esc(g.codenaam || '')+' · '+esc(g.behandelingNaam)+'</span></div></div>').join('')+
      '<div class="s-121iqeb">'+esc(zbGemist.grens)+'</div></div>';
  }
  function koppelZbExtra(wrap){
    wrap.querySelectorAll('[data-zbweg]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/care/nietverschenen', { ref: b.dataset.zbweg }); toast(T('pd.zb.genoteerd','Genoteerd in uw eigen agenda.')); laadZorgbalie(); }
      catch(e){ toast(e.message); }
    }));
    wrap.querySelectorAll('[data-zbmeet]').forEach(b => b.addEventListener('click', () => { zbMeet = b.dataset.zbmeet; zbInvoer = {}; renderZorgbalie(); }));
    // een live verversing tekent opnieuw; wat er staat blijft staan
    wrap.querySelectorAll('[data-zbform]').forEach(f => f.addEventListener('input', () => {
      zbInvoer = { onderwerp: f.elements.onderwerp.value, waarde: f.elements.waarde.value };
    }));
    wrap.querySelectorAll('[data-zbform]').forEach(f => f.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await API.call('/supplier/care/vastleggen', { ref: f.dataset.zbform, onderwerp: f.elements.onderwerp.value,
          waarde: String(f.elements.waarde.value).trim().replace(',', '.') });
        zbMeet = null; zbInvoer = {}; toast(T('pd.zb.vast','Vastgelegd. Het lid krijgt bericht.')); laadZorgbalie();
      } catch(err){ toast(err.message); }
    }));
  }
