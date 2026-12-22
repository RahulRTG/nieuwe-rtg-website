(function (w) {
  'use strict';
  function borging(x) {
    var stappen = [
      ['RTG One', x.projectId ? 'Het gekoppelde project krijgt na definitieve goedkeuring een uitvoeringstaak.' : 'Het besluit en de beoordelingen blijven in het gezamenlijke werkgeheugen.'],
      ['Vier-ogenroute', Number(x.vereist || 1) > 1 ? 'Pas na ' + Number(x.vereist) + ' bevoegde beoordelingen wordt uitvoering vrijgegeven.' : 'Eén bevoegde beoordeling volstaat voor dit risiconiveau.'],
      ['RTDocs', x.documentId ? 'Document ' + (x.documentTitel || x.documentId) + ' blijft gekoppeld aan dit besluit.' : 'Er is geen RTDocs-document aan dit voorstel gekoppeld.'],
      ['Auditspoor', 'Rol, keuze, reden en tijdstip worden onveranderlijk aan de beoordeling toegevoegd.']
    ];
    return stappen.map(function (s, i) { return '<div class="dr-borgstap ds-werkdocument-borgstap"><i>' + (i + 1) + '</i><span><b>' + s[0] + '</b><small>' + w.DecisionRoomUtil.veilig(s[1]) + '</small></span></div>'; }).join('');
  }
  /* Reden en voorwaarde werden per beoordeling gevraagd en bewaard, maar
     alleen de reden van de laatste was te zien. */
  function stemmen(x) {
    var U = w.DecisionRoomUtil, keuze = { goedgekeurd: 'Akkoord', afgewezen: 'Niet uitvoeren', aanpassen: 'Terug voor aanpassing' };
    var lijst = Array.isArray(x.stemmen) ? x.stemmen : [];
    if (!lijst.length) return '';
    return '<h3>Beoordelingen</h3>' + lijst.map(function (v, i) {
      return '<div class="dr-borgstap ds-werkdocument-borgstap"><i>' + (i + 1) + '</i><span><b>' + U.veilig(v.label || 'Beoordelaar') + ' · ' + U.veilig(keuze[v.besluit] || v.besluit) + '</b><small>' +
        U.veilig(v.reden || 'Geen reden opgegeven.') + (v.voorwaarde ? ' Voorwaarde: ' + U.veilig(v.voorwaarde) : '') + ' · ' + U.veilig(new Date(v.at).toLocaleString(document.documentElement.lang || undefined)) + '</small></span></div>';
    }).join('');
  }
  /* De aanvrager kreeg op het eigen voorstel het beslisformulier en pas na
     verzenden een weigering. Hij mag niet beslissen, wel intrekken. */
  function eigen(x) {
    var U = w.DecisionRoomUtil;
    return '<form class="dr-leeg ds-werkdocument-leeg" id="drIntrekForm"><h2>U wacht op beoordeling.</h2><p>Dit is uw eigen voorstel: ' + U.veilig(x.titel) + '. Een ander beoordeelt het; u kunt het intrekken zolang er niet is besloten.</p>' + stemmen(x) +
      '<label class="dr-invoer ds-werkdocument-invoer"><span>Waarom trekt u het in?</span><textarea name="reden" maxlength="400" class="ds-invoer ds-invoer--tekst"></textarea></label>' +
      '<button class="ds-knop ds-knop--klein dr-secundair ds-werkdocument-secundair" type="submit">Trek voorstel in</button></form>';
  }
  async function trekIn(formulier, id, api, melding, ververs) {
    var waarom = String(new FormData(formulier).get('reden') || '').trim();
    if (!waarom) { melding('Zeg kort waarom u het voorstel intrekt.'); return; }
    try { await api('/api/rtgone/goedkeuring/intrek', { id: id, reden: waarom }); await ververs(); melding('Uw voorstel is ingetrokken.'); }
    catch (fout) { melding(fout.message); }
  }
  function gesloten(x) {
    var U = w.DecisionRoomUtil, b = x.besluit || {}, labels = { goedgekeurd: 'Goedgekeurd', afgewezen: 'Niet uitvoeren', aanpassen: 'Terug voor aanpassing', ingetrokken: 'Ingetrokken door de aanvrager' };
    if (x.status === 'ingetrokken') b = { reden: x.intrekReden };
    var vervolg = x.status === 'goedgekeurd' && x.projectId ? '<a class="dr-primair ds-werkdocument-primair" href="/apps/project-room.html?project=' + encodeURIComponent(x.projectId) + '&huis=' + encodeURIComponent(x.huis || 'rtg') + '">Open uitvoering →</a>' : '';
    return '<div class="dr-leeg ds-werkdocument-leeg"><h2>' + U.veilig(labels[x.status] || x.status) + '</h2><p>' + U.veilig(b.reden || 'De keuze is vastgelegd in het besluitregister.') + '</p>' + stemmen(x) + '<button class="ds-knop ds-knop--klein dr-secundair ds-werkdocument-secundair" type="button" data-dr-open="archief">Open besluitregister</button>' + vervolg + '</div>';
  }
  function teken(root, x, staat) {
    var vak = root.querySelector('#drBesluit'), U = w.DecisionRoomUtil;
    if (!x) { vak.innerHTML = '<div class="dr-leeg ds-werkdocument-leeg"><h2>Geen afweging geopend.</h2><p>Kies eerst een voorstel uit de besluitagenda.</p><button class="ds-knop ds-knop--klein dr-secundair ds-werkdocument-secundair" type="button" data-dr-open="agenda">Naar agenda</button></div>'; return; }
    if (x.status !== 'wacht') { vak.innerHTML = gesloten(x); return; }
    var mij = staat && staat.governance && staat.governance.key;
    if (mij && x.aanvrager === mij) { vak.innerHTML = eigen(x); return; }
    vak.innerHTML = '<form class="dr-besluitkaart ds-werkdocument-besluitkaart" id="drBesluitForm"><div class="dr-besluitkeuzes ds-werkdocument-besluitkeuzes"><span class="dr-label ds-werkdocument-label">' + U.veilig(x.type || 'operations') + '</span><h2>' + U.veilig(x.titel) + '</h2><p>Kies wat er met het voorstel gebeurt. De reden reist mee naar iedereen die het vervolg uitvoert.</p><div class="dr-radios ds-werkdocument-radios">' +
      '<label class="dr-radio ds-werkdocument-radio"><input type="radio" name="besluit" value="goedkeuren" checked><span><b>Akkoord' + (Number(x.vereist || 1) > 1 ? ' als bevoegde beoordelaar' : '') + '</b><small>Uitvoering start pas wanneer de volledige route rond is.</small></span></label>' +
      '<label class="dr-radio ds-werkdocument-radio"><input type="radio" name="besluit" value="terug"><span><b>Terug voor aanpassing</b><small>Het voorstel sluit als aanpassen; de aanvrager ziet waarom.</small></span></label>' +
      '<label class="dr-radio ds-werkdocument-radio"><input type="radio" name="besluit" value="afwijzen"><span><b>Niet uitvoeren</b><small>Het besluit sluit zonder de voorgestelde verandering.</small></span></label></div>' +
      '<label class="dr-invoer ds-werkdocument-invoer"><span>Reden van uw keuze</span><textarea name="reden" maxlength="600" placeholder="Wat moet de volgende mens begrijpen?" class="ds-invoer ds-invoer--tekst"></textarea></label>' +
      '<label class="dr-invoer ds-werkdocument-invoer"><span>Voorwaarde bij akkoord · optioneel</span><textarea name="voorwaarde" maxlength="600" placeholder="Bijvoorbeeld: alleen na controle van Finance" class="ds-invoer ds-invoer--tekst"></textarea></label>' +
      '<div class="dr-beslis ds-werkdocument-beslis"><button type="button" data-dr-open="afweging" class="ds-knop ds-knop--klein">Nogmaals afwegen</button><button class="ds-knop ds-knop--klein dr-primair ds-werkdocument-primair" type="submit">Menselijk bevestigen →</button></div></div>' +
      '<aside class="dr-borging ds-werkdocument-borging"><div class="dr-ey ds-werkdocument-ey">Na uw bevestiging</div><h3>Borging zonder extra zoekwerk.</h3>' + borging(x) + '<div class="dr-grens ds-werkdocument-grens"><b>De mens beslist.</b> Uw keuze wordt met tijd, rol, dossier en gebruikte bron vastgelegd. Rahul kan voorbereiden, nooit bevestigen.</div></aside></form>';
  }
  w.DecisionRoomBesluit = Object.freeze({ teken: teken, trekIn: trekIn });
}(window));
