/* De kliktelling per mail (kern/marketing/kliks.js) voor de smalle ingang
   zaakKanalen: een instantie per database, zodat de zaakpost (./kanalentoegang.js)
   en de Email Analyst (./kanalentoegang-buiten.js) dezelfde opslag zien. */
'use strict';
const kliksVoor = new WeakMap();
module.exports = (bronnen) => {
  const d = bronnen.db && bronnen.db();
  if (!d) return null;
  if (!kliksVoor.has(d)) kliksVoor.set(d, require('../kern/marketing/kliks')({ db: d, save: () => { const sv = bronnen.save && bronnen.save(); if (sv) sv(); } }));
  return kliksVoor.get(d);
};
