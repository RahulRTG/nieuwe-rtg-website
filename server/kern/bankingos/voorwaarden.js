/* BankingOS, de overeenkomst: waar beide partijen op tekenen, en verder niets.

   ER IS GEEN VELD VOOR EEN ANDERE VERGOEDING. Een licentie, startbedrag, minimum, prijs per
   gebruiker of uurtarief is hier niet uitgezet maar bestaat niet, en een onbekend veld wordt
   geweigerd. Het percentage heeft geen standaard: zonder ingevuld percentage geen voorstel. */
'use strict';
const { hashVan } = require('../../lib/keten');
const { maandnr, maanden } = require('./rekenen');
const VELDEN = ['naam', 'scope', 'modules', 'rechtsgebied', 'bps', 'van', 'tot', 'maxVergoedingCenten', 'facturatie',
  'verificatie', 'correctie', 'geschillen', 'beeindiging', 'exit', 'koper'];
const MODULES = ['afstemming', 'kostenanalyse'];
const fout = (error, status = 400) => ({ error, status });
const tekst = (v, n = 500) => typeof v === 'string' ? v.trim().slice(0, n) : '';

function lees(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return fout('Geef de voorwaarden van de overeenkomst.');
  const vreemd = Object.keys(b).filter(k => !VELDEN.includes(k));
  if (vreemd.length) return fout('Onbekende voorwaarde: ' + vreemd.join(', ').slice(0, 120) + '. Naast het aandeel in de besparing bestaat er geen vergoeding.');
  if (!Number.isInteger(b.bps) || b.bps < 1 || b.bps > 5000)
    return fout('Leg het percentage uitdrukkelijk vast, tussen 0,01% en 50%. Er is geen standaard.');
  if (maandnr(b.van) === null || maandnr(b.tot) === null || maanden(b.van, b.tot) < 1 || maanden(b.van, b.tot) > 60)
    return fout('Kies een begin- en eindmaand, samen hoogstens 60 maanden. Langer vraagt een nieuwe overeenkomst.');
  if (b.maxVergoedingCenten != null && (!Number.isSafeInteger(b.maxVergoedingCenten) || b.maxVergoedingCenten < 1))
    return fout('Een maximum voor de vergoeding is een positief bedrag in centen, of leeg.');
  if (!Array.isArray(b.modules) || !b.modules.length || b.modules.some(m => !MODULES.includes(m)))
    return fout('Kies minstens één onderdeel: ' + MODULES.join(', ') + '.');
  if (!['maand', 'kwartaal', 'jaar'].includes(b.facturatie)) return fout('Kies per maand, kwartaal of jaar afrekenen.');
  const uit = { bps: b.bps, van: b.van, tot: b.tot, maxVergoedingCenten: b.maxVergoedingCenten == null ? null : b.maxVergoedingCenten,
    modules: [...new Set(b.modules)], facturatie: b.facturatie };
  for (const k of ['naam', 'scope', 'rechtsgebied', 'verificatie', 'correctie', 'geschillen', 'beeindiging', 'exit']) {
    uit[k] = tekst(b[k], k === 'naam' ? 100 : 1000);
    if (!uit[k]) return fout('Vul "' + k + '" in; zonder die afspraak is de overeenkomst niet compleet.');
  }
  const k = b.koper || {};
  uit.koper = Object.fromEntries(['naam', 'adres', 'plaats', 'land', 'btwNummer'].map(x => [x, tekst(k[x], 120)]));
  if (['naam', 'adres', 'plaats', 'btwNummer'].some(x => !uit.koper[x])) return fout('Voor de factuur zijn naam, adres, plaats en btw-nummer van de instelling nodig.');
  /* De factuurmotor kan de vermelding "btw verlegd" nog niet dragen. Liever hier stoppen dan
     een buitenlandse bank een factuur met de verkeerde btw sturen. */
  if (uit.koper.land !== 'NL') return fout('Afrekenen kan voorlopig alleen met een instelling in Nederland; verlegde btw is nog niet aangesloten.', 409);
  return { voorwaarden: uit };
}

/* Tekenen gaat op de INHOUD: verandert er een letter, dan is het een andere hash. */
const hash = o => hashVan({ id: o.id, werkruimte: o.werkruimte, ...o.voorwaarden, koper: { ...o.voorwaarden.koper } });
const getekend = o => !!(o && o.aangeboden && o.aanvaard && o.aangeboden.hash === hash(o) && o.aanvaard.hash === hash(o));

module.exports = { lees, hash, getekend, tekst, fout, MODULES };
