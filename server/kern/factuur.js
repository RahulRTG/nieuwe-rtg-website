/* Facturen en overzichten als download, zonder externe pakketten
   (docs/de-lijn.md: zelf bouwen waar controle waarde schept). Twee dingen:

   1. een kleine, correcte PDF 1.4-schrijver: A4-pagina’s, Helvetica, tekst en
      lijnen op vaste posities. Genoeg voor een nette, downloadbare factuur.
   2. composities: een RTG-ledenfactuur en een omzet-/boekhoudoverzicht, plus een
      CSV-hulp voor boekhoud-exports.

   Bedragen tonen we als "EUR 1.234,56": geen euroteken, zodat we niet afhankelijk
   zijn van de tekstcodering van de viewer. Alles blijft ASCII en dus robuust. */

const csvcel = require('../lib/csvcel');
const { factuurstand } = require('./facturatie/stand');

const RTG = {
  naam: 'Rahul Travel Group',
  adres: 'Overhoeksplein 1, 1031 KS Amsterdam',
  kvk: 'KvK 82273510',
  btwnr: 'btw NL002291440B89',
  iban: 'NL62 INGB 0111 1775 88'
};

function euroTekst(n) {
  const v = Number(n) || 0;
  return 'EUR ' + v.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const pdf = require('./factuur/pdf');

function isContrib(desc) { return /lidmaatschap|jaarbijdrage|maandbijdrage/i.test(String(desc || '')); }

/* Een RTG-ledenfactuur. inv: {id, desc, netto, bijdrage, btw, status, date}.
   who: {codename, tier}. Geeft een PDF-Buffer terug. */
function ledenFactuur(inv, who) {
  const total = (inv.netto || 0) + (inv.bijdrage || 0);
  const foundation = isContrib(inv.desc) ? Math.round((inv.bijdrage || 0) / 1.21 * 0.3 * 100) / 100 : 0;
  const pasNaam = { rtg: 'RTG Pass', lifestyle: 'Lifestyle Pass', business: 'Business Pass' }[who.tier] || 'RTG';
  const regels = [];
  const lijnen = [];
  const R = (x, y, text, size, font) => regels.push({ x, y, text, size, font });
  // kop
  R(56, 64, RTG.naam.toUpperCase(), 18, 'F2');
  R(56, 82, 'Factuur', 11, 'F1');
  R(400, 64, 'Factuurnummer', 9, 'F1');
  R(400, 78, inv.id || '-', 12, 'F2');
  R(400, 96, 'Datum: ' + (inv.date || '-'), 9, 'F1');
  R(400, 110, 'Status: ' + (inv.status === 'paid' ? 'Betaald' : 'Openstaand'), 9, 'F1');
  lijnen.push({ x1: 56, y1: 128, x2: 539, y2: 128, w: 0.8 });
  // op naam van
  R(56, 150, 'Op naam van', 9, 'F1');
  R(56, 164, (who.codename || '-') + '  .  ' + pasNaam, 12, 'F2');
  // omschrijving
  R(56, 210, 'Omschrijving', 9, 'F2');
  R(400, 210, 'Bedrag', 9, 'F2');
  lijnen.push({ x1: 56, y1: 218, x2: 539, y2: 218, w: 0.5 });
  R(56, 238, inv.desc || '-', 11, 'F1');
  R(400, 238, euroTekst(total), 11, 'F1');
  // specificatie
  let y = 280;
  const spec = (l, v, bold) => { R(56, y, l, 10, bold ? 'F2' : 'F1'); R(400, y, v, 10, bold ? 'F2' : 'F1'); y += 20; };
  if ((inv.netto || 0) > 0) spec('Nettoprijs (inkoop)', euroTekst(inv.netto));
  spec('Ledenbijdrage', euroTekst(inv.bijdrage || 0));
  if (foundation > 0) spec('waarvan naar de RTFoundation (30%)', euroTekst(foundation));
  spec('Btw 21% (in de bijdrage begrepen)', euroTekst(inv.btw || 0));
  lijnen.push({ x1: 56, y1: y - 4, x2: 539, y2: y - 4, w: 0.5 });
  y += 8;
  spec('Totaal', euroTekst(total), true);
  // voet
  lijnen.push({ x1: 56, y1: 792, x2: 539, y2: 792, w: 0.5 });
  R(56, 808, RTG.naam + '  .  ' + RTG.kvk + '  .  ' + RTG.btwnr, 8, 'F1');
  R(56, 820, 'IBAN ' + RTG.iban + '  .  o.v.v. codenaam en factuurnummer', 8, 'F1');
  return pdf({ regels, lijnen });
}

/* Een transactiefactuur tussen twee partijen (verkoper -> koper/huurder), zoals
   de facturatielaag die maakt. f is de opgeslagen factuur (zie kern/facturatie.js). */
function transactieFactuur(f) {
  const alle = f.regels || [], paginas = [];
  for (let i = 0; i < Math.max(1, alle.length); i += 8)
    paginas.push(transactiePagina(f, alle.slice(i, i + 8), i / 8 + 1, Math.max(1, Math.ceil(alle.length / 8))));
  return pdf({ paginas });
}
/* Wat er over de betaling in de kop staat. De pdf wordt bij elke download opnieuw gemaakt en
   leest dus dezelfde stand als de schermen (./facturatie/stand.js). Beide partijen krijgen dit
   stuk: het zegt "koper" en niet "u". Is er direct afgerekend, dan staat er de betaalwijze. */
function betaalregels(f) {
  const s = factuurstand(f);
  if (!s || s.direct) return f.methode ? ['Betaling: ' + f.methode] : [];
  if (s.wat === 'verrekend') return ['Verrekend met een creditnota'];
  if (s.wat === 'betaald') return [f.methode ? 'Op rekening, betaald' : 'Betaald'];
  const tot = s.uiterlijk ? 'uiterlijk ' + s.uiterlijk : '';
  if (s.wat === 'terug') return ['Koper krijgt ' + euroTekst(s.bedrag) + ' terug', tot].filter(Boolean);
  if (s.termijn) return ['Nog open: ' + euroTekst(s.bedrag), euroTekst(s.termijn) + ' ' + tot];
  return [s.deels || !tot ? 'Nog open: ' + euroTekst(s.bedrag) : '', tot ? 'Te betalen ' + tot : ''].filter(Boolean);
}
function transactiePagina(f, posten, pagina, aantalPaginas) {
  const regels = [];
  const lijnen = [];
  const R = (x, y, text, size, font) => regels.push({ x, y, text, size, font });
  const soortLabel = f.documentSoort === 'creditnota' ? 'Creditnota' : ({ verkoop: 'Verkoopfactuur', dienst: 'Dienstfactuur', huur: 'Huurfactuur' }[f.soort] || 'Factuur');
  R(56, 64, RTG.naam.toUpperCase(), 18, 'F2');
  const eigen = f.commissie || f.bankingos ? require('./factuur/commissiekop')(f, RTG) : null;
  R(56, 82, eigen ? eigen.titel : soortLabel + ' via RTG', 11, 'F1');
  if (eigen) regels.push(...eigen.regels);
  R(400, 64, 'Factuurnummer', 9, 'F1');
  R(400, 78, f.nummer || '-', 12, 'F2');
  R(400, 96, 'Datum: ' + (f.datum || '-'), 9, 'F1');
  betaalregels(f).forEach((tekst, i) => R(400, 110 + i * 12, tekst, 9, 'F1'));
  lijnen.push({ x1: 56, y1: 128, x2: 539, y2: 128, w: 0.8 });
  R(56, 150, 'Van (verkoper)', 9, 'F1');
  R(56, 164, f.verkoper.naam || '-', 12, 'F2');
  R(300, 150, 'Aan (koper)', 9, 'F1');
  R(300, 164, (f.koper.naam || '-') + (f.koper.codenaam ? '  .  ' + f.koper.codenaam : ''), 12, 'F2');
  if (f.creditVan && !eigen) R(56, 184, 'Correctie op ' + f.creditVan.nummer, 9, 'F1');
  // regels
  R(56, 210, 'Omschrijving', 9, 'F2');
  R(330, 210, 'Aantal', 9, 'F2');
  R(390, 210, 'Stuk', 9, 'F2');
  R(470, 210, 'Bedrag', 9, 'F2');
  lijnen.push({ x1: 56, y1: 218, x2: 539, y2: 218, w: 0.5 });
  let y = 238;
  for (const r of posten) {
    const oms = String(r.omschrijving || '-').match(/.{1,46}/g) || ['-'];
    oms.forEach((tekst, i) => R(56, y + i * 12, tekst, 10, 'F1'));
    R(330, y, String(r.aantal), 10, 'F1');
    R(390, y, euroTekst(r.stuk), 10, 'F1');
    R(470, y, euroTekst(r.incl != null ? r.incl : r.aantal * r.stuk), 10, 'F1');
    y += Math.max(18, oms.length * 12 + 4);
  }
  lijnen.push({ x1: 56, y1: y - 2, x2: 539, y2: y - 2, w: 0.5 });
  y += 14;
  const spec = (l, v, bold) => { R(330, y, l, 10, bold ? 'F2' : 'F1'); R(470, y, v, 10, bold ? 'F2' : 'F1'); y += 20; };
  if (pagina === aantalPaginas) {
    spec('Subtotaal (excl. btw)', euroTekst(f.subtotaal));
    spec('Btw', euroTekst(f.btwBedrag));
    spec('Totaal', euroTekst(f.totaal), true);
    if (eigen && eigen.slot) { R(56, y, eigen.slot, 9, 'F2'); y += 14; }
    for (const tekst of String(f.reden || '').match(/.{1,85}/g) || []) { R(56, y, tekst, 9, 'F1'); y += 12; }
  }
  R(470, 776, 'Pagina ' + pagina + '/' + aantalPaginas, 9, 'F1');
  lijnen.push({ x1: 56, y1: 792, x2: 539, y2: 792, w: 0.5 });
  R(56, 808, RTG.naam + (eigen ? '  .  ' : '  .  bemiddelaar  .  ') + RTG.kvk + '  .  ' + RTG.btwnr, 8, 'F1');
  R(56, 820, eigen ? eigen.voet : 'Deze factuur is via het RTG-platform tot stand gekomen tussen de bovengenoemde partijen.', 8, 'F1');
  return { regels, lijnen };
}

/* Een omzet-/boekhoudoverzicht (bijv. voor een leverancier of de eigen zaak).
   kop: {titel, periode, opnaam}. rijen: [{label, waarde}]. Geeft een PDF-Buffer. */
function overzichtPdf(kop, rijen) {
  const regels = [];
  const lijnen = [];
  const R = (x, y, text, size, font) => regels.push({ x, y, text, size, font });
  R(56, 64, RTG.naam.toUpperCase(), 16, 'F2');
  R(56, 84, kop.titel || 'Overzicht', 12, 'F1');
  R(400, 64, kop.periode || '', 10, 'F1');
  if (kop.opnaam) R(400, 80, kop.opnaam, 10, 'F1');
  lijnen.push({ x1: 56, y1: 100, x2: 539, y2: 100, w: 0.8 });
  let y = 128;
  for (const rij of rijen) {
    R(56, y, rij.label, 10, rij.bold ? 'F2' : 'F1');
    R(400, y, rij.waarde, 10, rij.bold ? 'F2' : 'F1');
    if (rij.streep) lijnen.push({ x1: 56, y1: y + 6, x2: 539, y2: y + 6, w: 0.5 });
    y += rij.streep ? 26 : 20;
    if (y > 780) break;
  }
  lijnen.push({ x1: 56, y1: 800, x2: 539, y2: 800, w: 0.5 });
  R(56, 816, RTG.naam + '  .  ' + RTG.kvk + '  .  ' + RTG.btwnr, 8, 'F1');
  return pdf({ regels, lijnen });
}

// Kleine CSV-hulp: rijen (arrays) naar een veilige CSV-string (RFC 4180-achtig).
// Eén cel csv-veilig maken. Twee lagen:
//  1) formule-injectie: een cel die met = + - @ of een besturingsteken begint
//     kan in Excel/Sheets als formule uitgevoerd worden (bv. =cmd|...). We
//     zetten er een apostrof voor. Gewone (ook negatieve) bedragen laten we
//     met rust, zodat -12,50 een getal blijft.
//  2) csv-escaping: quotes verdubbelen en het veld tussen quotes zetten zodra
//     er een scheidingsteken, quote of regeleinde in staat.
function csvCel(v) {
  return csvcel(v, { behoudGetallen: true });
}

function csv(rijen) {
  return rijen.map(r => r.map(csvCel).join(';')).join('\r\n') + '\r\n';
}

module.exports = { pdf, ledenFactuur, transactieFactuur, overzichtPdf, csv, csvCel, euroTekst, isContrib, RTG };
