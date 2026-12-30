/* een asset herroepen binnen de bedenktijd */
    el.querySelectorAll('.js-asherroep').forEach(b => b.addEventListener('click', async () => {
      if (!window.confirm(T('as.herroepvraag','Herroepen binnen de bedenktijd? De volledige koopsom') + ' (' + eur(Number(b.dataset.p)) + ') ' + T('as.herroepvraag2','gaat terug naar de rekening waarmee u betaalde.'))) return;
      try { const r = await API.call('/api/asset/herroep', { ticketId: b.dataset.tid }); toast('↩ ' + r.let); renderAssets(); }
      catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('.js-asdoc').forEach(b => b.addEventListener('click', async () => {
      const uit = el.querySelector('[data-asdocuit="' + b.dataset.id + '"]');
      if (!uit) return;
      if (uit.style.display !== 'none'){ uit.style.display = 'none'; return; }
      try {
        const d = (await API.call('/api/asset/document', { assetId: b.dataset.id })).document;
        uit.innerHTML = '<b style="color:var(--txt);">' + esc(d.object) + '</b> · ' + esc(d.entiteit) + '<br>' +
          esc(d.gebruik) + '<br><b>Access:</b> ' + esc(d.smaken.access.aard) + '<br><b>Asset:</b> ' + esc(d.smaken.asset.aard) + '<br>' +
          esc(d.kosten.serviceFee) + '<br>' + esc(d.kosten.overdracht) + '<br><b>' + T('as.doc.uit','Uitstappen') + ':</b> ' + esc(d.uitstappen) + '<br><b>' + T('as.doc.bed','Bedenktijd') + ':</b> ' + esc(d.bedenktijd) + '<br><b>' + T('as.doc.risico','Risico') + ':</b> ' + esc(d.risico);
        uit.style.display = '';
      } catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('.js-asboek').forEach(b => b.addEventListener('click', async () => {
      const datum = (el.querySelector('[data-asdatum="' + b.dataset.id + '"]') || {}).value;
      if (!datum){ toast(T('as.kiesdag','Kies eerst een dag.')); return; }
      try { const r = await API.call('/api/asset/gebruik', { assetId: b.dataset.id, datum }); toast(datum + ' ' + T('as.vast','staat vast.') + ' ' + r.dagenTegoed + ' ' + T('as.dagenover','x 24 uur over dit jaar.')); renderAssets(); }
      catch(e){ toast(e.message); }
    }));
    el.querySelectorAll('.js-asuit').forEach(b => b.addEventListener('click', async () => {
      if (!window.confirm(T('as.uitvraag','Uitstappen? RTG betaalt de actuele ticketwaarde') + ' (' + eur(Number(b.dataset.w)) + ') ' + T('as.uitvraag2','uit en het ticket gaat terug in de pool.'))) return;
      try { const r = await API.call('/api/asset/uitstap', { ticketId: b.dataset.tid }); toast(r.soort === 'overdracht' ? T('as.uitok','Uitgestapt. De Tik van') + ' ' + eur(r.waarde) + ' ' + T('as.uitok2','staat in uw tegoed.')
        : T('as.uitwacht','Terugkoop aangevraagd. RTG betaalt u') + ' ' + eur(r.waarde) + ' ' + T('as.uitwacht2','uit, uiterlijk op') + ' ' + r.uiterlijk + '.'); renderAssets(); }
      catch(e){ toast(e.message); }
    }));
  }

  /* ---------- het brein van Rahul: geheugen en seintjes ----------
     Het gesprek zelf loopt via de gewone Rahul-chat op de AI-tab; deze
     kaart toont rustig wat hij weet (wisbaar) en wat hij zelf ziet. */
  let fluisterSyncAt = 0, fluisterBeurt = 0;
  async function renderFluister(){
    const el = $('#fluisterWrap'); if (!el) return;
    if (!fluisterWisHerstel) fluisterWisHerstel = maakFluisterWisHerstel(API);
    // twee keer tegelijk opgevraagd: alleen de laatste mag het scherm vullen
    const beurt = ++fluisterBeurt, oud = () => beurt !== fluisterBeurt;
    const herstel = fluisterWisHerstel, eigenaar = herstel.binding();
    if (!API.live){ herstel.reset(); el.innerHTML = ''; return; }
    // de inklap-laag deelt (alleen) de gebruikstellers, zodat Rahul leert
    if (window.FocusUI && Date.now() - fluisterSyncAt > 60000){
      fluisterSyncAt = Date.now();
      API.call('/api/fluister/focus', { scores: FocusUI.scores(), versie: FocusUI.versie() }).then(FocusUI.verwerk).catch(() => {});
    }
    let prof;
    try { prof = await API.call('/api/fluister/profiel'); } catch(e){
      if (!oud() && herstel.actueel(eigenaar)) { el.innerHTML = fluisterHerstelHtml(herstel.stand()); bindFluisterHerstel(el, herstel, eigenaar); }
      return;
    }
    // de voorspeller: RTG leert uw ritme en zet de beste verwachting klaar
    let vw = null;
    try { vw = await API.call('/api/voorspel'); } catch(e){}
    const v = vw && (vw.verwachtingen || [])[0];
    // synergie-pakketten: aanbod dat zaken samen hebben samengesteld
    let pk = [];
    try { pk = ((await API.call('/api/pakketten')).pakketten || []).slice(0, 2); } catch(e){}
    // sparren: gedachten die Rahul heeft geparkeerd om er op een rustig moment
    // op terug te komen
    let sparLijst = [];
    try { sparLijst = ((await API.call('/api/spar/lijst', {})).spar) || []; } catch(e){}
    if (oud() || !herstel.actueel(eigenaar)) return;
    el.innerHTML =
      fluisterHerstelHtml(herstel.stand()) +
      (v
        ? '<div class="live-start s-j0vkha">' +
            '<div class="lh">' + T('vs.h','Rahul verwacht') + '</div>' +
            '<div class="ld">' + esc(v.wat) + ' · ' + esc(v.waarom) + '. ' +
              T('vs.d','Klopt het niet, dan negeert u dit gewoon; Rahul leert vanzelf bij.') + '</div>' +
            '<button class="chip js-vsdoe h-mt50">' + T('vs.doe','Laat Rahul het klaarzetten') + '</button>' +
          '</div>'
        : '') +
      (pk.length
        ? '<div class="live-start s-j0vkha">' +
            '<div class="lh">' + T('pk.h','Pakketten van onze huizen') + '</div>' +
            pk.map(p => '<div class="h-mt45">' +
              '<div class="s-2txdhg"><b>' + esc(p.naam) + '</b> · € ' + (p.prijsCenten/100).toFixed(2).replace('.', ',') + '</div>' +
              '<div class="s-9uxsi">' + p.zaken.map(esc).join(' + ') +
                (p.omschrijving ? ' · ' + esc(p.omschrijving) : '') + '</div>' +
              '<button class="chip js-pkboek h-mt35" data-pk="' + esc(p.id) + '" data-pknaam="' + esc(p.naam) + '" data-pkprijs="' + p.prijsCenten + '">' + T('pk.boek','Boek dit pakket') + '</button></div>').join('') +
          '</div>'
        : '') +
      '<div class="live-start s-j0vkha">' +
        '<div class="lh" tabindex="-1" data-flkop>' + T('fl.h','Wat Rahul weet en ziet') + '</div>' +
        '<div class="ld">' + T('fl.d','Hij onthoudt wat u vertelt ("onthoud dat..."), leert van wat u gebruikt en regelt alles in de chat hieronder: zoeken, reserveren, bestellen en afrekenen, uw 24 uur, een Tik of betaalverzoek. Vraag "wat kun je" voor het hele overzicht; geld gaat nooit zonder uw "ja" de deur uit.') + '</div>' +
        ((prof.seintjes || []).length
          ? '<div class="s-b47pda">' +
              '<div class="s-1fp57vo">' + T('fl.sein','Rahul ziet') + '</div>' +
              prof.seintjes.map(x => '<div class="s-nqrzav">' + esc(x.icoon) + ' ' + esc(x.tekst) + '</div>').join('') + '</div>'
          : '') +
        (prof.weetjes.length
          ? '<div style="display:flex;gap:0.35rem;flex-wrap:wrap;margin-top:0.5rem;">' + prof.weetjes.map((w, i) =>
              '<span style="display:inline-flex;align-items:center;gap:0.35rem;border:1px solid var(--line);border-radius:0;padding:0.25rem 0.6rem;font-size:0.68rem;color:var(--txt);">' + esc(w.tekst) +
              '<button class="js-flweg s-sig8z1" data-i="' + i + '" aria-label="' + T('fl.weg','vergeet dit') + '">✕</button></span>').join('') + '</div>'
          : '<div class="s-2l133r">' + T('fl.leeg','Nog geen weetjes. Zeg bijvoorbeeld: "onthoud dat ik cava drink, nooit rode wijn".') + '</div>') +
        (prof.top.length ? '<div class="s-1udjibf">' + T('fl.top','Ik zie dat u het meest werkt met') + ': ' + prof.top.map(esc).join(', ') + '.</div>' : '') +
        // sparren: samen een idee beter maken; Rahul komt er op een rustig moment op terug
        sparBlokHtml(sparLijst) +
      '</div>';
    el.querySelectorAll('.js-flweg').forEach(b => b.addEventListener('click', async () => {
      if (!herstel.actueel(eigenaar) || herstel.stand().wacht || b.disabled) return;
      b.disabled = true;
      try { await API.call('/api/fluister/vergeet', { wat: Number(b.dataset.i), wisVersie: prof.wisVersie }); if (herstel.actueel(eigenaar)) await naarFluisterKop(); }
      catch(e){ if (herstel.actueel(eigenaar)) { if (herstel.vang(e, eigenaar)) await verversFluisterHerstel(herstel, eigenaar); else toast(e.message); } }
      finally { b.disabled = false; }
    }));
    bindFluisterHerstel(el, herstel, eigenaar);
    el.querySelectorAll('.js-vsdoe').forEach(b => b.addEventListener('click', () => {
      const tegel = document.querySelector('.os-app[data-tab="ai"]'); if (tegel) tegel.click();
      // `ask` bestond nooit; RTGVraag is de echte helper (app-main-27.js)
      if (window.RTGVraag) RTGVraag(v.vraag);
    }));
    bindSparBlok(el);
    el.querySelectorAll('.js-pkboek').forEach(b => b.addEventListener('click', async () => {
      const prijs = '€ ' + (Number(b.dataset.pkprijs)/100).toFixed(2).replace('.', ',');
      if (!window.confirm(T('pk.zeker','Pakket boeken voor') + ' ' + prijs + '? ' + T('pk.zeker2','Het bedrag gaat direct van uw RTG Pay-saldo.'))) return;
      try {
        await API.call('/api/pakket/koop', { id: b.dataset.pk, idem: RTGIdem('pk') });
        toast('' + T('pk.ok','Geboekt. De zaken weten ervan.'));
        renderFluister();
      } catch(e){ toast(e.message); }
    }));
  }

  /* ---------- de zorgvolle keten: zorgprofiel + wie kijkt mee ---------- */
