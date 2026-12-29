/* Wat de lezers van bankbestanden delen: bedragen, datums en wanneer een referentie telt. */
'use strict';
const stop = tekst => Object.assign(new Error(tekst), { bestand: true });

/* Uit de TEKST naar honderdsten, zonder via een kommagetal te gaan. Meer dan twee decimalen
   die iets betekenen wordt geweigerd: stil afronden maakt een verschil dat er niet is. */
function naarCenten(s) {
  const m = /^(\d{1,13})(?:[.,](\d*))?$/.exec(String(s));
  if (!m || /[1-9]/.test((m[2] || '').slice(2))) throw stop('Een bedrag is niet leesbaar in hele centen: ' + String(s).slice(0, 30));
  return Number(m[1]) * 100 + Number((m[2] || '').slice(0, 2).padEnd(2, '0'));
}
function datumUit(s) {
  const d = String(s || '').slice(0, 10); if (!d) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)) || new Date(d).toISOString().slice(0, 10) !== d) throw stop('Een datum is niet geldig: ' + d);
  return d;
}
/* Banken schrijven NOTPROVIDED of NONREF als er geen referentie is. Dat is geen kenmerk. */
const bruikbaar = r => !!r && !/^(NOTPROVIDED|NOT PROVIDED|NONREF)$/i.test(r);
module.exports = { naarCenten, datumUit, bruikbaar, stop };
