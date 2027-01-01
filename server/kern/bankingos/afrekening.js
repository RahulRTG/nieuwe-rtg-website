/* BankingOS, de afrekening: van recht naar factuur of creditnota.

   WAT ER GEFACTUREERD IS, STAAT OP DE FACTUREN en nergens anders. Er is geen eigen teller
   die daarvan kan afwijken. Nummering, btw en creditnota zijn van kern/facturatie.js; dit
   draait binnen haar commit, zodat overeenkomst en factuur samen vaststaan of allebei niet.

   HERHALEN IS VEILIG: het bedrag is steeds recht min gefactureerd, dus na de eerste keer nul. */
'use strict';
const { stand } = require('./rekenen');
const V = require('./voorwaarden');
const { datumIn, plusDagen } = require('../tijdzone');
const VERKOPER = 'rtg:bankingos', BTW = 21, TERMIJN = 30;
const cent = n => Math.round(n * 100);

const facturenVan = (lijst, o) => (lijst || []).filter(f => f && codeVan(f) === VERKOPER && f.ref === refVan(o));
/* Een ruwe factuur en de leesweergave van het loket dragen de verkoper elk op hun eigen plek. */
const codeVan = f => f.verkoperCode || (f.verkoper && f.verkoper.code);
const refVan = o => 'bankingos:' + o.werkruimte + ':' + o.id;
const gefactureerd = facturen => facturen.reduce((n, f) => n + cent(f.subtotaal), 0);
/* Prijs inclusief btw waarvan het deel zonder btw precies het recht is. */
const incl = ex => ex + Math.round(ex * BTW / 100);
const vak = (datum, ritme) => ritme === 'jaar' ? datum.slice(0, 4)
  : ritme === 'kwartaal' ? datum.slice(0, 4) + 'Q' + Math.ceil(Number(datum.slice(5, 7)) / 3) : datum.slice(0, 7);

function beeld(o, lijst) {
  const facturen = facturenVan(lijst, o);
  return { ...stand(o, gefactureerd(facturen)), percentageBps: o.voorwaarden.bps,
    facturen: facturen.map(f => ({ id: f.id, herkomst: 'rtg', nummer: f.nummer, datum: f.datum, soort: f.documentSoort || 'factuur',
      creditVan: f.creditVan ? f.creditVan.nummer : null, exclCenten: cent(f.subtotaal), btwCenten: cent(f.btwBedrag), totaalCenten: cent(f.totaal) })) };
}

/* Het stuk zelf, voor de pdf. Alleen een factuur of creditnota van DEZE overeenkomst; een
   ander id bestaat niet. Een creditnota leest koper en maand van de factuur waar hij op slaat. */
function stuk(o, facturatie, id) {
  const f = facturatie.vind(String(id || ''));
  if (!f || !facturenVan([f], o).length) return V.fout('Deze factuur is niet gevonden.', 404);
  const bron = f.creditVan ? facturatie.vind(f.creditVan.id) : f;
  return { nummer: f.nummer, pdf: facturatie.pdf({ ...f, bankingos: { koper: { ...o.voorwaarden.koper }, ...((bron && bron.bankingos) || {}) } }) };
}
function stuurPdf(res, r) {
  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', 'attachment; filename="' + r.nummer.replace(/[^\w.-]/g, '') + '.pdf"');
  res.send(r.pdf);
}

/* Binnen facturatie.metCollecties. `gezien` is het bedrag dat de mens op het scherm zag:
   is er intussen iets goedgekeurd of betwist, dan begint hij opnieuw. */
function boek({ o, facturen, motor, gezien, actor, at }) {
  if (!V.getekend(o)) return V.fout('Zonder een door beide partijen getekende overeenkomst is er niets af te rekenen.', 409);
  const b = beeld(o, facturen), vandaag = datumIn(at);
  if (!b.verschilCenten) return { ok: true, geboekt: false, let: 'Er is niets te factureren of te crediteren.' };
  if (gezien !== b.verschilCenten) return V.fout('Het bedrag is intussen gewijzigd. Bekijk de afrekening opnieuw.', 409);
  const mijn = facturenVan(facturen, o), positief = mijn.filter(f => f.documentSoort !== 'creditnota');
  if (b.verschilCenten > 0) {
    if (positief.some(f => vak(f.datum, o.voorwaarden.facturatie) === vak(vandaag, o.voorwaarden.facturatie)))
      return V.fout('In deze ' + o.voorwaarden.facturatie + ' is al een factuur gestuurd; vaker is niet afgesproken.', 409);
    const k = o.voorwaarden.koper;
    const r = motor.boekInBundel({ soort: 'dienst', verkoperCode: VERKOPER, verkoperNaam: 'Rahul Travel Group', koper: { naam: k.naam },
      regels: [{ omschrijving: 'Aandeel ' + (o.voorwaarden.bps / 100) + '% in vastgestelde nettobesparing', aantal: 1, stuk: incl(b.verschilCenten) / 100, btw: BTW }],
      betaald: false, betaaltermijn: TERMIJN, methode: null, classificatie: 'zakelijk', ref: refVan(o) });
    if (r.uit.error) return r.uit;
    const f = facturen.find(x => x.id === r.uit.factuur.id);
    /* De herleiding staat op de factuur zelf: overeenkomst, percentage en besparing van toen. */
    f.bankingos = { overeenkomst: o.id, hash: V.hash(o), bps: o.voorwaarden.bps, gemetenTotEnMet: b.gemetenTotEnMet,
      nettoCenten: b.nettoFactureerbaarCenten, rechtCenten: b.rechtCenten, eerderCenten: b.gefactureerdCenten, koper: { ...k } };
    return { ok: true, geboekt: true, soort: 'factuur', nummer: f.nummer, exclCenten: cent(f.subtotaal) };
  }
  /* Terug in omgekeerde volgorde: de laatste factuur eerst, tot het hele bedrag eraf is. */
  let rest = -b.verschilCenten; const nummers = [];
  for (const f of positief) {
    if (!rest) break;
    const over = cent(f.subtotaal) + mijn.filter(c => c.creditVan && c.creditVan.id === f.id).reduce((n, c) => n + cent(c.subtotaal), 0);
    const deel = Math.min(rest, over); if (deel <= 0) continue;
    let gelukt = null;
    for (const d of [0, 1, -1, 2, -2]) {
      const vraag = { factuurId: f.id, verkoperCode: VERKOPER, actor, creditregels: [{ bronRegel: 0, bedragMinor: incl(deel) + d }],
        terugbetaalDatum: plusDagen(vandaag, TERMIJN), reden: 'De vastgestelde nettobesparing is lager dan eerder afgerekend.' };
      const p = motor.creditnotaVoorbeeld(vraag);
      if (p.error || p.subtotaalMinor !== deel) continue;
      gelukt = motor.crediteerInBundel({ ...vraag, akkoord: true, bronVersie: p.bronVersie }); break;
    }
    if (!gelukt || gelukt.error) return gelukt || V.fout('De creditnota sluit niet op de cent. Laat de oorspronkelijke factuur controleren.', 409);
    nummers.push(gelukt.factuur.nummer); rest -= deel;
  }
  if (rest) return V.fout('De facturen dekken het terug te geven bedrag niet. Laat de administratie controleren.', 409);
  return { ok: true, geboekt: true, soort: 'creditnota', nummer: nummers.join(', '), exclCenten: b.verschilCenten };
}

module.exports = { beeld, boek, stuk, stuurPdf, VERKOPER, refVan };
