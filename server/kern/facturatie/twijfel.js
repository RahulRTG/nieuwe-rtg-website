/* WAARAAN DE LEZER VAN EEN FACTUUROPDRACHT TWIJFELT (./opdracht.js, MARKETING.md par. 6.6a).

   Tot 27 december 2026 werd "2 shirts, 25 euro elk" een factuur van 25 euro, en "aanbetaling 30% van 1500
   euro" een van 1500, zonder een woord erbij op de kaart. Staat er naast het bedrag iets wat de lezer niet
   begrijpt, dan gaat de opdracht nu terug met de vraag wat het is:

     een prijs per stuk   "a", "per les", "p.p.", "25 euro elk", "2 taarten van 35 euro". Elk ander getal
                          en elk telwoord kan dan het aantal zijn, en twee dagen ook
     een som              "30% van", "de helft van", "80 euro * 3"

   NIETS HIER LEEST EEN GETAL ANDERS: een regel kan een opdracht alleen teruggeven. Staat er geen prijs per
   stuk, dan is het bedrag het hele bedrag ("6 flessen wijn 72 euro"). En wie "1 x" voor zijn omschrijving
   zet, zegt zelf wat het aantal is: een getal daarachter is omschrijving. Puur. */
'use strict';
const { inclusiefIn } = require('./zonderbtw');
const { eenheidVan } = require('./getallen');

const W = '(?<![\\p{L}\\d])', E = '(?![\\p{L}\\d])';

/* "per trein", "per bank" en "per omgaande" zeggen niets over de prijs. */
const PER = 'per\\s+(?!(?:trein|boot|bus|taxi|auto|fiets|vliegtuig|post|koerier|e?-?mail|bank|pin|incasso|over(?:boeking|schrijving)|omgaande|direct|abuis)' + E + ')';
const NAAM = '((?:(?:\\d+|halve?)\\s+)?\\p{L}[\\p{L}\\d²]*)';
const ERACHTER = new RegExp('^\\s*,?\\s*(?:(?:' + PER + '|\\/\\s*)' + NAAM + '|(p(?:[./]\\s?\\p{L}{1,3}' + E + '\\.?)+|p[pu]' + E + ')|(?:de|het)\\s+(\\p{L}[\\p{L}\\d²]*)|(?:elk|ieder|stuk)' + E + ')', 'iu');
const ERVOOR = new RegExp(W + '(?:' + PER + NAAM + '|(?:elke?|iedere?)(?:\\s+' + NAAM + ')?|telkens)\\s*[:=]?\\s*$', 'iu');
const KORTE_PERIODE = /^p[./]\s?(?:m|mnd|w|wk|j|jr)\.?$/iu;      // "30 euro p/m" is een prijs, ook zonder aantal

/* De prijs is per iets. `naam` is wat de mens daarover leest, `soort` de eenheid van ./getallen.js. */
function perStuk(rest, p) {
  const na = ERACHTER.exec(rest.slice(p.tot)), voor = ERVOOR.exec(rest.slice(0, p.van));
  if (na && na[3] && !eenheidVan(na[3]) && !/^man$/i.test(na[3])) return null;      // "45 euro de man", "80 euro het uur"
  if (!na && !voor) return null;
  const woord = na ? na[1] || na[3] : voor[1] || voor[2], kort = na && na[2];
  return { naam: kort || 'per ' + (woord || 'stuk'), soort: kort ? (KORTE_PERIODE.test(kort) ? 'periode' : 'maat') : eenheidVan(woord),
    van: na ? p.tot : p.van - voor[0].length, tot: na ? p.tot + na[0].length : p.van };
}

const DEEL = new RegExp('(?<!' + W + 'incl(?:usief)?\\.?\\s*)' + W + '\\d[\\d.,]*\\s*(?:%|(?:procent|pct)' + E + ')|' + W + '(?:helft|derde|(?:drie)?kwart)\\s+van\\s+(?:de\\s+)?¤', 'giu');
const VAN_PRIJS = /^(?:%|\p{L}+)?\s*van\s+(?:de\s+)?¤/iu;
const STER = /[\d¤·]\s*[*×]\s*[¤·]|¤\s*[*×]\s*\d/u;
const CIJFERS = ['twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien', 'elf', 'twaalf'];

/* `r` is wat ./getallen.js vond, `n` het aantal, `a` of er "a" voor de prijs staat, `maal` het teken in
   "8 uur * 45 euro". Terug komt { vraag } of { waarom }, of null als er niets te vragen is. */
function twijfel(zin, r, p, n, a, maal) {
  const kaal = inclusiefIn(zin).reduce((s, x) => s.slice(0, x.van) + '·'.repeat(x.tot - x.van) + s.slice(x.tot), r.rest);
  const zelfGezegd = n && n.soort === 'stuk';
  const deel = [...kaal.matchAll(DEEL)].find((m) => !zelfGezegd || m.index > p.van || m.index < n.van || /¤$/.test(m[0]) || VAN_PRIJS.test(kaal.slice(m.index + m[0].length)));
  if (deel) return { vraag: 'Ik lees "' + zin.slice(deel.index, deel.index + deel[0].length).replace(/\s+van\s.*$/i, '') + '", en een deel van een bedrag rekent dit voorstel niet uit. Noem het bedrag dat op de factuur moet staan, inclusief btw. Hoort het bij de omschrijving, schrijf dan "1 x ... a ... euro".' };
  if (STER.test(maal ? r.rest.slice(0, p.van - maal[0].length) + r.rest.slice(p.van) : r.rest)) return { waarom: 'Ik lees het aantal niet.' };
  if (zelfGezegd) return null;

  const stuk = perStuk(r.rest, p), van = !a && !stuk && new RegExp(W + 'van\\s*$', 'iu').test(r.rest.slice(0, p.van));
  if (!a && !stuk && !van) return null;
  const getal = (van ? r.voorPrijs : [...r.vooraan.filter((x) => stuk || x.van < p.van), ...r.voorPrijs, ...r.los]).find((x) => x.tekst !== '1' && !(stuk && x.van >= stuk.van && x.van < stuk.tot));
  if (n) return getal ? { waarom: 'Ik lees meer dan een aantal.' } : null;
  const tijd = stuk && (stuk.soort === 'uur' || stuk.soort === 'dag');      // "90 minuten a 80 euro per uur" is geen 90 x 80
  /* "1 x" helpt niet als het getal midden in de zin een nieuw stuk begint: "1 x taart, 3 broden a 35 euro". */
  if (getal && r.vooraan.some((x) => /[^\s,]/.test(zin.slice(0, x.van)))) return { waarom: 'Ik weet niet of ' + getal.tekst + ' het aantal is.' };
  if (getal && !tijd) {
    const prijs = ' ... a ' + (Number.isInteger(p.waarde) ? p.waarde : p.waarde.toFixed(2).replace('.', ',')) + ' euro"';
    const i = CIJFERS.indexOf(getal.tekst.toLowerCase()), cijfer = /^\d/.test(getal.tekst) ? getal.tekst : i < 0 ? '' : i + 2;
    return { vraag: 'Is ' + getal.tekst + ' het aantal? Schrijf dan ' + (cijfer ? '"' + cijfer + ' x' + prijs : 'het getal zelf, met een x erachter') + '. Hoort het bij de omschrijving, schrijf dan "1 x ' + getal.tekst + prijs + '.' };
  }
  if (van) return null;
  if (r.meerDagen) return { waarom: 'Ik lees meer dan een dag of maand, en geen aantal.' };
  if (r.klok) return { waarom: 'Ik lees het aantal niet.' };
  return stuk && stuk.soort !== 'periode' ? { waarom: 'Ik lees een prijs ' + stuk.naam + ' en geen aantal.' } : null;
}

module.exports = { twijfel };
