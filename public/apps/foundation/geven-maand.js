/* De maandgift op het geefscherm (geven.html).

   HET SCHERM KIEST DE WEG NIET. Of een gift samen met de pas gaat of met een
   machtiging, zegt de server (`weg`); hier volgt alleen of de drie
   machtigingsvelden er staan. En het schrijft geen gevolg zelf: de zinnen in de
   voorproef en na het bevestigen komen letterlijk uit
   server/kern/rtfos/gift-maand-zinnen.js.

   WIJZIGEN MAAKT DE VOORPROEF ONGELDIG. Wie na het zien van de gevolgen een
   ander bedrag intikt, bevestigt anders iets wat hij niet heeft gezien. */
(function () {
  'use strict';
  const MAAND = '/api/rtfos/gift/maand/';

  function start({ $, esc, eur, api }) {
    let stand = null, gezien = null, beurt = 0;
    const toon = (id, aan) => $(id).classList.toggle('verborgen', !aan);
    const meld = (t, goed) => { $('#maandMeld').innerHTML = t ? '<div class="melder' + (goed ? ' goed' : '') + ' ruimte">' + t + '</div>' : ''; };
    const zinnen = r => r.map(z => '<div class="gevolg">' + esc(z) + '</div>').join('');
    /* `beurt` telt elke wijziging: een antwoord op oude invoer opent niets meer. */
    const dicht = () => { beurt++; gezien = null; toon('#maandProef', false); };

    function lopend(m) {
      if (!m) return '';
      const t = m.termijnen.slice(-3).reverse().map(x => '<div class="kosten">' + esc(new Date(x.at).toLocaleDateString(document.documentElement.lang || undefined)) + ' \u00b7 ' +
        esc(eur(x.euro)) + ' \u00b7 ' + (x.status === 'gegeven' ? 'gegeven' : 'overgeslagen: ' + esc(x.reden)) + '</div>').join('');
      return '<div class="gevolg"><b>' + esc(eur(m.euro)) + ' per maand aan ' + esc(m.stad) + '</b>' +
        '<div class="kosten">' + (m.weg === 'pas' ? 'Samen met je pas, uit je RTG Pay-saldo.'
          : 'Met machtiging ' + esc(m.machtiging.kenmerk) + '. Er wordt op dit moment niets afgeschreven.') + '</div>' + t +
        (stand.letOp ? '<div class="melder ruimte">' + esc(stand.letOp) + '</div>' : '') +
        '<div class="rij ruimte"><button class="gknop" id="maandStop">Stoppen</button></div></div>';
    }

    async function teken() {
      stand = await api(MAAND + 'mijn', {});
      if (!stand || typeof stand.open !== 'boolean' || !Array.isArray(stand.steden)) {
        dicht(); toon('#maandVorm', false); $('#maandNu').replaceChildren();
        throw new Error('De maandgiftgegevens zijn niet beschikbaar. Probeer het later opnieuw.');
      }
      const kies = $('#maandStad'), oud = kies.value;
      kies.innerHTML = '<option value="">Kies je stad</option>' +
        stand.steden.map(s => '<option value="' + esc(s.id) + '">' + esc(s.naam) + '</option>').join('');
      if (stand.steden.some(s => s.id === oud)) kies.value = oud;
      $('#maandUitleg').textContent = !stand.steden.length
        ? 'Er is nog geen stad open die een maandgift kan ontvangen.'
        : 'Je kiest zelf het bedrag, vanaf ' + eur(stand.minimum) + (stand.maximum ? ' tot ' + eur(stand.maximum) : '') + ' per maand, en stopt wanneer je wilt.' +
          (stand.maandgift ? ' Een nieuwe afspraak vervangt je huidige.' : '');
      $('#maandReken').disabled = !stand.steden.length;
      toon('#maandTeken', stand.weg === 'machtiging');
      $('#maandNu').innerHTML = lopend(stand.maandgift);
      const s = $('#maandStop');
      const stopSleutel = RTGId('maandstop'); // een per getoonde afspraak: nog eens drukken is dezelfde stop
      if (s) s.addEventListener('click', async () => {
        s.disabled = true;
        try { const r = await api(MAAND + 'stop', { idem: stopSleutel }); dicht(); await teken(); meld(r.zegt.map(esc).join('<br>'), true); }
        catch (e) { meld(esc(e.message)); s.disabled = false; }
      });
      /* Staan giften dicht, dan blijft een lopende maandgift hier te stoppen. */
      toon('#maandVorm', stand.open);
      if (stand.open || stand.maandgift) toon('#maandKaart', true);
    }

    const lijf = () => Object.assign({ euro: Number($('#maandEuro').value), stad: $('#maandStad').value },
      stand.weg === 'machtiging' ? { houder: $('#maandHouder').value.trim(), ibanEinde: $('#maandIban').value.trim(),
        max: Number($('#maandMax').value), kanaal: 'app' } : {});

    ['#maandEuro', '#maandStad', '#maandHouder', '#maandIban', '#maandMax'].forEach(id => $(id).addEventListener('input', dicht));
    $('#maandTerug').addEventListener('click', () => { dicht(); $('#maandReken').focus(); });

    $('#maandReken').addEventListener('click', async () => {
      meld(''); dicht();
      const b = lijf(), mijn = beurt;
      try {
        const r = await api(MAAND + 'mijn', { euro: b.euro, stad: b.stad });
        if (mijn !== beurt) return;
        /* De pas kan intussen zijn afgelopen of begonnen: dan vraagt de andere
           weg andere velden, en klopt dit voornemen niet meer. */
        if (r.weg !== stand.weg) {
          await teken();
          return meld('Je pas is intussen veranderd. Kijk de velden na en vraag het opnieuw.');
        }
        gezien = Object.assign(b, { idem: RTGId('maand') }); // een sleutel per voorproef, niet per klik
        $('#maandBedrag').textContent = eur(r.voorproef.euro) + ' per maand';
        $('#maandGevolgen').innerHTML = zinnen(r.voorproef.zegt);
        toon('#maandProef', true);
        $('#maandProef').focus();
      } catch (e) { if (mijn === beurt) meld(esc(e.message)); }
    });

    $('#maandJa').addEventListener('click', async () => {
      if (!gezien) return;
      const knop = $('#maandJa');
      knop.disabled = true;
      try {
        const r = await api(MAAND + 'zet', gezien);
        dicht();
        ['#maandEuro', '#maandHouder', '#maandIban', '#maandMax'].forEach(id => { $(id).value = ''; });
        await teken();
        /* Alleen de eerste zin: de rest stond net in de voorproef. */
        meld(esc(r.zegt[0]), true);
      } catch (e) { meld(esc(e.message)); }
      finally { knop.disabled = false; }
    });

    return teken().catch(e => { toon('#maandKaart', true); meld(esc(e.message)); });
  }

  window.RTGMaandgift = { start };
})();
