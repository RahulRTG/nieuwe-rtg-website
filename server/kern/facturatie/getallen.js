/* DE GETALLEN IN EEN FACTUUROPDRACHT (./opdracht.js): welk getal is het bedrag, welk is een
   aantal, en welk is geen van beide?

   Wat op twee manieren te lezen is, is hier geen getal: "1 250 euro", "80-100 euro", "2-3
   uur", "9.30 uur" en "2½ uur" komen terug als "niet zeker". Een betaaltermijn ("binnen 30
   dagen"), een datum en een tijd zijn zeker geen aantal. Tot 27 december 2026 was elk getal
   voor "dagen" of "uur" een aantal: 500 euro met een termijn van 30 dagen werd 15.000 euro,
   en van "2,5 uur" bleef de 5 over.

   Elke lezer geeft de tekst EVEN LANG terug, met de gelezen stukken gevuld: ¤ een bedrag,
   ~ een termijn, · een datum, tijd of aantal. Zo wijst een plek steeds naar dezelfde woorden
   en telt niets twee keer. Puur. */
'use strict';
const { vulop } = require('./zonderbtw');

const W = '(?<![\\p{L}\\d])', E = '(?![\\p{L}\\d])';
const re = (bron, vlag) => new RegExp(bron, vlag || 'giu');

/* "80", "80,50", "1250,50", "1.250" en "1.250,50" zijn bedragen. Een punt met drie
   cijfers erachter is een duizendtal: wie "1.250 euro" typt, bedoelt geen 1,25. */
const BEDRAG = '(?<![\\d.,-]|\\d\\s)(?:\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)(?![.,]?\\d|\\s\\d{3}(?!\\d))';
const GEHEEL = new RegExp('^' + BEDRAG + '$');
const waardeVan = (x) => Number((/^\d{1,3}(?:\.\d{3})+(?:,|$)/.test(x) ? x.replace(/\./g, '') : x).replace(',', '.'));
const leesBedrag = (t) => (GEHEEL.test(String(t || '')) ? waardeVan(String(t)) : null);
/* Een aantal: "3", "1.000", "1,5" of "1.5". Met twee cijfers na een punt kan het een tijd zijn. */
const leesAantal = (t) => (/^(?:\d+|\d{1,3}(?:\.\d{3})+|\d+,\d{1,2}|\d+\.\d)$/.test(String(t || '')) ? waardeVan(String(t)) : null);

const EENHEID = '(?:x|st(?:uks?|k)?|u(?:ur|ren)?|keer|maal|dag(?:en)?|dgn)(?![\\p{L}\\d-])';
/* Waar een prijs "per" kan zijn. `maat` is iets dat je telt zonder eigen eenheid hierboven ("4 x diner,
   45 euro per persoon"); een prijs per `periode` is ook zonder aantal een prijs ("30 euro per maand"). */
const PER = { uur: /^u(?:ur|ren)?$/i, dag: /^(?:dag|dagen|dgn)$/i, stuk: /^(?:x|st|stk|stuks?|keer|maal)$/i,
  maat: /^(?:persoon|couvert|nacht|minuut|fles|doos|kilo|kg|liter|km|kilometer|meter|m2|m²|pagina)$/i, periode: /^(?:week|maand|kwartaal|jaar)$/i };
const eenheidVan = (w) => Object.keys(PER).find((s) => PER[s].test(w)) || null;

/* ---- bedragen ---- */
/* Met "euro" of "€" erbij, of achter "a": "a 80". "8 a 10 personen" en "a 10 cent" zijn geen prijs. */
const MET_EURO = re('(?:€|' + W + 'euro?)\\s*' + BEDRAG + '(?:,-+)?(?:\\s*euro?' + E + ')?|' + BEDRAG + '(?:,-+)?\\s*(?:€|euro?' + E + ')');
const NA_A = re('(?<![\\p{L}\\d]|\\d\\s)[aà@]\\s*' + BEDRAG + '(?:,-+)?(?!\\s*(?:[%$£]|procent|cent|ct|dollar|pond|' + EENHEID + '))', 'gu');
const MUNT = re('€|(?<!\\p{L})(?:euro?|cent(?:en)?)(?!\\p{L})', 'iu');
function bedragenIn(zin) {
  const prijzen = [];
  const pak = (tekst, soort) => tekst.replace(soort, (m, van) => {
    prijzen.push({ van, tot: van + m.length, waarde: leesBedrag(/\d[\d.,]*\d|\d/.exec(m)[0]), a: soort === NA_A });
    return '¤'.repeat(m.length);
  });
  const t = pak(pak(zin, MET_EURO), NA_A);
  // `vaag`: "80 euro 50". `nog`: er staat nog een bedrag, en dat is niet te lezen.
  return { t, prijzen, vaag: /¤ ?\d\d(?:\s*$|[,;.)])/.test(t), nog: MUNT.test(t) };
}

/* ---- wat zeker geen aantal is ---- */
const DUUR = '(?:(?:werk|kalender)?dag(?:en)?|dgn|weken|week|maand(?:en)?|u(?:ur|ren)?)' + E;
const TERMIJN = re(W + '(?:binnen|na|over)\\s+(?:(?:de|een|max\\.?|maximaal|hooguit|uiterlijk|circa|ongeveer)\\s+)?(?:\\d+(?:\\s*(?:-|tot|a|à|of)\\s*\\d+)?|\\p{L}+)\\s*' + DUUR +
  '|' + W + '(?:betaal|betal|termijn|krediet)\\p{L}*:?\\s+(?:(?:van|is|in|op|netto)\\s+)*\\d+\\s*' + DUUR +
  '|\\d+\\s*' + DUUR + '\\s+(?:netto|betaaltermijn|betalingstermijn|na\\s+(?:factuur|ontvangst|levering|oplevering)\\p{L}*)');
const TIJD = '(?:\\d{1,2}u\\d{2}(?!\\d)|\\d{1,2}(?:[.:]\\d{2})?\\s*u(?:ur)?' + E + ')';
const MAAND = '(?:jan(?:uari)?|feb(?:ruari)?|maart|mrt|apr(?:il)?|mei|juni?|juli?|aug(?:ustus)?|sep(?:t(?:ember)?)?|okt(?:ober)?|nov(?:ember)?|dec(?:ember)?)' + E;
const DATUM = '\\d{1,4}[-/]\\d{1,2}[-/]\\d{1,4}|\\d{1,2}\\.\\d{1,2}\\.\\d{2,4}|(?:\\d{1,2}\\s+|' + W + ')' + MAAND + '(?:\\.?\\s+\\d{4})?';
const MOMENT = re(DATUM +
  '|' + W + '(?:van|tussen)\\s+(?:' + TIJD + '|\\d{1,2}(?:[.:]\\d{2})?)\\s*(?:tot|en|t\\/m|-|\u2013)\\s*' + TIJD +
  '|(?<!\\d\\s?)' + W + '(?:om|vanaf|tot)\\s+' + TIJD + '|\\d{1,2}:\\d{2}(?:\\s*u(?:ur)?' + E + ')?');

/* Is de prijs per stuk, dan zeggen deze dat er meer dan een kan zijn: "januari en februari", "3 en 5 januari",
   "week 3 t/m 5", en "1:30 uur" zonder "om" ervoor. */
const DAG = '(?:' + DATUM + '|' + W + '(?:\\d{1,2}[-/]\\d{1,2}|(?:maan|dins|woens|donder|vrij|zater|zon)dag(?:en)?)' + E + ')', TM = '\\s*(?:en|t\\/m|tot(?:\\s+en\\s+met)?|&|\\+|-|\u2013)\\s*';
const MEER_DAGEN = re('(?:' + DAG + '|' + W + '\\d{1,2})' + TM + DAG + '|(?:' + DATUM + ')\\s*,\\s*(?:' + DATUM + ')', 'iu');
const REEKS = re(W + '\\d{1,3}\\s*(?:t\\/m|tot(?:\\s+en\\s+met)?)\\s*\\d{1,3}' + E, 'iu');
const KLOK = re('(?<!(?:' + W + '(?:om|vanaf|tot|van|tussen|en)|' + MAAND + '(?:\\.?\\s+\\d{4})?|\\d[-/]\\d{1,4}|dag|[-\u2013]),?\\s*)' + W + '\\d{1,2}:\\d{2}\\s*u(?:ur)?' + E, 'iu');

/* ---- aantallen ---- */
const GETAL = '[\\d½¼¾]+(?:[.,:/][\\d½¼¾]+)*';
const AANTAL = re('(?<![\\p{L}\\d.,])(' + GETAL + '(?:(?:\\s*(?:-|\u2013|tot|of|a|à)\\s*|\\s)' + GETAL + ')*)\\s*(' + EENHEID + ')');
const TELWOORD = '(?:twee|drie|vier|vijf|zes|zeven|acht|negen|tien|elf|twaalf|\\p{L}+tien|\\p{L}*(?:twintig|dertig|veertig|vijftig|zestig|zeventig|tachtig|negentig|honderd|duizend))';
const IN_WOORDEN = re(W + '(?:' + TELWOORD + '|half|halve|anderhal(?:f|ve)|paar|enkele)\\s*' + EENHEID + '|' + W + 'kwartier(?:en)?' + E, 'iu');
/* Een half uur, een halve dag, een kwartier: dat is hoe lang iets duurt, zolang de prijs niet per stuk is
   (./opdracht.js). Met een getal ervoor of "en" ertussen ("een uur en een kwartier") is het een aantal. */
const HALVE = re('(?<!(?:\\d|' + W + '(?:' + TELWOORD + '|anderhal(?:f|ve)|paar|enkele|en|een|één))\\s*)' + W + '(?:(?:een|één)\\s+)?(?:(?:half|halve)\\s*(?:uur|dag)|kwartier)' + E);
/* Een getal zonder eenheid dat er een kan zijn: "3 nachten a 90 euro" is drie keer, "3 gangen diner a 45
   euro" een keer. Vooraan een zinsdeel, of vlak voor de prijs ("schilderwerk 40 m2 a 25 euro"). */
const WOORD = '(?!(?:en|of|tot|van|op|in|met|bij|per|voor)' + E + ')\\p{L}[\\p{L}\\d²]+';
const TEL = '(\\d[\\d.,]*|' + TELWOORD + '|beide)';
const VOORAAN = re('(?:^|[,;+:]|' + W + '(?:en|plus)' + E + ')\\s*' + TEL + '\\s+(?:' + WOORD + '|[aà@]\\s*¤)');
const VOOR_PRIJS = re(W + TEL + '\\s+' + WOORD + '(?:\\s+\\p{L}+)?,?\\s+(?:(?:[aà@]|van)\\s*)?¤');
/* En elders in de zin: "diner voor 4 personen in de tuin", "40m2". Een jaartal, "kamer 12", "2 jaar garantie"
   en "in 2 termijnen" zijn zeker geen aantal. */
const LOS = re('(?<!' + W + '(?:kamer|tafel|week|maat|nummer|nr|factuur|termijn|huis|zaal|garantie|garantie van)[.:]?\\s+)' + W + '(?!(?:19|20)\\d\\d' + E + '|(?:\\d+|' + TELWOORD + ')\\s+(?:(?:jaar|maand(?:en)?)\\s+garantie|(?:gelijke\\s+)?(?:termijnen|delen))' + E + ')' +
  TEL + '(?:\\s+' + WOORD + '|(?:m[23²³]?|cm|km|kg|gr?|l|min|pers)' + E + ')|' + W + '(?:voor|met)\\s+' + TEL + '\\s+[aà@]\\s*¤');
/* "x 3", "keer drie", "2u15" en "1h30": een aantal dat er staat en niet zeker te lezen is. */
const HALF_GELEZEN = re('(?<![\\p{L}\\d]|\\d\\s)(?:x\\s?\\d|(?:x|maal|keer)\\s+(?:\\d|' + TELWOORD + E + '))|' + W + '\\d{1,2}\\s?[uh]\\s?\\d{2}(?!\\d)', 'iu');

/* De aantallen met een eenheid, in een tekst waar de bedragen al gevuld zijn. `vaag`: er staat er
   een die niet zeker te lezen is, zoals "drie uur", "3 uur 30", "10 x 15 cm" of "2 x per week". `half`: er
   staat een half uur, een halve dag of een kwartier. `los`, `meerDagen` en `klok` zijn voor ./twijfel.js. */
function aantallenIn(tekst) {
  const t = vulop(vulop(tekst, TERMIJN, '~'), MOMENT, '·');
  const aantallen = [...t.matchAll(AANTAL)].map((m) => {
    const tot = m.index + m[0].length, erna = t.slice(tot), ervoor = t.slice(0, m.index);
    const deel = /^\s*\d/.test(erna) && !(m[1] === '1' && /^x$/i.test(m[2]));   // "1 x 3 gangen diner" is wel duidelijk
    const onzeker = deel || /^\s*per(?!\p{L})/iu.test(erna) || /(?<!\p{L})(?:elke|iedere|om de|in|sinds|rond|per)\s+$/iu.test(ervoor);
    return { van: m.index, tot, soort: eenheidVan(m[2]), waarde: onzeker ? null : leesAantal(m[1]) };
  });
  const rest = vulop(t, AANTAL, '·'), zonderHalve = vulop(t, HALVE, '·');
  const zoek = (soort) => [...rest.matchAll(soort)].map((m) => ({ van: m.index, tekst: (m[1] || m[2]).replace(/[.,]+$/, '') }));
  return { t, rest, aantallen, vooraan: zoek(VOORAAN), voorPrijs: zoek(VOOR_PRIJS), los: zoek(LOS), half: zonderHalve !== t,
    meerDagen: MEER_DAGEN.test(tekst) || REEKS.test(rest), klok: KLOK.test(tekst),
    vaag: IN_WOORDEN.test(zonderHalve) || HALF_GELEZEN.test(rest) || /~\s*,?\s*[aà@]\s*¤/iu.test(t) || aantallen.some((a) => !a.waarde) };
}

module.exports = { leesBedrag, leesAantal, eenheidVan, bedragenIn, aantallenIn };
