/* KLOPT HET BERICHT NOG (MARKETING.md par. 1.2).

   Tussen voorstellen en goedkeuren zit tijd: een uur, of een week. Een klant betaalt
   een deel, een klus wordt verzet, een collega herinnert intussen via Werk OS. De
   balie keurt de TEKST; hier wordt vlak voor het klaarzetten gekeken of wat er in
   die tekst staat nog waar is. Klopt het niet, dan gaat het niet de deur uit en staat
   op het voorstel wat er anders is. De manager past het aan of wijst het af.

   Elke functie geeft een reden terug, of null als het bericht mag. `nog` is de stand
   van nu (opzet/kanalentoegang.js), `v` het goedgekeurde voorstel. De aanroeper is
   routes/supplier/marketing-uitgangen.js. */
'use strict';
const tijdzone = require('../tijdzone');
const { vervallen, waarAfboeken } = require('./finance');
const { LOPEND } = require('./delivery');
const { euro, dag } = require('./woorden');
const { naarCenten } = require('../geld/eenheid');
const { andereVraag, kaal } = require('./balie-vraag');

/* De reden staat op de kaart en is daar hooguit tweehonderd tekens (./uitkomst.js); een
   lange vraag wordt dus korter, zichtbaar. Heel staat zij op de kaart eronder. */
function aangehaald(voor, vraag, na) {
  const ruimte = 200 - voor.length - na.length - 2, t = kaal(vraag);
  return voor + '"' + (t.length > ruimte ? t.slice(0, ruimte - 3).trimEnd() + '...' : t) + '"' + na;
}

/* Een antwoord in een gastchat: de gast vraagt nog hetzelfde. `nu` is de vraag zoals die op
   een voorstel komt (./support.js vraagVan); de laatste regel is zijn laatste bericht. */
const gastchat = (nu, v) => (!andereVraag(v, nu) ? null
  : aangehaald('het laatste bericht in deze chat is nu: ', String(nu.vraag).split('\n').pop(), '; er is niets gestuurd. Lees uw antwoord na'));

/* Een reactie op een Mall-vraag: het lid zoekt nog hetzelfde, daar en dan. `nu` komt van
   ./outreach.js vraagVan, `nog` is de aanvraag zelf. */
const aanvraag = (nu, v, nog) => (!andereVraag(v, nu) ? null
  : aangehaald('de vraag in de Mall is nu: ', nu.omschrijving, (nog.plek ? ', in ' + nog.plek : '') + (nog.wanneer ? ', op ' + dag(nog.wanneer) : '') +
    (nog.budget ? ', budget ' + euro(nog.budget) : '') + '; er is niets geplaatst. Lees uw reactie na'));

/* Elk bedrag dat een tekst noemt, in centen: "€ 1.250,00", "€ 200", "EUR 200", "200 euro",
   "200,00" en "200,-". Een getal zonder euro of centen telt niet: dat is een dag, een aantal
   of een stuk van het factuurnummer. */
const BEDRAG = /(?:€|\beuro?)\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:[.,](\d{2})(?!\d))?|(?<![\d.,-])(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{2})(?!\d)|,-|(?=\s*euro?\b))/gi;
const bedragenIn = (tekst) => [...String(tekst || '').matchAll(BEDRAG)]
  .map((m) => naarCenten((m[1] || m[3]).replace(/\./g, '') + '.' + (m[2] || m[4] || '00'))).filter((c) => c !== null);

/* Een betalingsherinnering: er is nog iets vervallen, de koper meldde niet dat hij heeft
   voldaan, er ging sinds het voorstel geen herinnering van een ander uit, en Werk OS wil de
   betaalafspraak niet eerst opnieuw beoordeeld zien. En het bedrag: is dat sinds het voorstel
   veranderd, dan moet het bedrag van NU in de tekst staan. Een voorstel van voor 22 december
   2026 onthield geen bedrag; noemt zijn tekst er een, dan moet dat het bedrag van nu zijn. */
function herinneringNu(nog, v, nu) {
  const f = v.factuur || {}, naam = 'factuur ' + (f.nummer || '');
  const rijp = vervallen(nog, tijdzone.datumIn(nu));
  if (!rijp) return 'van ' + naam + ' is niets meer vervallen; er is niets klaargezet';
  if (nog.koperVoldaanOp) {
    return 'de koper meldde op ' + dag(tijdzone.datumVan(nog.koperVoldaanOp)) + ' dat hij ' + naam + ' heeft voldaan; er is niets klaargezet. Kijk na of het geld binnen is en ' + waarAfboeken(nog);
  }
  if (nog.laatsteHerinnering && nog.laatsteHerinnering >= tijdzone.datumIn(new Date(v.op))) {
    return 'voor ' + naam + ' ging op ' + dag(nog.laatsteHerinnering) + ' al een herinnering uit via Werk OS; er is niets klaargezet';
  }
  if (nog.beoordelen) return 'de betaalafspraak over ' + naam + ' moet eerst opnieuw worden beoordeeld in Werk OS; er is niets klaargezet';
  const open = naarCenten(rijp.bedrag), toen = f.bedrag ? naarCenten(f.bedrag) : null, genoemd = bedragenIn(v.concept);
  if ((toen === null ? genoemd.length > 0 : toen !== open) && !genoemd.includes(open)) {
    return 'van ' + naam + ' staat nu ' + euro(rijp.bedrag) + ' vervallen open en ' +
      (genoemd.includes(toen) ? 'niet ' + euro(f.bedrag) : 'dat staat niet in het bericht') + '; pas het bedrag in het bericht aan';
  }
  return null;
}

/* Een bericht over een klus: hij loopt nog, en de dag in het bericht is die van de
   agenda, ook als de manager die al eens aanpaste. Noemt de tekst geen dag meer, dan valt
   er niets na te kijken. Een voorstel van voor 22 december 2026 onthield geen dag; dan moet
   de dag van nu in de tekst staan. */
const staatEr = (tekst, iso) => !!iso && new RegExp('(?<!\\d)' + dag(iso) + '(?!\\d)').test(tekst);
const NOEMT_DAG = /(?<!\d)\d{1,2}-\d{1,2}-\d{4}(?!\d)/;
function klus(nog, v) {
  if (!nog || !LOPEND.includes(nog.stadium)) return 'deze klus loopt niet meer; er is niets klaargezet';
  const toen = (v.klus || {}).wanneer || null, nu = nog.wanneer || null;
  if (toen === nu || staatEr(v.concept, nu) || (toen && !NOEMT_DAG.test(v.concept))) return null;
  if (staatEr(v.concept, toen)) return 'de klus staat niet meer op ' + dag(toen) + (nu ? ' maar op ' + dag(nu) : ' in de agenda') + '; pas de dag in het bericht aan';
  return nu ? 'de klus staat intussen in de agenda op ' + dag(nu) + '; zet die dag in het bericht' : 'de klus staat niet meer in de agenda; haal de dag uit het bericht';
}

module.exports = { herinnering: herinneringNu, klus, gastchat, aanvraag };
