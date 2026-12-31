/* RTG PODIUM, KAARTJES EN UITNODIGINGEN -- hoort bij apps/podium.html.

   De koper: een kaartje kopen, zijn kaartjes zien, en zijn geld terugvragen als het
   evenement niet doorging. De maker: het evenement plannen, het aflasten (dan gaat het
   geld terug) en leden uitnodigen op codenaam. De regels staan in de kern
   (server/kern/podium/evenement.js); dit scherm rekent niets zelf uit.

   Gebruik: RTGPodiumToegang({ api, zeg, eur, esc, idem, laad }). */
window.RTGPodiumToegang = function (o) {
  'use strict';
  const { api, zeg, eur, esc, idem, laad } = o;
  const wanneer = (iso) => new Date(iso).toLocaleString(document.documentElement.lang || undefined, { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const kaart = (html) => { const d = document.createElement('div'); d.className = 'kaart'; d.innerHTML = html; return d; };
  /* Een knop die iets onherroepelijks doet vraagt het op dezelfde plek nog een keer. */
  function tweeStap(knop, zeker, doe) {
    knop.addEventListener('click', async () => {
      if (knop.dataset.zeker !== '1') { knop.dataset.zeker = '1'; knop.textContent = zeker; return; }
      knop.disabled = true;
      await doe();
      knop.disabled = false;
    });
  }
  async function stuur(pad, body, goed) {
    const r = await api(pad, body);
    zeg(r.body.error || (typeof goed === 'function' ? goed(r.body) : goed));
    if (!r.body.error || r.status === 409) laad();
    return r;
  }

  /* ---- de koper: een kanaal in de wereld Events ---- */
  function evenementKaart(k) {
    const ev = k.evenement;
    const d = kaart('<p><strong>' + esc(ev ? ev.titel : k.naam) + '</strong> · ' + esc(k.naam) + ' · ' + esc(k.codenaam) + '</p>' +
      '<p class="stil">' + (ev ? (ev.geweest ? 'Dit evenement is geweest.' : esc(wanneer(ev.start))) : 'Er staat nog geen datum.') + '</p>' +
      (k.ikKaartje ? '<p class="stil">U heeft een kaartje. Kijken kan zodra de maker live is.</p>'
        : ev && !ev.geweest && k.kaartCenten ? '<p class="stil" data-annuleren>' + esc(ev.annuleren) + '</p><div class="rij"><button class="knop vol" type="button">Koop een kaartje · ' + eur(k.kaartCenten) + '</button></div>' : ''));
    const knop = d.querySelector('button');
    if (knop) {
      const sleutel = idem(); // een sleutel per getekende kaart: een tweede tik koopt er geen twee
      knop.addEventListener('click', async () => {
        knop.disabled = true;
        const r = await stuur('/api/podium/kaartje', { id: k.id, idem: sleutel, terugUur: ev.terugUur }, 'Uw kaartje is gekocht. U vindt het bij Mijn kaartjes.');
        if (r.body.error) knop.disabled = false;
      });
    }
    return d;
  }
  const STAND = { geldig: 'Geldig', terug: 'Geld terug op uw saldo', afgelast: 'Gaat niet door', voorbij: 'Geweest', onzeker: 'Nog niet bevestigd' };
  function kaartjes(el, lijst) {
    el.innerHTML = '';
    if (!lijst || !lijst.length) return;
    const kop = document.createElement('h2'); kop.textContent = 'Mijn kaartjes'; el.appendChild(kop);
    for (const v of lijst) {
      const d = kaart('<p><strong>' + esc(v.titel) + '</strong> · ' + eur(v.centen) + '</p><p class="stil">' +
        (v.start ? esc(wanneer(v.start)) + ' · ' : '') + esc(STAND[v.stand] || v.stand) + (v.waarom ? ' · ' + esc(v.waarom) : '') + '</p>' + (v.annuleren ? '<p class="stil">' + esc(v.annuleren) + '</p>' : '') +
        (v.kanWeg ? '<div class="rij"><button class="knop" type="button" data-weg>Annuleer mijn kaartje</button></div>' : '') +
        (v.kanTerug ? '<div class="rij"><button class="knop vol" type="button" data-terug>Vraag mijn geld terug</button></div>' : ''));
      const weg = d.querySelector('[data-weg]'), knop = d.querySelector('[data-terug]');
      if (weg) tweeStap(weg, 'Ja, annuleer en geef ' + eur(v.centen) + ' terug', () => stuur('/api/podium/kaartje/terug', { kaartje: v.id }, b => 'Geannuleerd. ' + eur(b.centen) + ' staat weer op uw RTG-saldo.'));
      if (knop) knop.addEventListener('click', async () => {
        knop.disabled = true;
        await stuur('/api/podium/kaartje/terug', { kaartje: v.id }, b => eur(b.centen) + ' staat weer op uw RTG-saldo.');
        knop.disabled = false;
      });
      el.appendChild(d);
    }
  }

  /* ---- de maker: plannen en aflasten ---- */
  const UUR = ev => '<label for="evTerug">Koper mag zelf annuleren tot zoveel uur vooraf (leeg is niet)</label><input id="evTerug" type="number" min="0" max="720" step="1" value="' + (ev && ev.terugUur != null ? ev.terugUur : '') + '">';
  function evenementBeheer(m) {
    const ev = m.evenement && !m.evenement.geweest ? m.evenement : null, open = m.teruggave || { aantal: 0, centen: 0 };
    const d = kaart('<p><strong>Uw evenement</strong></p>' +
      (ev ? '<p class="stil">' + esc(ev.titel) + ' · ' + esc(wanneer(ev.start)) + ' · ' + ev.verkocht + (ev.verkocht === 1 ? ' kaartje' : ' kaartjes') + ' verkocht</p><p class="stil">' + esc(ev.annuleren) + '</p>' : '') +
      (open.aantal ? '<p class="stil">Nog terug te geven: ' + eur(open.centen) + ' aan ' + open.aantal + (open.aantal === 1 ? ' koper' : ' kopers') + '.</p>' +
        '<div class="rij"><button class="knop vol" type="button" data-doe="rest">Geef het geld terug</button></div>' : '') +
      (ev && ev.verkocht ? '' : '<label for="evTitel">Titel</label><input id="evTitel" maxlength="80" value="' + esc(ev ? ev.titel : '') + '">' +
        '<label for="evStart">Datum en tijd</label><input id="evStart" type="datetime-local">' +
        '<label for="evPrijs">Kaartprijs in euro</label><input id="evPrijs" inputmode="decimal" value="' + (m.kaartCenten ? m.kaartCenten / 100 : '') + '">' +
        UUR(ev) +
        '<div class="rij"><button class="knop vol" type="button" data-doe="plan">' + (ev ? 'Wijzig het evenement' : 'Zet het evenement klaar') + '</button></div>') +
      (ev && ev.verkocht ? UUR(ev) + '<div class="rij"><button class="knop vol" type="button" data-doe="regel">Bewaar deze regel</button></div><p class="stil">Wie al kocht houdt minstens wat bij het kopen gold.</p>' : '') +
      (ev ? '<p class="stil">Annuleren betaalt elke koper terug van uw RTG-saldo. Is dat te laag, dan vult RTG Pay het aan zoals bij elke betaling.</p>' +
        '<div class="rij"><button class="knop rood" type="button" data-doe="af">Annuleer dit evenement</button></div>' : ''));
    const uur = () => { const w = d.querySelector('#evTerug').value.trim(); return w === '' ? null : Number(w.replace(',', '.')); };
    const zoek = s => d.querySelector('[data-doe="' + s + '"]');
    const terug = b => (b.terug ? b.terug + (b.terug === 1 ? ' koper heeft' : ' kopers hebben') + ' het geld terug.' : 'Het evenement is geannuleerd.');
    if (zoek('plan')) zoek('plan').addEventListener('click', () => {
      const start = d.querySelector('#evStart').value;
      stuur('/api/podium/evenement/zet', { titel: d.querySelector('#evTitel').value, start: start ? new Date(start).toISOString() : (ev ? ev.start : ''),
        kaartCenten: Math.round(parseFloat(String(d.querySelector('#evPrijs').value).replace(',', '.')) * 100) || 0, terugUur: uur() }, 'Uw evenement staat klaar.');
    });
    if (zoek('regel')) zoek('regel').addEventListener('click', () => stuur('/api/podium/evenement/zet', { alleenAnnuleren: true, terugUur: uur() }, 'De regel is bewaard.'));
    if (zoek('af')) tweeStap(zoek('af'), 'Ja, annuleer en geef het geld terug', () => stuur('/api/podium/evenement/af', {}, terug));
    if (zoek('rest')) zoek('rest').addEventListener('click', () => stuur('/api/podium/evenement/af', {}, terug));
    return d;
  }

  /* ---- uitnodigen voor een besloten kanaal ---- */
  function gastenBeheer(m) {
    const d = kaart('<p><strong>Uw gasten</strong></p><p class="stil">Alleen wie u uitnodigt ziet dit kanaal. Een nieuwe gast krijgt bericht.</p>' +
      '<label for="gastNaam">Codenaam</label><input id="gastNaam" maxlength="40" autocomplete="off">' +
      '<div class="rij"><button class="knop vol" type="button" data-doe="nodig">Nodig uit</button></div>' +
      (m.genodigd || []).map((c, i) => '<div class="rij"><span class="stil">' + esc(c) + '</span><button class="knop" type="button" data-gast="' + i + '" aria-label="Trek de uitnodiging van ' + esc(c) + ' in">Intrekken</button></div>').join(''));
    d.querySelector('[data-doe="nodig"]').addEventListener('click', () => {
      const naam = d.querySelector('#gastNaam').value.trim();
      if (naam) stuur('/api/podium/nodig', { id: m.id, codenaam: naam, aan: true }, naam + ' is uitgenodigd.');
    });
    d.querySelectorAll('[data-gast]').forEach(b => b.addEventListener('click', () => {
      const naam = m.genodigd[Number(b.dataset.gast)];
      stuur('/api/podium/nodig', { id: m.id, codenaam: naam, aan: false }, 'De uitnodiging van ' + naam + ' is ingetrokken.');
    }));
    return d;
  }
  /* de gast: een kanaal waarvoor hij is uitgenodigd kan hij ook laten gaan */
  function afslaan(k) {
    const d = document.createElement('div'); d.className = 'rij';
    d.innerHTML = '<button class="knop" type="button" aria-label="Sla de uitnodiging voor ' + esc(k.naam) + ' af">Uitnodiging afslaan</button>';
    tweeStap(d.firstChild, 'Ja, sla af', () => stuur('/api/podium/nodig/af', { id: k.id }, 'De uitnodiging is afgeslagen.'));
    return d;
  }

  return { evenementKaart, kaartjes, evenementBeheer, gastenBeheer, afslaan };
};
