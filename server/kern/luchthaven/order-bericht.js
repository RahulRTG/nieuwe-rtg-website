/* EEN VLUCHT VIEL UIT OF SCHOOF OP. Wie daardoor iets moet kiezen, hoort het meteen:
   een keer per richting en per soort pech. Past zijn reis daarna toch weer, dan hoort
   hij dat ook; anders boekt hij om voor niets. Het bericht zelf verandert niets, en
   het noemt geen plaats, tijd of nummer: dat staat bij Mijn reizen.

   EERST STUREN, DAN PAS NOTEREN DAT HIJ HET WEET. Andersom staat er na een storing dat
   hij het hoorde terwijl er niets kwam. Lukt het sturen niet, dan blijft het open en
   probeert de volgende tik van de vluchtleiding het opnieuw.

   OM DE BEURT. Tussen lezen en noteren zit het sturen. Lopen er twee vluchten tegelijk uit,
   dan lezen ze anders allebei dat hij nog niets weet, en krijgt hij alles dubbel. Dat geldt
   per server; draaien er meer, dan kan een bericht nog twee keer komen. */
'use strict';

const R = require('./order-regels');
const V = require('./verbinding');
const TITEL = { weg: 'Uw reis gaat niet door zoals geboekt', laat: 'U landt te laat voor uw terugreis', kort: 'Uw overstap wordt te kort', goed: 'Uw reis past weer zoals geboekt' };
const soort = st => (st.vervallen ? 'weg' : st.teLaat ? 'laat' : st.teKort ? 'kort' : null);
const tekst = s => (s === 'goed' ? 'U hoeft niets te doen. Kijk bij Mijn reizen voor de nieuwe tijden.' : 'Kijk bij Mijn reizen hoe u verder kunt.');
const RONDES = 5;

/* Wat dit lid nu moet horen (`zeg`), en wat hij daarna weet (`gemeld`): per richting het
   soort pech en over welke verbinding. Boekte hij die intussen om, dan is het oude
   bericht niet meer waar. "Past weer" geldt alleen als het echt weer past. Is er een
   etmaal voorbij, dan is hij misschien gewoon gestrand gebleven; dan zegt RTG niets. */
function nieuws(l, o) {
  const was = o.gemeld && !Array.isArray(o.gemeld) ? o.gemeld : {}, zeg = [], gemeld = {};
  let weer = false;
  for (const r of R.RICHTINGEN) {
    /* Te laat voor de terugreis hangt aan allebei de richtingen. */
    const st = o[r] ? R.stand(l, o, r) : {}, s = soort(st), merk = x => (x === 'laat' ? o.heen + '|' : '') + o[r] + ':' + x;
    if (s) { gemeld[r] = merk(s); if (merk(s) !== was[r]) zeg.push(s); }
    else if (was[r] && !st.verlopen && was[r] === merk(was[r].split(':').pop())) weer = true;
  }
  return { zeg: weer && !Object.keys(gemeld).length ? ['goed'] : zeg, gemeld };
}

module.exports = ({ metOrders, meldLeden }) => {
  let rij = Promise.resolve();
  return vluchtId => {
    const mijn = rij.then(() => bericht({ metOrders, meldLeden }, vluchtId));
    rij = mijn.catch(() => {});
    return mijn;
  };
};

async function bericht({ metOrders, meldLeden }, vluchtId) {
  const raakt = o => o.status === 'actief' && R.RICHTINGEN.some(r => V.ids(o[r]).includes(vluchtId));
  let verteld = [];
  /* Tijdens het sturen kan er weer iets veranderd zijn. Daarom kijkt elke ronde opnieuw;
     de laatste noteert alleen. */
  for (let ronde = 1; ronde <= RONDES; ronde++) {
    const lijst = await metOrders(l => {
      for (const x of verteld) { const o = l.orders.find(y => y.id === x.id); if (o) o.gemeld = x.gemeld; }
      return ronde === RONDES ? [] : l.orders.filter(raakt).flatMap(o => {
        const n = nieuws(l, o);
        if (n.zeg.length) return [{ id: o.id, key: o.key, zeg: n.zeg, gemeld: n.gemeld }];
        o.gemeld = n.gemeld;
        return [];
      });
    });
    if (!lijst.length) return;
    await meldLeden(lijst.flatMap(x => x.zeg.map(s => [x.key, TITEL[s], tekst(s)])));
    verteld = lijst;
  }
}
