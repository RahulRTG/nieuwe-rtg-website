/* Opvang in het partnerportaal (os-portaal.html, server: kern/rtfos/opvang-partner.js).
   De aanbieder zet hoeveel plekken er vrij zijn, zegt een plek toe of weigert met een reden,
   en meldt de aankomst. Hij ziet een codenaam en geen verhaal. Heeft de partner geen opvang
   in de samenwerking staan, dan verschijnt dit blok niet. */
/* global RTGAccountDeur, esc, $ */
'use strict';
const PLEKSTAND = { aangevraagd: 'nieuwe aanvraag', geaccepteerd: 'toegezegd', aangekomen: 'aangekomen', vervolg: 'aangekomen', geweigerd: 'geweigerd',
  vervallen: 'vervallen', ingetrokken: 'ingetrokken', teruggenomen: 'teruggenomen', afgerond: 'afgerond' };

async function toonOpvang(code) {
  const vraag = async (pad, body) => {
    const res = await fetch('/api/rtfos/portaal/partner/opvang' + pad, { method: 'POST', headers: RTGAccountDeur.kop({ 'Content-Type': 'application/json' }), body: JSON.stringify(Object.assign({ code }, body || {})) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(d.error || 'Er ging iets mis.'), { status: res.status });
    return d;
  };
  const vak = $('#opvang'), tijd = t => new Date(t).toLocaleString(document.documentElement.lang || 'nl', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  let r;
  try { r = await vraag(''); } catch (e) { if (e.status !== 403) vak.innerHTML = '<div class="kaart"><div class="melder">' + esc(e.message) + '</div></div>'; return; }
  const knop = (stap, tekst, id, stil) => '<button class="knop' + (stil ? ' stil' : '') + '" data-pstap="' + stap + '" data-id="' + esc(id) + '">' + tekst + '</button>';
  const reden = '<input class="veld pReden" maxlength="240" placeholder="Reden" aria-label="Reden">';
  const plek = id => (r.voorzieningen.find(v => v.id === id) || {}).naam || '';
  const rij = x => '<div class="lijnrij" data-prij="' + esc(x.id) + '"><span class="naam"><b>' + esc(x.codenaam) + '</b></span><span class="pil">' + esc(PLEKSTAND[x.status] || x.status) + '</span>' +
    '<div class="sub">' + esc(plek(x.voorzieningId)) + (x.status === 'geaccepteerd' ? ', vrijgehouden tot ' + esc(tijd(x.geldigTot)) : '') + '</div>' +
    (x.status === 'aangevraagd' ? '<div class="rij">' + knop('ja', 'Plek toezeggen', x.id) + reden + knop('nee', 'Weigeren', x.id, true) + '</div>' : '') +
    (x.status === 'geaccepteerd' ? '<div class="rij">' + knop('aankomst', 'Aangekomen', x.id) + reden + knop('terug', 'Plek terugnemen', x.id, true) + '</div>' : '') + '</div>';
  const open = r.reserveringen.filter(x => ['aangevraagd', 'geaccepteerd'].includes(x.status)), rest = r.reserveringen.filter(x => !open.includes(x)).slice(-10).reverse();
  vak.innerHTML = '<div class="kaart"><div class="sec">Opvang: aanvragen</div><div id="pMelding"></div>' + (open.map(rij).join('') || '<div class="leeg">Er wacht geen aanvraag.</div>') + rest.map(rij).join('') + '</div>' +
    '<div class="kaart"><div class="sec">Opvang: vrije plekken</div>' + (r.voorzieningen.map(v => '<div class="lijnrij" data-prij="' + esc(v.id) + '"><span class="naam">' + esc(v.naam) + '</span>' +
      '<span class="pil">' + (v.capaciteitVers ? esc(v.capaciteit.beschikbaar) + ' vrij tot ' + esc(tijd(v.capaciteit.geldigTot)) : 'aantal verlopen') + '</span>' +
      '<div class="rij"><input class="veld pAantal" type="number" min="0" max="10000" placeholder="Vrije plekken" aria-label="Vrije plekken">' +
      '<select class="veld pUren" aria-label="Hoe lang geldt dit?"><option value="4">4 uur</option><option value="12" selected>12 uur</option><option value="23">bijna een dag</option></select>' + knop('aantal', 'Bijwerken', v.id) + '</div></div>').join('') ||
      '<div class="leeg">Het RTF-kantoor heeft nog geen plek voor u toegevoegd.</div>') +
      '<div class="uitleg">Een aantal geldt hoogstens een dag. Daarna telt het niet meer, zodat niemand op een oud getal afgaat.</div></div>';
  vak.querySelectorAll('[data-pstap]').forEach(b => b.addEventListener('click', async () => {
    const id = b.dataset.id, vakje = b.closest('[data-prij]'), w = k => { const e = vakje.querySelector('.' + k); return e ? e.value : ''; };
    b.disabled = true;
    try {
      if (b.dataset.pstap === 'aantal') await vraag('/capaciteit', { voorzieningId: id, beschikbaar: w('pAantal') === '' ? -1 : w('pAantal'), geldigTot: new Date(Date.now() + Number(w('pUren')) * 3600000).toISOString() });
      if (b.dataset.pstap === 'ja') await vraag('/besluit', { id, accepteer: true });
      if (b.dataset.pstap === 'nee') await vraag('/besluit', { id, accepteer: false, reden: w('pReden') });
      if (b.dataset.pstap === 'aankomst') await vraag('/aankomst', { id });
      if (b.dataset.pstap === 'terug') await vraag('/terug', { id, reden: w('pReden') });
      await toonOpvang(code);
    } catch (e) { b.disabled = false; $('#pMelding').innerHTML = '<div class="melder">' + esc(e.message) + '</div>'; $('#pMelding').scrollIntoView({ block: 'center' }); }
  }));
}
