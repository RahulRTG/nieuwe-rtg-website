/* DE VLUCHTORDER: een reis van een lid als één geheel, met een of meer
   reizigers (docs/luchtvaart-systeem.md, module Order Management).

   EEN ORDER BEZIT GEEN PLAATSEN. Hij bundelt echte boekingen uit dezelfde
   collectie, een per reiziger per vlucht; inchecken, koffers en de boarding pass
   blijven van de bestaande keten. Heenreis, terugreis en elke overstap gaan door
   een transactie (`metLuchthaven`): of de hele order staat er, of niets.

   VOORSTEL, AKKOORD, IN EEN KEER. `voorstel` rekent en verandert niets.
   `wijzig` rekent binnen de transactie opnieuw en voert alleen uit als alles
   nog is wat het lid zag; anders volgt een 409 en is er niets gebeurd. Bij het
   boeken geldt hetzelfde: de prijs en het kenmerk van elke richting
   (./verbinding) moeten kloppen, en een kenmerk dat ontbreekt klopt niet.

   WAT HIER NIET IS: betalen, terugbetalen en een ticket. De bedragen zijn wat
   de verkoper op de vlucht zette; er wordt niets afgerekend, en elk antwoord
   zegt dat (./order-beeld). De verkoopkant van de luchthaven staat in
   ./order-verkoop: dat is een ander gezag. Medereizigers heten "Reiziger 2":
   namen horen in de kluis. */
'use strict';

const R = require('./order-regels');
const V = require('./verbinding');
const B = require('./verbinding-beeld');
const { bereken } = require('./order-rekenen');
const { reistijden } = require('./gevolgen-weeg');

module.exports = (ctx) => {
  const { boardingPass, meldLeden, vandaag, nu, schoon, visumtaakVan } = ctx;
  const { beeld, planBeeld, toelichting } = require('./order-beeld')(ctx);
  const t = boardingPass.toegang;
  const visum = () => (visumtaakVan && visumtaakVan()) || null;
  const vindOrder = (l, id, key) => l.orders.find(o => o.id === String(id || '') && o.key === key);

  /* Elke transactie ziet elke order in dezelfde vorm. */
  const metOrders = werk => boardingPass.metLuchthaven(l => werk(R.normaal(l)));
  /* Een kijkje voor na de transactie: de rijen zoals ze toen waren. */
  const kiek = (l, orders = l.orders) => ({ vluchten: l.vluchten.slice(), boekingen: l.boekingen.slice(), orders });
  /* Wie een order terugkrijgt, ziet ook waar hij heen kan. Dat zoeken kost tijd en
     hoort dus niet binnen de transactie: wie boekt, wacht er niet op. */
  async function metBeeld(werk) {
    let na = null;
    const uit = await metOrders(l => { const { o, ...rest } = werk(l), toen = o && kiek(l); na = o ? () => beeld(toen, o) : null; return rest; });
    return na ? Object.assign(uit, { order: na() }) : uit;
  }

  function boeking(l, o, nr, vluchtId) {
    const b = { id: t.nieuwId('bk'), vluchtId, orderId: o.id, reiziger: nr, key: o.key,
      codenaam: nr === 1 ? o.codenaam : (o.codenaam.slice(0, 44) + ' · reiziger ' + nr),
      status: 'geboekt', stoel: null, koffers: 0, pass_id: null, toegang: null,
      pass_historie: [], pass_claims: [], at: nu() };
    l.boekingen.unshift(b);
    return b.id;
  }

  /* ---- het lid ---- */
  async function orderMaak(sess, codenaam, data) {
    const d = data || {}, n = Number(d.aantal), idem = String(d.idem || '').slice(0, 80);
    if (!Number.isInteger(n) || n < 1 || n > R.MAX_REIZIGERS) return { status: 400, error: 'Kies 1 tot ' + R.MAX_REIZIGERS + ' reizigers.' };
    if (!idem) return { status: 400, error: 'De herhaalsleutel ontbreekt; laad het scherm opnieuw.' };
    const start = d.id + '|' + n + (d.terug ? '|' + d.terug : ''), fout = (status, error) => ({ status, error });
    const uit = await metBeeld(l => {
      const eerder = l.orders.find(o => o.key === sess.key && o.idem === idem);
      if (eerder) return eerder.start === start ? { ok: true, herhaald: true, o: eerder } : fout(409, 'Deze herhaalsleutel hoort bij een andere order.');
      if (d.zoek) return fout(404, 'Deze order is er niet.');   // alleen kijken: wie na een uitval opruimt, boekt niets nieuws
      const heen = V.verbinding(l, d.id), terug = d.terug ? V.verbinding(l, d.terug) : null, alles = [heen, terug].filter(Boolean).flatMap(x => x.vluchten);
      if (!heen || (d.terug && !terug) || alles.some(v => !R.teKoop(v))) return fout(404, 'Deze vlucht is niet te koop.');
      if (!V.klopt(heen) || (terug && !V.klopt(terug))) return fout(409, 'Deze vluchten sluiten niet op elkaar aan.');
      if (terug && (V.norm(terug.stukken[0].van) !== V.norm(R.laatste(heen).naar) || V.norm(R.laatste(terug).naar) !== V.norm(heen.stukken[0].van)))
        return fout(409, 'De terugreis moet beginnen waar u aankomt en eindigen waar u vertrok.');
      if (terug && !R.volgtOp(heen, terug)) return fout(409, 'De terugreis vertrekt voordat u bent aangekomen.');
      if (alles.some(v => R.alOp(l, sess.key, v.id))) return fout(409, 'U staat al op een van deze vluchten.');
      if (Number(d.prijs) !== V.prijs(heen) + (terug ? V.prijs(terug) : 0)) return fout(409, 'De prijs is intussen veranderd. Bekijk de vlucht opnieuw.');
      if (d.kenmerk !== V.kenmerk(heen) || (terug && d.terugKenmerk !== V.kenmerk(terug))) return fout(409, 'De tijden of voorwaarden van deze vlucht zijn intussen veranderd. Bekijk de vlucht opnieuw.');
      const past = R.pastOp(l, sess.key, n);
      if (alles.some(v => !past(v))) return fout(409, 'Op deze vlucht is geen plaats meer voor ' + n + (n === 1 ? ' reiziger.' : ' reizigers.'));
      const o = { id: t.nieuwId('or'), key: sess.key, codenaam: schoon(codenaam, 60) || 'Reiziger', versie: 1,
        status: 'actief', heen: heen.id, terug: terug && terug.id, reizigers: [], idem, start, at: nu(), historie: [] };
      const deel = (nr, vb) => ({ boekingen: vb.vluchten.map(v => boeking(l, o, nr, v.id)), prijzen: vb.vluchten.map(v => v.verkoop.prijs) });
      for (let nr = n; nr >= 1; nr--) o.reizigers.unshift({ nr, heen: deel(nr, heen), terug: terug && deel(nr, terug) });
      o.historie.push({ wat: 'Order gemaakt voor ' + n + (n === 1 ? ' reiziger' : ' reizigers') + ' op ' + B.nummer(heen) + (terug ? ', terug met ' + B.nummer(terug) : ''), at: nu(), wordt: R.totaal(o), vertrek: B.tijden(heen).datum, nacht: reistijden(heen).slaapt, terug: terug ? B.tijden(terug).datum : null, idem });
      l.orders.unshift(o);
      return { ok: true, o };
    });
    if (uit.error || d.zoek) return uit;
    try { await agenda(sess.key, null, uit.order); } catch (e) { /* de order staat er; de visumtaak volgt bij een herhaling of een wijziging */ }
    return uit;
  }
  /* De visumtaak hangt aan de boeking van reiziger 1 en gaat mee met de reis. */
  async function agenda(key, weg, order) {
    const vt = visum();
    if (!vt) return;
    for (const id of weg || []) await vt.bijAnnulering(key, id);
    const eerste = order && order.status === 'actief' && order.reizigers.find(r => !r.weg);
    if (eerste) await vt.bijBoeking(key, { ref: eerste.boekingId, bestemming: order.vlucht.bestemming, vertrek: order.vlucht.datum });
  }
  /* Wat nog komt staat er altijd, daarna de rest tot samen twintig. `kaal` is voor
     schermen die geen andere vluchten tonen. */
  async function mijnOrders(key, kaal) {
    const l = await metOrders(x => kiek(x, x.orders.filter(o => o.key === key)));
    const klaar = l.orders.filter(o => R.voorbij(l, o)), komt = l.orders.filter(o => !klaar.includes(o));
    return { ok: true, orders: komt.concat(klaar.slice(0, Math.max(0, 20 - komt.length))).map(o => beeld(l, o, kaal === true)) };
  }

  /* De gevolgen voor de rest van de reis. Een terugreis erbij verandert geen
     tijden die al vastlagen; dan is er niets te verschuiven. Gaat er iemand
     minder mee, dan verschuift er ook niets, maar is er wel vervoer te veel. */
  const raaktHeen = p => p.soort === 'annuleer' || (p.soort === 'verplaats' && p.richting !== 'terug');
  const vervoerMee = p => raaktHeen(p) || p.soort === 'reiziger-weg';
  /* Wie er na deze wijziging nog meegaat. */
  const blijven = (o, p) => R.levend(o).length - (p.soort === 'reiziger-weg' ? p.nrs.length : 0);
  function gevolgVan(l, key, o, p) {
    const terug = p.soort === 'verplaats' && !raaktHeen(p);
    const tijden = vb => (vb ? reistijden(vb, ctx.stadVan) : null), van = id => tijden(V.verbinding(l, id));
    /* Nachten bij een overstap waar deze reis eerder langs ging, en nu niet meer. */
    const nog = [o.heen, o.terug].flatMap(id => (id && van(id) ? van(id).overnacht : [])), zelfde = (a, b) => V.norm(a.plaats) === V.norm(b.plaats) && a.van < b.tot && a.tot > b.van;
    const ging = o.historie.flatMap(h => h.over || []).map(s => Object.assign({}, s, { plaats: ctx.stadVan(s.plaats) })).filter(s => s.van < s.tot && !nog.some(n => zelfde(n, s)));
    const w = { orderId: o.id, versie: o.versie, boekingen: R.boekingen(o), aantal: blijven(o, p), verschil: p.verschil, terug, ging, reisdag: (van(o.heen) || {}).datum,
      oud: van(terug ? o.terug : o.heen), nieuw: tijden(p.naar), retour: o.terug && !terug ? van(o.terug) : null };
    if (p.soort === 'reiziger-weg') return () => ctx.minder(key, Object.assign(w, { nieuw: w.oud }));
    return () => (p.soort === 'verplaats' || p.soort === 'annuleer' ? ctx.gevolgen(key, w) : { regels: [], bijkomend: 0, stil: [] });
  }

  async function orderVoorstel(sess, id, wens) {
    let gevolg = null;
    const uit = await metOrders(l => {
      const o = vindOrder(l, id, sess.key);
      if (!o) return { status: 404, error: 'Order niet gevonden.' };
      const r = bereken(l, o, wens);
      if (r.error) return r;
      gevolg = gevolgVan(l, sess.key, o, r.plan);
      return { ok: true, voorstel: planBeeld(r.plan) };
    });
    if (uit.ok) uit.voorstel.gevolgen = gevolg();
    return uit;
  }
  const { orderWijzig } = require('./order-wijzig')(Object.assign({}, ctx, { metBeeld, vindOrder, boeking, agenda, beeld, toelichting, vervoerMee, blijven }));
  ctx.meldReizigers = require('./order-bericht')({ metOrders, meldLeden });
  return { orderMaak, mijnOrders, orderVoorstel, orderWijzig };
};
