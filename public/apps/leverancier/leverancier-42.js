/* de inkoop-AI: wat is er nodig bij deze groothandel */
    const box = $('#inkai-'+code); if (box) box.innerHTML = '<p class="sub">'+T('ink.aidenkt','De AI kijkt naar uw verkoop en mise-en-place…')+'</p>';
    try {
      const v = await API.call('/supplier/inkoop/ai', { groothandelCode: code }), sleutel = RTGId('inkoop-ai');
      inkVoorstel = v;
      if (!box) return;
      if (!v.regels.length){ box.innerHTML = '<p class="sub">'+esc(v.uitleg)+'</p>'; return; }
      box.innerHTML = '<div class="s-1ej7ge6">'+
        '<div class="sub" style="margin-bottom:0.35rem;">'+esc(v.uitleg)+'</div>'+
        v.regels.map(r=>'<div class="sub">'+r.aantal+'× '+esc(r.naam)+' · '+eur(r.prijs)+' <span style="opacity:0.7;">('+esc(r.reden)+')</span></div>').join('')+
        '<button class="js-inkaiok s-14rskzv" data-code="'+code+'">'+T('ink.aibevestig','Bijbestelling plaatsen')+'</button></div>';
      box.querySelector('.js-inkaiok').addEventListener('click', async () => {
        try { inkKlaar(await API.call('/supplier/inkoop/ai-bevestig', { groothandelCode: code, idem: sleutel, regels: v.regels.map(r=>({productId:r.productId, aantal:r.aantal})) }), T('ink.aiok','Bijbestelling geplaatst.')); } catch(e){ toast(e.message); }
      });
    } catch(e){ if (box) box.innerHTML = '<p class="sub">'+esc(e.message)+'</p>'; }
  }

  // ---- rondom een inkooporder: akkoord, annuleren en keuren (server/kern/groothandel/leverlus.js) ----
  let inkIdem = { vorm: null, sleutel: null };
  // een sleutel per samengestelde bestelling: een tweede tik is dezelfde bestelling
  function inkSleutel(code, regels){
    const vorm = code + JSON.stringify(regels);
    if (inkIdem.vorm !== vorm) inkIdem = { vorm, sleutel: RTGId('inkoop') };
    return inkIdem.sleutel;
  }
  function inkKlaar(r, tekst){
    inkIdem = { vorm: null, sleutel: null };
    toast(r.order && r.order.status === 'wacht-akkoord' ? T('ink.wacht','Uw manager moet deze bestelling eerst goedkeuren.') : tekst);
    renderInkoop();
  }
  const KEUR_ST = { gemeld: 'afgekeurd, wacht op de groothandel', erkend: 'afkeuring erkend', betwist: 'afkeuring niet erkend' };
  function keurTekst(k){
    return '<div class="sub">'+T('ink.keur.'+k.status, KEUR_ST[k.status])+' · '+eur(k.bedrag)+' · '+k.regels.map(r=>r.aantal+'× '+esc(r.naam)).join(', ')+'</div>'+
      '<div class="sub">'+esc(k.reden)+(k.antwoord?' · '+T('ink.antwoord','antwoord')+': '+esc(k.antwoord):'')+'</div>';
  }
  function inkActies(o, manager){
    const knop = (doe, tekst, soort) => '<button class="obtn'+(soort||'')+'" data-ink="'+doe+'">'+tekst+'</button> ';
    let h = o.keuring ? keurTekst(o.keuring) : '', k = '';
    if (o.akkoord && o.akkoord.status === 'wacht') h += '<div class="sub">'+esc(o.akkoord.door)+' · '+T('ink.wachtop','wacht op akkoord van een manager')+'</div>';
    if (o.akkoord && o.akkoord.status === 'geweigerd') h += '<div class="sub">'+T('ink.nietakkoord','Niet goedgekeurd')+(o.akkoord.toelichting?': '+esc(o.akkoord.toelichting):'')+'</div>';
    if (o.status === 'wacht-akkoord' && manager) k += knop('ja', T('ink.ja','Goedkeuren'), ' primary') + knop('nee', T('ink.nee','Niet goedkeuren'), ' warn');
    if (o.status === 'aangevraagd' || (o.status === 'wacht-akkoord' && !manager)) k += knop('weg', T('ink.annuleer','Annuleer'), ' warn');
    if (o.status === 'geleverd' && !o.keuring) k += knop('keur', T('ink.afkeuren','Levering afkeuren'));
    return h + (k ? '<div class="h-mt50">'+k+'</div>' : '') + '<div data-inkvorm></div>';
  }
  function inkGrens(centen){
    return '<div class="st-sec">'+T('ink.grens','Akkoord op inkoop')+'</div><div class="row-gap"><input id="inkGrens" class="st-in h-flex1" type="number" min="0" inputmode="decimal" aria-label="'+T('ink.grens2','Akkoord nodig vanaf (€)')+'" placeholder="'+T('ink.grens2','Akkoord nodig vanaf (€)')+'" value="'+(centen?centen/100:'')+'">'+
      '<button class="obtn" id="inkGrensZet">'+T('gh.opslaan','Opslaan')+'</button></div><p class="sub">'+T('ink.grens3','Bestelt een medewerker voor dit bedrag of meer, dan keurt een manager het eerst goed. Leeg is geen grens.')+'</p>';
  }
  function inkKeurVorm(o, el, doe){
    el.innerHTML = '<p class="sub">'+T('ink.keuruitleg','Vul in hoeveel u van elk product afkeurt.')+'</p>'+
      o.regels.map((r,i) => '<div class="s-14xlsom"><div class="h-flex1">'+esc(r.naam)+' <span class="sub">('+r.aantal+')</span></div><input class="st-in s-j8gmo9" type="number" min="0" max="'+r.aantal+'" data-keurregel="'+i+'" aria-label="'+esc(r.naam)+'" placeholder="0"></div>').join('')+
      '<input class="st-in" data-keurreden maxlength="300" aria-label="'+T('ink.keurreden','Wat is er mis?')+'" placeholder="'+T('ink.keurreden','Wat is er mis?')+'"> <button class="obtn primary" data-keurstuur>'+T('ink.keurstuur','Stuur naar de groothandel')+'</button>';
    el.querySelector('[data-keurstuur]').addEventListener('click', () => doe('/supplier/inkoop/keur', { reden: el.querySelector('[data-keurreden]').value,
      regels: [...el.querySelectorAll('[data-keurregel]')].map(x => ({ regel: Number(x.dataset.keurregel), aantal: Number(x.value)||0 })) }, T('ink.gekeurd','De groothandel heeft bericht.')));
  }
  function inkBind(el, mijn){
    el.querySelectorAll('[data-inkorder]').forEach(rij => {
      const o = mijn.bestellingen.find(x => x.ref === rij.dataset.inkorder); if (!o) return;
      const doe = async (pad, body, tekst) => { try { await API.call(pad, { ref: o.ref, ...body }); toast(tekst); renderInkoop(); } catch(e){ toast(e.message); } };
      rij.querySelectorAll('[data-ink]').forEach(b => b.addEventListener('click', () => {
        const wat = b.dataset.ink;
        if (wat === 'weg') doe('/supplier/inkoop/annuleer', {}, T('ink.geannuleerd','Bestelling geannuleerd.'));
        if (wat === 'ja') doe('/supplier/inkoop/akkoord', { akkoord: true }, T('ink.goed','Goedgekeurd en verstuurd.'));
        if (wat === 'nee'){ const t = prompt(T('ink.neewaarom','Waarom niet? (mag leeg)')); if (t !== null) doe('/supplier/inkoop/akkoord', { akkoord: false, toelichting: t }, T('ink.afgewezen','Niet goedgekeurd.')); }
        if (wat === 'keur') inkKeurVorm(o, rij.querySelector('[data-inkvorm]'), doe);
      }));
    });
    const g = el.querySelector('#inkGrensZet'); if (g) g.addEventListener('click', async () => {
      try { await API.call('/supplier/mob/beleid', { zet: true, inkoopVanaf: Math.round((Number(el.querySelector('#inkGrens').value)||0)*100) }); toast(T('ink.grensok','Opgeslagen.')); renderInkoop(); } catch(e){ toast(e.message); }
    });
  }
  // de kant van de groothandel: erkennen of niet
  function ghKeuring(o){
    if (!o.keuring) return '';
    return keurTekst(o.keuring) + (o.keuring.status === 'gemeld' && actor().manager ? '<div class="h-mt50">'+
      '<button class="obtn primary" data-ghkeur="ja" data-ref="'+esc(o.ref)+'">'+T('gh.keurja','Erkennen')+'</button> '+
      '<button class="obtn" data-ghkeur="terug" data-ref="'+esc(o.ref)+'">'+T('gh.keurterug','Erkennen, terug in voorraad')+'</button> '+
      '<button class="obtn warn" data-ghkeur="nee" data-ref="'+esc(o.ref)+'">'+T('gh.keurnee','Niet erkennen')+'</button></div>' : '');
  }
  async function ghKeurAntwoord(b){
    const wat = b.dataset.ghkeur, body = { ref: b.dataset.ref, erkend: wat !== 'nee', terugInVoorraad: wat === 'terug' };
    if (wat === 'nee'){ body.antwoord = prompt(T('gh.keurwaarom','Waarom erkent u dit niet? De koper leest dit.')); if (!body.antwoord) return; }
    try { await API.call('/supplier/groothandel/keuring', body); toast(T('gh.keurok','De koper heeft bericht.')); renderGroothandel(); } catch(e){ toast(e.message); }
  }

