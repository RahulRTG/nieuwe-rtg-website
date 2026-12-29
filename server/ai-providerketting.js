/* De providerkeuze: lokale en externe beschikbaarheid, volgorde en expliciete uitschakeling.
   Uitvoering, budget en uitwijk na een fout blijven in ai.js. */
'use strict';
const Anthropic = require('./anthropic');
const OpenAI = require('./openai');
const Gemini = require('./gemini');
const LocalAI = require('./local-ai');
const Loes = require('./loes');

// welke aanbieders in welke volgorde; env kan de volgorde overschrijven
function bouwKetting(opts) {
  opts = opts || {};
  if (opts.uit === true || process.env.RTG_AI_UIT === '1') return [];
  const externUit = opts.externUit === true || process.env.RTG_EXTERNE_AI_UIT === '1';
  const localUrl = opts.localUrl || (opts.local && opts.local.baseURL) || process.env.LOCAL_AI_URL || process.env.LOCAL_AI_BASE_URL;
  const beschikbaar = {
    local: () => localUrl ? new LocalAI(Object.assign({}, opts.local, { baseURL: localUrl })) : null,
    claude: () => !externUit && (opts.anthropicKey || process.env.ANTHROPIC_API_KEY) ? new Anthropic(opts.anthropic) : null,
    openai: () => !externUit && (opts.openaiKey || process.env.OPENAI_API_KEY) ? new OpenAI(opts.openai) : null,
    gemini: () => !externUit && (opts.geminiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) ? new Gemini(opts.gemini) : null,
    /* Loes doet alleen mee als adres, sleutel en model ALLE DRIE zijn ingesteld
       (zie ./loes.js): er is geen gedocumenteerd standaardadres om op te gokken. */
    loes: () => !externUit && (opts.loes ? true : Loes.loesIngesteld()) ? new Loes(opts.loes) : null
  };
  beschikbaar.lokaal = beschikbaar.local;
  const gekozen = opts.volgorde || process.env.AI_VOLGORDE || 'local,loes,claude,openai,gemini';
  const volgorde = (Array.isArray(gekozen) ? gekozen : String(gekozen).split(','))
    .map(s => s.trim().toLowerCase()).map(n => n === 'lokaal' ? 'local' : n).filter(n => beschikbaar[n]);
  const ketting = [];
  for (const naam of [...new Set(volgorde)]) { const c = beschikbaar[naam](); if (c) ketting.push(c); }
  return ketting;
}
module.exports = { bouwKetting };
