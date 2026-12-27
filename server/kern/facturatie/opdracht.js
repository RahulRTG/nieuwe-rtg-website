/* EEN FACTUUROPDRACHT IN GEWONE TAAL LEZEN (MARKETING.md par. 6.6a): uit "maak een factuur
   voor Gouden Vos, 3 uur consult a 80 euro" komen klant, omschrijving, aantal en prijs.

   WAT OP TWEE MANIEREN TE LEZEN IS, WORDT NIET GERADEN maar teruggegeven, met een zin die
   zegt hoe het wel moet. Een factuur is een fiscaal stuk, en wie de kaart op de balie vlug
   goedkeurt, ziet een verkeerd aantal niet.

     bedrag    precies een. Twee bedragen, een korting of "totaal" rekent dit niet uit
     aantal    hooguit een, en alleen als de prijs per stuk is: "3 uur consult a 80 euro",
               "3 x 80 euro" of "3 uur consult, 80 euro per uur". Zonder dat kan 240 euro ook
               het hele bedrag zijn
     1,5 uur   wordt een regel met de prijs van dat anderhalve uur: een factuurregel telt in helen
     btw       de prijs is inclusief; wat over een prijs zonder btw gaat, gaat terug (./zonderbtw.js)

   Er verdwijnt nooit stil een getal: wat geen bedrag of aantal is, zoals een betaaltermijn,
   blijft in de omschrijving staan, waar de manager het ziet. Welk getal wat is, zegt
   ./getallen.js; het plan zelf en de tekst op de balie: ./plan.js. Puur. */
'use strict';
const { zonderBtw, inclusiefIn, inclusiefWeg } = require('./zonderbtw');
const { eenheidVan, bedragenIn, aantallenIn } = require('./getallen');
const { twijfel } = require('./twijfel');

const isMaak = (tekst) => /(maak|stuur|schrijf).*(factuur|rekening)/i.test(String(tekst || ''));
const rond = (n) => Math.round(n * 100) / 100;

const HOE = 'Schrijf het zo: "3 uur consult a 80 euro", of "consult 240 euro" als dat het hele bedrag is.';
const terug = (error) => ({ error });
const niet = (waarom) => terug(waarom + ' ' + HOE);

/* De klant: wat tussen "voor" en de eerste komma staat. "voor 240 euro" en "voor 3 uur" zijn geen naam. */
const GEEN_NAAM = /^(?:€|\d[\d.,]*\s*(?:€|(?:euro?|uur|uren|dag|dagen|stuks|keer)(?!\p{L})))/iu;
function koperIn(o) {
  for (const m of o.matchAll(/(?<!\p{L})voor\s+(?=([^,]{2,60})(?:,|$))/giu)) {
    if (!GEEN_NAAM.test(m[1])) return { naam: m[1].trim(), van: m.index, tot: m.index + m[0].length + m[1].length + 1 };
  }
  return null;
}

/* Staat er een prijs in de naam, dan mist de komma: "voor Gouden Vos 3 uur consult a 80, ...". Een "A" is
   geen "a", en de staart van een codenaam is geen prijs, ook niet in kleine letters: "gouden ibis a1b2". */
const prijsInNaam = (naam) => /€|\d\s?euro?(?!\p{L})/iu.test(naam) || /\s(?![0-9a-f]{4}$)[aà]\s?\d/u.test(naam);

const CREDIT = /^[\s,]*(?:credit(?:ering|nota|factuur)|terugbetaling|restitutie)(?!['\u2019\p{L}])/iu;
const TUSSEN = /(?<![\p{L}\d])\d[\d.,]*\s*(?:en|of|tot)\s+(?:de\s+)?¤/iu;      // "tussen 80 en 100 euro"

function leesOpdracht(opdracht) {
  const o = String(opdracht || '').slice(0, 400).replace(/\s+/g, ' ');
  const geenBedrag = terug('Ik lees geen bedrag. Schrijf het zo: "... a 80 euro" of "... a 1.200,50 euro".');
  if (!bedragenIn(o).prijzen.length) return geenBedrag;
  const k = koperIn(o);
  const zonderNaam = k ? o.slice(0, k.van) + ', ' + o.slice(k.tot) : o, btw = zonderBtw(zonderNaam);
  /* De raad voor btw-werk staat er alleen als hij helpt (./zonderbtw.js). */
  if (btw) return terug('Ik lees "' + btw + '". Een prijs op een factuur van RTG is inclusief btw. Noem de prijs met de btw erin en laat die woorden weg.' +
    (zonderBtw(zonderNaam, true) ? '' : ' Gaat het werk zelf over btw, zet dan "inclusief btw" achter de prijs.'));
  if (!k) return terug('Voor wie is de factuur? Zeg bijv. "maak een factuur voor Gouden Vos, ...".');
  if (prijsInNaam(k.naam)) return terug('Zet een komma achter de naam: "maak een factuur voor Gouden Vos, 3 uur consult a 80 euro".');

  /* De opdracht zonder "maak een factuur" en zonder de naam. Alleen woorden gaan eraf, nooit een getal. */
  const zin = o.slice(0, k.van).replace(/^[^\d€]*?(?<!\p{L})(?:factuur|rekening)(?!\p{L})\s*:?/iu, '') + ', ' +
    o.slice(k.tot).replace(/^\s*(?:maak|stuur|schrijf)[^\d€,]*?(?:factuur|rekening)(?!\p{L})\s*:?/iu, '');
  const { t, prijzen, vaag, nog } = bedragenIn(zin);
  if (/(?<!\p{L})korting(?:en)?(?!\p{L})/iu.test(zin)) return terug('Een korting rekent dit voorstel niet uit. Noem de prijs waar de korting al af is.');
  if (CREDIT.test(zin)) return terug('Dit voorstel maakt alleen een factuur. Een creditnota hoort bij de factuur zelf, in Werk OS.');
  if (prijzen.length > 1 || (prijzen.length && (nog || TUSSEN.test(t)))) return terug('Ik lees meer dan een bedrag, en een voorstel heeft een prijs. Noem een bedrag voor alles samen, bijvoorbeeld "montage en voorrijkosten 195 euro".');
  if (vaag || !prijzen.length || !prijzen[0].waarde) return geenBedrag;
  if (/(?<!\p{L})totaal(?:bedrag|prijs)?(?!\p{L})/iu.test(zin)) return niet('Ik lees "totaal".');
  return planUit(zin, prijzen[0], aantallenIn(t), k.naam);
}

/* Een bedrag en hooguit een aantal: horen die bij elkaar, en wat blijft er als omschrijving over? */
const MAAL = /(?<![\p{L}\d])(?:[x×*]|maal|keer)\s*$/iu;      // "8 uur x 45 euro", "8 uur * 45 euro"
function planUit(zin, p, r, koper) {
  const { t, aantallen, vooraan, vaag, half } = r;
  if (vaag) return niet('Ik lees het aantal niet.');
  const n = aantallen[0] || null, ervoor = t.slice(0, p.van), erna = t.slice(p.tot);
  if (aantallen.length > 1 || (n && vooraan.some((x) => x.van < p.van))) return niet('Ik lees meer dan een aantal.');
  const a = p.a || /(?<![\p{L}\d])[aà@]\s*$/iu.test(ervoor);
  const per = /^\s*(?:per\s|\/)\s*(\p{L}[\p{L}\d²]*)/iu.exec(erna) || /(?<!\p{L})per\s+(\p{L}+):?\s*$/iu.exec(ervoor);
  /* "half uur massage 45 euro" en "2 x halfuur massage a 45 euro" zijn duidelijk. "half uur consult a 80 euro" niet. */
  if (half && (n ? n.soort !== 'stuk' : a || per)) return niet('Ik lees het aantal niet.');
  const maal = n && n.tot <= p.van ? MAAL.exec(t.slice(n.tot, p.van)) : null;
  const maat = per && eenheidVan(per[1]), telt = n && per && (maat === n.soort || (n.soort === 'stuk' && maat === 'maat'));
  const nee = twijfel(zin, r, p, n, a, maal);      // "2 shirts, 25 euro elk", "30% van 1500 euro"
  if (nee) return nee.vraag ? terug(nee.vraag) : niet(nee.waarom);
  if (n) {
    /* "3 dagen a 80 euro per uur": van uren weten wij niets. "2 x abonnement a 30 euro per maand" kan wel. */
    if (per && !telt && !(n.soort === 'stuk' && a && maat !== 'uur' && maat !== 'dag') && (maat || n.waarde !== 1)) return niet('Het aantal en de prijs tellen niet in dezelfde eenheid.');
    const direct = maal || (n.soort === 'stuk' && !t.slice(n.tot, p.van).trim());      // "3 x 80 euro"
    const perStuk = telt || /^\s*(?:elk|ieder)(?!\p{L})/iu.test(erna) || (n.tot <= p.van && (a || direct));
    if (n.waarde !== 1 && !perStuk) return niet('Ik weet niet of dit de prijs per stuk is of het hele bedrag.');
  }
  const heel = !n || Number.isInteger(n.waarde);
  const kop = (maal || /(?:(?<![\p{L}\d])(?:[aà@]|van|voor|tegen)|=)?\s*$/iu.exec(ervoor))[0];
  const staart = /^\s*(?:elk|ieder)(?!\p{L})/iu.exec(erna) || (telt && maat !== 'maat' && erna.startsWith(per[0]) ? per : ['']);
  const weg = [{ van: p.van - kop.length, tot: p.tot + staart[0].length }].concat(n && heel ? n : [], inclusiefIn(zin));
  const rest = weg.sort((x, y) => y.van - x.van).reduce((s, x) => s.slice(0, x.van) + ' ' + s.slice(x.tot), zin);
  return { ok: true, plan: { koper, omschrijving: schoneZin(inclusiefWeg(rest)) || 'Dienst',
    aantal: n && heel ? n.waarde : 1, stuk: rond(heel ? p.waarde : p.waarde * n.waarde) } };
}
const schoneZin = (t) => t.replace(/\s+/g, ' ').replace(/\(\s*\)/g, '').replace(/\s+([,.;:)])/g, '$1').replace(/([,;:])(?:\s*[,;:])+/g, '$1')
  .replace(/^[\s,.;:]+|[\s,.;:]+$/g, '').replace(/^voor\s+/i, '');

module.exports = { isMaak, leesOpdracht };
