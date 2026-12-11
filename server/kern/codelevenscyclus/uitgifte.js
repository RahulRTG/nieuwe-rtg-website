/* Een nieuw codebewijs opbouwen: scope, verval en willekeurige bearer code.
   Deze eigenaar schrijft niets; de levenscyclus commit code en koppeling samen. */
'use strict';
const DEFAULT_DAGEN = 90;
const DEFAULT_MAX_GEBRUIK = 500;
const MAX_DAGEN = 366;
const MAX_GEBRUIK = 10000;

module.exports = ({ crypto, rid, hash, schoon }) => {
  const getal = (v, standaard, max) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= 1 ? Math.min(n, max) : standaard;
  };
  function maak(invoer, at, rotatie, rijen) {
    const scopes = [...new Set([].concat(invoer.scope || []).map(schoon).filter(Boolean))];
    const issuer = schoon(invoer.issuer).slice(0, 80);
    const doel = schoon(invoer.doel).slice(0, 80);
    const onderwerp = invoer.onderwerp || {};
    if (!issuer || !doel || !scopes.length || !schoon(onderwerp.soort) || !schoon(onderwerp.id)) {
      return { status: 400, error: 'Een code vereist issuer, doel, scope en onderwerp.' };
    }
    const dagen = getal(invoer.geldig_dagen, DEFAULT_DAGEN, MAX_DAGEN);
    const maxGebruik = getal(invoer.max_gebruik, DEFAULT_MAX_GEBRUIK, MAX_GEBRUIK);
    let kaal, codeHash;
    do {
      // Bearer credential: zestien willekeurige bytes, dus 128 bits.
      kaal = schoon(invoer.prefix).slice(0, 12).toUpperCase() + '-' +
        crypto.randomBytes(16).toString('hex').toUpperCase();
      codeHash = hash(kaal);
    } while (rijen.some(x => x.code_hash === codeHash));
    const r = {
      id: rid(), code_hash: codeHash, issuer, doel, scope: scopes,
      onderwerp: { soort: schoon(onderwerp.soort).slice(0, 40), id: schoon(onderwerp.id).slice(0, 120) },
      issued_at: at, expires_at: new Date(Date.parse(at) + dagen * 86400000).toISOString(),
      max_gebruik: maxGebruik, gebruik: 0, ingetrokken_at: null,
      rotatie: Math.max(1, Math.round(Number(rotatie) || 1)),
      vervangt_id: invoer.vervangt_id || null, geroteerd_naar: null
    };
    return { r, code: kaal };
  }

  return { maak };
};
module.exports.DEFAULT_DAGEN = DEFAULT_DAGEN;
module.exports.DEFAULT_MAX_GEBRUIK = DEFAULT_MAX_GEBRUIK;
