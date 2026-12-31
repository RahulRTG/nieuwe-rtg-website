'use strict';
/* MIJN MALL, het deel KLACHTEN: een klacht bij iets wat van u is, wat ermee
   gebeurt, en een keer "ik ben het er niet mee eens". Een medewerker van RTG
   beslist (server/kern/ledenbalie-klacht.js); dit scherm belooft geen uitkomst
   en geen termijn.

   `tekenKlachten(bestellingen)` wordt door tekenBestellingen() aangeroepen nadat
   de lijst er staat. Vanuit de app en RTG Vervoer komt een lid hier met
   ?klachtover=<soort>:<nummer>. `$`, `api`, `esc` en `meld` uit ./mijnmall.js. */
const KLACHT_STAND = { open: 'Ontvangen', 'in behandeling': 'Een medewerker is bezig', opgelost: 'Opgelost', gesloten: 'Gesloten' };
let klachtVooraf = new URLSearchParams(location.search).get('klachtover');
let klachtBestellingen = [];

function klachtFormulier(box, uitleg, label, verstuur) {
  if (box.querySelector('form')) { box.querySelector('textarea').focus(); return; }
  const id = RTGId('klachtTekst');
  box.insertAdjacentHTML('beforeend', '<form data-klachtvorm><p class="oms">' + esc(uitleg) + '</p>' +
    '<label class="meta" for="' + id + '">Uw uitleg</label>' +
    '<textarea class="veld" id="' + id + '" rows="4" maxlength="1000" required></textarea>' +
    '<div class="rij"><button class="knop" type="submit">' + esc(label) + '</button>' +
    '<button class="knop stil" type="button" data-klachtweg>Sluiten</button></div></form>');
  const vorm = box.querySelector('form');
  vorm.querySelector('[data-klachtweg]').addEventListener('click', () => vorm.remove());
  vorm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const knop = vorm.querySelector('[type=submit]');
    knop.disabled = true;
    try {
      const r = await verstuur(vorm.querySelector('textarea').value.trim());
      vorm.remove();
      meld(r.let || 'Verstuurd. Een medewerker leest het.');
      await tekenKlachten(klachtBestellingen);
    } catch (f) { meld(f.message); knop.disabled = false; }
  });
  vorm.querySelector('textarea').focus();
}

const klachtOver = (box, soort, ref) => klachtFormulier(box, 'Wat ging er mis? Een medewerker van RTG leest dit en beslist.', 'Klacht versturen',
  (tekst) => api('/api/service/klacht', { soort, ref, tekst }));

function klachtKaart(k) {
  const datum = (v) => new Date(v).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long' });
  return '<div class="kaart" data-klacht="' + esc(k.id) + '" tabindex="-1"><h3>' + esc(k.over ? k.over.titel : 'Klacht') + '</h3>' +
    '<p class="meta">' + esc(KLACHT_STAND[k.status] || k.status) + ' &middot; ingediend op ' + esc(datum(k.at)) + '</p>' +
    '<p class="oms">' + esc(k.tekst) + '</p>' +
    (k.besluit ? '<p class="oms"><b>' + (k.bezwaar && k.besluit.at < k.bezwaar.at ? 'Eerste besluit' : 'Besluit') + ':</b> ' +
      esc(k.besluit.uitleg || KLACHT_STAND[k.besluit.status] || k.besluit.status) + '</p>' : '') +
    (k.bezwaar ? '<p class="oms"><b>Uw bezwaar:</b> ' + esc(k.bezwaar.tekst) + '</p>' +
      (k.besluit && k.besluit.at < k.bezwaar.at ? '<p class="meta">Een andere medewerker kijkt opnieuw.</p>' : '') : '') +
    (k.magBezwaar ? '<button class="knop stil" type="button" data-bezwaar="' + esc(k.id) + '">Ik ben het er niet mee eens</button>' : '') + '</div>';
}

async function tekenKlachten(bestellingen) {
  klachtBestellingen = bestellingen;
  // de knop staat bij elke eigen regel; de rij zelf is een link, dus hij komt eronder
  document.querySelectorAll('#bestellingen .shop-order').forEach((rij, i) => {
    const b = bestellingen[i];
    if (!b || (rij.nextElementSibling && rij.nextElementSibling.matches('[data-klachtbij]'))) return;
    rij.insertAdjacentHTML('afterend', '<div data-klachtbij="' + esc(b.soort + ':' + b.id) + '"><button class="knop stil" type="button" aria-label="' +
      esc('Klacht indienen over ' + b.titel + ' bij ' + b.aanbieder) + '">Klacht indienen</button></div>');
    const box = rij.nextElementSibling;
    box.querySelector('button').addEventListener('click', () => klachtOver(box, b.soort, b.id));
  });

  let d;
  try { d = await api('/api/service/klachten', {}); }
  catch (e) { $('#klachten').innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; return; }
  $('#klachten').innerHTML = '<div data-klachtnieuw></div>' + ((d.klachten || []).length ? d.klachten.map(klachtKaart).join('')
    : '<div class="leeg">U heeft geen klachten ingediend.</div>');
  $('#klachten').querySelectorAll('[data-bezwaar]').forEach((k) => k.addEventListener('click', () =>
    klachtFormulier(k.parentNode, 'Waarom bent u het er niet mee eens? Een andere medewerker kijkt opnieuw. Dit kan een keer.', 'Bezwaar versturen',
      (tekst) => api('/api/service/klacht/bezwaar', { id: k.dataset.bezwaar, tekst }))));

  // van een melding: de klacht zelf; van een ander scherm: het formulier
  const over = klachtVooraf, id = new URLSearchParams(location.search).get('klacht');
  klachtVooraf = null;
  if (over) {
    const [soort, ref] = [over.split(':')[0], over.split(':').slice(1).join(':')];
    const bij = [...document.querySelectorAll('[data-klachtbij]')].find((b) => b.dataset.klachtbij === over);
    klachtOver(bij || $('#klachten [data-klachtnieuw]'), soort, ref);
  } else if (id && !tekenKlachten.getoond) {
    const kaart = [...document.querySelectorAll('[data-klacht]')].find((k) => k.dataset.klacht === id);
    if (kaart) { kaart.scrollIntoView({ block: 'center' }); kaart.focus({ preventScroll: true }); }
  }
  tekenKlachten.getoond = true;
}
