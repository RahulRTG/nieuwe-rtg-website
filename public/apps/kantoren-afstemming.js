/* EEN UITBETALING WAARVAN WE NIET WETEN OF DE BANK HEM UITVOERDE -- de regel en de
   knoppen in de bankkamer, bij /api/office/bank/opdrachten/afstemming.

   De server kon dit al (routes/kantoren/bank-afstemming.js: voornemen, passkey, tweede
   handtekening), maar er was geen knop. Een opdracht op ONBEKEND bleef dus staan tot
   iemand de route met de hand aanriep.

   Wat dit doet, en wat niet:
   - het legt vast wat de medewerker op het afschrift ZAG, met zijn passkey. Er beweegt
     pas geld als een ANDERE collega tekent, bij "Tweede handtekening" hieronder;
   - alleen bij "niet uitgevoerd" komt er geld terug op de rekening;
   - een regel uit een vergeleken afschrift vult het formulier in, en verstuurt niets;
   - het haalt ALLE onbekende op. De lijst erboven toont er acht, en juist de oudste
     vielen daarbuiten.

   Gebruik: RTGAfstemming({ api, kaal, meld, esc, euro, klaar }) geeft { laad, neemOver }. */
window.RTGAfstemming = function (o) {
  'use strict';
  const { api, kaal, meld, esc, euro, klaar } = o;
  const $ = s => document.querySelector(s);

  /* "1.234,50" en "1234.50" worden centen; iets anders is geen bedrag. */
  function inCenten(tekst) {
    let t = String(tekst || '').replace(/[€\s]/g, '');
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null;
  }

  function regel(x) {
    const id = esc(x.id);
    return '<div class="betaal-waarschuwing" data-afst="' + id + '"><strong>' + esc(x.soort) + ' van ' + euro(x.centen) + '</strong> · ' + id +
      (x.ledgerRef ? ' · ' + esc(x.ledgerRef) : '') +
      '<div class="taakrij">' +
      '<label>Volgens het afschrift <select class="veld" data-veld="uitspraak"><option value="">Kies</option>' +
      '<option value="uitgevoerd">Wel uitgevoerd</option><option value="niet-uitgevoerd">Niet uitgevoerd, geld terug</option></select></label>' +
      '<label>Kenmerk van de bank <input class="veld" data-veld="ref" maxlength="80"></label>' +
      '<label>Bedrag op het afschrift <input class="veld" data-veld="bedrag" inputmode="decimal" placeholder="0,00"></label>' +
      '<label>Welk afschrift <input class="veld" data-veld="bron" maxlength="200" placeholder="nummer en regel"></label>' +
      '<button class="knop" type="button" data-afstem="' + id + '">Klaarzetten voor een collega</button></div></div>';
  }
  const veld = (rij, naam) => rij.querySelector('[data-veld="' + naam + '"]');

  /* Wat er mist, in gewone taal; null als het compleet is. De server keurt het opnieuw. */
  function mist(f) {
    if (!f.uitspraak) return 'Kies eerst of de bank de betaling uitvoerde.';
    if (!f.bron) return 'Noem het afschrift waar dit op staat.';
    if (f.uitspraak === 'uitgevoerd' && !f.providerRef) return 'Neem het kenmerk van de bank over.';
    if (f.uitspraak === 'uitgevoerd' && f.centen == null) return 'Neem het bedrag van het afschrift over, bijvoorbeeld 12,50.';
    return null;
  }

  async function zetKlaar(rij, knop) {
    const wel = veld(rij, 'uitspraak').value === 'uitgevoerd';
    const lijf = { id: rij.dataset.afst, uitspraak: veld(rij, 'uitspraak').value, bron: veld(rij, 'bron').value.trim(),
      providerRef: wel ? veld(rij, 'ref').value.trim() : null, centen: wel ? inCenten(veld(rij, 'bedrag').value) : null, valuta: wel ? 'eur' : null };
    const fout = mist(lijf);
    if (fout) { meld(fout); return; }
    knop.disabled = true;
    try {
      /* NIET via api(): de server vraagt de passkey met een 401, en die leest api() als
         "uitgelogd". De ceremonie hangt aan deze opdracht en deze uitspraak. */
      const r = await window.RTGZwaar.metVinger(extra => kaal('bank/opdrachten/afstemming', Object.assign({}, lijf, extra)),
        () => kaal('bank/afstemming/opties', { id: lijf.id, uitspraak: lijf.uitspraak }).then(x => x.body));
      if (r.status >= 400) throw new Error((r.body && r.body.error) || 'De afstemming ging niet door.');
      const blik = r.body.vooruitblik || {};
      meld(blik.uitkomst === 'VERSCHIL' ? 'Klaargezet, maar het bedrag wijkt af: na de tweede handtekening blijft de opdracht open als verschil.'
        : blik.uitkomst === 'NIET_UITGEVOERD' ? 'Klaargezet. Tekent een collega, dan gaat ' + euro(blik.bedragCenten) + ' terug.'
          : 'Klaargezet. Een collega tekent bij "Tweede handtekening".');
      klaar();
    } catch (e) { knop.disabled = false; meld(e.message); }
  }

  async function laad() {
    const el = $('#bankAfstem');
    if (!el) return;
    try {
      const r = await api('bank/opdrachten', { status: 'ONBEKEND', limit: 200 });
      const rijen = r.opdrachten || [];
      el.innerHTML = rijen.length ? '<p><strong>Uitkomst onbekend: leg het bankafschrift ernaast (' + rijen.length + ')</strong></p>' + rijen.map(regel).join('') : '';
      el.querySelectorAll('[data-afstem]').forEach(b => b.addEventListener('click', () => zetKlaar(b.closest('[data-afst]'), b)));
    } catch (e) { el.textContent = 'De onbekende uitbetalingen zijn niet opgehaald: ' + e.message; }
  }

  /* Een sluitbare afschriftregel in het formulier zetten. Geeft false als deze opdracht
     hier niet staat (al bevestigd, of nog gewoon onderweg). */
  function neemOver(x, bron) {
    const rij = Array.from(document.querySelectorAll('#bankAfstem [data-afst]')).find(r => r.dataset.afst === x.id);
    if (!rij) return false;
    veld(rij, 'uitspraak').value = 'uitgevoerd';
    veld(rij, 'ref').value = x.providerRef || x.ref || '';
    veld(rij, 'bedrag').value = (Math.abs(x.centen) / 100).toFixed(2).replace('.', ',');
    veld(rij, 'bron').value = bron;
    rij.scrollIntoView({ block: 'center' });
    veld(rij, 'uitspraak').focus();
    return true;
  }
  return { laad, neemOver, inCenten };
};
