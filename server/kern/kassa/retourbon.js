/* EEN RETOUR OP EEN BON VAN EERDER.

   Een retour aan de kassa verlaagde de omzet, maar de factuur van die verkoop bleef heel. De
   btw-aangifte telt facturen (../fiscaal/btwtelling.js), dus de zaak droeg btw af over geld
   dat zij had teruggegeven. Met het bonnummer erbij kan de ronde voor creditnota's
   (../commercie/verkoopcredit.js) het juiste deel van de juiste factuur halen.

   DE BON BEPAALT DE PRIJS en niet het verzoek: er gaat terug wat er na korting echt voor is
   betaald. Per artikel telt mee wat al eerder terugkwam, in aantal en in centen, zodat losse
   retouren samen nooit hoger worden dan de verkoop.

   Een hele rekening van een kamer of tafel heeft zelf geen artikelen en geen factuur; die
   zitten op de posten die zij sloot (`afgerekendMet`, ./betaalbon.js). */
'use strict';
const { naarCenten } = require('../geld/eenheid');
const { bonomzet } = require('./bonregels');

const fout = (status, error) => ({ status, error });
const open = b => (b.method === 'kamer' || b.method === 'tafel') && !b.settled;
const naamVan = s => String(s || '').replace(/\s+/g, ' ').trim();

function perArtikel(bon) {
  const uit = new Map();
  for (const { item, bedrag } of bonomzet(bon)) {
    const naam = naamVan(item.name), r = uit.get(naam) || { item, centen: 0, aantal: 0 };
    r.centen += naarCenten(bedrag); uit.set(naam, r);
  }
  for (const i of bon.items || []) { const r = uit.get(naamVan(i.name)); if (r) r.aantal += i.qty || 1; }
  return uit;
}

/* Wat er van deze bon terugkomt, of waarom dat niet kan. */
function opBon(lade, bon, gevraagd) {
  const verkocht = perArtikel(bon), regels = [];
  const eerder = lade.filter(b => b.retourVan && b.retourVan.id === bon.id).flatMap(b => b.retourVan.regels);
  for (const [naam, aantal] of gevraagd) {
    const v = verkocht.get(naam);
    if (!v) return fout(409, naam + ' staat niet op deze bon.');
    const al = eerder.filter(r => r.naam === naam), alAantal = al.reduce((n, r) => n + r.aantal, 0);
    if (alAantal + aantal > v.aantal)
      return fout(409, 'Van ' + naam + ' kunnen er nog ' + (v.aantal - alAantal) + ' terug op deze bon.');
    const centen = Math.floor(v.centen * (alAantal + aantal) / v.aantal) - al.reduce((n, r) => n + r.centen, 0);
    regels.push({ naam, aantal, centen, item: v.item });
  }
  const centen = regels.reduce((n, r) => n + r.centen, 0);
  if (!(centen > 0)) return fout(400, 'Voor deze artikelen is niets betaald.');
  return { bon, centen, items: regels.map(r => ({ ...r.item, qty: r.aantal })),
    regels: regels.map(({ naam, aantal, centen: c }) => ({ naam, aantal, centen: c })) };
}

/* Een bonnummer is kort en komt na verloop van tijd terug. Daarom telt de nieuwste bon met
   dit nummer waar alle artikelen nog op passen. */
function vindRetour(lade, bonnummer, items) {
  const nummer = String(bonnummer || '').trim().toUpperCase(), alle = lade || [];
  const raak = alle.filter(b => !b.retour && String(b.bon || '').toUpperCase() === nummer);
  if (!nummer || !raak.length) return fout(404, 'Deze bon is niet gevonden. Controleer het bonnummer.');
  const bronnen = raak.flatMap(b => (b.items && b.items.length ? [b] : alle.filter(p => p.afgerekendMet === b.id && p.items && p.items.length)));
  if (!bronnen.length) return fout(409, 'Op deze bon staan geen losse artikelen.');
  const betaald = bronnen.filter(b => b.total > 0 && !open(b));
  if (!betaald.length) return fout(409, 'Deze bon is nog niet betaald. Pas de rekening aan.');
  const gevraagd = new Map();
  for (const i of items) gevraagd.set(naamVan(i.name), (gevraagd.get(naamVan(i.name)) || 0) + i.qty);
  let eerste = null;
  for (const b of betaald) {
    const r = opBon(alle, b, gevraagd);
    if (!r.error) return r;
    eerste = eerste || r;
  }
  return eerste;
}

/* Het deel van de factuur dat eraf gaat: elk artikel op zijn eigen regel, want daar hoort
   zijn btw-tarief bij. Past het niet, dan raadt de ronde niet en blijft de retour open. */
function kiesFactuurregels(regels, ruimte) {
  const over = ruimte.map(r => ({ ...r })), uit = new Map();
  for (const { naam, centen } of regels) {
    let rest = centen;
    for (const r of over.filter(x => naamVan(x.omschrijving) === naam)) {
      const c = Math.min(rest, r.resterendMinor);
      if (c > 0) { uit.set(r.bronRegel, (uit.get(r.bronRegel) || 0) + c); r.resterendMinor -= c; rest -= c; }
    }
    if (rest) return null;
  }
  return [...uit].map(([bronRegel, bedragMinor]) => ({ bronRegel, bedragMinor }));
}

/* De retouren in de vorm die de ronde voor creditnota's kent. Schrijft op de retour zelf. */
const teruggeefRetouren = laden => Object.entries(laden || {}).flatMap(([code, lade]) => (lade || [])
  .filter(b => b && b.retourVan && b.creditnota).map(b => ({ ref: b.retourVan.id, supplierCode: code, refunded: true,
    refundedAt: b.at, deel: b.id, kies: ruimte => kiesFactuurregels(b.retourVan.regels, ruimte),
    get creditnota() { return b.creditnota; }, set creditnota(c) { b.creditnota = c; } })));

module.exports = { vindRetour, kiesFactuurregels, teruggeefRetouren };
