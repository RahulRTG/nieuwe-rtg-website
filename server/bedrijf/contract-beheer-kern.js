'use strict';
const { createHash } = require('node:crypto'), { klok: contractTijd } = require('./contractklok'), { beeld: getekendeVoorwaarden } = require('./contract-tekenen');
const V = require('./praktijk-vorm');
const hash = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const BESLUITEN = ['behouden', 'onderzoeken', 'opzegging-voorbereiden'];
function beeld(g, c, vandaag) {
  const magBeheren = !g.directie && !!g.l.id && !g.alleenLezen && !g.l.extern;
  const b = c.beheer || {}, eigenaar = V.pak(g.w.leden, b.eigenaarId), it = g.rechten.includes('it');
  const l = it && b.licentieProduct ? V.pak(g.w.licenties, b.licentieProduct) : null;
  const licentie = l ? { product: l.product, gekocht: l.aantal, toegewezen: (l.toegewezen || []).length,
    vrij: Math.max(0, l.aantal - (l.toegewezen || []).length), teVeel: Math.max(0, (l.toegewezen || []).length - l.aantal),
    vertrokkenToewijzingen: (l.toegewezen || []).filter(id => V.pak(g.w.leden, id)?.status !== 'actief').length,
    kostenPerJaarCenten: l.kostenPerJaarCenten, verlooptOp: l.verlooptOp || null } : null;
  const contract = { id: c.id, titel: c.titel, wederpartij: c.wederpartij, status: c.status, ...getekendeVoorwaarden(c) };
  const stand = contractTijd(c, vandaag);
  return { ok: true, contract, klok: stand, beheer: b, historie: c.beheerHistorie || [],
    versie: hash({ c, vandaag, licentie }), eigenaar: eigenaar ? { id: eigenaar.id, naam: eigenaar.naam, actief: eigenaar.status === 'actief' && !eigenaar.extern } : null,
    voorwaardenGewijzigd: !!b.bronVersie && b.bronVersie !== contract.voorwaardenVersie,
    licentie, licentieInzage: it, licentieOntbreekt: it && !!b.licentieProduct && !l,
    eigenaren: Object.values(g.w.leden || {}).filter(l => l.status === 'actief' && !l.extern).map(l => ({ id: l.id, naam: l.naam })),
    licenties: it ? Object.values(g.w.licenties || {}).map(l => l.product) : [],
    magBeheren, magUitgave: magBeheren && g.rechten.includes('geld') && c.status === 'actief',
    let: 'Licentiegebruik telt geregistreerde toewijzingen, geen gemeten activiteit. De jaarprijs is een opgave en wordt hier niet als extra uitgave geboekt.' };
}
function voorstel(g, c, b, vandaag, nu, schoon) {
  const d = beeld(g, c, vandaag);
  if (b.versie !== d.versie) return V.fout('Contract, beheer of licenties zijn gewijzigd. Vernieuw eerst.', 409);
  if (typeof b.eigenaarId !== 'string' || (b.licentieProduct != null && typeof b.licentieProduct !== 'string')) return V.fout('Kies geldige verwijzingen naar eigenaar en licentie.');
  const eigenaar = V.pak(g.w.leden, b.eigenaarId);
  if (!eigenaar || eigenaar.status !== 'actief' || eigenaar.extern) return V.fout('Kies een actief intern lid als contracteigenaar.');
  if (!BESLUITEN.includes(b.besluit)) return V.fout('Kies behouden, onderzoeken of opzegging voorbereiden.');
  if (typeof b.notitie !== 'string' || !b.notitie.trim() || b.notitie.length > 1000) return V.fout('Noteer de onderbouwing in maximaal 1000 tekens.');
  if ((c.beheerHistorie || []).length >= 200) return V.fout('De beheerhistorie heeft haar bewaarlimiet bereikt.', 429);
  const product = b.licentieProduct === undefined ? c.beheer?.licentieProduct || null : b.licentieProduct || null;
  if (product !== (c.beheer?.licentieProduct || null) && !g.rechten.includes('it')) return { ...V.fout('Een licentiekoppeling wijzigen vraagt IT-rechten.', 403), recht: 'it' };
  if (product && !V.pak(g.w.licenties, product)) return V.fout('Deze licentie staat niet in uw werkruimte.', 404);
  if (b.besluit === 'opzegging-voorbereiden' && d.klok.dagenTotOpzegdag < 0 && !(Object.hasOwn(b, 'termijnOverschredenAkkoord') && b.termijnOverschredenAkkoord === true))
    return V.fout('De berekende opzegdag is verstreken. Bevestig dat tijdige opzegging niet is aangetoond.', 409);
  return { eigenaarId: eigenaar.id, licentieProduct: product, besluit: b.besluit, notitie: schoon(b.notitie, 1000),
    gecontroleerdOp: vandaag, bronVersie: d.contract.voorwaardenVersie, door: g.l.id, at: nu,
    opzegdagBijBesluit: d.klok.laatsteOpzegdag || null, termijnOverschreden: d.klok.dagenTotOpzegdag < 0 };
}
function uitgaveRef(g, b) {
  if (!b.contractId) return {};
  if (typeof b.contractId !== 'string') return V.fout('Kies een geldige contractverwijzing.');
  if (!g.rechten.includes('recht')) return { ...V.fout('Een contract koppelen vraagt contractrechten.', 403), recht: 'recht' };
  const c = V.pak(g.w.contracten, b.contractId);
  if (!c) return V.fout('Dit contract staat niet in uw werkruimte.', 404);
  if (c.status !== 'actief') return V.fout('Deze koppeling vraagt een actief contract.', 409);
  const versie = getekendeVoorwaarden(c).voorwaardenVersie;
  if (b.contractVersie !== versie) return V.fout('De contractvoorwaarden zijn gewijzigd. Controleer de uitgave opnieuw.', 409);
  return { contractId: c.id, contractBronVersie: versie };
}
module.exports = { beeld, voorstel, uitgaveRef, BESLUITEN };
