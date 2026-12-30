  /* ---------- de ledenprijsgarantie: het lid meldt vanaf zijn eigen bon ----------
     De voorwaarden beloven "meld het via de app". De betaalde prijs komt van de
     bestelling; het lid vult alleen in wat hij bij de zaak zelf zag. Zaak en
     RTG oordelen, er wordt niets vanzelf toegekend.
     Server: routes/member/prijsgarantie.js. */
  const prijsKnop = o => o.paid && !o.refunded && user && user.tier !== 'guest' && o.items.some(i => i.id && i.price > 0)
    ? '<button class="mo-code js-oprijs">' + T('pg.knop','Lagere prijs gezien') + '</button>' : '';
  function prijsUI(el, o){
    const acts = el.querySelector('.acts'), id = 'pg-' + o.ref;
    // na het ledenvoordeel op de bon; de server rekent hetzelfde (vanDeBon)
    const som = o.items.reduce((n, i) => n + i.price * i.qty, 0), betaald = i => i.price * Math.max(0, 1 - (o.regieKorting || 0) / som);
    acts.innerHTML = '<form class="s-186m9vs">' +
      '<div class="s-oqfvs0">' + T('pg.uitleg','Was dit bij de zaak zelf goedkoper? Dan zetten wij het verschil recht zodra de zaak of RTG u gelijk geeft.') + '</div>' +
      '<div class="h-mt50"><label class="sub2" for="' + id + '-r">' + T('pg.wat','Waar gaat het om?') + '</label>' +
      '<select class="st-in s-186m9vs" id="' + id + '-r">' + o.items.filter(i => i.id && i.price > 0).map(i => '<option value="' + escT(i.id) + '">' + escT(i.name) + '</option>').join('') + '</select>' +
      '<div class="sub2" id="' + id + '-u" aria-live="polite"></div></div>' +
      '<div class="h-mt50"><label class="sub2" for="' + id + '-p">' + T('pg.prijs','De prijs die u zag (per stuk, in euro)') + '</label>' +
      '<input class="st-in s-186m9vs" id="' + id + '-p" inputmode="decimal" autocomplete="off" required></div>' +
      '<div class="h-mt50"><label class="sub2" for="' + id + '-b">' + T('pg.waar','Waar en wanneer zag u die prijs?') + '</label>' +
      '<input class="st-in s-186m9vs" id="' + id + '-b" maxlength="500" required></div>' +
      '<div class="acts h-mt50"><button class="mo-pay" type="submit">' + T('pg.stuur','Stuur melding') + '</button>' +
      '<button class="mo-code js-pgdicht" type="button">' + T('pg.dicht','Sluit') + '</button></div></form>';
    const f = acts.querySelector('form'), v = s => document.getElementById(id + s);
    const toonBetaald = () => { const i = o.items.find(x => x.id === v('-r').value);
      v('-u').textContent = T('pg.betaald','U betaalde') + ' ' + eur(betaald(i)) + (i.qty > 1 ? ' ' + T('pg.perstuk','per stuk') : ''); };
    v('-r').addEventListener('change', toonBetaald); toonBetaald(); v('-r').focus();
    acts.querySelector('.js-pgdicht').addEventListener('click', () => renderTerPlaatse());
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const knop = f.querySelector('[type=submit]'); knop.disabled = true;
      try {
        const d = await API.call('/api/member/prijsgarantie/meld', { ref: o.ref, regel: v('-r').value, gezien: v('-p').value.trim().replace(',', '.'), bewijs: v('-b').value });
        toast(d.al ? T('pg.al','Hierover loopt al een melding.') : T('pg.klaar','Uw melding staat bij de zaak.'));
        renderTerPlaatse();
      } catch(x){ knop.disabled = false; toast(x.message); }
    });
  }
  async function laadPrijsmeldingen(){
    const el = $('#prijsMeldingen'); if (!el || !API.live || !user) return;
    let rij = [];
    try { rij = (await API.call('/api/member/prijsgarantie', {})).meldingen || []; }
    catch(e){ if (user.tier !== 'guest') el.innerHTML = '<div class="sub2">' + T('pg.fout','Uw prijsmeldingen zijn nu niet te laden.') + '</div>'; return; }
    const stand = m => ({ GEMELD: T('pg.s.gemeld','wacht op de zaak'), ERKEND: T('pg.s.erkend','u krijgt gelijk, RTG zet het recht'),
      BETWIST: T('pg.s.betwist','de zaak is het er niet mee eens, RTG beslist'), AFGEWEZEN: T('pg.s.af','afgewezen'),
      RECHTGEZET: m.uitbetaald ? T('pg.s.betaald','staat op uw RTG-tegoed') : T('pg.s.recht','goedgekeurd, wordt overgemaakt') }[m.status] || m.status);
    el.innerHTML = !rij.length ? '' : '<div class="sec-label">' + T('pg.mijn','Mijn prijsmeldingen') + '</div>' + rij.slice(0, 10).map(m =>
      '<div class="myorder" data-pgid="' + escT(m.id) + '"><div class="r1"><div><div class="nm">' + escT(m.zaak) + '</div>' +
      '<div class="sub2">' + escT(m.omschrijving) + ' \u00B7 ' + timeAgo(m.at) + '</div></div><div class="amt">' + eur(m.verschil) + '</div></div>' +
      '<div class="sub2">' + stand(m) + (m.reden && ['BETWIST','AFGEWEZEN'].includes(m.status) ? ': ' + escT(m.reden) : '') + '</div></div>').join('');
  }

