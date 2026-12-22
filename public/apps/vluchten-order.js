(function (w) {
'use strict';
/* De vluchtorder en de reisvragen op het scherm Vluchten. Een wijziging loopt
   altijd in twee stappen: eerst het voorstel van de server (wat verandert er,
   wat scheelt het, wat raakt het nog meer), daarna pas uw akkoord. Dit bestand
   rekent zelf geen wijziging uit; het toont wat de server voorrekende. */
w.RTGVluchtOrder = function (c) {
  const { $, esc, api, meld, datum, naarMijn, herlaad } = c;
  const euro = n => new Intl.NumberFormat(document.documentElement.lang || 'nl', { style: 'currency', currency: 'EUR' }).format(n / 100);
  const knop = (tekst, data, soort) => '<button class="ds-knop ds-knop--' + (soort || 'stil') + '" type="button" ' + data + '>' + tekst + '</button>';
  const kaart = binnen => '<article class="ds-kaart"><div class="ds-kaart__inhoud">' + binnen + '</div></article>';
  const KOFFER = '<svg class="ds-veld__icoon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>';
  const kies = (label, id, opties) => '<label class="ds-veld">' + KOFFER + '<span><span class="ds-veld__label">' + label + '</span><select class="ds-veld__invoer" ' + id + '>' + opties + '</select></span><span></span></label>';

  const deel = Object.assign({}, c, { euro, knop, kaart, kies });
  deel.verbinding = w.RTGVerbinding(deel);
  const GEVOLG = w.RTGVluchtGevolgen(deel), KAART = w.RTGOrderKaart(Object.assign({ GEVOLG }, deel)), ZOEK = w.RTGReisZoek(Object.assign({ heel: () => HEEL }, deel)), HEEL = w.RTGHeelReis(Object.assign({ gevolgen: GEVOLG }, deel));

  /* ---- het bord: prijs en de boekknop ---- */
  const regel = v => (v.verkoop ? '<p class="ds-detail__status">' + euro(v.verkoop.prijs) + ' per persoon' + (v.verkoop.plaats ? '' : ' · vol') + '</p>' : '');
  const boekbaar = v => !v.verkoop || v.verkoop.plaats;
  function start(v) {
    const idem = w.RTGIdem('vluchtorder');
    document.body.dataset.dsSchermtype = 'taak';
    $('#inhoud').innerHTML = '<section class="ds-taak"><p class="ds-label">' + esc(v.nummer) + '</p><h2 class="ds-titel">' + esc(v.bestemming) + '</h2>' +
      '<p class="ds-meta">' + datum(v.datum) + ' · vertrek ' + esc(v.tijd) + ' · ' + euro(v.verkoop.prijs) + ' per persoon</p>' +
      '<div class="ds-velden">' + kies('Aantal reizigers', 'id="orAantal"', [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => '<option>' + n + '</option>').join('')) + '</div>' +
      '<p class="ds-kaart__titel" id="orTotaal" aria-live="polite"></p>' +
      '<p class="ds-meta">Dit is een oefenversie: er wordt niets afgerekend en u krijgt geen echt ticket.</p>' +
      '<button class="ds-knop ds-knop--primair ds-knop--breed ds-taak__actie" type="button" id="orMaak">Alleen de vlucht</button>' + knop('Boek de hele reis', 'id="orHeel"') + knop('Terug', 'id="orTerug"') + '</section>';
    const n = () => Number($('#orAantal').value);
    const tel = () => { $('#orTotaal').textContent = 'Totaal ' + euro(n() * v.verkoop.prijs); };
    $('#orAantal').addEventListener('change', tel); tel();
    $('#orTerug').addEventListener('click', herlaad);
    $('#orHeel').addEventListener('click', () => HEEL.start(v));
    $('#orMaak').addEventListener('click', async e => {
      e.target.disabled = true;
      try { await api('/api/member/vluchten/order/maak', { id: v.id, aantal: n(), prijs: v.verkoop.prijs, idem: idem + '-' + n() }); meld('Uw order staat klaar. Er is niets afgerekend.'); naarMijn(); }
      catch (x) { meld(x.message); e.target.disabled = false; }
    });
  }

  /* ---- mijn reizen: orders, voorstellen en de reisvragen ---- */
  const STAND = { zeker: 'Zeker', verwachting: 'Verwachting', onbekend: 'Weten we nog niet' };
  const klok = at => new Intl.DateTimeFormat(document.documentElement.lang || 'nl', { hour: '2-digit', minute: '2-digit' }).format(new Date(at));
  const vraag = a => kaart('<p class="ds-label">' + STAND[a.stand] + '</p><h3 class="ds-kaart__titel">' + esc(a.vraag) + '</h3><p>' + esc(a.antwoord) + '</p>' +
    (a.doe ? '<p class="ds-detail__status">' + esc(a.doe) + '</p>' : '') + '<p class="ds-meta">' + esc(a.bron) + ' · bekeken om ' + klok(a.at) + '</p>');
  async function toonInfo(id) {
    let r; try { r = await api('/api/member/vluchten/reisinfo', { id }); } catch (x) { meld(x.message); return; }
    document.body.dataset.dsSchermtype = 'collectie';
    $('#inhoud').innerHTML = '<div class="ds-schermkop"><div><p class="ds-label">' + esc(r.vlucht.nummer) + '</p><h2 class="ds-kaart__titel">Alles over uw vlucht</h2></div>' + knop('Terug', 'id="infoTerug"') + '</div>' +
      '<div class="ds-collectie__raster" data-reisinfo>' + r.antwoorden.map(vraag).join('') + '</div><p class="ds-meta">' + esc(r.grens) + '</p>';
    $('#infoTerug').addEventListener('click', herlaad);
  }
  /* Onder Mijn reizen: de orders, en per vlucht een ingang naar de reisvragen. */
  async function onderMijn(boekingen) {
    let orders; try { orders = (await api('/api/member/vluchten/orders')).orders; } catch (x) { meld(x.message); return; }
    const gezien = new Set(), uniek = boekingen.filter(b => { const nieuw = !gezien.has(b.vlucht.id); gezien.add(b.vlucht.id); return nieuw; });
    const vak = document.createElement('section');
    vak.innerHTML = (uniek.length ? '<h2 class="ds-kaart__titel">Vragen over uw vlucht?</h2><nav class="ds-chips" aria-label="Reisinformatie">' + uniek.map(b => '<button class="ds-chip" type="button" data-info="' + esc(b.id) + '">' + esc(b.vlucht.nummer) + ' · ' + datum(b.vlucht.datum) + '</button>').join('') + '</nav>' : '') +
      (orders.length ? '<h2 class="ds-kaart__titel">Uw orders</h2><div class="ds-collectie__raster">' + orders.map(KAART.html).join('') + '</div>' : '');
    $('#inhoud').appendChild(vak);
    await HEEL.onderMijn(orders);
    vak.querySelectorAll('[data-info]').forEach(b => b.addEventListener('click', () => toonInfo(b.dataset.info)));
    vak.querySelectorAll('[data-order]').forEach(x => KAART.koppel(x, orders.find(o => o.id === x.dataset.order)));
  }
  function bijBord() {
    const vak = document.createElement('div');
    vak.innerHTML = knop('Zoek een reis met overstap of terugreis', 'id="rzStart"', 'primair');
    $('#inhoud').prepend(vak); $('#rzStart').addEventListener('click', ZOEK.start);
  }
  return { regel, boekbaar, start, onderMijn, bijBord };
};
})(window);
