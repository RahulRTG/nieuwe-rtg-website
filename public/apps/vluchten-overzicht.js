(function (w) {
'use strict';
/* Mijn reizen als een geheel: per reis een nummer en een lijst met alles wat
   erbij hoort. Per dienst staat er of het vast ligt, wie het levert, wat u
   betaalt en wat u terugkrijgt. Daaronder uw reisverzekering, die op uw vraag
   zegt wat gedekt is. Dit scherm rekent niets; de server levert elke regel. */
w.RTGReisOverzicht = function (c) {
  const { esc, api, meld, datum, euro, knop, kaart, gevolgen, herlaad } = c;
  const klok = at => new Intl.DateTimeFormat(document.documentElement.lang || 'nl', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }).format(new Date(at));
  const VLAG = { vast: 'Vast', wacht: 'Wacht', 'let-op': 'Let op' };
  const tekst = t => '<span class="ds-lijst__tekst">' + t + '</span>';
  const wanneer = d => (d.at ? klok(d.at) : d.datum ? datum(d.datum) + (d.tijd ? ' ' + esc(d.tijd) : '') + (d.tot ? ' tot ' + datum(d.tot) : '') : '');
  const dienst = (d, i, j) => '<li class="ds-lijst__rij" data-dienst="' + d.signaal + '"><span></span><span><span class="ds-lijst__titel">' + VLAG[d.signaal] + ' · ' + esc(d.titel) + '</span>' + tekst([wanneer(d), esc(d.stand)].filter(Boolean).join(' · ')) +
    (d.anders || []).map((o, k) => knop('Vraag aan: ' + esc(o.titel) + (o.totaal ? ' · ' + euro(o.totaal) : ''), 'data-anders="' + [i, j, k].join('.') + '"')).join('') +
    '<details><summary class="ds-lijst__tekst">Bekijk geld en verantwoordelijkheid</summary>' + tekst('Levert dit: ' + esc(d.wie || 'u regelt dit zelf')) + (d.bedrag ? tekst('Prijs: ' + euro(d.bedrag) + (d.betaald ? ' · betaald: ' + euro(d.betaald) : ' · nog niets betaald')) : '') + (d.betaling ? tekst(esc(d.betaling)) : '') + (d.terug ? tekst(esc(d.terug)) : '') + '</details></span><span></span></li>';
  const reis = (r, i) => '<div data-reis="' + esc(r.orderId) + '"' + (r.heel ? ' data-heel="' + esc(r.heel.id) + '"' : '') + '>' + kaart('<p class="ds-label">Reisnummer ' + esc(r.reisnummer) + '</p><h3 class="ds-kaart__titel">' + esc(r.bestemming) + ' · ' + datum(r.datum) + '</h3>' +
    '<p class="ds-detail__status">' + (r.tel.letOp ? r.tel.letOp + ' vraagt uw aandacht · ' : '') + (r.tel.wacht ? r.tel.wacht + ' wacht op bevestiging · ' : '') + r.tel.vast + ' vast</p>' +
    '<p class="ds-meta">Alles samen ' + euro(r.bedrag) + ' · betaald ' + euro(r.betaald) + '</p><ul class="ds-lijst">' + r.diensten.map((d, j) => dienst(d, i, j)).join('') + '</ul>' +
    (r.heel && r.heel.pastNiet ? '<p class="ds-detail__status">Uw vlucht is verschoven. Uw vervoer staat nog op de oude tijd.</p>' + knop('Vervoer bijwerken', 'data-heel-bij', 'primair') : '') + '<div data-heel-uit></div><div data-polis-uit></div>') + '</div>';
  const los = r => '<div data-heel="' + esc(r.id) + '">' + kaart('<p class="ds-label">Niet afgerond</p><h3 class="ds-kaart__titel">' + esc(r.titel) + '</h3><p class="ds-meta">' + esc(r.uitleg) + '</p>' + knop('Afronden', 'data-heel-los', 'primair')) + '</div>';

  /* ---- de reisverzekering ---- */
  const KOSTEN = { vlucht: 'vlucht', rit: 'vervoer', verblijf: 'verblijf' };
  const optie = (o, laagst) => '<li class="ds-lijst__rij"><span></span><span><span class="ds-lijst__titel">' + (o.gekozen ? 'Gekozen · ' : '') + (o.richting === 'terug' ? 'Terug · ' : 'Heen · ') + esc(o.nummer || '') + ' ' + datum(o.datum) + ' ' + esc(o.tijd) + '</span>' + tekst('Extra kosten ' + euro(o.totaal) + ' (' + Object.keys(KOSTEN).filter(k => o.kosten[k]).map(k => KOSTEN[k] + ' ' + euro(o.kosten[k])).join(', ').replace(/^$/, 'geen') + ')') +
    (o.vergoed === undefined ? '' : tekst('Vergoed ' + euro(o.vergoed) + ' · u betaalt zelf ' + euro(o.zelf) + (laagst ? ' · laagste voor u' : ''))) + (o.zelfRegelen ? tekst(o.zelfRegelen + ' onderdeel moet u zelf regelen') : '') + '</span><span></span></li>';
  const REDEN = { geschrapt: 'uw vlucht is geschrapt', 'overstap-gemist': 'u mist een overstap', 'eigen-wens': 'u wilt zelf een andere vlucht' };
  /* Het laagste bedrag geldt per richting: heen en terug zijn geen alternatieven van elkaar. */
  const lijst = os => '<ul class="ds-lijst">' + os.map(o => { const zelfde = os.filter(x => x.richting === o.richting), min = Math.min(...zelfde.map(x => x.zelf)); return optie(o, zelfde.length > 1 && o.zelf === min && zelfde.filter(x => x.zelf === min).length === 1); }).join('') + '</ul>';
  const STAND = { open: 'Uw vraag ligt bij de verzekeraar', antwoord: 'Antwoord van uw verzekeraar', gekozen: 'U koos een voorgelegde vlucht', vervallen: 'Uw reis is veranderd; dit antwoord geldt niet meer' };
  const vraag = v => '<p class="ds-kaart__titel">' + STAND[v.stand] + '</p>' + (v.antwoord ? '<p>' + esc(v.antwoord.toelichting) + '</p><p class="ds-meta">Vergoedt hoogstens ' + euro(v.antwoord.max) + (v.antwoord.rechtstreeks ? '. Hij wil de zaken rechtstreeks betalen; in deze oefenversie gaat er nog geen geld over.' : '.') + '</p>' : '') + (v.stand === 'vervallen' ? '' : lijst(v.opties));
  const polis = p => kaart('<p class="ds-label">Reisverzekering</p><h3 class="ds-kaart__titel">' + esc(p.verzekeraar) + '</h3><p class="ds-meta">' + datum(p.van) + ' tot ' + datum(p.tot) + '</p>' + (p.status === 'uitgenodigd'
    ? '<p>Wil uw reisverzekering koppelen. Hij ziet dan alleen wat u hem zelf voorlegt.</p>' + knop('Koppel', 'data-pol-ja="' + esc(p.id) + '"', 'primair') + knop('Nee, dank u', 'data-pol-nee="' + esc(p.id) + '"') : knop('Ontkoppel', 'data-pol-nee="' + esc(p.id) + '"')));

  async function legVoor(uit, orderId) {
    let r; try { r = await api('/api/member/reispolis/vraag', { orderId }); } catch (e) { meld(e.message); return; }
    if (r.vraag) { herlaad(); return; }
    uit.innerHTML = '<p class="ds-kaart__titel">Dit sturen we naar ' + esc(r.verzekeraar) + '</p><p class="ds-meta">' + esc(r.deelt) + '</p><p class="ds-meta">Waarde van uw hele reis: ' + euro(r.waarde) + ' · reden: ' + REDEN[r.reden] + '</p>' + lijst(r.opties.map(o => Object.assign({}, o, { zelf: 0 }))) + knop('Akkoord, vraag het', 'data-pol-stuur', 'primair');
    uit.querySelector('[data-pol-stuur]').addEventListener('click', async e => { e.target.disabled = true;
      try { await api('/api/member/reispolis/vraag', { orderId, akkoord: true, versie: r.versie, controle: r.controle }); meld('Uw vraag is verstuurd.'); herlaad(); } catch (x) { meld(x.message); e.target.disabled = false; } });
  }

  async function toon(vak) {
    let r, p; try { [r, p] = await Promise.all([api('/api/member/reisoverzicht'), api('/api/member/reispolis')]); } catch (x) { meld(x.message); return; }
    const bij = p.polissen.filter(x => x.status !== 'losgekoppeld');
    vak.innerHTML = (r.reizen.length || r.open.length ? '<h2 class="ds-kaart__titel">Uw hele reis</h2><div class="ds-collectie__raster">' + r.reizen.map(reis).join('') + r.open.map(los).join('') + '</div>' : '') +
      (r.stil.length ? '<p class="ds-meta">Dit konden we nu niet lezen: ' + esc(r.stil.join(', ')) + '. De lijst is dus niet compleet.</p>' : '') + (bij.length ? '<div class="ds-collectie__raster" data-polissen>' + bij.map(polis).join('') + '</div>' : '');
    const gekoppeld = d => bij.some(x => x.status === 'gekoppeld' && x.van <= d && d <= x.tot);
    r.reizen.forEach(x => { const uit = vak.querySelector('[data-reis="' + x.orderId + '"] [data-polis-uit]'), v = p.vragen.find(y => y.orderId === x.orderId && STAND[y.stand]);
      uit.innerHTML = (v ? vraag(v) : '') + ((!v || v.stand === 'vervallen' || v.stand === 'gekozen') && gekoppeld(x.datum) ? knop('Andere vlucht nodig? Vraag wat gedekt is', 'data-pol-vraag') : '') + '<div data-pol-lijst></div>';
      const b = uit.querySelector('[data-pol-vraag]'); if (b) b.addEventListener('click', () => legVoor(uit.querySelector('[data-pol-lijst]'), x.orderId)); });
    vak.querySelectorAll('[data-pol-ja],[data-pol-nee]').forEach(b => b.addEventListener('click', async () => { const ja = !!b.dataset.polJa;
      try { await api('/api/member/reispolis/koppel', { id: b.dataset.polJa || b.dataset.polNee, ja }); meld(ja ? 'Uw reisverzekering is gekoppeld.' : 'Uw reisverzekering is niet gekoppeld.'); herlaad(); } catch (e) { meld(e.message); } }));
    vak.querySelectorAll('[data-anders]').forEach(b => b.addEventListener('click', async () => { const [i, j, k] = b.dataset.anders.split('.').map(Number), d = r.reizen[i].diensten[j]; b.disabled = true;
      try { await gevolgen.vraagAnders(d, d.anders[k]); meld('Aangevraagd; de zaak bevestigt.'); herlaad(); } catch (e) { meld(e.message); b.disabled = false; } }));
    vak.querySelectorAll('[data-heel]').forEach(x => {
      const id = x.dataset.heel, af = x.querySelector('[data-heel-los]'), werk = x.querySelector('[data-heel-bij]');
      if (af) af.addEventListener('click', async () => { af.disabled = true; try { await api('/api/mob/heelreis/loslaten', { id }); meld('Alles is losgelaten.'); herlaad(); } catch (e) { meld(e.message); af.disabled = false; } });
      if (werk) werk.addEventListener('click', async () => {
        let g; try { g = (await api('/api/mob/heelreis/bijwerken', { id })).gevolgen; } catch (e) { meld(e.message); return; }
        const uit = x.querySelector('[data-heel-uit]'); uit.innerHTML = gevolgen.html(Object.assign({ stil: [] }, g)) + knop('Akkoord, werk bij', 'data-heel-ja', 'primair');
        uit.querySelector('[data-heel-ja]').addEventListener('click', async () => { try { const a = await api('/api/mob/heelreis/bijwerken', { id, akkoord: g.bijkomend }); meld(a.mislukt.length ? 'Niet gelukt: ' + a.mislukt.join(' ') : 'Uw vervoer is bijgewerkt.'); herlaad(); } catch (e) { meld(e.message); } });
      });
    });
  }
  return { toon };
};
})(window);
