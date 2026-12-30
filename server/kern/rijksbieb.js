/* De Rijks-Bibliotheek: de wegwijzer voor rijksambtenaren. Elk onderdeel bestaat
   en opent op zijn eigen plek (./rijksbieb-data.js). Hier stonden 120.000
   werk-apps uit een formule, met sterren en een winkelwaarde; geen ervan deed
   iets. Alleen wat een ambtenaar bewaart, wordt vastgelegd. */

const { AFDELINGEN } = require('./rijksbieb-data');

const WERK = AFDELINGEN.flatMap(a => a.werk.map(([id, naam, uitleg, scherm, deel]) => ({
  id: 'rijk-' + id, naam, uitleg, scherm, deel, afdeling: a.id, afdelingLabel: a.label, icon: a.icon
})));
const WERK_OP_ID = new Map(WERK.map(w => [w.id, w]));
const TOTAAL = WERK.length;

function maakRijksBieb({ db, save }) {
  const eigen = require('./eigencollectie')({ db, domein: 'kern/rijksbieb', bezit: { rijksInstallaties: 'kaart' } });
  // oude nummers van de verzonnen apps vallen bij het lezen vanzelf weg
  const bewaard = (key) => {
    const v = eigen.kijk('rijksInstallaties')[key];
    return Array.isArray(v) ? v.filter(id => WERK_OP_ID.has(id)) : [];
  };
  const leg = (key, ids) => { eigen.bak('rijksInstallaties')[key] = ids; save(); };

  function overzicht() {
    return { totaal: TOTAAL, afdelingen: AFDELINGEN.map(a => ({ id: a.id, label: a.label, icon: a.icon, aantal: a.werk.length })) };
  }

  function catalogus({ afdeling, zoek } = {}) {
    const q = String(zoek || '').toLowerCase().trim().slice(0, 60);
    const items = WERK.filter(w => (!afdeling || w.afdeling === String(afdeling)) &&
      (!q || (w.naam + ' ' + w.uitleg + ' ' + w.afdelingLabel).toLowerCase().includes(q)));
    return { items, totaal: items.length, pagina: 1, paginas: 1,
      hint: items.length ? undefined : 'Niets gevonden. Zoek bijvoorbeeld op bezwaar of zitting.' };
  }

  function installeer(key, id) {
    const app = WERK_OP_ID.get(String(id || ''));
    if (!app) return { status: 404, error: 'Dit onderdeel bestaat niet in de Rijks-Bibliotheek.' };
    const mijn = bewaard(key);
    if (mijn.includes(app.id)) return { status: 200, ok: true, app, alGeinstalleerd: true, aantal: mijn.length };
    leg(key, [app.id, ...mijn]);
    return { status: 200, ok: true, app, aantal: mijn.length + 1 };
  }

  function verwijder(key, id) {
    const mijn = bewaard(key);
    if (!mijn.includes(String(id || ''))) return { status: 404, error: 'Dit onderdeel staat niet bij uw bewaarde werk.' };
    const over = mijn.filter(x => x !== String(id));
    leg(key, over);
    return { status: 200, ok: true, aantal: over.length };
  }

  const mijnApps = (key) => bewaard(key).map(id => WERK_OP_ID.get(id));

  return { rijksbieb: { overzicht, catalogus, installeer, verwijder, mijnApps, TOTAAL } };
}

module.exports = { maakRijksBieb, TOTAAL };
