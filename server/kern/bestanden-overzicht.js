/* Begrensde metadata uit de eigen kluis. Een widget maakt geen map aan,
   opent geen bytes, leest geen gedeelde kluizen en veegt geen prullenbak. */
'use strict';
const mappen = { memo: "Memo's", scanner: 'Scans', woningdossier: 'woningdossier' };
module.exports = ({ db }) => (key, onderdeel) => {
  if (!Object.hasOwn(mappen, onderdeel)) return { status: 400, error: 'Onbekend kluisonderdeel.' };
  const kaart = db.data.bestanden;
  const object = x => x && typeof x === 'object' && !Array.isArray(x);
  if (kaart !== undefined && !object(kaart)) throw Error('bestanden: ongeldige leesvorm');
  const bord = kaart && kaart['lid:' + key];
  if (bord === undefined) return { items: [] };
  if (!object(bord) || !Array.isArray(bord.mappen) || !Array.isArray(bord.items)) throw Error('bestanden: ongeldige leesvorm');
  if (!bord.mappen.every(object) || !bord.items.every(object)) throw Error('bestanden: ongeldige leesvorm');
  const map = bord.mappen.find(m => object(m) && (onderdeel === 'woningdossier'
    ? String(m.naam).toLowerCase() === mappen[onderdeel] : m.naam === mappen[onderdeel]));
  if (!map || !map.id) return { items: [] };
  return { items: bord.items.filter(x => object(x) && x.map === map.id && !x.weg)
    .sort((a,b) => String(b.gewijzigd || b.op || '').localeCompare(String(a.gewijzigd || a.op || '')))
    .slice(0,4).map(x => ({ naam: x.naam, mime: x.mime, gewijzigd: x.gewijzigd })) };
};
