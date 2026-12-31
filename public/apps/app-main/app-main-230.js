  /* ---------- ledenprijsgarantie: melden dat de zaak het zelf goedkoper aanbiedt ----------
     De voorwaarden beloven deze knop. Wat u betaalde leest de server van de bon;
     hier vult u alleen in wat u bij de zaak zelf zag. */
  let prijsMeldingen = [];
  const PM_STAND = () => ({
    GEMELD: T('pg.st.gemeld','De zaak kijkt ernaar'),
    BETWIST: T('pg.st.betwist','De zaak is het er niet mee eens; RTG beoordeelt het'),
    ERKEND: T('pg.st.erkend','U krijgt gelijk; het verschil wordt rechtgezet'),
    GOEDGEKEURD: T('pg.st.goed','Goedgekeurd; het bedrag staat op uw saldo zodra de zaak het heeft betaald'),
    VERVALLEN: T('pg.st.vervallen','Vervallen: uw bestelling is teruggestort'),
    RECHTGEZET: T('pg.st.recht','Rechtgezet op uw RTG Pay-saldo'),
    AFGEWEZEN: T('pg.st.af','Afgewezen')
  });
  const pmBedrag = n => new Intl.NumberFormat(document.documentElement.lang || undefined, { style:'currency', currency:'EUR' }).format(n);
  /* Op elke betaalde bon; hetzelfde product twee keer melden weigert de server. */
  /* Een klacht dient een lid in bij Mijn Mall; daar staat ook wat er met de vorige gebeurde. */
  function klachtKnop(b){
    const soort = b.kind === 'ticket' ? 'ticket' : b.service ? 'boeking' : 'order';
    return '<a class="mo-code" href="/apps/mijnmall.html?klachtover=' + soort + ':' + encodeURIComponent(b.ref) + '#bestellingen">' + T('kl.knop','Klacht') + '</a>';
  }
  function prijsKnop(b){
    return b.paid && !b.refunded && b.status !== 'geannuleerd'
      ? '<button class="mo-code js-pgmeld" data-pgref="' + escT(b.ref) + '">' + T('pg.knop','Goedkoper gezien?') + '</button>' + klachtKnop(b) : klachtKnop(b);
  }
  function koppelPrijsKnoppen(wrap, bonnen){
    wrap.querySelectorAll('.js-pgmeld').forEach(k => k.addEventListener('click', () =>
      prijsForm(k.closest('.myorder'), bonnen.find(b => b.ref === k.dataset.pgref))));
  }
  function prijsForm(el, b){
    const items = b.items || [];
    const acts = el.querySelector('.acts');
    acts.innerHTML = '<form class="grow-min js-pgform">' +
      '<p class="sub2">' + T('pg.uitleg','Zag u bij de zaak zelf een lagere prijs voor hetzelfde? Meld het, dan kijkt de zaak ernaar.') + '</p>' +
      (items.length > 1 ? '<div class="bz-veld"><label for="pgWat">' + T('pg.wat','Welk product') + '</label><div class="live-dest-row"><select id="pgWat" name="itemId">' +
        items.map(i => '<option value="' + escT(i.id) + '">' + escT(i.name) + ' · ' + pmBedrag(i.price) + '</option>').join('') + '</select></div></div>' : '') +
      '<div class="bz-veld"><label for="pgPrijs">' + T('pg.prijs','Prijs die u zag, per stuk (€)') + '</label><input id="pgPrijs" name="gezien" inputmode="decimal" autocomplete="off" required></div>' +
      '<div class="bz-veld"><label for="pgWaar">' + T('pg.waar','Waar en wanneer zag u die prijs?') + '</label><input id="pgWaar" name="bewijs" maxlength="300" autocomplete="off" required></div>' +
      '<div class="acts"><button class="mo-pay" type="submit">' + T('pg.stuur','Meld deze prijs') + '</button>' +
      '<button class="mo-code js-pgniet" type="button">' + T('pg.niet','Niet nu') + '</button></div></form>';
    const f = acts.querySelector('.js-pgform');
    acts.querySelector('.js-pgniet').addEventListener('click', () => renderTerPlaatse());
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const stuur = f.querySelector('[type=submit]');
      stuur.disabled = true;
      try {
        await API.call('/member/prijsgarantie/meld', { ref: b.ref,
          itemId: f.itemId ? f.itemId.value : (items[0] && items[0].id),
          gezien: Number(f.gezien.value.trim().replace(',', '.')), bewijs: f.bewijs.value.trim() });
        toast(T('pg.dank','Gemeld. U hoort het zodra de zaak heeft gereageerd.'));
        renderTerPlaatse();
      } catch(err){ stuur.disabled = false; toast(err.message); }
    });
    f.gezien.focus();
  }
  async function renderPrijsMeldingen(){
    const wrap = $('#prijsMeldingen'); if (!wrap) return;
    try { prijsMeldingen = (await API.call('/member/prijsgarantie')).meldingen || []; } catch(e){ prijsMeldingen = []; }
    /* Is alles op een bon al gemeld, dan is de knop een dode knop. */
    document.querySelectorAll('#myOrders .js-pgmeld, #afsprakenList .js-pgmeld').forEach(k => {
      const o = myOrders.find(x => x.ref === k.dataset.pgref);
      if (prijsMeldingen.filter(m => m.ref === k.dataset.pgref).length >= ((o && o.items || [1]).length)) k.remove();
    });
    const stand = PM_STAND();
    wrap.innerHTML = prijsMeldingen.length ? '<div class="sec-label">' + T('pg.mijn','Mijn prijsmeldingen') + '</div>' +
      prijsMeldingen.map(m => '<div class="myorder" data-pm="' + escT(m.id) + '"><div class="r1"><div><div class="nm">' + escT(m.zaak) + '</div>' +
        '<div class="sub2">' + escT(m.omschrijving) + (m.aantal > 1 ? ' · ' + m.aantal + '×' : '') + ' · ' + timeAgo(m.at) + '</div></div>' +
        '<div class="amt">' + pmBedrag(m.verschil) + '</div></div>' +
        '<div class="sub2">' + (stand[m.status === 'RECHTGEZET' && !m.verrekend ? 'GOEDGEKEURD' : m.status] || escT(m.status)) +
        (m.reden ? ': ' + escT(m.reden) : '') + '</div></div>').join('') : '';
  }
