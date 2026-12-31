/* De winkel op het kantoorscherm (kantoor.html, server: server/kern/rtfos/winkel-orders.js).

   Artikelen zetten en bestellingen afhandelen konden alleen langs de route; een koper wachtte
   dus op iemand die niets zag. Hier legt een mens klaar, schrijft waar en wanneer, en tekent
   af. Annuleren betaalt eerst terug. Codenamen, geen namen. */
(function () {
  'use strict';
  const STAND = { klaar: 'nog klaarleggen', verstuurd: 'verstuurd', opgehaald: 'opgehaald', geannuleerd: 'geannuleerd en terugbetaald' };

  function start({ $, esc, kop }) {
    const eur = n => '\u20ac ' + Number(n || 0).toFixed(2).replace('.', ',');
    const api = (pad, body) => fetch('/api/rtfos/winkel/' + pad, { method: 'POST', headers: kop(), body: JSON.stringify(body || {}) })
      .then(async r => { const d = await r.json().catch(() => ({})); if (!r.ok || d.error) throw new Error(d.error || 'Er ging iets mis.'); return d; });
    const veld = (klas, naam, soort, waarde) => '<input class="veld smal ' + klas + '" type="' + (soort || 'text') + '" placeholder="' + naam + '" aria-label="' + naam + '" value="' + esc(waarde == null ? '' : waarde) + '">';
    const knop = (doe, tekst, stil) => '<button class="knop' + (stil ? ' stil' : '') + '" data-wk="' + doe + '">' + tekst + '</button>';
    const dagen = at => Math.floor((Date.now() - Date.parse(at)) / 86400000);

    const order = o => '<div class="h-mt70" data-order="' + esc(o.id) + '"><div class="kpi"><b>' + esc(o.artikel) + '</b>' + (o.aantal > 1 ? ' (' + o.aantal + 'x)' : '') + ' \u00b7 ' + esc(o.koper) + ' \u00b7 ' + esc(eur(o.euro)) +
      ' \u00b7 ' + esc(o.stand === 'klaar' && o.afhalen ? 'ligt klaar' : STAND[o.stand] || o.stand) + (o.stand === 'klaar' ? ' \u00b7 ' + dagen(o.at) + ' dagen' : '') + '</div>' +
      (o.stand === 'klaar' ? '<div class="rij h-mt40">' + veld('wkAfhalen', 'Waar en wanneer ophalen?', 'text', o.afhalen) + knop('klaar', o.afhalen ? 'Bijwerken' : 'Ligt klaar') + (o.afhalen ? knop('opgehaald', 'Opgehaald') : '') + '</div>' : '') +
      (o.stand !== 'geannuleerd' ? '<div class="rij h-mt40">' + veld('wkReden', o.stand === 'opgehaald' ? 'Teruggebracht, waarom?' : 'Reden voor de koper') + knop('geannuleerd', o.stand === 'opgehaald' ? 'Teruggebracht, geld terug' : 'Annuleren, geld terug', true) + '</div>' : (o.reden ? '<div class="kpi">' + esc(o.reden) + '</div>' : '')) + '</div>';
    const artikel = a => '<div class="rij h-mt40" data-artikel="' + esc(a ? a.id : '') + '">' + veld('waNaam', 'Artikel', 'text', a && a.naam) + veld('waEuro', 'Prijs in euro', 'number', a && a.euro) + veld('waVoorraad', 'Voorraad', 'number', a && a.voorraad) +
      veld('waDoel', 'Opbrengst gaat naar', 'text', a && a.doel) + knop('artikel', a ? 'Opslaan' : 'Toevoegen') + (a ? knop(a.teKoop ? 'uit' : 'in', a.teKoop ? 'Uit de winkel' : 'Weer te koop', true) : '') + '</div>';

    async function teken(melding) {
      const vak = $('#winkelIn');
      try {
        const [b, a] = await Promise.all([api('bestellingen'), api('artikelen')]);
        const open = b.bestellingen.filter(o => o.stand === 'klaar'), rest = b.bestellingen.filter(o => o.stand !== 'klaar').slice(0, 30);
        vak.innerHTML = '<div id="wkMeld">' + (melding ? '<div class="melder">' + esc(melding) + '</div>' : '') + '</div>' +
          '<div class="sec">' + open.length + ' open bestellingen</div>' + (open.concat(rest).map(order).join('') || '<div class="leeg">Nog geen bestellingen.</div>') +
          '<div class="h-mt70"><div class="sec">Artikelen</div>' + a.artikelen.map(artikel).join('') + artikel(null) + '</div>';
        vak.querySelectorAll('[data-wk]').forEach(k => k.addEventListener('click', async () => {
          const doos = k.closest('[data-order],[data-artikel]'), w = c => { const e = doos.querySelector('.' + c); return e ? e.value.trim() : ''; }, doe = k.dataset.wk;
          k.disabled = true;
          try {
            if (doos.dataset.order) {
              if (doe === 'klaar' && !w('wkAfhalen')) throw new Error('Schrijf waar en wanneer de koper het kan ophalen.');
              await api('stand', { id: doos.dataset.order, stand: doe, afhalen: w('wkAfhalen'), reden: w('wkReden') });
              teken('Bijgewerkt. De koper krijgt bericht.');
            } else {
              const oud = a.artikelen.find(x => x.id === doos.dataset.artikel);
              await api('artikel/zet', { id: oud ? oud.id : undefined, naam: w('waNaam'), euro: Number(w('waEuro')), voorraad: Number(w('waVoorraad')), doel: w('waDoel'),
                uitleg: oud ? oud.uitleg : undefined, open: doe === 'artikel' ? !oud || oud.teKoop : doe === 'in' });
              teken('Opgeslagen.');
            }
          } catch (e) { k.disabled = false; $('#wkMeld').innerHTML = '<div class="melder fout">' + esc(e.message) + '</div>'; $('#wkMeld').scrollIntoView({ block: 'center' }); }
        }));
      } catch (e) { vak.innerHTML = '<div class="melder fout">' + esc(e.message) + '</div>'; }
    }
    teken();
  }
  window.RTGFoundationWinkel = { start };
})();
