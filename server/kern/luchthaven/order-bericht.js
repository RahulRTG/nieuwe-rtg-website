/* EEN VLUCHT VIEL UIT OF SCHOOF OP. Wie daardoor iets moet kiezen, hoort het meteen:
   een keer per richting en per soort pech. Past zijn reis daarna toch weer, dan hoort
   hij dat ook; anders boekt hij om voor niets. Het bericht zelf verandert niets, en
   het noemt geen plaats, tijd of nummer: dat staat bij Mijn reizen. */
'use strict';

const R = require('./order-regels');
const V = require('./verbinding');
const TITEL = { weg: 'Uw reis gaat niet door zoals geboekt', laat: 'U landt te laat voor uw terugreis', kort: 'Uw overstap wordt te kort', goed: 'Uw reis past weer zoals geboekt' };
const soort = st => (st.vervallen ? 'weg' : st.teLaat ? 'laat' : st.teKort ? 'kort' : null);

/* Wat dit lid nu moet horen. `o.gemeld` houdt per richting vast wat hij al weet, en over
   welke verbinding: boekte hij die intussen om, dan is het oude bericht niet meer waar.
   "Past weer" geldt alleen als het echt weer past. Is er een etmaal voorbij, dan is hij
   misschien gewoon gestrand gebleven; dan zegt RTG niets. */
function nieuws(l, o) {
  const was = o.gemeld && !Array.isArray(o.gemeld) ? o.gemeld : {}, uit = [];
  let weer = false;
  o.gemeld = {};
  for (const r of R.RICHTINGEN) {
    /* Te laat voor de terugreis hangt aan allebei de richtingen. */
    const st = o[r] ? R.stand(l, o, r) : {}, s = soort(st), merk = x => (x === 'laat' ? o.heen + '|' : '') + o[r] + ':' + x;
    if (s) { o.gemeld[r] = merk(s); if (merk(s) !== was[r]) uit.push(s); }
    else if (was[r] && !st.verlopen && was[r] === merk(was[r].split(':').pop())) weer = true;
  }
  return weer && !Object.keys(o.gemeld).length ? ['goed'] : uit;
}

module.exports = ({ metOrders, meldLid }) => async vluchtId => {
  const wie = await metOrders(l => l.orders.filter(o => o.status === 'actief' && R.RICHTINGEN.some(r => V.ids(o[r]).includes(vluchtId)))
    .flatMap(o => nieuws(l, o).map(s => [o.key, s])));
  for (const [key, s] of wie) try { meldLid(key, TITEL[s], s === 'goed' ? 'U hoeft niets te doen. Kijk bij Mijn reizen voor de nieuwe tijden.' : 'Kijk bij Mijn reizen hoe u verder kunt.'); } catch (e) { /* een bericht dat niet lukt, houdt de vluchtleiding niet tegen */ }
};
