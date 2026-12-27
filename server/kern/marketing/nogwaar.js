/* KLOPT HET BERICHT NOG (MARKETING.md par. 1.2).

   Tussen voorstellen en goedkeuren zit tijd: een uur, of een week. Een klant betaalt
   een deel, een klus wordt verzet, een collega herinnert intussen via Werk OS. De
   balie keurt de TEKST; hier wordt vlak voor het klaarzetten gekeken of wat er in
   die tekst staat nog waar is. Klopt het niet, dan gaat het niet de deur uit en staat
   op het voorstel wat er anders is. De manager past het aan of wijst het af.

   DE STAND KAN NOG EENS VERANDEREN, of terugspringen, nadat de manager de tekst aanpaste. De
   kaart onthoudt daarom wat zij het laatst zei (`gezien`: het bedrag, of de dag). Is de stand
   van nu een andere, dan is een bedrag dat toevallig klopt niet genoeg: in "wij ontvingen
   € 100,00, er staat nog € 200,00 open" staat € 100,00 ook, maar als wat al binnen is.

   `gastchat`, `maildraad` en `aanvraag` geven een reden terug, `herinnering` en `klus` een weigering
   voor de uitgang ({ error, gezien }), en alle vijf null als het bericht mag. `nog` is de stand
   van nu (opzet/kanalentoegang.js), `v` het goedgekeurde voorstel. De aanroeper is
   routes/supplier/marketing-uitgangen.js. */
'use strict';
const tijdzone = require('../tijdzone');
const { vervallen, waarAfboeken } = require('./finance');
const { LOPEND } = require('./delivery');
const { euro, dag, bedragenIn, dagenIn } = require('./woorden');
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

/* Een antwoord in een maildraad, van de zaak of van haar team. Wat de afzender schreef staat hier niet: deze zin blijft op
   het voorstel, ook als het team niet meer bij de zaak hoort. Op de kaart staat het wel, zolang zij niet zwijgt. */
const maildraad = (nu, v) => (andereVraag(v, nu) ? 'in deze draad staat een nieuwer bericht; er is niets gestuurd. Lees uw antwoord na' : null);

/* Een reactie op een Mall-vraag: het lid zoekt nog hetzelfde, daar en dan. `nu` komt van
   ./outreach.js vraagVan, `nog` is de aanvraag zelf. */
const aanvraag = (nu, v, nog) => (!andereVraag(v, nu) ? null
  : aangehaald('de vraag in de Mall is nu: ', nu.omschrijving, (nog.plek ? ', in ' + nog.plek : '') + (nog.wanneer ? ', op ' + dag(nog.wanneer) : '') +
    (nog.budget ? ', budget ' + euro(nog.budget) : '') + '; er is niets geplaatst. Lees uw reactie na'));

/* Staat wat NU geldt in de tekst? `noemt` is elk bedrag of elke dag die erin staat, `eerst` wat er op het
   voorstel stond, `gezien` wat de kaart de manager het laatst zei, `vrij` wat er altijd bij mag staan.
     mist   het staat er niet. Dat mag alleen als er niets veranderde en de tekst er ook geen ander noemt
     meer   het staat er, maar met iets anders erbij, en de manager weet nog niet wat er nu geldt */
function inTekst(noemt, nu, eerst, gezien, vrij) {
  if (!noemt.includes(nu)) return eerst === nu && !noemt.length ? null : 'mist';
  return gezien === nu || noemt.every((x) => x === nu || x === vrij) ? null : 'meer';
}

/* Een betalingsherinnering: er is nog iets vervallen, de koper meldde niet dat hij heeft
   voldaan, er ging sinds het voorstel geen herinnering van een ander uit, en Werk OS wil de
   betaalafspraak niet eerst opnieuw beoordeeld zien. Dan het bedrag: dat van NU staat in de tekst.
   En de dag: is er intussen een andere termijn vervallen, dan staat de oude dag er niet meer in,
   ook niet als beide termijnen even hoog zijn. Een voorstel van voor 22 december 2026 onthield
   geen bedrag, en een van voor 28 december 2026 geen dag. */
function herinneringNu(nog, v, nu) {
  const f = v.factuur || {}, naam = 'factuur ' + (f.nummer || '');
  const rijp = vervallen(nog, tijdzone.datumIn(nu));
  if (!rijp) return { error: 'van ' + naam + ' is niets meer vervallen; er is niets klaargezet' };
  if (nog.koperVoldaanOp) {
    return { error: 'de koper meldde op ' + dag(tijdzone.datumVan(nog.koperVoldaanOp)) + ' dat hij ' + naam + ' heeft voldaan; er is niets klaargezet. Kijk na of het geld binnen is en ' + waarAfboeken(nog) };
  }
  if (nog.laatsteHerinnering && nog.laatsteHerinnering >= tijdzone.datumIn(new Date(v.op))) {
    return { error: 'voor ' + naam + ' ging op ' + dag(nog.laatsteHerinnering) + ' al een herinnering uit via Werk OS; er is niets klaargezet' };
  }
  if (nog.beoordelen) return { error: 'de betaalafspraak over ' + naam + ' moet eerst opnieuw worden beoordeeld in Werk OS; er is niets klaargezet' };
  const open = naarCenten(rijp.bedrag), toen = f.bedrag ? naarCenten(f.bedrag) : null, gezien = f.gezien || f;
  const genoemd = bedragenIn(v.concept), dagen = dagenIn(v.concept, rijp.sinds);
  /* Een onaangeroerde tekst van RTG over hetzelfde bedrag klopt. */
  const bedrag = toen === open && !v.aangepast ? null : inTekst(genoemd, open, toen === null ? open : toen,
    naarCenten(gezien.bedrag), naarCenten(nog.origineel === undefined ? f.bedrag : nog.origineel));
  const oudeDag = !!f.sinds && (f.sinds !== rijp.sinds || gezien.sinds !== rijp.sinds) && dagen.length > 0 && !dagen.includes(rijp.sinds);
  if (!bedrag && !oudeDag) return null;
  const stand = 'van ' + naam + ' staat nu ' + euro(rijp.bedrag) + ' vervallen open', sinds = ', te betalen uiterlijk ' + dag(rijp.sinds);
  return { gezien: { bedrag: rijp.bedrag, sinds: rijp.sinds },
    error: bedrag === 'meer' ? stand + (oudeDag ? sinds : '') + ', en het bericht noemt ook andere bedragen; er is niets klaargezet. Lees het bericht na'
      : !bedrag ? stand + sinds + ', en die dag staat niet in het bericht; pas de dag in het bericht aan'
        : stand + ' en ' + (genoemd.includes(toen) ? 'niet ' + euro(f.bedrag) : 'dat staat niet in het bericht') +
          (oudeDag ? sinds + '; pas het bedrag en de dag' : '; pas het bedrag') + ' in het bericht aan' };
}

/* Een bericht over een klus: hij loopt nog, en de dag van de agenda staat in het bericht, op welke
   gewone manier dan ook geschreven. Is de klus verzet, dan ook als de tekst geen dag (meer) noemt:
   "we komen dinsdag" is niet na te kijken. Staat de klus niet meer in de agenda, dan noemt het bericht
   geen dag. Een voorstel van voor 22 december 2026 onthield geen dag. */
function klus(nog, v) {
  if (!nog || !LOPEND.includes(nog.stadium)) return { error: 'deze klus loopt niet meer; er is niets klaargezet' };
  const k = v.klus || {}, toen = k.wanneer || null, nu = nog.wanneer || null, gezien = { wanneer: nu };
  const noemt = dagenIn(v.concept, nu || toen), oud = toen !== nu && noemt.includes(toen);
  if (!nu) {
    if (!noemt.length || (!toen && !k.gezien)) return null;
    return { gezien, error: oud ? 'de klus staat niet meer op ' + dag(toen) + ' in de agenda; pas de dag in het bericht aan' : 'de klus staat niet meer in de agenda; haal de dag uit het bericht' };
  }
  const wat = inTekst(noemt, nu, toen, (k.gezien || k).wanneer || null);
  if (!wat) return null;
  return { gezien, error: wat === 'meer' ? 'de klus staat nu in de agenda op ' + dag(nu) + ', en het bericht noemt ook een andere dag; er is niets klaargezet. Lees het bericht na'
    : oud ? 'de klus staat niet meer op ' + dag(toen) + ' maar op ' + dag(nu) + '; pas de dag in het bericht aan'
      : 'de klus staat intussen in de agenda op ' + dag(nu) + '; zet die dag in het bericht' };
}

module.exports = { herinnering: herinneringNu, klus, gastchat, maildraad, aanvraag };
