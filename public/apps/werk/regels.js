(function () {
  'use strict';
  var K = window.RTGWerk, root = document.getElementById('wkRegels');
  if (!K || !root) return;
  var inhoud = root.querySelector('[data-regels-inhoud]'), status = root.querySelector('[data-regels-status]');
  var ronde = 0, stand, vergeleken, plan, sessie;
  var identiteit = function () { return K.sessieVersie(); };
  K.bijSessiewissel(function () {
    ++ronde; stand = null; vergeleken = null; plan = null;
    inhoud.replaceChildren(); status.textContent = '';
  });
  function actueel(n) { return root.isConnected && !document.getElementById('vStatus').hidden &&
    sessie === identiteit() && n === ronde; }
  function meld(t) { status.textContent = t; }
  function veld(naam) { return inhoud.querySelector('[name="' + naam + '"]'); }
  function wisVoorstel() {
    ++ronde; vergeleken = null; plan = null;
    var uit = inhoud.querySelector('[data-regels-uit]'); if (uit) uit.replaceChildren();
    meld('Invoer gewijzigd. Vergelijk opnieuw voordat u opslaat.');
  }
  async function vraag(pad, body) {
    var r = await K.api(pad, body);
    if (r.status >= 400 || r.body.error) throw new Error(r.body.error || 'De aanvraag is niet gelukt.');
    return r.body;
  }
  function voorstel() {
    if (veld('herstelIndex').value !== '') return { regelId: veld('regelId').value,
      soort: veld('soort').value, herstelIndex: Number(veld('herstelIndex').value) };
    var p = { soort: veld('soort').value, boven: veld('boven').value,
      land: veld('land').value.trim(), afdeling: veld('afdeling').value.trim(),
      eist: Array.from(veld('eist').selectedOptions).map(function (o) { return o.value; }) };
    if (veld('regelId').value) p.regelId = veld('regelId').value;
    return p;
  }
  function vul() {
    var r = stand.regels.find(function (x) { return x.id === veld('regelId').value; });
    veld('herstelIndex').innerHTML = '<option value="">Huidige regel bewerken</option>' +
      (r && r.historie || []).map(function (h, i) {
        return '<option value="' + i + '">Herstel versie ' + (i + 1) + ' · ' + K.esc(h.at) + '</option>';
      }).join('');
    veld('herstelIndex').disabled = !r || !(r.historie || []).length;
    vulHerstel();
  }
  function vulHerstel() {
    var r = stand.regels.find(function (x) { return x.id === veld('regelId').value; });
    var herstel = veld('herstelIndex').value !== '';
    var waarden = herstel ? r.historie[Number(veld('herstelIndex').value)].was : r;
    veld('soort').value = r ? r.soort : 'contract';
    veld('soort').disabled = !!r;
    veld('boven').value = waarden && Number.isSafeInteger(waarden.bovenCenten) ? waarden.bovenCenten / 100 : (herstel ? '' : 500);
    veld('land').value = waarden && waarden.land || ''; veld('afdeling').value = waarden && waarden.afdeling || '';
    ['boven', 'land', 'afdeling', 'eist'].forEach(function (naam) { veld(naam).disabled = herstel; });
    Array.from(veld('eist').options).forEach(function (o) { o.selected = !!(waarden && Array.isArray(waarden.eist) && waarden.eist.includes(o.value)); });
  }
  root.querySelector('[data-regels-open]').addEventListener('click', async function () {
    sessie = identiteit(); var n = ++ronde; plan = null; vergeleken = null;
    inhoud.replaceChildren(); meld('Regels laden…');
    try {
      var r = await vraag('/regels', {}); if (!actueel(n)) return;
      stand = r;
      inhoud.innerHTML = '<form data-regels-form><p><label>Regel<br><select class="veld" name="regelId"><option value="">Nieuwe regel</option>' +
        r.regels.filter(function (x) { return ['contract', 'uitgave'].includes(x.soort); }).map(function (x) {
          return '<option value="' + K.esc(x.id) + '">' + K.esc(x.soort + ' · boven ' + x.bovenEuro + ' ' + r.valuta) + '</option>';
        }).join('') + '</select></label></p>' +
        '<p><label>Versie<br><select class="veld" name="herstelIndex"></select></label></p>' +
        '<p><label>Soort<br><select class="veld" name="soort"><option value="contract">Contract</option><option value="uitgave">Uitgave</option></select></label></p>' +
        '<p><label>Drempel (' + K.esc(r.valuta) + ')<br><input class="veld" name="boven" type="number" min="0" step="0.01" required></label></p>' +
        '<p><label>Landcode (optioneel)<br><input class="veld" name="land" maxlength="2" pattern="[A-Za-z]{2}"></label></p>' +
        '<p><label>Afdeling (optioneel)<br><input class="veld" name="afdeling" maxlength="40"></label></p>' +
        '<p><label>Vereiste goedkeuringsrechten<br><select class="veld" name="eist" multiple required>' + r.rechten.map(function (recht) {
          return '<option value="' + K.esc(recht) + '">' + K.esc(recht) + '</option>';
        }).join('') + '</select></label></p>' +
        '<p><label>Proefbedragen, één per regel (punt voor decimalen)<br><textarea class="veld" name="proeven" required>500\n500.01\n5000\n5000.01</textarea></label></p>' +
        '<button class="knop" type="submit">Gevolgen vergelijken</button></form><div data-regels-uit></div>';
      vul();
      inhoud.querySelector('form').addEventListener('input', wisVoorstel);
      inhoud.querySelector('form').addEventListener('change', function (e) {
        if (e.target.name === 'regelId') vul();
        if (e.target.name === 'herstelIndex') vulHerstel();
        wisVoorstel();
      });
      inhoud.querySelector('form').addEventListener('submit', vergelijk);
      meld('Geen wijziging opgeslagen. Drempels gelden boven het bedrag, niet op het bedrag zelf.');
    } catch (e) { if (actueel(n)) meld(e.message); }
  });
  async function vergelijk(e) {
    e.preventDefault(); if (!actueel(ronde)) return;
    var n = ++ronde, p = voorstel(); plan = null; vergeleken = null;
    inhoud.querySelector('[data-regels-uit]').replaceChildren(); meld('Gevolgen vergelijken…');
    var proeven = veld('proeven').value.split(/\r?\n/).filter(function (x) { return x.trim(); }).map(function (waarde) {
      return { waarde: waarde.trim(), land: veld('land').value.trim(), afdeling: veld('afdeling').value.trim() };
    });
    try {
      var r = await vraag('/regels/simulatie', { soort: p.soort, regelsVersie: stand.regelsVersie, voorstel: p, proeven: proeven });
      if (!actueel(n)) return;
      vergeleken = p;
      var uit = inhoud.querySelector('[data-regels-uit]');
      uit.innerHTML = '<h4>Vergelijking - niets geactiveerd</h4><ul>' + r.proeven.map(function (x, i) {
        return '<li>' + K.esc((x.waardeCenten / 100).toFixed(2) + ' ' + r.valuta + ': nu ' +
          (r.huidigeProeven[i].eist.join(' + ') || 'geen aanvullende eis') + '; voorstel ' +
          (x.eist.join(' + ') || 'geen aanvullende eis')) + '</li>';
      }).join('') + '</ul><p>' + K.esc(r.uitleg) + '</p><p>Niet beoordeeld: ' +
        K.esc(r.nietBeoordeeld.join(', ')) + '.</p><button class="knop" type="button" data-regels-plan>Opslaan voorbereiden</button>';
      uit.querySelector('button').addEventListener('click', bereidVoor);
      meld('Lees de vergelijking. Voorbereiden slaat de regel nog niet op.');
    } catch (fout) { if (actueel(n)) meld(fout.message + ' Vernieuw de regels bij een versieconflict.'); }
  }
  async function bereidVoor() {
    if (!vergeleken || !actueel(ronde)) return;
    var n = ++ronde; inhoud.querySelector('[data-regels-plan]').disabled = true;
    if (!window.RTGWerkBroker) return meld('De veilige commandobediening ontbreekt. Laad de pagina opnieuw.');
    if (window.RTGWerkBroker.gebruikt()) {
      document.getElementById('wkRahulTab').click();
      window.RTGWerkBroker.regel({ regelsVersie: stand.regelsVersie, regelVoorstel: vergeleken }, function () { return actueel(n); });
      meld('Beoordeel en bevestig het regelvoorstel in Rahul. Hier is nog niets opgeslagen.');
      return;
    }
    try {
      var r = await vraag('/handeling/plan', { regelsVersie: stand.regelsVersie, regelVoorstel: vergeleken });
      if (!actueel(n)) return;
      plan = r.plan;
      var uit = inhoud.querySelector('[data-regels-uit]');
      uit.innerHTML = '<h4>Bevestig uw beslissing</h4><p>' + K.esc(plan.samenvatting) +
        '</p><p>Dit plan verloopt na ' + K.esc(plan.geldigMinuten) + ' minuten. Er is nog geen regel opgeslagen.</p>' +
        '<button class="knop p" type="button" data-regels-doe>Deze regel opslaan</button>';
      uit.querySelector('button').addEventListener('click', uitvoeren);
      meld('Controleer de inhoud voordat u bevestigt.');
    } catch (e) { if (actueel(n)) meld(e.message + ' Vergelijk opnieuw.'); }
  }
  async function uitvoeren() {
    if (!plan || !actueel(ronde)) return;
    var p = plan, n = ++ronde; plan = null;
    inhoud.querySelector('[data-regels-doe]').disabled = true; meld('Uw beslissing wordt vastgelegd…');
    try {
      var r = await vraag('/handeling/doe', { planId: p.id, bevestiging: p.bevestiging });
      if (!actueel(n)) return;
      inhoud.querySelector('[data-regels-uit]').textContent = 'Regel opgeslagen. Actiebon: ' + r.actiebon.id + '.';
      meld('Vernieuw de regels voordat u een volgende wijziging maakt.');
    } catch (e) { if (actueel(n)) meld(e.message + ' De uitkomst kan onzeker zijn; controleer de regels voordat u opnieuw begint.'); }
  }
})();
