  /* ---- backoffice, vervolg van deel 01 ----
     Geknipt op een TOP-NIVEAU grens binnen dezelfde IIFE: de delen worden
     achter elkaar geplakt, dus het resultaat is letter voor letter hetzelfde
     bestand. Geknipt omdat deel 01 door de 10 KB van keuringsregel 13 ging
     nadat de bewaarverzoek-knop erbij kwam. */
  /* EEN DICHTE DEUR MET DE REDEN ERBIJ, en niet een paneel dat leeg blijft.

     De kluisdeuren (identiteitsverificaties, vakbewijzen) staan sinds
     kern/kantoor/kluispoort.js achter een kantoorsessie OP NAAM: de gedeelde
     backoffice-code komt er niet meer door, want wat erachter gebeurt komt in
     het inzagejournaal en daar hoort een mens bij.

     Zonder dit hulpje deed `catch(e){ return; }` precies wat GRAMMATICA.md
     verbiedt: een verhindering zonder reden. De keurder zag een leeg paneel en
     kon nergens uit opmaken dat er niets mis was met de gegevens, alleen met
     zijn inlog. */
  function kluisDicht(el, e){
    if (!el || !e || e.status !== 403 || !(e.data && e.data.poort === 'kluis')) return false;
    el.innerHTML = '<div class="empty kluisdicht">' +
      '<strong>' + T('bo.kluis.kop','Hiervoor is een kantoorsessie op naam nodig') + '</strong><br>' +
      escHtml(e.data.error || '') + '</div>';
    return true;
  }

  // ---- aanmeldingen per pas: de AI deed alles, alleen ja/nee is aan het personeel ----
  async function loadAanmeldingen(){
    const el = document.getElementById('aanmeldingen'); if (!el) return;
    let lijst = [];
    try { lijst = (await call('/aanmelding/lijst', { status: 'in behandeling' })).aanmeldingen || []; } catch(e){ return; }
    el.innerHTML = lijst.length ? lijst.map(a => {
      const gedaan = (a.reis || []).map(s => s.naam).join(' · ');
      const uitnod = a.viaUitnodiging ? ' <span class="s-1pyr07c">op uitnodiging</span>' : '';
      return '<div class="vrow" data-id="'+a.id+'">' +
        '<div class="vi"><div class="nm">'+escHtml(a.naam)+' <span class="s-1caek87">· '+escHtml(a.pasNaam)+'</span>'+uitnod+'</div>' +
          '<div class="sub">'+escHtml(a.contact||'')+'</div>' +
          '<div class="sub" style="color:var(--soft);">'+T('bo.aanmklaar','AI klaar')+': '+escHtml(gedaan)+'</div>' +
          (a.pas === 'business' ? '<p>Business geldt voor de hele organisatie, niet voor een persoonlijke pas. Controleer de vertegenwoordigingsbevoegdheid van deze aanvrager.</p>' +
            '<p><label>Goedgekeurde bestaande organisatiecode <input data-organisatie type="text" maxlength="31" autocomplete="off"></label></p>' +
            '<p><label>Afgesproken maandbedrag exclusief btw <input data-contract-euro type="number" min="0" step="0.01"></label></p>' +
            '<p>De organisatie en haar bindingen moeten al door de bevoegde tenantbeheerder zijn vastgelegd. Dit besluit maakt geen organisatie of extra beheerdersrollen aan.</p>' : '') + '</div>' +
        '<button class="vbtn ok" data-ok>'+T('bo.accept','Accepteren')+'</button>' +
        '<button class="vbtn no" data-no>'+T('bo.reject','Afwijzen')+'</button>' +
      '</div>';
    }).join('') : '<div class="empty">'+T('bo.noaanm','Geen openstaande aanmeldingen.')+'</div>';
    el.querySelectorAll('.vrow').forEach(row => {
      const id = row.dataset.id;
      row.querySelector('[data-ok]').addEventListener('click', () => {
        const org = row.querySelector('[data-organisatie]'), prijs = row.querySelector('[data-contract-euro]');
        beslisAanm(id, 'geaccepteerd', org ? { organisatie: org.value, contractEuro: prijs.value } : {});
      });
      row.querySelector('[data-no]').addEventListener('click', () => beslisAanm(id, 'afgewezen'));
    });
    // de lopende lidmaatschapsbetalingen: na een akkoord loopt de bijdrage 12
    // maanden automatisch, met de 30%-foundationsplit (20% lokaal, 10% RTF).
    try {
      const b = await call('/aanmelding/betalingen', {});
      const eur = n => '€ ' + (Math.round(Number(n))).toLocaleString('nl-NL');
      if (b && b.aantalLeden) {
        el.insertAdjacentHTML('beforeend',
          '<div class="s-1n8k5z6">' +
          '<b class="s-1btm41d">'+b.aantalLeden+'</b> '+T('bo.aanmlopend','lopende lidmaatschap(pen), 12 maanden automatisch.')+'<br>' +
          T('bo.aanmnaarfound','Per jaar naar de RTFoundation')+': <b class="s-12itpbj">'+eur(b.totaal.foundation)+'</b> ('+
          T('bo.aanmlokaal','20% lokaal')+' '+eur(b.totaal.lokaal)+' &middot; '+T('bo.aanmrtf','10% RTF')+' '+eur(b.totaal.rtf)+')</div>');
      }
    } catch(e){}
    el.insertAdjacentHTML('beforeend', '<div id="lidmaatschappen"></div>');
    await loadLidmaatschappen(document.getElementById('lidmaatschappen'));
  }
  async function beslisAanm(id, besluit, velden){
    try { await call('/aanmelding/beslis', Object.assign({ id, besluit }, velden || {})); } catch(e){ alert(e.message); return; }
    loadAanmeldingen();
  }

  /* FOUNDATION: kijken mag op kantoor; besluiten blijft Boardroomwerk. */
  async function loadFoundationRegistraties(){
    const el=document.getElementById('foundationRegistraties');if(!el)return;
    let d;try{d=await call('/office/foundation/registraties');}catch(e){el.innerHTML='<div class="empty">Registraties niet beschikbaar.</div>';return;}
    const lijst=d.registraties||[];
    el.innerHTML=lijst.length?lijst.map(a=>{
      const eisen=(a.toelating&&a.toelating.eisen)||[];
      const klaar=e=>['geverifieerd','niet_van_toepassing'].includes(e.status)&&!(e.gecontroleerd&&e.gecontroleerd.geldigTot&&Date.parse(e.gecontroleerd.geldigTot)<Date.now());
      const open=eisen.filter(e=>!klaar(e));
      const controles=eisen.map(e=>'<div class="eis'+(klaar(e)?' ok':e.status==='afgekeurd'?' af':'')+'"><div class="sub"><b>'+(klaar(e)?'✓ ':'○ ')+escHtml(e.label)+'</b> · '+escHtml(e.status)+'</div>'+
        (a.status==='nieuw'&&!klaar(e)?'<button class="vbtn ok" data-frcheck="'+a.id+'" data-freis="'+e.id+'">Controleren</button> '+(e.magNietVanToepassing?'<button class="vbtn" data-frnvt="'+a.id+'" data-freis="'+e.id+'">N.v.t.</button>':''):'')+'</div>').join('');
      return '<div class="row"><div class="r1"><div><div class="nm">'+escHtml(a.naam)+' <span class="zacht">· '+escHtml(a.typeLabel)+' · '+escHtml(a.plaats)+'</span></div><div class="sub">'+escHtml(a.contactNaam)+' · '+escHtml(a.email)+(a.brin?' · BRIN '+escHtml(a.brin):'')+(a.registratieNummer?' · registratie '+escHtml(a.registratieNummer):'')+' · '+timeAgo(a.at)+'</div>'+controles+'</div>'+
        (a.status==='nieuw'?'<div class="knoprij">'+(open.length?'<span class="pill nieuw">'+open.length+' open</span>':'<button class="vbtn ok" data-frok="'+a.id+'">Goedkeuren</button>')+'<button class="vbtn" data-frno="'+a.id+'">Afwijzen</button></div>':'<span class="pill '+(a.status==='goedgekeurd'?'klaar':'bereiding')+'">'+escHtml(a.status)+'</span>')+'</div></div>';
    }).join(''):'<div class="empty">Geen registraties.</div>';
    el.querySelectorAll('[data-frcheck],[data-frnvt]').forEach(b=>b.addEventListener('click',async()=>{const nvt=b.hasAttribute('data-frnvt');const ref=prompt(nvt?'Waarom is dit aantoonbaar niet van toepassing?':'Welke officiële bron en uitkomst zijn gecontroleerd?');if(!ref||ref.trim().length<3)return;try{await call('/office/foundation/registratie/controle',{id:b.dataset.frcheck||b.dataset.frnvt,onderdeel:b.dataset.freis,uitkomst:nvt?'niet_van_toepassing':'geverifieerd',referentie:ref});loadFoundationRegistraties();}catch(e){alert(e.message);}}));
    el.querySelectorAll('[data-frok]').forEach(b=>b.addEventListener('click',async()=>{try{const r=await call('/office/foundation/registratie/besluit',{id:b.dataset.frok,action:'goedkeuren'});alert('Goedgekeurd'+(r.toegang?' · toegang is veilig per e-mail verstrekt.':'.'));loadFoundationRegistraties();}catch(e){alert(e.message);}}));
    el.querySelectorAll('[data-frno]').forEach(b=>b.addEventListener('click',async()=>{const reden=prompt('Waarom wordt deze registratie afgewezen?');if(!reden||reden.trim().length<3)return;try{await call('/office/foundation/registratie/besluit',{id:b.dataset.frno,action:'afwijzen',reden});loadFoundationRegistraties();}catch(e){alert(e.message);}}));
  }
