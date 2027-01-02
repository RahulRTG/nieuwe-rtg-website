/* Wat er van een project terugkomt (server: kern/rtfos/les.js en netwerk-terug.js).

   Stoppen vraagt een reden; delen met andere steden is een vinkje dat uit staat.
   Een verbetering op een overgenomen blauwdruk is een voorstel: de andere stad
   beslist. api, doe, esc, melding, tekenTab en $ komen uit os.html. */
/* global doe, esc, melding, tekenTab, $ */
'use strict';
const TERUG_STOPT = ['idee', 'aanvraag', 'goedgekeurd', 'actief', 'gepauzeerd'];
const terugVeld = (klas, naam, max) => '<input class="veld ' + klas + '" maxlength="' + max + '" placeholder="' + esc(naam) + '" aria-label="' + esc(naam) + '">';

function terugwegProject(p) {
  let uit = '';
  if (p.les) {
    uit += '<div class="sub">Gestopt: ' + esc(p.les.reden) + (p.les.oorzaak ? ' Vermoedelijke oorzaak: ' + esc(p.les.oorzaak) : '') +
      (p.les.gedeeld ? ' (gedeeld met andere steden)' : '') + '</div>';
  }
  if (p.uitBlauwdruk && ['actief', 'afgerond'].includes(p.status)) {
    uit += '<details><summary>Verbetering op de blauwdruk voorstellen</summary><div class="rij breed">' +
      terugVeld('tAanpak', 'De verbeterde aanpak, volledig', 1500) + terugVeld('tWaarom', 'Waarom werkt dit beter?', 1000) +
      '<button class="knop stil" data-tverbeter="' + esc(p.id) + '">Voorstellen</button></div></details>';
  }
  if (TERUG_STOPT.includes(p.status)) {
    uit += '<details><summary>Project stoppen</summary><div class="rij breed">' +
      terugVeld('tReden', 'Waarom stopt het? Geen namen.', 600) + terugVeld('tOorzaak', 'Wat was denkt u de oorzaak?', 600) +
      (p.uitBlauwdruk ? '<label class="uitleg"><input type="checkbox" class="tDelen"> Andere steden mogen dit lezen bij de blauwdruk</label>' : '') +
      '<button class="knop stil" data-tstop="' + esc(p.id) + '">Definitief stoppen</button></div></details>';
  }
  return uit;
}

function terugwegKnoppen() {
  const in_ = (b, klas) => b.parentNode.querySelector(klas);
  $('#tabIn').querySelectorAll('[data-tstop]').forEach(b => b.addEventListener('click', () => {
    const delen = in_(b, '.tDelen');
    doe('project/status', { id: b.dataset.tstop, status: 'gestopt', reden: in_(b, '.tReden').value,
      oorzaak: in_(b, '.tOorzaak').value, delen: !!(delen && delen.checked) }, tekenTab);
  }));
  $('#tabIn').querySelectorAll('[data-tverbeter]').forEach(b => b.addEventListener('click', () =>
    doe('blauwdruk/verbetering', { projectId: b.dataset.tverbeter, aanpak: in_(b, '.tAanpak').value, waarom: in_(b, '.tWaarom').value },
      async r => { await tekenTab(); melding(r.melding, true); })));
}

const TERUG_STAND = { voorgesteld: 'wacht op besluit', overgenomen: 'overgenomen', afgewezen: 'afgewezen' };
function terugwegBlauwdruk(b) {
  return (b.versie > 1 ? '<div class="sub">Versie ' + esc(b.versie) + '</div>' : '') +
    (b.waarschuwingen || []).map(x => '<div class="sub">Let op, gestopt in ' + esc(x.uitStad || '?') + ': ' + esc(x.reden) +
      (x.oorzaak ? ' Vermoedelijke oorzaak: ' + esc(x.oorzaak) : '') + ' Dit is een vermoeden.</div>').join('') +
    (b.verbeteringen || []).map(v => '<div class="sub"><b>Verbetering uit ' + esc(v.uitStad || '?') + '</b> (' + esc(TERUG_STAND[v.stand] || v.stand) + '): ' +
      esc(v.aanpak) + ' Waarom: ' + esc(v.waarom) + (v.reden ? ' Reden van het besluit: ' + esc(v.reden) : '') + '</div>' +
      (v.kanBeslissen ? '<div class="rij breed">' + terugVeld('tBesluit', 'Reden (verplicht bij afwijzen)', 600) +
        '<button class="knop stil" data-tja="' + esc(v.id) + '" data-bd="' + esc(b.id) + '">Overnemen in de blauwdruk</button>' +
        '<button class="knop stil" data-tnee="' + esc(v.id) + '" data-bd="' + esc(b.id) + '">Afwijzen</button></div>' : '')).join('');
}
function terugwegBesluiten() {
  const zet = (sel, veld, besluit) => $('#tabIn').querySelectorAll(sel).forEach(b => b.addEventListener('click', () =>
    doe('blauwdruk/verbetering/besluit', { id: b.dataset.bd, verbetering: b.dataset[veld], besluit,
      reden: b.parentNode.querySelector('.tBesluit').value }, tekenTab)));
  zet('[data-tja]', 'tja', 'overgenomen');
  zet('[data-tnee]', 'tnee', 'afgewezen');
}
