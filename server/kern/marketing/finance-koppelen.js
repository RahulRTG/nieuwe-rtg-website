/* DE PAYMENT MATCHER (MARKETING.md par. 6.5; de andere financeagents: ./finance.js).

   Een binnengekomen boeking op de RTG-rekening van de zaak naast de open facturen.
   Alleen een EENDUIDIGE koppeling wordt een voorstel: het factuurnummer staat in de
   omschrijving en het bedrag klopt op de cent, of het bedrag klopt en er is precies een
   open factuur en precies een boeking met dat bedrag. Al het andere telt als "niet
   eenduidig" en blijft handwerk: een gok die een factuur op betaald zet, laat een klant
   ten onrechte buiten de herinneringen vallen. Goedkeuren zet de factuur op betaald via
   de bestaande afboeking, die terug te draaien is. Een factuur met een deelbetaling,
   betaalafspraak of herinnering weigert die afboeking; de Matcher legt er dan geen
   voorstel voor neer maar telt hem in `inWerkOS`.

   OP HET BEDRAG ALLEEN IS EEN BETALING NOOIT OUDER DAN DE FACTUUR. Een klant met een
   maandbedrag betaalde vorige maand ook honderd euro. Zette de zaak die factuur met de
   hand op betaald, dan staat nergens dat die betaling al ergens bij hoort, en kreeg de
   factuur van deze maand haar. Met het factuurnummer erbij mag het wel: dan betaalde de
   klant vooruit.

   WAT EEN EERDER VOORSTEL NOG VASTHOUDT:
     de factuur   alleen zolang er een voorstel voor wacht. Staat hij na "Toch niet
                  betaald" weer open, dan kan de echte betaling er gewoon bij;
     de boeking   zolang er een voorstel voor wacht, en zolang de factuur betaald is
                  waar zij het laatst bij is goedgekeurd;
     het paar     voorgoed. Is het afgewezen of teruggedraaid, dan is daarover besloten.

   De open facturen en de boekingen komen van de aanroeper (`stand`). Dit bestand leest
   geen collectie zelf. */
'use strict';
const tijdzone = require('../tijdzone');
const { PER_KEER } = require('./telling');
const { naarCenten, naarEuro } = require('../geld/eenheid');
const { euro, dag } = require('./woorden');
const { WEG } = require('./vorm');

/* Een betaling hoort bij het bedrag dat nog open staat, of bij een termijn daarvan. */
const past = (f, c) => naarCenten(f.totaal) === c || (!!f.historie && (f.posten || []).some((p) => naarCenten(p.bedrag) === c));
/* Een factuurnummer telt alleen als heel woord: F-1 staat niet in F-10, XF-1 of F-1/02. */
const nummersIn = (oms) => new Set(String(oms || '').toLowerCase().match(/[\p{L}\p{N}]+(?:[-_/.][\p{L}\p{N}]+)*/gu) || []);
const paar = (factuur, boeking) => factuur + '|' + boeking;
const ouder = (b, f) => !!b.at && !!f.datum && tijdzone.datumVan(b.at) < f.datum;

/* Wat eerdere voorstellen (de nieuwste voorop) vasthouden, naast de facturen die nu open staan. */
function vast(eerder, nogOpen) {
  const facturen = new Set(), boekingen = new Set(), besloten = new Set(), geboekt = new Set();
  for (const { status, factuur: f } of eerder) {
    if (status === 'wacht') { facturen.add(f.id); boekingen.add(f.boeking); continue; }
    besloten.add(paar(f.id, f.boeking));
    if (status !== 'goedgekeurd' || nogOpen.has(f.id) || geboekt.has(f.id)) continue;
    geboekt.add(f.id);
    boekingen.add(f.boeking);
  }
  return { facturen, boekingen, besloten };
}

const zin = (n, een, meer, rest) => (n ? n + ' ' + (n === 1 ? een : meer) + rest : '');

/* Vlak voor het afboeken: ligt de betaling uit het voorstel er nog, en past zij nog bij wat er open
   staat? Een voorstel zonder boeking is niet na te kijken. */
const nogPassend = (f, boeking) => !!boeking && past(f, boeking.centen);

module.exports = ({ balie, stand }) => function koppelen(code) {
  const s = stand(code);
  const eerder = (balie.lijst(code).voorstellen || []).filter((v) => v.soort === 'afboeking' && v.factuur);
  const { facturen, boekingen, besloten } = vast(eerder, new Set(s.open.map((f) => f.id)));
  const open = s.open.filter((f) => !facturen.has(f.id));
  const vrij = s.inkomend.filter((b) => !boekingen.has(b.id));
  const kan = (f, b) => past(f, b.centen) && !besloten.has(paar(f.id, b.id));
  let gemaakt = 0, dubbel = 0, vroeger = 0, alBesloten = 0, inWerkOS = 0, rest = 0, vol = null;
  for (const b of vrij) {
    const zelfde = open.filter((f) => kan(f, b));
    if (!zelfde.length) { if (open.some((f) => past(f, b.centen))) alBesloten++; continue; }
    const nummers = nummersIn(b.oms);
    const opNummer = zelfde.filter((f) => f.nummer && nummers.has(String(f.nummer).toLowerCase()));
    const opBedrag = !opNummer.length && zelfde.length === 1 && vrij.filter((x) => x.centen === b.centen && kan(zelfde[0], x)).length === 1;
    if (opNummer.length !== 1 && !opBedrag) { dubbel++; continue; }
    const f = opBedrag ? zelfde[0] : opNummer[0];
    if (opBedrag && ouder(b, f)) { vroeger++; continue; }
    if (f.historie) { inWerkOS++; continue; }
    if (gemaakt >= PER_KEER) { rest++; continue; }
    const concept = 'Betaling van ' + euro(naarEuro(b.centen)) + ' op ' + dag(tijdzone.datumVan(b.at)) +
      (b.oms ? ' ("' + String(b.oms).slice(0, 80) + '")' : '') + ' hoort waarschijnlijk bij factuur ' + f.nummer +
      (f.klant && f.klant !== WEG ? ' (' + f.klant + ')' : '') + '. Grond: ' +
      (opBedrag ? 'alleen het bedrag klopt; kijk de omschrijving na' : 'het factuurnummer staat in de omschrijving en het bedrag klopt') +
      '. Goedkeuren zet de factuur op betaald; terugdraaien kan bij Facturen.';
    const r = balie.voorstel(code, { soort: 'afboeking', uitgang: 'facturen', agent: 'payment-matcher', concept },
      'payment-matcher', { factuur: f.id, nummer: f.nummer, boeking: b.id });
    if (!r.ok) { vol = r.error; continue; }
    gemaakt++;
    open.splice(open.indexOf(f), 1);
  }
  const ZELF = ', zet de factuur dan zelf op betaald bij Facturen.';
  const waarom = [
    zin(dubbel, 'betaling past', 'betalingen passen', ' niet eenduidig: meer facturen of meer betalingen hebben hetzelfde bedrag. Koppel ze zelf bij Facturen.'),
    zin(vroeger, 'betaling heeft het bedrag van een open factuur, maar is', 'betalingen hebben het bedrag van een open factuur, maar zijn', ' van voor de factuurdatum. Is het een vooruitbetaling' + ZELF),
    zin(alBesloten, 'betaling is overgeslagen: die koppeling is', 'betalingen zijn overgeslagen: die koppelingen zijn', ' al eens afgewezen of teruggedraaid. Klopt het toch' + ZELF),
    zin(inWerkOS, 'betaling hoort', 'betalingen horen', ' bij een factuur met een afspraak of een deelbetaling; die handelt u af in Werk OS.'),
    zin(rest, 'betaling volgt', 'betalingen volgen', ' als u deze voorstellen heeft behandeld en nog eens klikt.'),
    vol
  ].filter(Boolean).join(' ');
  return { ok: true, gemaakt, nietEenduidig: dubbel + vroeger, ...(inWerkOS ? { inWerkOS } : {}), ...(rest ? { rest } : {}), ...(waarom ? { waarom } : {}) };
};
module.exports.nogPassend = nogPassend;
