/* School (deelmodule): een becijferde toets als bewijs in het leerpaspoort.
   Hoort bij ./toets.js, die dit aanroept als de leraar het cijfer vaststelt. */
const { aantalVan } = require('../kern/toetsvoorwaarden');

module.exports = ({ onderwijs, rtfHandle }, SOORTEN) => {
  /* PROOF OF LEARNING, de brug tussen school en leerpaspoort.

     Tot nu toe landde een becijferde toets alleen in het cijferboek van de
     klas. Het leerpaspoort van het kind -- het ding dat een leven meegaat --
     wist er niets van, terwijl een toets op een leerdoel juist het sterkste
     bewijs is dat er bestaat: iemand anders heeft het gezien.

     Drie voorwaarden, en bij elke die niet klopt gebeurt er niets:
     - de leerling hangt aan een gezinsprofiel (een administratief geplaatste
       leerling zonder profiel heeft geen paspoort);
     - de onderwijskern is er (bij het opstarten nog niet: dan overslaan);
     - de leerling heeft dat leerdoel in de toets ook echt goed gemaakt. Een
       toets die je fout maakt, is geen bewijs dat je het kunt. */
  return function bewijsNaarPaspoort(k, sleutel, t, w, door) {
    const kern = typeof onderwijs === 'function' ? onderwijs() : null;
    if (!kern || !rtfHandle) return 0;
    const l = (k.leerlingen || []).find(x => x.sleutel === sleutel);
    if (!l || !l.gezinCode || !l.profielId) return 0;
    const handle = rtfHandle(l.gezinCode, l.profielId);
    let n = 0;
    for (const doel of t.doelen) {
      const goed = (w.perDoel || {})[doel] || 0, uitHoeveel = aantalVan(t, doel);
      // de helft goed is te weinig bewijs
      if (goed < Math.ceil(uitHoeveel * 0.6)) continue;
      const uit = kern.doelBehaald(handle, { doel, fase: k.fase || null,
        bewijs: { soort: 'toets', detail: SOORTEN[t.soort] + ' "' + t.naam + '": ' + goed + ' van ' + uitHoeveel + ' goed', door, grondslag: t.grondslag } },
        { vanSchool: true });
      if (uit && uit.ok) n++;
    }
    return n;
  };
};
