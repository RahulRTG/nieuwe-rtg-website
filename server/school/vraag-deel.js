/* School (deelmodule): een vraag delen met de school, of terughalen. Hoort bij
   ./vragenbank.js; waarom hij verhuist en niet wordt gekopieerd, staat in
   ./vraag-bank.js. */
'use strict';
const { MAX_VRAGEN } = require('./vraag-lezer');
const { zoals, MAX_SCHOOL } = require('./vraag-bank');

module.exports = (sctx, B, maxKlas) => {
  const { router, save, nu, klasVan } = sctx;

  router.post('/school/vraag/deel', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const s = B.schoolVanKlas(k);
    if (!s) return res.status(400).json({ error: 'Deze klas hoort niet bij een school, dus er is niemand om mee te delen.' });
    if (typeof req.body.gedeeld !== 'boolean') return res.status(400).json({ error: 'Kies: delen met de school, of terughalen.' });
    const ids = [...new Set((Array.isArray(req.body.vraagIds) ? req.body.vraagIds : []).map(String))];
    if (!ids.length || ids.length > MAX_VRAGEN) return res.status(400).json({ error: 'Kies 1 tot ' + MAX_VRAGEN + ' vragen.' });
    const w = B.wie(k, req.body), naar = req.body.gedeeld, rij = ids.map(id => B.vind(k, id));
    if (rij.some(x => !x)) return res.status(404).json({ error: 'Een van deze vragen staat niet meer in de vragenbank.' });
    if (rij.some(x => x.gedeeld && !B.magWijzigen(k, x.q, w))) return res.status(403).json({ error: 'Alleen de klas waar de vraag vandaan komt of de directie kan hem terughalen.' });
    if (!Array.isArray(s.vragenbank)) s.vragenbank = [];
    const doel = naar ? s.vragenbank : B.eigen(k), gezien = new Set(doel.map(zoals));
    const mee = rij.filter(x => x.gedeeld !== naar).filter(x => { const z = zoals(x.q), al = gezien.has(z); gezien.add(z); return !al; });
    const dubbel = rij.filter(x => x.gedeeld !== naar).length - mee.length;
    if (doel.length + mee.length > (naar ? MAX_SCHOOL : maxKlas)) return res.status(400).json({ error: 'Daar is geen plaats meer: hooguit ' + (naar ? MAX_SCHOOL : maxKlas) + ' vragen.' });
    // het id verhuist mee: een toets die al klaarstaat, vindt het gebruiksrecht nog
    const weg = new Set(mee.map(x => x.q));
    if (naar) k.vragenbank = B.eigen(k).filter(q => !weg.has(q)); else s.vragenbank = s.vragenbank.filter(q => !weg.has(q));
    const thuis = naar ? s.vragenbank : B.zet(k);
    for (const { q } of mee) {
      if (naar) Object.assign(q, { klas: k.code, klasNaam: k.naam, door: w.naam || (w.directie ? 'Directie' : k.leraar || ''), gedeeldOp: nu() });
      else for (const veld of ['klas', 'klasNaam', 'door', 'gedeeldOp']) delete q[veld];
      thuis.push(q);
    }
    if (mee.length) save();
    res.json({ ok: true, verplaatst: mee.length, alAanwezig: dubbel });
  });
};
