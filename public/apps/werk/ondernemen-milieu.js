(function () {
  'use strict';
  const K = window.RTGWerk, e = K.esc;
  function formulier() {
    return '<details><summary>Milieueffect van dit scenario (optioneel)</summary><label><input type="checkbox" name="milieuAan"> Eigen meetbron en emissiefactor toevoegen</label>' +
      '<fieldset data-on-milieu disabled><legend>Bereik en herkomst van de berekening</legend><div class="ds-on-velden">' +
      '<label>Hoeveelheid<input class="veld" type="number" name="milieuHoeveelheid" min="0" max="1000000000" step="any" required></label>' +
      '<label>Eenheid<select class="veld" name="milieuEenheid">' + ['kWh','km','liter','kg','stuk'].map(x => '<option>' + x + '</option>').join('') + '</select></label>' +
      '<label>Factor in kg CO2e per gekozen eenheid<input class="veld" type="number" name="milieuFactor" min="0" max="1000000" step="any" required></label>' +
      '<label>Meetwijze<select class="veld" name="milieuMeetwijze"><option value="gemeten">Zelf gemeten</option><option value="schatting">Eigen schatting</option></select></label>' +
      '<label>Meetdatum<input class="veld" type="date" name="milieuMeetdatum" required></label>' +
      [['meetbron','Meetbron of bewijsreferentie'],['factorBron','Bron van de factor'],['factorVersie','Versie van de factor'],['bereik','Wat omvat deze berekening']].map(([key,label]) =>
        '<label>' + label + '<input class="veld" name="milieu_' + key + '" maxlength="300" required></label>').join('') + '</div></fieldset></details>';
  }
  function lees(f) {
    if (!f.elements.milieuAan?.checked) return undefined;
    const v = Object.fromEntries(new FormData(f));
    return { hoeveelheid: Number(v.milieuHoeveelheid), factor: Number(v.milieuFactor), eenheid: v.milieuEenheid, factorEenheid: 'kg CO2e/' + v.milieuEenheid,
      meetwijze: v.milieuMeetwijze, meetdatum: v.milieuMeetdatum, meetbron: v.milieu_meetbron,
      factorBron: v.milieu_factorBron, factorVersie: v.milieu_factorVersie, bereik: v.milieu_bereik };
  }
  document.getElementById('mLijst').addEventListener('change', ev => {
    if (ev.target.name === 'milieuAan') ev.target.form.querySelector('[data-on-milieu]').disabled = !ev.target.checked;
  });
  function resultaat(m) {
    return m ? '<h4>Milieuberekening op uw bronopgave</h4><p>' + e(m.hoeveelheid) + ' ' + e(m.eenheid) + ' × ' + e(m.factor) + ' ' + e(m.factorEenheid) +
      ' = ' + e(m.kgCO2e) + ' kg CO2e.</p><p>Meetbron: ' + e(m.meetbron) + ' (' + e(m.meetwijze) + ', ' + e(m.meetdatum) +
      '). Factor: ' + e(m.factorBron) + ', versie ' + e(m.factorVersie) + '. Bereik: ' + e(m.bereik) + '.</p><p>' + e(m.let) + '</p>' :
      '<p>Milieueffect: niet berekend; geen meetbron en factor opgegeven.</p>';
  }
  window.RTGWorkMilieu = { formulier, lees, resultaat };
})();
