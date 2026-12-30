/* RTFoundation (deelmodule): WAT ER OP HET GEZINSRECORD VAN EEN JONGVOLWASSENE STAAT, en hoe
   het weggaat als hij dat bij zijn overgang kiest (./gezinachttien.js).

   HET LEERDOSSIER STAAT HIER NIET BIJ. Dat ligt bij School en bij zijn leerpaspoort, onder
   dezelfde sleutel, en blijft staan: weggooien kan niet worden teruggedraaid. Het scherm zegt
   dat ook. Gesprekken met gezinsleden blijven, want die zijn ook van de ander. */
'use strict';
const zonder = (bak, id) => { if (bak && typeof bak === 'object') delete bak[id]; };
const tel = l => (Array.isArray(l) ? l.length : 0);
const dromen = (g, p) => (Array.isArray(g.dromen) ? g.dromen : []).filter(d => d.van === p.id);

const SOORTEN = {
  dagboek: { naam: 'Mijn gevoelsdagboek en steunverslag',
    aantal: (g, p) => tel(p.welzijn && p.welzijn.stemmingen) + (p.steun ? 1 : 0),
    wis: (g, p) => { delete p.welzijn; delete p.steun; } },
  gezondheid: { naam: 'Mijn gezondheidskaart (medicijnen, afspraken, metingen)',
    aantal: (g, p) => { const h = (g.gezondheid || {})[p.id] || {}; return tel(h.medicijnen) + tel(h.afspraken) + tel(h.metingen); },
    wis: (g, p) => zonder(g.gezondheid, p.id) },
  ritme: { naam: 'Mijn ochtendritme en sterren van klusjes',
    aantal: (g, p) => tel(((g.ochtend || {})[p.id] || {}).stappen) + (((g.sterren || {})[p.id]) ? 1 : 0),
    wis: (g, p) => { zonder(g.ochtend, p.id); zonder(g.sterren, p.id); zonder(g.sterrenVerzilverd, p.id); } },
  dromen: { naam: 'Mijn dromen op het gezinsbord', aantal: (g, p) => dromen(g, p).length,
    wis: (g, p) => { if (Array.isArray(g.dromen)) g.dromen = g.dromen.filter(d => d.van !== p.id); } }
};
const lijst = (g, p) => Object.entries(SOORTEN).map(([id, s]) => ({ id, naam: s.naam, aantal: s.aantal(g, p) }));

/* Bij het verwijderen van zijn account ook wat hier geen keuze is. */
function rest(g, p) {
  zonder(g.locaties, p.id);
  if (Array.isArray(g.berichten)) g.berichten = g.berichten.filter(b => b.van !== p.id && b.naar !== p.id);
  if (Array.isArray(g.sollicitaties)) g.sollicitaties = g.sollicitaties.filter(x => x.profielId !== p.id);
  for (const sleutel of Object.keys(g.chats || {})) if (sleutel.includes(p.id)) delete g.chats[sleutel];
}

const kies = (bak, ids) => Object.fromEntries(ids.filter(id => bak && Object.hasOwn(bak, id)).map(id => [id, bak[id]]));
function alleen(g, profielen, op) {
  if (!profielen.length) return null;
  const ids = profielen.map(p => p.id), van = profielen[0];
  return { id: g.id, code: g.code, naam: 'Eigen ruimte', at: op, berichten: [],
    profielen: Object.fromEntries(profielen.map(p => [p.id, p])),
    eigenaar: { userId: van.account.userId, at: op, via: 'zelfstandig' },
    gezondheid: kies(g.gezondheid, ids), ochtend: kies(g.ochtend, ids),
    sterren: kies(g.sterren, ids), sterrenVerzilverd: kies(g.sterrenVerzilverd, ids),
    dromen: (g.dromen || []).filter(d => ids.includes(d.van)).map(d => Object.assign({}, d, { aanmoedigingen: [] })),
    sollicitaties: (g.sollicitaties || []).filter(x => ids.includes(x.profielId)) };
}
module.exports = { SOORTEN, lijst, rest, alleen };
