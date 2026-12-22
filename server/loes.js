/* Loes (HostYourAI, Groningen) als externe aanbieder in de uitwijkketen.

   WAT WE WETEN EN WAT NIET. Loes is een Nederlandstalige assistent die volgens
   de aanbieder op GPU's in de EU draait en gesprekken niet gebruikt om modellen
   te trainen (persbericht, oktober 2026). Een openbare ontwikkelaars-API vonden
   we op 21 december 2026 NIET gedocumenteerd. Deze aanbieder gaat daarom uit van
   een OpenAI-compatibel eindpunt (/v1/chat/completions) en RAADT NIETS: adres,
   sleutel en model moeten alle drie expliciet zijn ingesteld. Ontbreekt er één,
   dan staat Loes niet in de keten -- er is geen ingebakken standaardadres dat
   stil naar een verkeerde host wijst.

   EXTERN BLIJFT EXTERN. EU-verwerking is geen eigen server: Loes telt in de
   status als externe aanbieder (`hybride` naast lokaal), valt onder
   RTG_EXTERNE_AI_UIT, onder de kostengrens en onder de hoofdkraan van de meter.
   Zolang er geen tarief in RTG_AI_PRIJZEN staat, boekt de meter Loes tegen het
   duurste bekende tarief: liever te vroeg dicht dan te laat.

     LOES_API_URL   basisadres van het eindpunt, alleen https (met of zonder /v1)
     LOES_API_KEY   de sleutel van HostYourAI
     LOES_MODEL     de modelnaam die het eindpunt verwacht */
'use strict';
const OpenAI = require('./openai');

function normaliseerLoesUrl(rauw) {
  const s = String(rauw || '').trim().replace(/\/+$/, '').replace(/\/v1$/i, '');
  if (!s) throw new Error('LOES_API_URL ontbreekt.');
  let u;
  try { u = new URL(s); } catch (e) { throw new Error('LOES_API_URL is geen geldige URL.'); }
  /* http alleen naar dit apparaat zelf (een lokale doorgeefproxy of de toets);
     alles wat het huis verlaat gaat versleuteld. */
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const loopback = host === 'localhost' || host === '::1' || /^127\./.test(host);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && loopback))
    throw new Error('LOES_API_URL moet https gebruiken: de sleutel en de gesprekstekst gaan over het internet.');
  return s;
}

/* Is Loes volledig ingesteld? Gedeeltelijk telt niet: dat is een fout die
   server/config/productie-ai.js meldt, en hier betekent het "niet in de keten". */
function loesIngesteld(env) {
  const e = env || process.env;
  return !!(e.LOES_API_KEY && e.LOES_API_URL && e.LOES_MODEL);
}

class Loes extends OpenAI {
  constructor(opts) {
    opts = opts || {};
    const model = opts.model || process.env.LOES_MODEL || '';
    if (!model) throw new Error('LOES_MODEL ontbreekt. Kies expliciet welk Loes-model RTG gebruikt.');
    const apiKey = opts.apiKey || process.env.LOES_API_KEY || '';
    if (!apiKey) throw new Error('LOES_API_KEY ontbreekt.');
    super({ apiKey, baseURL: normaliseerLoesUrl(opts.baseURL || process.env.LOES_API_URL),
      maxRetries: opts.maxRetries != null ? opts.maxRetries : 1,
      timeout: opts.timeout || Number(process.env.LOES_TIMEOUT_MS) || 120000,
      modelVoor: () => model });
    this.naam = 'loes';
    this.model = model;
  }
}

module.exports = Loes;
module.exports.Loes = Loes;
module.exports.loesIngesteld = loesIngesteld;
module.exports._intern = { normaliseerLoesUrl };
