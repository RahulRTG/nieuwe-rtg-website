/* DE FINANCE-REGELS VAN DE MARKETINGOCHTEND (MARKETING.md par. 6.5).

   Month-End Close en Spend Tracking, als LEZING, net als de rest van de ochtend
   (./ochtend.js): geen eigen opslag, niets geschreven, niets voorgesteld.

   - De afsluiting van vorige maand komt uit kern/fiscaal/aansluiting.js: hoeveel
     van het geld is bewezen, hoeveel wijkt af, hoeveel valt onder geen enkele
     controle. "Bewezen" is dekking, geen juistheid; dat zegt de regel erbij. De
     periode gaat niet op slot: dat is een handeling, en die doet de zaak zelf.
   - De uitgaven komen uit kern/onderneming/crediteuren.js: wat de zaak zelf nog
     moet betalen, en wat er de komende week uit moet. Een optelsom van wat er
     ligt, geen prognose.

   De gegevens komen door `bron` (de smalle ingang opzet/kanalentoegang.js). Een
   bron die faalt, wordt een regel die dat zegt, nooit een nul. */
'use strict';

const euro = (n) => '€ ' + (Math.round(Number(n || 0) * 100) / 100).toFixed(2).replace('.', ',');
const pct = (n) => String(Math.round(Number(n || 0) * 10) / 10).replace('.', ',') + '%';
const onbekend = (id, wat) => ({ id, graad: 'onbekend', aandacht: false, tekst: wat + ': nu niet te lezen.' });

function afsluitingRegel(s) {
  if (!s || s.error) return onbekend('afsluiting', 'De afsluiting van vorige maand');
  const d = s.dekking || {};
  if (!d.totaalCenten) return { id: 'afsluiting', graad: 'gemeten', aandacht: false, tekst: 'In ' + s.periode + ' is er niets om af te sluiten.' };
  if (s.af) {
    return { id: 'afsluiting', graad: 'gemeten', aandacht: false,
      tekst: 'De afsluiting van ' + s.periode + ' sluit: ' + pct(d.bewezenPct) + ' bewezen. Bewezen is dekking, geen juistheid.' };
  }
  return { id: 'afsluiting', graad: 'gemeten', aandacht: true,
    tekst: 'De afsluiting van ' + s.periode + ' sluit nog niet: ' + pct(d.bewezenPct) + ' bewezen, ' + pct(d.uitzonderingPct) +
      ' wijkt af en ' + pct(d.ontbrekendPct) + ' valt onder geen controle.' };
}

function uitgavenRegel(c) {
  if (!c) return onbekend('uitgaven', 'Wat u zelf nog moet betalen');
  const week = c.vooruit && c.vooruit.week ? c.vooruit.week : { aantal: 0, bedrag: 0 };
  const komend = week.aantal ? ' Deze week vervalt er nog ' + euro(week.bedrag) + '.' : '';
  if (c.vervallenAantal) {
    return { id: 'uitgaven', graad: 'gemeten', aandacht: true, aantal: c.vervallenAantal,
      tekst: c.vervallenAantal + (c.vervallenAantal === 1 ? ' factuur van een leverancier is' : ' facturen van leveranciers zijn') +
        ' vervallen (' + euro(c.vervallenBedrag) + ').' + komend };
  }
  return { id: 'uitgaven', graad: 'gemeten', aandacht: false, aantal: 0,
    tekst: 'Geen vervallen facturen van leveranciers.' + komend };
}

module.exports = ({ bron } = {}) => {
  const b = bron || {};
  function regels(code, nuMs) {
    let s = null, c = null;
    try { s = b.afsluiting ? b.afsluiting(code, nuMs) : null; } catch (e) { s = null; }
    try { c = b.uitgaven ? b.uitgaven(code, nuMs) : null; } catch (e) { c = null; }
    return [afsluitingRegel(s), uitgavenRegel(c)];
  }
  return { regels };
};
module.exports.afsluitingRegel = afsluitingRegel;
module.exports.uitgavenRegel = uitgavenRegel;
