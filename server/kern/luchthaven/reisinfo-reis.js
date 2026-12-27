/* Reisinformatie (deelmodule): hoe staat de rest van de reis ervoor, gezien vanaf een
   stuk? Het oordeel komt van de order zelf (./order-stand, `stand`), zodat dit scherm
   nooit iets anders zegt dan de order. Hier staat alleen welk stuk of welke overstap
   het is; de woorden staan in ./reisinfo-overstap. Leest alleen. */
'use strict';

const R = require('./order-regels');
const V = require('./verbinding');
const { gedekt } = require('./order-stand');
const { achterOp } = require('./reisinfo');
const { LANG } = require('./reisinfo-overstap');

/* `alternatieven` is null als er niet gezocht is: er is geen order, of er is niets
   mis. Een lege lijst zegt iets anders: gezocht, en niets gevonden. */
function reisVan(l, order, id, moment) {
  const o = order && order.status !== 'geannuleerd' ? { heen: order.heen && order.heen.id, terug: order.terug && order.terug.id } : {};
  const kant = R.RICHTINGEN.find(r => V.ids(o[r]).includes(id)), st = { heen: R.stand(l, o, 'heen'), terug: R.stand(l, o, 'terug') }, eigen = st[kant];
  if (!eigen || !eigen.vb) return { alternatieven: null };
  const s = eigen.vb.stukken, i = s.findIndex(x => x.id === id), over = n => (n > 0 && s[n] && n >= eigen.rest ? V.overstap(s[n - 1], s[n]) : null);   // wat al voorbij is, telt niet meer
  const weg = x => x.v.status === 'geannuleerd', later = x => (x.v.vertraging ? x.v.vertraging.minuten : 0);
  const ander = x => x.id !== id, rest = [st.heen, st.terug].flatMap(x => (x.vb ? x.vb.stukken : [])).filter(ander);
  /* Landt de heenreis te laat voor de terugreis, dan mist u die net als een overstap.
     Schrapte de airline die zelf ook, dan staat zij er hoe dan ook voor in. `deels`: verderop
     zit een zelfstandige overstap, en wat daarna komt hoort niet bij die bescherming. */
  const deels = x => { const d = gedekt(x).slice(x.gemist); return !!d[0] && !d.every(Boolean); };
  const terug = st.terug.teLaat && { terug: true, beschermd: !!gedekt(st.terug)[0], deels: deels(st.terug) };
  const voor = over(i), overstap = over(i + 1) || (kant === 'heen' && terug);
  /* Boekt de airline toch om wat u bij een zelfstandige overstap mist, dan is dat omdat er
     verderop een beschermde misging (`waar`). */
  const dekt = gedekt(eigen)[eigen.gemist] && s.map((x, n) => over(n)).find((x, n) => n >= eigen.gemist && x && x.teKort && x.beschermd);
  const mis = eigen.teKort && !eigen.teLaat ? Object.assign({}, over(eigen.gemist), { deels: deels(eigen) }, dekt && { beschermd: true, waar: dekt.plaats }) : terug || [voor, overstap].find(x => x && x.teKort);
  const schrap = s.find(x => ander(x) && weg(x)), oud = s.find(x => ander(x) && achterOp(x.v, moment)), kies = mis && mis.terug && !eigen.vervallen ? 'terug' : kant;
  /* Past er geen andere heenreis bij deze terugreis, dan moet die eerst (./order-keuzes). */
  const eerst = kies === 'heen' && !!order.eerstTerug;
  /* Een aankomst staat op ons bord met zijn landing; de reiziger moet ook het vertrek weten. */
  const gaat = s[i].v.soort === 'aankomst' && s[i].op < s[i].aan ? order[kant].delen[i].vertrek : null;
  return { gaat, eerst, voor, overstap, mis, schrap, stil: oud && oud.v.nummer, ook: rest.find(weg) || rest.find(x => later(x) >= LANG),
    onrust: R.probleem(st.heen) || R.probleem(st.terug) || rest.some(x => later(x) || achterOp(x.v, moment)),
    gemengd: !!(schrap || mis) && rest.some(x => x.wijze !== 'vlucht'),
    alternatieven: R.probleem(st[kies]) ? (kies === 'terug' || eerst ? order.terugAlternatieven : order.alternatieven) : null };
}
module.exports = { reisVan };
