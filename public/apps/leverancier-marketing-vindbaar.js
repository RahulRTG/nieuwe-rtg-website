/* Vindbaarheid in de RTG-browser (server/kern/marketing/vindbaar.js): alleen
   eigen inhoud en geaggregeerde tellingen lezen; de SEO Writer legt uitsluitend
   een voorstel op dezelfde balie. Geen zoekvragen of bezoekersidentiteiten. */
function maakMarketingVindbaarheid({ $, esc, api, meld, laadBalie }) {
  /* ---- vindbaarheid: lezen wat er staat en geteld is; de SEO Writer legt alleen een voorstel op de balie ---- */
  async function laadVindbaar() {
    const v = await api('/api/supplier/marketing/vindbaarheid', {});
    $('#vbVoorstel').disabled = !v.site;
    if (!v.site) { $('#vbStand').textContent = v.uitleg; $('#vbHuidig').innerHTML = ''; $('#vbSuggesties').innerHTML = ''; return; }
    $('#vbStand').textContent = v.site.adres + '.rtg' + (v.site.online ? '' : ' (nog niet online)') + ': de laatste 30 dagen ' +
      v.rank.verschenen + ' keer in de zoekresultaten en ' + v.rank.geopend + ' keer geopend, langs welke weg dan ook. Niet gemeten: ' + v.nietGemeten.join(', ') + '.';
    $('#vbHuidig').innerHTML = v.vindbaar
      ? '<p class="ds-meta">Beschrijving: ' + esc(v.vindbaar.beschrijving) + '</p><p class="ds-meta">Trefwoorden: ' + esc(v.vindbaar.trefwoorden.join(', ') || 'geen') + '</p>'
      : '<p class="ds-meta">Er staat nog geen beschrijving en geen trefwoord op uw site.</p>';
    $('#vbSuggesties').innerHTML = v.suggesties.length
      ? '<p class="ds-meta">Suggesties uit uw eigen inhoud: ' + v.suggesties.map((g) => esc(g.term) + ' (' + g.bronnen.map(esc).join(', ') + ')').join(', ') + '. Zoekvraag is niet gemeten.</p>' : '';
  }
  async function vindbaarVoorstel() {
    const k = $('#vbVoorstel'); k.disabled = true;
    try {
      await api('/api/supplier/marketing/vindbaarheid/voorstel', {});
      meld('De SEO Writer legde een voorstel op de balie; er staat nog niets op uw site.');
      await laadBalie();
    } catch (e) { meld(e.message); } finally { k.disabled = false; }
  }

  return { laadVindbaar, vindbaarVoorstel };
}
