/* WAT EEN WIJZIGING DOET EN KOST. Het VOORSTEL dat een lid ziet en de WIJZIGING
   die hij bevestigt komen uit dezelfde functie, zodat ze niet uiteen lopen. Het
   plan verandert niets.

   GING ER IETS MIS, dan telt wie ervoor instaat (./overstap). Valt een vlucht
   uit, dan boekt de airline die vlucht en alles wat er beschermd aan vastzit
   kosteloos om. Miste de reiziger een zelfstandige overstap, dan zijn de
   vluchten erna verloren en betaalt hij nieuwe. Dat zeggen we vooraf, met het
   bedrag erbij.

   GELD TERUG is per stuk wat de verkoper als voorwaarde opgaf. Zonder voorwaarde
   heet het `onbekend`, en nooit stilletjes "terug". */
'use strict';

const V = require('./verbinding');
const R = require('./order-regels');

/* Welke stukken vanaf `rest` boekt de airline kosteloos om? */
function gedekt(st) {
  const s = st.vb.stukken, blok = []; let n = 0;
  s.forEach((x, i) => { const o = i ? V.overstap(s[i - 1], x) : null; if (i && !(o && o.beschermd)) n++; blok.push(n); });
  const goed = new Set();
  s.forEach((x, i) => { const o = i ? V.overstap(s[i - 1], x) : null;
    if (i >= st.rest && (x.v.status === 'geannuleerd' || (o && o.teKort && o.beschermd))) goed.add(blok[i]); });
  return s.map((x, i) => i >= st.rest && goed.has(blok[i]));
}
/* Per reiziger: wat kost het omboeken, en hoe verdelen we wat hij al betaalde? */
function omboeken(st, deel, naar, gratis) {
  const oud = st.vb.stukken.map(x => x.id), blijft = id => { const i = oud.indexOf(id); return i >= 0 ? deel.prijzen[i] : null; };
  const nieuw = naar.stukken.filter(x => blijft(x.id) == null), over = new Set(naar.stukken.map(x => x.id));
  const nieuwPrijs = nieuw.reduce((n, x) => n + x.v.verkoop.prijs, 0), dek = gratis ? gedekt(st) : null;
  let tegoed = 0, kwijt = 0;
  oud.forEach((id, i) => { if (over.has(id)) return; if (!gratis || dek[i]) tegoed += deel.prijzen[i]; else kwijt += deel.prijzen[i]; });
  const bij = !gratis ? nieuwPrijs - tegoed : kwijt ? Math.max(0, nieuwPrijs - tegoed) : 0;
  /* Het bedrag landt naar verhouding op de nieuwe stukken; de rest op het eerste. */
  const som = tegoed + kwijt + bij, stukjes = nieuw.map(x => (nieuwPrijs ? Math.floor(som * x.v.verkoop.prijs / nieuwPrijs) : 0));
  if (stukjes.length) stukjes[0] += som - stukjes.reduce((a, b) => a + b, 0);
  let k = 0;
  return { bij: nieuw.length ? bij : 0, kwijt, prijzen: naar.stukken.map(x => { const p = blijft(x.id); return p == null ? stukjes[k++] : p; }) };
}
/* Wat komt er terug als deze stukken vervallen? */
function terugVan(l, o, regels, richtingen) {
  const uit = { zeker: 0, onbekend: 0, kwijt: 0 };
  for (const r of richtingen) {
    const vb = o[r] && V.verbinding(l, o[r]); if (!vb) continue;
    for (const x of regels) vb.stukken.forEach((s, i) => {
      const p = x[r].prijzen[i], d = s.v.status === 'geannuleerd' ? 100 : (s.v.verkoop || {}).terugDeel;
      if (d == null) uit.onbekend += p; else { const t = Math.round(p * d / 100); uit.zeker += t; uit.kwijt += p - t; }
    });
  }
  return uit;
}

function bereken(l, o, wens, vandaag) {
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
  const alWeg = () => weiger(409, 'Deze vlucht is al ' + (eerst.soort === 'vertrek' ? eerst.status : 'vertrokken') + '; de order verandert niet meer.');
  const past = R.pastOp(l, o.key, regels.length, vandaag, o);

  if (soort === 'verplaats') {
    if (begonnen && !mis) return alWeg();
    if (!mis && regels.some(x => ingecheckt(x, [r]))) return weiger(409, 'Er is al iemand ingecheckt. Verplaatsen kan dan alleen aan de balie.');
    const naar = V.verbinding(l, w.vluchtId), vast = st.vb.stukken.slice(0, st.rest), nieuw = naar ? naar.vluchten.slice(st.rest) : [];
    if (!nieuw.length || naar.id === st.vb.id || vast.some((x, i) => naar.stukken[i].id !== x.id) || nieuw.some(v => !R.teKoop(v, vandaag))) return weiger(404, 'Die vlucht is niet te kiezen.');
    if (V.norm(naar.stukken[0].van) !== V.norm(st.vb.stukken[0].van) || V.norm(R.laatste(naar).naar) !== V.norm(R.laatste(st.vb).naar))
      return weiger(409, 'Verplaatsen kan naar een andere vlucht met dezelfde bestemming.');
    if (!V.klopt({ stukken: naar.stukken.slice(st.rest ? st.rest - 1 : 0) })) return weiger(409, 'Deze vluchten sluiten niet op elkaar aan.');
    if (!R.pastBijAnder(l, o, r, naar)) return weiger(409, 'Dan passen uw heenreis en terugreis niet meer achter elkaar.');
    const eigen = new Set(R.boekingen(o));
    if (nieuw.some(v => R.alOp(l, o.key, v.id, eigen))) return weiger(409, 'Er staat al een boeking van u op die vlucht.');
    if (nieuw.some(v => !past(v))) return weiger(409, 'Op die vlucht is geen plaats voor iedereen in deze order.');
    const per = regels.map(x => omboeken(st, x[r], naar, mis));
    return plan(regels, oud + per.reduce((n, x) => n + x.bij, 0), { naar, prijzen: per.map(x => x.prijzen), kwijt: per.reduce((n, x) => n + x.kwijt, 0) });
  }
  if (soort === 'terug-erbij') {
    if (o.terug) return weiger(409, 'Deze order heeft al een terugreis.');
    const naar = V.verbinding(l, w.vluchtId);
    if (!naar || naar.vluchten.some(v => !R.teKoop(v, vandaag)) || !V.klopt(naar) || V.norm(naar.stukken[0].van) !== V.norm(R.laatste(st.vb).naar) ||
      V.norm(R.laatste(naar).naar) !== V.norm(st.vb.stukken[0].van)) return weiger(404, 'Die terugreis is niet te kiezen.');
    if (!R.volgtOp(st.vb, naar)) return weiger(409, 'Deze terugreis vertrekt voordat u bent aangekomen.');
    if (naar.vluchten.some(v => !past(v))) return weiger(409, 'Op deze terugreis is geen plaats voor iedereen in deze order.');
    return plan(regels, oud + V.prijs(naar) * regels.length, { naar, prijzen: regels.map(() => naar.vluchten.map(v => v.verkoop.prijs)), vervallen: false, teKort: false });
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
