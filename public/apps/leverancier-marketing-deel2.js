/* Het marketingscherm, deel twee: DE OCHTEND, DE DRAAIBOEKEN en DE REPURPOSER.

   De ochtend (server/kern/marketing/ochtend.js) is een lezing: hij toont wat
   de balie meestuurt en schrijft niets.

   De draaiboeken voor nurture en win-back (server/kern/marketing/draaiboeken.js,
   MARKETING.md par. 3.2).

   Een draaiboek is een regel en geen lijst: de zaak ziet hier hoeveel
   aangemelde klanten er nu in vallen, nooit wie. Starten legt een voorstel op
   de balie; pas goedkeuren daar verstuurt, aan wie er DAN in valt.

   De Repurposer (server/kern/marketing/hergebruik.js) maakt van een
   goedgekeurd stuk voorstellen voor de andere uitgangen; hij verstuurt niets.

   Deelt $, api, meld en laadBalie met leverancier-marketing.js; dat bestand
   roept toonOchtend en laadDraaiboeken aan. */

function toonOchtend(o) {
  if (!o) { $('#ochtendTitel').textContent = 'De ochtend is niet te lezen.'; $('#ochtend').innerHTML = ''; return; }
  $('#ochtendTitel').textContent = o.kop;
  $('#ochtend').innerHTML = o.regels.map((r) =>
    '<p class="ds-meta" data-regel="' + esc(r.id) + '">' +
      (r.aandacht ? 'Aandacht: ' : r.graad !== 'gemeten' ? 'Niet na te kijken: ' : '') + esc(r.tekst) +
      (r.items || []).filter((i) => i.reden).map((i) => ' (' + esc(UITGANG[i.uitgang] || i.uitgang) + ': ' + esc(i.reden) + ')').join('') +
    '</p>').join('');
}

function dbKeuze() {
  const b = { draaiboek: $('#dbId').value };
  if (b.draaiboek === 'winback') b.dagen = Number($('#dbDagen').value);
  return b;
}
async function telDraaiboek() {
  $('#dbDagenVeld').hidden = $('#dbId').value !== 'winback';
  try {
    const t = await api('/api/supplier/marketing/draaiboek', dbKeuze());
    $('#dbTelling').textContent = t.aantal + ' van de ' + t.aangemeld + (t.aangemeld === 1 ? ' aangemelde klant valt' : ' aangemelde klanten vallen') + ' nu in deze regel.';
  } catch (e) { $('#dbTelling').textContent = e.message; }
}
async function laadDraaiboeken() {
  const d = await api('/api/supplier/marketing/draaiboek', {});
  $('#dbDagen').innerHTML = d.dagen.map((n) => '<option value="' + n + '"' + (n === 90 ? ' selected' : '') + '>' + n + ' dagen</option>').join('');
  await telDraaiboek();
}
async function startDraaiboek() {
  const b = $('#dbStart'); b.disabled = true;
  try {
    const r = await api('/api/supplier/marketing/draaiboek/start', { ...dbKeuze(), onderwerp: $('#dbOnderwerp').value.trim(), kern: $('#dbKern').value.trim() });
    meld('Het draaiboek ligt op de balie; er is nog niets verstuurd. Nu ' + r.aantal + (r.aantal === 1 ? ' ontvanger.' : ' ontvangers.'));
    $('#dbOnderwerp').value = ''; $('#dbKern').value = '';
    await laadBalie();
  } catch (e) { meld(e.message); } finally { b.disabled = false; }
}


function hergebruikKnop(v) {
  if (v.status !== 'goedgekeurd' || v.afgeleidVan) return '';
  return '<div class="ds-handelingen"><button class="ds-knop ds-knop--stil" type="button" data-hergebruik="1" data-ds-actie="Hergebruiken">Hergebruik voor andere uitgangen</button></div>';
}
async function hergebruik(knop) {
  knop.disabled = true;
  try {
    const r = await api('/api/supplier/marketing/hergebruik', { id: knop.closest('[data-voorstel]').dataset.voorstel });
    const n = r.voorstellen.length;
    meld(n + (n === 1 ? ' nieuw voorstel ligt' : ' nieuwe voorstellen liggen') + ' op de balie; er is nog niets verstuurd.' +
      (r.overgeslagen.length ? ' Overgeslagen: ' + r.overgeslagen.map((o) => UITGANG[o.uitgang] || o.uitgang).join(', ') + ' (ligt er al).' : ''));
  } catch (e) { meld(e.message); }
  await laadBalie();
}
