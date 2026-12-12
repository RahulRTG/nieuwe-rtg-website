/* Afgebakende media-omzettingen, zonder waarnemingsmodel. De invoer is een
   bestaand tijdregelbestand of expliciete beeldgegevens, nooit geluid/pixels.
   Ongeldige invoer wordt geheel geweigerd: geen stille gedeeltelijke import. */
'use strict';
const { schoonCues, CUES_MAX, CUE_TEKST } = require('./ondertitels');
const fout = error => ({ ok: false, status: 422, ai: false, error, reden: error });
const object = v => v && typeof v === 'object' && !Array.isArray(v);
const velden = (v, keys) => object(v) && Object.keys(v).every(k => keys.includes(k));
const tekst = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max &&
  !/[<>\u0000-\u001f\u007f]/.test(v);

function importeerTijdregels(bron, duurS) {
  if (typeof bron !== 'string' || Buffer.byteLength(bron, 'utf8') > 65536)
    return fout('Kies een RTG-tijdregelbestand van maximaal 64 KiB.');
  let doc;
  try { doc = JSON.parse(bron); } catch (e) { return fout('Het tijdregelbestand is geen geldige JSON.'); }
  if (!velden(doc, ['versie', 'regels']) || doc.versie !== 1 || !Array.isArray(doc.regels) ||
      !doc.regels.length || doc.regels.length > CUES_MAX)
    return fout('Gebruik versie 1 met 1 tot ' + CUES_MAX + ' tijdregels.');
  if (typeof duurS !== 'number' || !Number.isFinite(duurS) || duurS <= 0 || duurS > 21600)
    return fout('Wacht tot de videoduur bekend is (maximaal zes uur).');
  let einde = 0;
  for (const [i, r] of doc.regels.entries()) {
    if (!velden(r, ['van', 'tot', 'tekst']) || !tekst(r.tekst, CUE_TEKST) ||
        ![r.van, r.tot].every(n => typeof n === 'number' && Number.isFinite(n) &&
          Math.abs(n * 10 - Math.round(n * 10)) < 1e-8) ||
        r.van < einde || r.tot <= r.van || r.tot > duurS)
      return fout('Tijdregel ' + (i + 1) + ' is ongeldig. Gebruik oplopende, niet-overlappende tijden in tienden van seconden, binnen de videoduur, en maximaal ' + CUE_TEKST + ' tekens gewone tekst.');
    einde = r.tot;
  }
  return { ok: true, ai: false, bron: 'tijdregelbestand-v1',
    ondertitels: schoonCues(doc.regels, duurS),
    toelichting: 'Tijdregels uit uw bestand; geen spraakherkenning of controle tegen het geluid.' };
}

function beschrijfBeeld(invoer) {
  if (!velden(invoer, ['onderwerp', 'handeling', 'plaats']) ||
      !tekst(invoer.onderwerp, 60) || !tekst(invoer.handeling, 60) ||
      (invoer.plaats !== undefined && invoer.plaats !== '' && !tekst(invoer.plaats, 40)))
    return fout('Vul onderwerp (maximaal 60 tekens), handeling (60) en eventueel plaats (40) in. Gebruik gewone tekst op één regel, geen onbekende velden.');
  const beschrijving = invoer.onderwerp.trim() + ': ' + invoer.handeling.trim() +
    (invoer.plaats && invoer.plaats.trim() ? ' · ' + invoer.plaats.trim() : '');
  return { ok: true, ai: false, handmatig: false, bron: 'beeldgegevens-v1',
    bijschrift: beschrijving, beschrijving,
    toelichting: 'Samengesteld uit uw gegevens, niet uit beeldherkenning. Controleer of dit het beeld goed beschrijft.' };
}
module.exports = { importeerTijdregels, beschrijfBeeld };
