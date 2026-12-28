/* School (deelmodule): hoe lang blijven foto's en pdf's bij een opdracht staan
   nadat er een oordeel is? Dat bepaalt de school, want de school is er
   verantwoordelijk voor; RTG geeft een standaard en een bovengrens.

   Wij vonden geen vaste wettelijke termijn voor gewoon schoolwerk; dan geldt
   "niet langer dan nodig". De bovengrens van twee jaar is een keuze van RTG.

   KORTER ZETTEN WIST. Bijlagen die daardoor over hun termijn zijn, gaan bij de
   volgende ronde van de bewaarveger weg en komen niet terug. Dus zegt de server
   eerst om hoeveel het gaat, en pas met een akkoord erbij gaat het door. */
'use strict';
const { datum } = require('../lib/klok');
const R = require('./bijlage-regels');

module.exports = (sctx) => {
  const { router, save, K, schoolVan } = sctx;

  // wat er met deze termijn weg zou gaan en nu nog blijft staan
  function treft(sch, dagen) {
    const t = datum().getTime(), nu = R.termijnVan(sch);
    let n = 0;
    for (const k of Object.values(K())) if (k.schoolCode === sch.code) for (const o of k.opdrachten || [])
      n += R.alle(o).filter(b => R.leeft(b) && !R.verlopen(o, b, t, nu) && R.verlopen(o, b, t, dagen)).length;
    return n;
  }

  router.post('/school/directie/bijlagetermijn', (req, res) => {
    const sch = schoolVan(req, res); if (!sch) return;
    const dagen = req.body.dagen, was = R.termijnVan(sch);
    if (!R.KEUZES.includes(dagen)) return res.status(400).json({ error: 'Kies een van deze termijnen: ' + R.KEUZES.map(R.inWoorden).join(', ') + '.' });
    if (dagen === was) return res.json({ ok: true, dagen, ongewijzigd: true });
    const wist = treft(sch, dagen);
    if (wist && req.body.akkoord !== wist)
      return res.status(409).json({ error: 'Hiermee verdwijnen ' + wist + ' bijlage(n) die ouder zijn dan ' + R.inWoorden(dagen) + ' na het nakijken.', wist });
    sch.bijlageDagen = dagen;
    sctx.log(sch, { naam: 'Directie', rollen: ['directie'] }, 'bijlagetermijn', was + ' naar ' + dagen + ' dagen', 'bewaartermijn van bijlagen gewijzigd');
    save();
    res.json({ ok: true, dagen, wist });
  });
};
