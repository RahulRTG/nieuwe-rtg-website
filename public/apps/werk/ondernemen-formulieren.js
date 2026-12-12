(function () {
  'use strict';
  const e = window.RTGWerk.esc;
  const geld = (n, g) => window.RTGWorkOndernemenUI.geld(n, g);
  const getal = (naam, label, waarde, stap = '1', min = '0') => '<label>' + e(label) + '<input class="veld" type="number" name="' + naam +
    '" value="' + e(waarde) + '" min="' + min + '" step="' + stap + '" required></label>';
  function formScenario(p) {
    const g = p.geld, unit = 10 ** g.decimalen;
    return '<details><summary>Scenario doorrekenen</summary><p>Vul uw eigen aannames in. De afgesproken prijs blijft behouden.</p>' +
      '<form data-on-form="scenario" data-project="' + e(p.id) + '"><div class="ds-on-velden">' +
      getal('prijs', 'Prijs in ' + g.valuta, g.voorstelMinor === null ? '' : g.voorstelMinor / unit, String(1 / unit)) +
      getal('minuten', 'Eigen arbeid in minuten', '') +
      getal('uurtarief', 'Interne uurkosten in ' + g.valuta, '', String(1 / unit)) +
      getal('overigeKosten', 'Overige kosten in ' + g.valuta, '', String(1 / unit)) +
      '<label>Eigen inkoopaanname in ' + e(g.valuta) + ' (leeg = bekende kosten)<input class="veld" type="number" name="inkoopBasis" min="0" step="' + (1 / unit) + '"></label>' +
      getal('inkoopPct', 'Wijziging bekende inkoop en uitgaven (%)', '0', '0.01', '-100') +
      '</div>' + window.RTGWorkMilieu.formulier() + '<button class="knop" type="submit">Scenario berekenen</button><div data-on-uit role="status" aria-live="polite"></div></form></details>';
  }
  function formUitgave(p, mag) {
    const g = p.geld;
    if (!mag) return '<p>Een opdrachtuitgave indienen vraagt een persoonlijk account met financiële rechten.</p>';
    if (g.valuta !== 'EUR' || g.decimalen !== 2) return '<p>Opdrachtuitgaven zijn hier alleen voor EUR aangesloten.</p>';
    if (p.stand === 'geannuleerd') return '';
    const keuze = g.leveranciers.filter(l => l.vast && l.bedragMinor > 0 && !g.uitgaven.some(u => u.leveranciersTaakId === l.id));
    return '<details><summary>Uitgave bij deze opdracht indienen</summary><form data-on-form="uitgave" data-project="' + e(p.id) + '">' +
      '<p>De uitgave gaat naar de bestaande goedkeuringsroute. Een andere bevoegde persoon keurt haar goed.</p><div class="ds-on-velden">' +
      '<label>Leveranciersafspraak<select class="veld" name="leveranciersTaakId"><option value="">Overige opdrachtkosten</option>' +
      keuze.map(l => '<option value="' + e(l.id) + '">' + e(l.titel) + ' · ' + e(geld(l.bedragMinor, g)) + '</option>').join('') + '</select></label>' +
      '<label>Omschrijving<input class="veld" name="omschrijving" maxlength="160" required></label>' +
      '<label>Begunstigde<input class="veld" name="begunstigde" maxlength="80" required></label>' +
      getal('bedrag', 'Uitgavebedrag in EUR', '', '0.01') +
      '<label>Factuurnummer (optioneel)<input class="veld" name="factuur" maxlength="40"></label>' +
      '<label>IBAN (optioneel)<input class="veld" name="iban" maxlength="34"></label></div>' +
      '<button class="knop" type="submit">Uitgave indienen</button><div data-on-uit role="status" aria-live="polite"></div></form></details>';
  }
  window.RTGWorkOndernemenFormulieren = { uitgave: formUitgave, scenario: formScenario };
})();
