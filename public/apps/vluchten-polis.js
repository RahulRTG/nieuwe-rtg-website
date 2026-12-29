(function (w) {
'use strict';
/* Uw reisverzekering bij Mijn reizen. U ziet eerst precies wat er naar de
   verzekeraar gaat, ook wat RTG niet weet, en pas na uw akkoord gaat het weg.
   Daarna staat hier per voorgelegde vlucht wat hij vergoedt. Kiest u er een, dan
   blijft alleen die staan, met de kosten die u echt maakte. Dit scherm rekent
   niets; wat gedekt is zegt de verzekeraar. */
w.RTGReisPolis = function (c) {
  const { esc, api, meld, datum, euro, knop, kaart, ververs } = c;
  const tekst = t => '<span class="ds-lijst__tekst">' + t + '</span>';
  const KOSTEN = { vlucht: 'vlucht', rit: 'vervoer', verblijf: 'verblijf' }, DELEN = Object.keys(KOSTEN);
  const bedragen = van => DELEN.filter(k => van[k]).map(k => KOSTEN[k] + ' ' + euro(van[k])).join(', ');
  const onbekend = o => DELEN.filter(k => o.kosten[k] === null).map(k => KOSTEN[k]);
  const optie = (o, laagst) => { const weg = onbekend(o), minder = bedragen(o.goedkoper);
    return '<li class="ds-lijst__rij"><span></span><span><span class="ds-lijst__titel">' + (o.gekozen ? 'Gekozen · ' : '') + (o.richting === 'terug' ? 'Terug · ' : 'Heen · ') + esc(o.nummer || '') + ' ' + datum(o.datum) + ' ' + esc(o.tijd) + (o.nlTijd ? ' (NL-tijd)' : '') + '</span>' +
      tekst('Extra kosten ' + euro(o.totaal) + ' (' + (bedragen(o.kosten) || 'geen') + ')') + (weg.length ? tekst('Onbekend en niet meegeteld: ' + weg.join(' en ')) : '') + (minder ? tekst('Wordt goedkoper: ' + minder + '. Dat is er niet afgetrokken.') : '') +
      (o.vergoed === undefined ? '' : tekst('Vergoed ' + euro(o.vergoed) + ' · u betaalt zelf ' + euro(o.zelf) + (weg.length ? ' plus wat onbekend is' : laagst ? ' · laagste voor u' : ''))) + (o.zelfRegelen ? tekst(o.zelfRegelen + (o.zelfRegelen === 1 ? ' onderdeel moet' : ' onderdelen moet') + ' u zelf regelen; die kosten kennen we niet') : '') + '</span><span></span></li>'; };
  /* Het laagste bedrag geldt per richting: heen en terug zijn geen alternatieven
     van elkaar. Is er iets onbekend of moet u zelf iets regelen, dan weten we niet
     welke het laagst is. */
  const lijst = os => '<ul class="ds-lijst">' + os.map(o => { const zelfde = os.filter(x => x.richting === o.richting && x.vergoed !== undefined), min = Math.min(...zelfde.map(x => x.zelf));
    return optie(o, zelfde.length > 1 && o.zelf === min && zelfde.filter(x => x.zelf === min).length === 1 && !zelfde.some(x => onbekend(x).length || x.zelfRegelen)); }).join('') + '</ul>' +
    [...new Set(os.map(o => o.bron))].map(b => '<p class="ds-meta">Deze bedragen komen uit ' + esc(b) + '.</p>').join('');
  const REDEN = { geschrapt: 'uw vlucht is geschrapt', 'overstap-gemist': 'u mist een overstap', 'terugreis-gemist': 'u landt te laat voor uw terugreis', 'eigen-wens': 'u wilt zelf een andere vlucht' };
  /* Wat er mist staat erbij; alleen een complete som heet de waarde van uw hele reis. */
  const waarde = r => { const mist = r.waardeMist.length; return r.waarde === null ? 'De waarde van uw hele reis is nu niet bekend.'
    : (mist ? 'Waarde van uw reis, voor zover bekend: ' : 'Waarde van uw hele reis: ') + euro(r.waarde) + ' (uit ' + esc(r.waardeBron) + ').' + (mist ? ' Niet meegeteld: ' + esc(r.waardeMist.join(', ')) + '.' : ''); };

  const STAND = { open: 'Uw vraag ligt bij de verzekeraar', antwoord: 'Antwoord van uw verzekeraar', gekozen: 'U koos een voorgelegde vlucht', vervallen: 'Uw reis of de prijs is veranderd; deze vraag geldt niet meer' };
  const vraag = v => '<p class="ds-kaart__titel">' + STAND[v.stand] + '</p>' + (v.antwoord ? '<p>' + esc(v.antwoord.toelichting) + '</p><p class="ds-meta">Vergoedt hoogstens ' + euro(v.antwoord.max) + (v.antwoord.rechtstreeks ? '. Hij wil de zaken rechtstreeks betalen; in deze oefenversie gaat er nog geen geld over.' : '.') + '</p>' : '') +
    (v.stand === 'vervallen' ? '' : lijst(v.stand === 'gekozen' ? v.opties.filter(o => o.gekozen) : v.opties));
  const polis = p => kaart('<p class="ds-label">Reisverzekering</p><h3 class="ds-kaart__titel">' + esc(p.verzekeraar) + '</h3><p class="ds-meta">' + datum(p.van) + ' tot ' + datum(p.tot) + '</p>' + (p.status === 'uitgenodigd'
    ? '<p>Wil uw reisverzekering koppelen. Hij ziet wat u hem zelf voorlegt. Daarna ziet hij ook welke van die vluchten u kiest, en dat uw reis is veranderd of geannuleerd.</p>' + knop('Koppel', 'data-pol-ja="' + esc(p.id) + '"', 'primair') + knop('Nee, dank u', 'data-pol-nee="' + esc(p.id) + '"') : knop('Ontkoppel', 'data-pol-nee="' + esc(p.id) + '"')));
  const levend = p => p.polissen.filter(x => x.status !== 'losgekoppeld');
  const kaarten = p => (levend(p).length ? '<div class="ds-collectie__raster" data-polissen>' + levend(p).map(polis).join('') + '</div>' : '');

  async function legVoor(uit, orderId) {
    let r; try { r = await api('/api/member/reispolis/vraag', { orderId }); } catch (e) { meld(e.message); return; }
    if (r.vraag) { meld('Er is niets veranderd sinds uw vraag.'); ververs('mijn'); return; }
    uit.innerHTML = '<p class="ds-kaart__titel">Dit sturen we naar ' + esc(r.verzekeraar) + '</p><p class="ds-meta">' + esc(r.deelt) + '</p><p class="ds-meta">' + waarde(r) + ' Reden: ' + REDEN[r.reden] + '.</p>' + lijst(r.opties) + (r.vorige ? '<p class="ds-meta">Stuurt u dit, dan vervalt uw vorige vraag, ook als daar al een antwoord op is.</p>' : '') + knop('Akkoord, vraag het', 'data-pol-stuur', 'primair');
    uit.querySelector('[data-pol-stuur]').addEventListener('click', async e => { e.target.disabled = true;
      try { await api('/api/member/reispolis/vraag', { orderId, akkoord: true, versie: r.versie, controle: r.controle }); meld('Uw vraag is verstuurd.'); ververs('mijn'); } catch (x) { meld(x.message); e.target.disabled = false; } });
  }
  /* Per reis wat nog geldt, en anders de laatste vraag die verviel. */
  function hang(vak, reizen, p) {
    const gekoppeld = d => levend(p).some(x => x.status === 'gekoppeld' && x.van <= d && d <= x.tot);
    reizen.forEach(x => { const uit = vak.querySelector('[data-reis="' + x.orderId + '"] [data-polis-uit]'), alle = p.vragen.filter(y => y.orderId === x.orderId && STAND[y.stand]), geldig = alle.filter(y => y.stand !== 'vervallen');
      const loopt = geldig.some(y => y.stand !== 'gekozen');
      uit.innerHTML = (geldig.length ? geldig : alle.slice(0, 1)).map(vraag).join('') + (gekoppeld(x.datum) ? knop(loopt ? 'Is er iets veranderd? Vraag het opnieuw' : 'Andere vlucht nodig? Vraag wat gedekt is', 'data-pol-vraag') : '') + '<div data-pol-lijst></div>';
      const b = uit.querySelector('[data-pol-vraag]'); if (b) b.addEventListener('click', () => legVoor(uit.querySelector('[data-pol-lijst]'), x.orderId)); });
    vak.querySelectorAll('[data-pol-ja],[data-pol-nee]').forEach(b => b.addEventListener('click', async () => { const ja = !!b.dataset.polJa;
      try { await api('/api/member/reispolis/koppel', { id: b.dataset.polJa || b.dataset.polNee, ja }); meld(ja ? 'Uw reisverzekering is gekoppeld.' : 'Uw reisverzekering is niet gekoppeld.'); ververs('mijn'); } catch (e) { meld(e.message); } }));
  }
  return { kaarten, hang };
};
})(window);
