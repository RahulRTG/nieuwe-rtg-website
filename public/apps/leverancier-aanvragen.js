/* De vraagkant voor een zaak: welke leden zoeken iets dat u kunt leveren.

   Wat de zaak ziet is beperkt en dat is met opzet: de vraag, de plaats, de dag
   en een eventueel budget, plus de codenaam van het lid. Geen adres -- een
   openstaande vraag is voor meerdere zaken zichtbaar, en dan hoort er niet in
   te staan wanneer iemand niet thuis is.

   Reageren kan een keer per aanvraag. Wie zich bedenkt wijzigt zijn eigen
   reactie in plaats van er een tweede naast te zetten; de server houdt dat vast
   en dit scherm laat de bestaande tekst dus terugkomen in het invoerveld. */

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const euro = (n) => (n == null) ? '' : new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);
let TOKEN = null; try { TOKEN = localStorage.getItem('rtg_sup_token'); } catch (e) {}

function meld(t) {
  const m = $('#melding'); m.textContent = t; m.classList.add('toon');
  clearTimeout(m._t); m._t = setTimeout(() => { m.classList.remove('toon'); }, 2600);
}
const api = (pad, body) => fetch(pad, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN },
  body: JSON.stringify(body || {})
}).then(async (r) => {
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Er ging iets mis.');
  return d;
});

// welke reactie is van deze zaak zelf? de server geeft de code mee
function mijnReactie(a, eigenCode) {
  return (a.reacties || []).find((r) => r.code === eigenCode) || null;
}

async function teken() {
  window.RTGAanvraagEdgeWis();
  let d, code = null;
  try {
    d = await api('/api/supplier/mall/aanvragen', {});
    const spiegel = await api('/api/supplier/mall', {});
    code = spiegel.zaak.code;
  } catch (e) { $('#lijst').innerHTML = '<div class="ds-status leeg">' + esc(e.message) + '</div>'; return; }

  $('#uitleg').textContent = d.opmerking;
  if (!d.aanvragen.length) {
    $('#lijst').innerHTML = '<div class="ds-status leeg">Op dit moment staat er niets open dat bij uw vak en werkgebied past. ' +
      'Uw werkgebied staat op ' + esc((d.bereik && d.bereik.label) || 'onbekend') +
      ((d.bereik && d.bereik.aangenomen) ? ' (aangenomen op basis van uw genre; u kunt hem zelf instellen)' : '') + '.</div>';
    return;
  }

  $('#lijst').innerHTML = d.aanvragen.map((a) => {
    const mijn = mijnReactie(a, code);
    return '<div class="ds-sectie kaart" data-aanvraag="' + esc(a.id) + '">' +
      '<h3>' + esc(a.wat) + '</h3>' +
      '<div class="ds-meta meta">' + esc(a.statusLabel) + ' &middot; ' + esc(a.van) + ' &middot; ' + esc(a.plek || '') +
        (a.wanneer ? ' &middot; ' + esc(a.wanneer) : '') +
        (a.budget ? ' &middot; budget ' + euro(a.budget) : '') +
        ' &middot; ' + a.aantalReacties + (a.aantalReacties === 1 ? ' reactie' : ' reacties') + '</div>' +
      (mijn ? '<div class="ds-sectie ds-sectie--open mijn"><div class="ds-meta oms">' + esc(mijn.tekst) + '</div>' +
        (mijn.prijs ? '<div class="ds-meta meta">' + euro(mijn.prijs) + '</div>' : '') +
        (mijn.gekozen ? '<div class="ds-meta meta goed">Gekozen. Behandel de aanvraag en leg uw antwoord vast.</div>'
          : '<div class="ds-meta meta">Uw reactie staat er; u kunt hem hieronder wijzigen.</div>') + '</div>' : '') +
      (a.offerte ? '<p>Offerte ' + esc(a.offerte.id) + ' · ' + esc(a.offerte.status) + '. <a href="/apps/leverancier.html">Open de zaak-app</a> en kies Vandaag → Offertes om het voorstel te behandelen.</p>' : '') +
      '<div class="ds-handelingen aanvraag-acties rij"></div>' +
      (a.resultaat ? '<p>Uw antwoord: ' + esc(a.resultaat.tekst) + '</p>' : '') +
      ((a.acties || []).some(x => x.id === 'reageer') ? '<div class="ds-handelingen rij">' +
        '<input class="ds-invoer veld tekst groei" data-id="' + esc(a.id) + '" maxlength="400" ' +
          'aria-label="Wat kunt u bieden?" placeholder="Wat kunt u bieden?" value="' + esc(mijn ? mijn.tekst : '') + '">' +
        '<input class="ds-invoer veld prijs smaller" data-id="' + esc(a.id) + '" type="number" min="0" ' +
          'placeholder="Prijs" value="' + (mijn && mijn.prijs ? mijn.prijs : '') + '" aria-label="Prijs in euro">' +
        '<button class="ds-knop ds-knop--primair knop reageer" data-ds-actie="' + esc((mijn ? 'Bijwerken: ' : 'Reageren: ') + a.wat) + '" data-id="' + esc(a.id) + '" type="button">' + (mijn ? 'Bijwerken' : 'Reageren') + '</button>' +
      '</div>' : '') +
    '</div>';
  }).join('');

  d.aanvragen.forEach(a => window.RTGAanvraagActies($('#lijst').querySelector('[data-aanvraag="' + a.id + '"] .aanvraag-acties'), a, { zaak: true, ds: true, api, meld, ververs: teken }));
  $('#lijst').querySelectorAll('.reageer').forEach((b) => b.addEventListener('click', async () => {
    const id = b.dataset.id;
    const tekst = $('.tekst[data-id="' + id + '"]').value.trim();
    const prijs = Number($('.prijs[data-id="' + id + '"]').value) || null;
    b.disabled = true;
    try { await api('/api/supplier/mall/aanvraag/reageer', { id, tekst, prijs, versie: d.aanvragen.find(a => a.id === id).versie }); meld('Uw reactie staat bij het lid.'); teken(); }
    catch (e) { meld(e.message); } finally { b.disabled = false; }
  }));
}

if (!TOKEN) {
  $('#main').innerHTML = '<div class="ds-status inlog"><p class="ds-label">Aanvragen uit de Mall</p><h2>Log eerst in</h2>' +
    '<p class="ds-meta oms ruimer">Dit scherm is voor aangesloten zaken. Log in op het leveranciersportaal.</p>' +
    '<p class="ruimst"><a class="ds-knop ds-knop--stil poortlink" href="/apps/leverancier.html">Naar het portaal &rarr;</a></p></div>';
} else {
  teken();
}
