/* Het dienstenaanbod van een zaak aanpassen, onder dezelfde verse stand als de
   boekingen (./boekingsclaim.js): een dienst waar nog geld aan vastzit, gaat niet weg.
   Afgesplitst op de 10 KB-grens. */
'use strict';
module.exports = ({ ctx, werk, gesloten, fout, kopie }) => {
  function vakdienstZet(code, data, opties) {
    return werk(opties, (w, vind) => {
      const s = vind(code);
      if (!s) return fout('Zaak niet gevonden.', 404);
      const huidig = s.services || [];
      if (data.action === 'remove') {
        if (w.boekingen.some(b => b.supplierCode === code && gesloten(b) && b.service?.id === data.id))
          return fout('Deze dienst hoort bij een nog af te handelen betaling.');
        s.services = huidig.filter(x => x.id !== data.id);
      } else if (data.action === 'add') {
        const name = ctx.scho(data.name, 80), price = Math.round(Number(data.price) * 100) / 100;
        if (!name || !(price > 0) || !Number.isFinite(price)) return fout('Geef de dienst een naam en een prijs.', 400);
        s.services = [...huidig, { id: 'sv' + ctx.crypto.randomBytes(6).toString('hex'), name,
          desc: ctx.scho(data.desc, 140), price,
          duurMin: Number(data.duurMin) > 0 ? Math.round(Number(data.duurMin)) : null,
          soort: data.soort === 'product' ? 'product' : 'dienst' }];
      } else return fout('Onbekende actie.', 400);
      return { ok: true, services: kopie(s.services) };
    });
  }
  return vakdienstZet;
};
