/* WAT EEN WIJZIGING DOET EN KOST. Het VOORSTEL dat een lid ziet en de WIJZIGING
   die hij bevestigt komen uit dezelfde functie, zodat ze niet uiteen lopen. Het
   plan verandert niets. Hoe het geld loopt als er iets misging, staat in
   ./order-geld. */
'use strict';

const V = require('./verbinding');
const R = require('./order-regels');
const { gedekt, omboeken, terugVan } = require('./order-geld');

function bereken(l, o, wens) {
  const weiger = (status, error) => ({ status, error });
  if (o.status !== 'actief') return weiger(409, 'Deze order is geannuleerd en verandert niet meer.');
  const w = wens || {}, soort = String(w.soort || '');
  const r = soort.startsWith('terug') || (soort === 'verplaats' && w.richting === 'terug') ? 'terug' : 'heen';
  const st = R.stand(l, o, soort === 'terug-erbij' ? 'heen' : r);
  if (r === 'terug' && soort !== 'terug-erbij' && !o.terug) return weiger(404, 'Deze order heeft geen terugreis.');
  if (st.weg) return weiger(409, 'De vlucht van deze order is niet meer te vinden.');
  const regels = R.levend(o), oud = R.totaal(o), mis = R.probleem(st);
  const ingecheckt = (x, welke) => welke.some(q => x[q] && x[q].boekingen.some(id => (l.boekingen.find(b => b.id === id) || {}).status === 'ingecheckt'));
  const plan = (geraakt, nieuw, extra) => ({ plan: Object.assign({ soort, richting: r, nrs: geraakt.map(x => x.nr), oudTotaal: oud, nieuwTotaal: nieuw,
    verschil: nieuw - oud, versie: o.versie, vervallen: !!st.vervallen, teKort: !!st.teKort, kwijt: 0, terug: null }, extra) });
  const eerst = st.vb.stukken[0].v, begonnen = st.gevlogen || st.rest > 0;
  const wat = 'Deze vlucht is al ' + (eerst.soort === 'vertrek' ? eerst.status : 'vertrokken');
  const alWeg = () => weiger(409, mis ? wat + '. Kies een andere vlucht voor de rest van uw reis. De rest annuleren kan hier nog niet; vraag dat de vervoerder.'
    : r === 'heen' && o.terug && !R.stand(l, o, 'terug').rest ? wat + '. De terugreis kunt u nog wel apart wijzigen of annuleren.' : wat + '; de order verandert niet meer.');
  const past = R.pastOp(l, o.key, regels.length, o);

  if (soort === 'verplaats') {
    if (begonnen && !mis) return alWeg();
    if (!mis && regels.some(x => ingecheckt(x, [r]))) return weiger(409, 'Er is al iemand ingecheckt. Verplaatsen kan dan alleen aan de balie.');
    const naar = V.verbinding(l, w.vluchtId), vast = st.vb.stukken.slice(0, st.rest), nieuw = naar ? naar.vluchten.slice(st.rest) : [];
    if (!nieuw.length || naar.id === st.vb.id || vast.some((x, i) => naar.stukken[i].id !== x.id) || nieuw.some(v => !R.teKoop(v))) return weiger(404, 'Die vlucht is niet te kiezen.');
    if (V.norm(naar.stukken[0].van) !== V.norm(st.vb.stukken[0].van) || V.norm(R.laatste(naar).naar) !== V.norm(R.laatste(st.vb).naar))
      return weiger(409, 'Verplaatsen kan naar een andere vlucht met dezelfde bestemming.');
    if (!V.klopt({ stukken: naar.stukken.slice(st.rest ? st.rest - 1 : 0) })) return weiger(409, 'Deze vluchten sluiten niet op elkaar aan.');
    if (!R.pastBijAnder(l, o, r, naar)) return weiger(409, 'Dan passen uw heenreis en terugreis niet meer achter elkaar.');
    const eigen = new Set(R.boekingen(o));
    if (nieuw.some(v => R.alOp(l, o.key, v.id, eigen))) return weiger(409, 'Er staat al een boeking van u op die vlucht.');
    if (nieuw.some(v => !past(v))) return weiger(409, 'Op die vlucht is geen plaats voor iedereen in deze order.');
    const per = regels.map(x => omboeken(st, x[r], naar, mis));
    return plan(regels, oud + per.reduce((n, x) => n + x.bij, 0), { naar, was: st.vb.id, delen: per.map(x => x.deel), kwijt: per.reduce((n, x) => n + x.kwijt, 0), verloren: per.some(x => x.verloren) });
  }
  if (soort === 'terug-erbij') {
    if (o.terug) return weiger(409, 'Deze order heeft al een terugreis.');
    const naar = V.verbinding(l, w.vluchtId), eigen = new Set(R.boekingen(o));
    if (!naar || naar.vluchten.some(v => !R.teKoop(v)) || !V.klopt(naar) || V.norm(naar.stukken[0].van) !== V.norm(R.laatste(st.vb).naar) ||
      V.norm(R.laatste(naar).naar) !== V.norm(st.vb.stukken[0].van)) return weiger(404, 'Die terugreis is niet te kiezen.');
    if (!R.volgtOp(st.vb, naar)) return weiger(409, 'Deze terugreis vertrekt voordat u bent aangekomen.');
    if (naar.vluchten.some(v => R.alOp(l, o.key, v.id, eigen))) return weiger(409, 'Er staat al een boeking van u op die vlucht.');
    if (naar.vluchten.some(v => !past(v))) return weiger(409, 'Op deze terugreis is geen plaats voor iedereen in deze order.');
    return plan(regels, oud + V.prijs(naar) * regels.length, { naar, delen: regels.map(() => ({ boekingen: null, prijzen: naar.vluchten.map(v => v.verkoop.prijs) })), vervallen: false, teKort: false });
  }
  if (soort === 'terug-weg') {
    if (begonnen) return alWeg();
    if (!mis && regels.some(x => ingecheckt(x, ['terug']))) return weiger(409, 'Er is al iemand ingecheckt. Annuleren kan dan alleen aan de balie.');
    return plan(regels, oud - regels.reduce((n, x) => n + R.prijsVan(x.terug), 0), { terug: terugVan(l, o, regels, ['terug']) });
  }
  if (soort === 'reiziger-weg') {
    const x = regels.find(y => y.nr === Number(w.nr));
    if (!x) return weiger(404, 'Die reiziger staat niet in deze order.');
    if (regels.length === 1) return weiger(409, 'Dit is de laatste reiziger. Annuleer dan de hele order.');
    if (begonnen) return alWeg();
    if (ingecheckt(x, R.RICHTINGEN)) return weiger(409, 'Deze reiziger is al ingecheckt. Dit kan dan alleen aan de balie.');
    return plan([x], oud - R.prijsVan(x.heen) - R.prijsVan(x.terug), { terug: terugVan(l, o, [x], R.RICHTINGEN) });
  }
  if (soort === 'annuleer') {
    if (begonnen) return alWeg();
    if (!mis && regels.some(x => ingecheckt(x, R.RICHTINGEN))) return weiger(409, 'Er is al iemand ingecheckt. Annuleren kan dan alleen aan de balie.');
    return plan(regels, 0, { terug: terugVan(l, o, regels, R.RICHTINGEN) });
  }
  return weiger(400, 'Kies verplaatsen, een reiziger afmelden of annuleren.');
}

module.exports = { bereken, gedekt, omboeken };
