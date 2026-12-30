/* Een verse regel in de inrichting van de golfclub, voor de herhaalproef. De
   club zelf levert scripts/lib/genrezaken.js. */
'use strict';
module.exports = versSleutel => {
  const LES = { les: 'Proefles', prijs: 40 };
  return {
    '/api/supplier/inrichting/basis': async () => ({ strikt: true, cap: 'golf', waarden: { holes: 18, par: 71, greenfee: 90 } }),
    '/api/supplier/inrichting/rij': async () => ({ strikt: true, cap: 'golf', lijst: 'pros', waarden: { naam: versSleutel('pro'), ...LES } }),
    '/api/supplier/inrichting/rij/weg': async ({ post, tokenVoor, rol }) => {
      const naam = versSleutel('pro');
      const r = await post('/api/supplier/inrichting/rij', { cap: 'golf', lijst: 'pros', waarden: { naam, ...LES } }, tokenVoor(rol));
      const pro = r && r.status === 200 && r.data.inrichting && r.data.inrichting.lijsten[0].rijen.find(x => x.waarden.naam === naam);
      return pro ? { strikt: true, cap: 'golf', lijst: 'pros', id: pro.id } : { fout: 'de golfclub kon geen regel maken (' + (r && r.status) + ')' };
    }
  };
};
