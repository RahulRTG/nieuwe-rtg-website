/* DE BESLUITEN OP DE RAADSTAFEL -- het kantoor (kantoor.html) en de stadspartner
   (partner.html) zitten aan dezelfde tafel en zien dus hetzelfde besluit met dezelfde
   knoppen. Wie er stemt, zegt niet dit scherm maar de server: elke kant heeft haar eigen
   route en sleutel. RTGRaadstafel.besluiten(lijst, esc, klasse) tekent; .bind({...}) hangt
   voorstel, stem en sluiten eraan. */
window.RTGRaadstafel = (function () {
  'use strict';
  function besluiten(lijst, esc, klasse) {
    const erbij = klasse.knop ? ' ' + klasse.knop : '';
    return (lijst || []).map(b => {
      const id = esc(b.id), stemmen = b.stemmen.map(s => (s.voor ? '✓ ' : '✕ ') + esc(s.wie) + ' (' + esc(s.kant) + ')').join(' · ') || 'nog geen stemmen';
      return '<div class="' + klasse.rij + '"><b>' + esc(b.titel) + '</b> -- ' + esc(b.voorstel)
        + '<div class="kpi">door ' + esc(b.door) + ' · status: <b>' + esc(b.status) + '</b>' + (b.uitslag ? ' (' + esc(b.uitslag) + ')' : '') + '</div>'
        + '<div class="kpi">' + stemmen + '</div>' + (b.status !== 'open' ? '' : '<div class="rij">'
          + '<button class="knop stil' + erbij + '" data-stem="' + id + '" data-voor="1">Voor</button><button class="knop stil' + erbij + '" data-stem="' + id + '" data-voor="0">Tegen</button><button class="knop stil' + erbij + '" data-sluit="' + id + '">Sluit besluit</button></div>') + '</div>';
    }).join('') || '<div class="leeg">Nog geen besluiten.</div>';
  }
  /* `api(pad, body)` is de eigen ingang van het scherm. */
  function bind({ api, vraag, opnieuw, voorstel, fout }) {
    const doe = async (knop, pad, body) => {
      knop.disabled = true;
      try { await api(pad, body); await opnieuw(); } catch (e) { knop.disabled = false; if (fout) fout(e); else alert(e.message); }
    };
    const op = (wat, fn) => document.querySelectorAll('[data-' + wat + ']').forEach(k => k.addEventListener('click', () => fn(k, k.dataset[wat])));
    op('voorstel', (k, projectId) => { if (voorstel) return voorstel(k, projectId); const tekst = prompt(vraag); if (tekst) doe(k, 'besluit-start', { projectId, voorstel: tekst }); });
    op('stem', (k, besluitId) => doe(k, 'stem', { besluitId, voor: k.dataset.voor === '1' }));
    op('sluit', (k, besluitId) => doe(k, 'besluit-sluit', { besluitId }));
  }
  return { besluiten, bind };
})();
