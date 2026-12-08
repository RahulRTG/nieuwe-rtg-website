/* Afgebakende formulebouw: geen geraden cellen, operatoren of drempels.
   Alleen een voorstel; de bestaande editor bewaart na menselijk invoegen. */
'use strict';
const { kolIndex } = require('../../../public/shared/rekenmotor');
const FUNCTIES = { som: 'SOM', gemiddelde: 'GEM', minimum: 'MIN', maximum: 'MAX', aantal: 'AANTAL' };
const fout = () => ({ status: 422, code: 'FORMULE_INVOER', opdracht: 'formule',
  error: 'Kies een bewerking en vul alle bijbehorende velden in. Cellen lopen van A1 tot BH500. Er wordt niets geraden of gewijzigd.' });
function cel(s) {
  if (typeof s !== 'string' || !/^[A-Za-z]{1,2}[1-9]\d{0,2}$/.test(s)) return null;
  const m = /^([A-Za-z]+)(\d+)$/.exec(s);
  return kolIndex(m[1]) < 60 && Number(m[2]) <= 500 ? s.toUpperCase() : null;
}
function exacteFormuleVelden(v, namen) {
  return Object.keys(v).length === namen.length && namen.every(n => Object.hasOwn(v, n));
}
function tekst(s) { return typeof s === 'string' && s.length > 0 && s.length <= 80 && !/[\x00-\x1f<>]/.test(s); }
function bouwFormule(vraag) {
  let v = vraag;
  // Het oude tekstpad accepteert alleen deze volledige grammatica.
  if (typeof v === 'string') {
    const m = /^(som|gemiddelde|minimum|maximum|aantal) ([A-Za-z]{1,2}[1-9]\d{0,2}):([A-Za-z]{1,2}[1-9]\d{0,2})$/i.exec(v);
    const tel = /^tel ([A-Za-z]{1,2}[1-9]\d{0,2}) tot ([A-Za-z]{1,2}[1-9]\d{0,2}) op$/i.exec(v);
    v = m ? { bewerking: m[1].toLowerCase(), van: m[2], tot: m[3] }
      : tel ? { bewerking: 'som', van: tel[1], tot: tel[2] } : null;
  }
  if (!v || typeof v !== 'object' || Array.isArray(v) || typeof v.bewerking !== 'string') return fout();
  let voorstel;
  if (Object.hasOwn(FUNCTIES, v.bewerking)) {
    if (!exacteFormuleVelden(v, ['bewerking', 'van', 'tot']) || !cel(v.van) || !cel(v.tot)) return fout();
    const van = cel(v.van), tot = cel(v.tot);
    if (kolIndex(van.replace(/\d/g, '')) > kolIndex(tot.replace(/\d/g, '')) ||
      Number(van.replace(/\D/g, '')) > Number(tot.replace(/\D/g, ''))) return fout();
    voorstel = '=' + FUNCTIES[v.bewerking] + '(' + van + ':' + tot + ')';
  } else if (v.bewerking === 'afronden') {
    if (!exacteFormuleVelden(v, ['bewerking', 'cel', 'decimalen']) || !cel(v.cel) ||
      !Number.isInteger(v.decimalen) || v.decimalen < 0 || v.decimalen > 10) return fout();
    voorstel = '=AFRONDEN(' + cel(v.cel) + ';' + v.decimalen + ')';
  } else if (v.bewerking === 'als') {
    if (!exacteFormuleVelden(v, ['bewerking', 'cel', 'operator', 'drempel', 'ja', 'nee']) || !cel(v.cel) ||
      !['>', '>=', '<', '<=', '=', '<>'].includes(v.operator) || typeof v.drempel !== 'string' ||
      !/^-?\d{1,12}(?:[.,]\d{1,6})?$/.test(v.drempel) || !tekst(v.ja) || !tekst(v.nee)) return fout();
    const quote = s => '"' + s.replace(/"/g, '""') + '"';
    voorstel = '=ALS(' + cel(v.cel) + v.operator + v.drempel.replace(',', '.') + ';' + quote(v.ja) + ';' + quote(v.nee) + ')';
  } else return fout();
  return { status: 200, opdracht: 'formule', stand: 'lokaal', ai: false, handmatig: false,
    bron: 'expliciete-formulebouw-v1', voorstel,
    onderbouwing: { toelichting: 'Vaste formule opgebouwd uit uw gekozen bewerking en velden, zonder AI. Controleer het voorstel en de doelcel; er is nog niets ingevoegd.' } };
}
module.exports = { bouwFormule };
