(function (w) {
'use strict';
/* Mijn reizen als een geheel: per reis een nummer en een lijst met alles wat
   erbij hoort. Per dienst staat er of het vast ligt, wie het levert, wat u
   betaalt en wat u terugkrijgt. Daaronder uw reisverzekering, die op uw vraag
   zegt wat gedekt is. Dit scherm rekent niets; de server levert elke regel. */
w.RTGReisOverzicht = function (c) {
  const { esc, api, meld, datum, euro, knop, kaart, gevolgen, ververs } = c;
  const POLIS = w.RTGReisPolis(c);
  const klok = at => new Intl.DateTimeFormat(document.documentElement.lang || 'nl', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }).format(new Date(at)) + ' (NL-tijd)';
  const VLAG = { vast: 'Vast', wacht: 'Wacht', 'let-op': 'Let op', zelf: 'Regelt u zelf' };
  const tekst = t => '<span class="ds-lijst__tekst">' + t + '</span>';
  const wanneer = d => (d.at ? klok(d.at) : d.datum ? datum(d.datum) + (d.tijd ? ' ' + esc(d.tijd) + (d.nlTijd ? ' (NL-tijd)' : '') : '') + (d.tot ? ' tot ' + datum(d.tot) : '') : '');
  const dienst = (d, i, j) => '<li class="ds-lijst__rij" data-dienst="' + d.signaal + '"><span></span><span><span class="ds-lijst__titel">' + VLAG[d.signaal] + ' · ' + esc(d.titel) + '</span>' + tekst([wanneer(d), esc(d.stand)].filter(Boolean).join(' · ')) + (d.uitleg ? tekst(esc(d.uitleg)) : '') +
    (d.anders || []).map((o, k) => knop('Vraag aan: ' + esc(o.titel) + (o.totaal ? ' · ' + euro(o.totaal) : ''), 'data-anders="' + [i, j, k].join('.') + '"')).join('') +
    '<details><summary class="ds-lijst__tekst">Bekijk geld en verantwoordelijkheid</summary>' + tekst('Levert dit: ' + esc(d.wie || 'u regelt dit zelf')) + (d.bedrag ? tekst('Prijs: ' + euro(d.bedrag) + (d.betaald ? ' · betaald: ' + euro(d.betaald) : ' · nog niets betaald')) : '') + (d.betaling ? tekst(esc(d.betaling)) : '') + (d.terug ? tekst(esc(d.terug)) : '') + '</details></span><span></span></li>';
  const reis = (r, i) => '<div data-reis="' + esc(r.orderId) + '"' + (r.heel ? ' data-heel="' + esc(r.heel.id) + '"' : '') + '>' + kaart('<p class="ds-label">Reisnummer ' + esc(r.reisnummer) + '</p><h3 class="ds-kaart__titel">' + esc(r.bestemming) + ' · ' + datum(r.datum) + '</h3>' +
    '<p class="ds-detail__status">' + (r.tel.letOp ? r.tel.letOp + ' vraagt uw aandacht · ' : '') + (r.tel.wacht ? r.tel.wacht + ' wacht op bevestiging · ' : '') + (r.tel.zelf ? r.tel.zelf + ' regelt u zelf · ' : '') + r.tel.vast + ' vast</p>' +
    '<p class="ds-meta">Alles samen ' + euro(r.bedrag) + ' · betaald ' + euro(r.betaald) + (r.zonderBedrag ? '. Van ' + r.zonderBedrag + (r.zonderBedrag === 1 ? ' onderdeel' : ' onderdelen') + ' kennen we de prijs nog niet.' : '') + '</p><ul class="ds-lijst">' + r.diensten.map((d, j) => dienst(d, i, j)).join('') + '</ul>' +
    (r.heel && r.heel.pastNiet ? '<p class="ds-detail__status">Uw vervoer past niet meer bij uw reis.</p>' + knop('Vervoer bijwerken', 'data-heel-bij', 'primair') : '') + '<div data-heel-uit></div><div data-polis-uit></div>') + '</div>';
  /* Wat nog open staat: een boeking die bleef hangen, of vervoer van een vlucht die u annuleerde. */
  const los = r => '<div data-heel="' + esc(r.id) + '">' + kaart('<p class="ds-label">' + (r.pastNiet ? 'Vervoer staat nog open' : 'Niet afgerond') + '</p><h3 class="ds-kaart__titel">' + esc(r.titel) + '</h3><p class="ds-meta">' + esc(r.uitleg) + '</p>' +
    (r.pastNiet ? knop('Vervoer bijwerken', 'data-heel-bij', 'primair') + '<div data-heel-uit></div>' : knop('Afronden', 'data-heel-los', 'primair'))) + '</div>';

  async function toon(vak) {
    let r, p; try { [r, p] = await Promise.all([api('/api/member/reisoverzicht'), api('/api/member/reispolis')]); } catch (x) { meld(x.message); return; }
    vak.innerHTML = (r.reizen.length || r.open.length ? '<h2 class="ds-kaart__titel">Uw hele reis</h2><div class="ds-collectie__raster">' + r.reizen.map(reis).join('') + r.open.map(los).join('') + '</div>' : '') +
      (r.stil.length ? '<p class="ds-meta">Dit konden we nu niet lezen: ' + esc(r.stil.join(', ')) + '. De lijst is dus niet compleet.</p>' : '') + POLIS.kaarten(p);
    POLIS.hang(vak, r.reizen, p);
    vak.querySelectorAll('[data-anders]').forEach(b => b.addEventListener('click', async () => { const [i, j, k] = b.dataset.anders.split('.').map(Number), d = r.reizen[i].diensten[j]; b.disabled = true;
      try { await gevolgen.vraagAnders(d, d.anders[k]); meld('Aangevraagd; de zaak bevestigt.'); ververs('mijn'); } catch (e) { meld(e.message); b.disabled = false; if (e.onbekend) ververs('mijn'); } }));
    vak.querySelectorAll('[data-heel]').forEach(x => {
      const id = x.dataset.heel, af = x.querySelector('[data-heel-los]'), werk = x.querySelector('[data-heel-bij]');
      if (af) af.addEventListener('click', async () => { af.disabled = true; try { const a = await api('/api/mob/heelreis/loslaten', { id }); meld(a.blijft || 'Alles is losgelaten.'); ververs('mijn'); } catch (e) { meld(e.message); af.disabled = false; } });
      if (werk) werk.addEventListener('click', async () => {
        let g; try { g = (await api('/api/mob/heelreis/bijwerken', { id })).gevolgen; } catch (e) { meld(e.message); return; }
        const uit = x.querySelector('[data-heel-uit]'); uit.innerHTML = gevolgen.html(Object.assign({ stil: [] }, g)) + knop('Akkoord, werk bij', 'data-heel-ja', 'primair');
        uit.querySelector('[data-heel-ja]').addEventListener('click', async ev => { ev.target.disabled = true; let zegt; try { const a = await api('/api/mob/heelreis/bijwerken', { id, akkoord: g.bijkomend }); zegt = a.mislukt.length ? 'Niet gelukt: ' + a.mislukt.join(' ') : 'Uw vervoer is bijgewerkt.'; } catch (e) { zegt = e.message; }
          meld(zegt); uit.innerHTML = ''; ververs('mijn'); });   // dit voorstel is voorbij, hoe het ook afliep
      });
    });
  }
  return { toon };
};
})(window);
