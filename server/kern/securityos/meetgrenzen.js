'use strict';
// Alleen de door RTG opgegeven grenzen. Bronbetrouwbaarheid en goedkeuring
// moeten onafhankelijk worden bewezen; deze berekening geeft geen vrijgave.
const JAAR_MS = 365 * 24 * 60 * 60 * 1000;
function tijdgrens({ duurMs, onzekerheidMs, bronAanwezig, effectGecontroleerd }, grensMs) {
  if (bronAanwezig !== true || effectGecontroleerd !== true ||
      !Number.isFinite(duurMs) || duurMs < 0 || !Number.isFinite(onzekerheidMs) || onzekerheidMs < 0)
    return { status:'niet uitgevoerd', reden:'meting-of-klokbewijs-ontbreekt' };
  return { status:duurMs + onzekerheidMs <= grensMs ? 'bewezen' : 'gefaald',
    duurMs, onzekerheidMs, grensMs };
}
function beschikbaarheid(m = {}) {
  const { ingebruiknameMs, nuMs, beginMs, gemetenMs, uitvalMs, onbekendMs,
    resolutieMs, goedgekeurdeResolutieMs, onafhankelijkeMeetketen } = m;
  if (![ingebruiknameMs, nuMs, beginMs, gemetenMs, uitvalMs, onbekendMs, resolutieMs, goedgekeurdeResolutieMs]
    .every(Number.isFinite) || nuMs <= ingebruiknameMs || uitvalMs < 0 || gemetenMs <= 0 ||
      onbekendMs !== 0 || resolutieMs <= 0 || goedgekeurdeResolutieMs <= 0 ||
      resolutieMs > goedgekeurdeResolutieMs || onafhankelijkeMeetketen !== true)
    return { status:'niet uitgevoerd', reden:'meetperiode-of-onafhankelijke-meetketen-onvoldoende' };
  const periodeMs = Math.min(JAAR_MS, nuMs - ingebruiknameMs);
  if (beginMs !== nuMs - periodeMs || gemetenMs !== periodeMs || uitvalMs > periodeMs)
    return { status:'niet uitgevoerd', reden:'meetvenster-onvolledig-of-opnieuw-gestart' };
  const budgetMs = periodeMs / 100000;
  return { status:uitvalMs <= budgetMs ? 'bewezen' : 'gefaald', periodeMs, uitvalMs, budgetMs,
    jaarprestatie:periodeMs === JAAR_MS };
}
function transacties({ bevestigd, hersteld, onafhankelijkeReferentie } = {}) {
  if (onafhankelijkeReferentie !== true || !Array.isArray(bevestigd) || !bevestigd.length ||
      !Array.isArray(hersteld) || [...bevestigd, ...hersteld].some(r => !r ||
        typeof r.id !== 'string' || !r.id || !/^[a-f0-9]{64}$/.test(r.effectSha256 || '')) ||
      new Set(bevestigd.map(r => r.id)).size !== bevestigd.length)
    return { status:'niet uitgevoerd', reden:'onafhankelijke-transactiereferentie-ontbreekt' };
  const ontbreekt = bevestigd.filter(b => !hersteld.some(r => r.id === b.id && r.effectSha256 === b.effectSha256)).map(r => r.id);
  const dubbel = [...new Set(hersteld.filter((r, i) => hersteld.findIndex(h => h.id === r.id) !== i).map(r => r.id))];
  return { status:ontbreekt.length || dubbel.length ? 'gefaald' : 'bewezen', ontbreekt, dubbel };
}
module.exports = { JAAR_MS, tijdgrens, beschikbaarheid, transacties };
