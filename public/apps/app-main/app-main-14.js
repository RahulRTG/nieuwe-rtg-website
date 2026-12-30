/* het zorgaanbod: klinieken, behandelingen en het medische onderscheid */
    for (const a of aanb){
      const medisch = a.soort === 'kliniek' || (a.behandelingen || []).some(b => b.soort === 'medisch');
      html += '<div class="card"><div style="display:flex;gap:0.5rem;align-items:baseline;"><span class="s-prlthd">'+esc(a.icon||'')+'</span>'+
        '<div class="h-flex1"><b>'+esc(a.naam)+'</b> <span class="soft-sm">· '+esc(careSoort[a.soort]||a.soort)+(a.waar?' · '+esc(a.waar):'')+'</span>'+
        (a.beschrijving?'<div class="soft-sm h-mt15">'+esc(a.beschrijving)+'</div>':'')+
        ((a.behandelaars||[]).length?'<div class="soft-sm h-mt20">'+a.behandelaars.map(b => esc(b.naam)+(b.functie?' ('+esc(b.functie)+')':'')).join(' · ')+'</div>':'')+'</div></div>';
      // intake-deling voor klinieken/medische zorg: uitdrukkelijk en per aanbieder
      if (medisch){
        const actief = !!a.intakeActief;
        html += '<div class="s-e7t9zs">'+
          '<div class="soft-sm s-iy4lih">'+(actief
            ? T('care.intakeaan','U deelt medische context met deze kliniek. U kunt dit bij Mijn afspraken stoppen.')
            : T('care.intakeuit','Wilt u dat de behandelaar iets weet (medicijnen, allergie, aandoening)? Deel het apart en alleen met deze kliniek.'))+'</div>'+
          (actief ? '' :
            '<textarea data-care-intaketxt="'+esc(a.id)+'" rows="2" placeholder="'+T('care.intakeph','Bijv. ik gebruik bloedverdunners en ben allergisch voor penicilline')+'" class="s-xzkep3">'+esc(careIntakeTekst[a.id]||'')+'</textarea>'+
            '<button class="bz-btn h-mt40" data-care-intakedeel="'+esc(a.id)+'">'+T('care.intakedeel','Deel met deze kliniek')+'</button>')+
          '</div>';
      }
      html += careKeuzeRegels(a, medisch)+'<div class="soft-sm h-mt20">'+careUren(a.annuleerUren)+'</div>';
      for (const b of (a.behandelingen || [])){
        const open = careOpen === a.id + ':' + b.id;
        const behlr = (a.behandelaars || []).find(x => x.id === b.behandelaarId);
        html += '<div class="s-1yg9rkb">'+
          '<div style="display:flex;justify-content:space-between;gap:0.5rem;"><div class="h-flex1"><div class="s-2tzag1">'+esc(b.naam)+
            ' <span style="font-size:0.6rem;text-transform:uppercase;letter-spacing:0.08em;color:'+(b.soort==='medisch'?'var(--gold)':'var(--rtg-leesgroen,var(--green))')+';">'+(b.soort==='medisch'?T('care.med','medisch'):T('care.well','wellness'))+'</span></div>'+
            '<div class="soft-sm">'+b.duurMin+' '+T('care.min','min')+(behlr?' · '+esc(behlr.naam):'')+'</div></div>'+
            '<span class="s-1skp4oz">'+eur(b.prijs)+'</span></div>';
        if (open){
          const k = careKeuze;
          html += '<div class="h-mt50">'+
            '<div style="display:flex;gap:0.35rem;flex-wrap:wrap;">'+dagen.map(d =>
              '<button class="bz-btn'+(k.datum===d?' on':'')+'" data-cared="'+d+'">'+(d===dagen[0]?T('care.vandaag','vandaag'):d.slice(8)+'/'+d.slice(5,7))+'</button>').join('')+'</div>'+
            '<div style="display:flex;gap:0.35rem;flex-wrap:wrap;margin-top:0.5rem;">'+(b.tijden||[]).map(t2 =>
              '<button class="bz-btn'+(k.tijd===t2?' on':'')+'" data-caret="'+t2+'">'+t2+'</button>').join('')+'</div>'+
            '<button class="bz-groot h-mt70" id="careBoek"'+(k.tijd?'':' disabled')+'>'+T('care.boek','Boek en betaal')+' · '+eur(b.prijs)+'</button></div>';
        } else {
          html += '<button class="bz-btn h-mt45" data-careopen="'+a.id+':'+b.id+'">'+T('care.kies','Kies dag en tijd')+'</button>';
        }
        html += '</div>';
      }
      html += '</div>';
    }
    el.innerHTML = html;
    koppelCareKeuzes(el);
    el.querySelectorAll('[data-care-intaketxt]').forEach(t => t.addEventListener('input', () => { careIntakeTekst[t.dataset.careIntaketxt] = t.value; }));
    el.querySelectorAll('[data-care-intakedeel]').forEach(x => x.addEventListener('click', async () => {
      const id = x.dataset.careIntakedeel;
      try { await API.call('/api/care/intake/deel', { aanbiederId: id, medisch: careIntakeTekst[id] || '' }); careIntakeTekst[id] = ''; toast(T('care.deeltoast','Gedeeld. Alleen deze kliniek ziet het, tot u stopt.')); laadCare(); }
      catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('[data-careopen]').forEach(x => x.addEventListener('click', () => {
      careOpen = x.dataset.careopen; careKeuze = { datum: dagen[0], tijd: null }; renderCareAanbod();
    }));
    el.querySelectorAll('[data-cared]').forEach(x => x.addEventListener('click', () => { careKeuze.datum = x.dataset.cared; renderCareAanbod(); }));
    el.querySelectorAll('[data-caret]').forEach(x => x.addEventListener('click', () => { careKeuze.tijd = x.dataset.caret; renderCareAanbod(); }));
    const boek = document.getElementById('careBoek');
    if (boek) boek.addEventListener('click', async () => {
      const [aanbiederId, behandelingId] = careOpen.split(':');
      try {
        const r = await API.call('/api/care/boek', { aanbiederId, behandelingId, datum: careKeuze.datum, tijd: careKeuze.tijd });
        await API.call('/api/care/betaal', { ref: r.boeking.ref });
        toast(T('care.oktoast','Geboekt en betaald. Tot uw afspraak.'));
        careOpen = null; careKeuze = null;
        laadCare();
      } catch(e){ toast(e.message); }
    });
  }
  /* Twee losse keuzes per aanbieder: bericht als er iets vrijkomt, en of een
     behandelaar metingen in uw dossier mag zetten. Dat laatste is een andere
     toestemming dan de intake hierboven, die de andere kant op gaat. */
  let careWacht = [], careVast = [];
  async function laadCareKeuzes(){
    try { careWacht = (await API.call('/api/care/wachtlijst', {})).lijsten || []; } catch(e){ careWacht = []; }
    try { careVast = (await API.call('/api/care/vastleggen/mijn', {})).vastleggingen || []; } catch(e){ careVast = []; }
  }
  function careKeuzeRegels(a, medisch){
    const w = careWacht.find(x => x.aanbiederId === a.id), v = careVast.find(x => x.aanbiederId === a.id);
    const regel = (uitleg, knop, attr, id) => '<div class="s-e7t9zs"><div class="soft-sm s-iy4lih">'+uitleg+'</div>'+
      '<button class="bz-btn h-mt40" '+attr+'="'+esc(id)+'">'+knop+'</button></div>';
    let uit = w
      ? regel(T('care.wachtaan','U krijgt bericht zodra hier een afspraak vrijkomt. U boekt dan zelf.'), T('care.wachtaf','Van de wachtlijst af'), 'data-care-wachtaf', w.id)
      : regel(T('care.wachtuit','Zit de tijd die u wilt vol? Dan krijgt u bericht als er iets vrijkomt.'), T('care.wachtop','Zet mij op de wachtlijst'), 'data-care-wachtop', a.id);
    if (v) uit += regel(v.stopOnbevestigd ? T('care.vaststop','Lokaal geblokkeerd. Opslag van intrekking nog niet bevestigd.')
        : T('care.vastaan','Deze behandelaar mag metingen in uw dossier zetten. Van elke meting krijgt u bericht.'),
      v.stopOnbevestigd ? T('care.stopopnieuw','Intrekking opnieuw proberen') : T('care.vastuit','Vastleggen stoppen'), 'data-care-vastuit', v.id);
    else if (medisch) uit += regel(T('care.vastvraag','Mag de behandelaar na een afspraak een meting, zoals uw gewicht, in uw dossier zetten? Stoppen kan altijd; wat gemeten is, blijft staan.'),
      T('care.vastgoed','Vastleggen toestaan'), 'data-care-vastaan', a.id);
    return uit;
  }
  function koppelCareKeuzes(el){
    [['data-care-wachtop', 'wachtlijst/zet', 'aanbiederId', T('care.wachttoast','U staat op de wachtlijst.')],
      ['data-care-wachtaf', 'wachtlijst/af', 'id', T('care.wachtaftoast','U staat niet meer op de wachtlijst.')],
      ['data-care-vastaan', 'vastleggen/deel', 'aanbiederId', T('care.vasttoast','Toegestaan. U kunt dit hier altijd stoppen.')],
      ['data-care-vastuit', 'vastleggen/stop', 'id', T('care.vastuittoast','Gestopt. Er komt niets meer bij.')]
    ].forEach(([attr, pad, veld, klaar]) => el.querySelectorAll('['+attr+']').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true;
      try { await API.call('/api/care/' + pad, { [veld]: b.getAttribute(attr) }); toast(klaar); }
      catch(e){ toast(e.message); }
      laadCare();
    })));
  }
