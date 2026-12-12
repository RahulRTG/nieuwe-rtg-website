'use strict';
const { WORLDS } = require('../../server/kern/personalos/contract');
/* Een snelle lege/foute respons is geen geslaagde bedrijfsactie. Dit contract
   valideert de lokale benchmark, niet de bevoegdheid van een productiesessie. */
function controleerCompositie(antwoord, verwacht) {
  const c = antwoord && antwoord.json && antwoord.json.composition;
  if (!antwoord || !antwoord.json || antwoord.json.ok !== true || antwoord.json.preview === true || !c ||
      c.schemaVersion !== 1 || typeof c.contextRef !== 'string' || !c.contextRef.startsWith('private:') ||
      typeof c.subjectRef !== 'string' || !c.subjectRef.startsWith('member:') ||
      typeof c.compositionVersion !== 'string' || !c.compositionVersion.startsWith('c_') ||
      !Array.isArray(c.worlds) || !c.worlds.length ||
      c.worlds.some(w => !w || !WORLDS.includes(w.id) || !Array.isArray(w.capabilities) || !w.capabilities.length ||
        w.capabilities.some(k => !k || typeof k.id !== 'string' || !k.id || typeof k.name !== 'string' || !k.name ||
          typeof k.url !== 'string' || !k.url.startsWith('/apps/') || k.url.includes('..'))) ||
      !String(antwoord.cache || '').split(',').map(s => s.trim()).includes('no-store'))
    throw new Error('Geen bruikbare private compositie; deze meting mag geen prestatieresultaat opleveren.');
  if (verwacht && ['subjectRef', 'contextRef', 'compositionVersion'].some(k => c[k] !== verwacht[k]))
    throw new Error('Compositie of context veranderde tijdens de meting.');
  return c;
}
function percentiel(waarden, n) {
  if (!Array.isArray(waarden) || !waarden.length || waarden.some(v => !Number.isFinite(v) || v < 0) ||
      !Number.isFinite(n) || n < 0 || n > 100) throw new Error('Geen geldige meetreeks.');
  const sorted = [...waarden].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * n / 100) - 1)];
}
module.exports = { controleerCompositie, percentiel };
