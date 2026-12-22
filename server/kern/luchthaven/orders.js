/* DE VLUCHTORDER: een reis van een lid als één geheel, met een of meer
   reizigers (docs/luchtvaart-systeem.md, module Order Management).

   EEN ORDER BEZIT GEEN PLAATSEN. Hij bundelt echte boekingen uit dezelfde
   collectie, een per reiziger per vlucht; inchecken, koffers en de boarding pass
   blijven van de bestaande keten. Heenreis, terugreis en elke overstap gaan door
   een transactie (`metLuchthaven`): of de hele order staat er, of niets.

   VOORSTEL, AKKOORD, IN EEN KEER. `voorstel` rekent en verandert niets.
   `wijzig` rekent binnen de transactie opnieuw en voert alleen uit als de
   versie en het prijsverschil nog zijn wat het lid zag; anders volgt een 409
   en is er niets gebeurd.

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

module.exports = (ctx) => {
  const { boardingPass, meldLid, vandaag, nu, schoon, visumtaakVan } = ctx;
  const { beeld, planBeeld } = require('./order-beeld')(ctx);
  const t = boardingPass.toegang;
  const visum = () => (visumtaakVan && visumtaakVan()) || null;
  const vindOrder = (l, id, key) => l.orders.find(o => o.id === String(id || '') && o.key === key);

  /* Elke transactie ziet elke order in dezelfde vorm. */
  const metOrders = werk => boardingPass.metLuchthaven(l => werk(R.normaal(l)));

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
    const uit = await metOrders(l => {
      const eerder = l.orders.find(o => o.key === sess.key && o.idem === idem);
      if (eerder) return eerder.start === start ? { ok: true, herhaald: true, order: beeld(l, eerder) } : fout(409, 'Deze herhaalsleutel hoort bij een andere order.');
      const heen = V.verbinding(l, d.id), terug = d.terug ? V.verbinding(l, d.terug) : null, alles = [heen, terug].filter(Boolean).flatMap(x => x.vluchten);
      if (!heen || (d.terug && !terug) || alles.some(v => !R.teKoop(v))) return fout(404, 'Deze vlucht is niet te koop.');
      if (!V.klopt(heen) || (terug && !V.klopt(terug))) return fout(409, 'Deze vluchten sluiten niet op elkaar aan.');
      if (terug && (V.norm(terug.stukken[0].van) !== V.norm(R.laatste(heen).naar) || V.norm(R.laatste(terug).naar) !== V.norm(heen.stukken[0].van)))
        return fout(409, 'De terugreis moet beginnen waar u aankomt en eindigen waar u vertrok.');
      if (terug && !R.volgtOp(heen, terug)) return fout(409, 'De terugreis vertrekt voordat u bent aangekomen.');
      if (alles.some(v => R.alOp(l, sess.key, v.id))) return fout(409, 'U staat al op een van deze vluchten.');
      if (Number(d.prijs) !== V.prijs(heen) + (terug ? V.prijs(terug) : 0)) return fout(409, 'De prijs is intussen veranderd. Bekijk de vlucht opnieuw.');
      const past = R.pastOp(l, sess.key, n);
      if (alles.some(v => !past(v))) return fout(409, 'Op deze vlucht is geen plaats meer voor ' + n + (n === 1 ? ' reiziger.' : ' reizigers.'));
      const o = { id: t.nieuwId('or'), key: sess.key, codenaam: schoon(codenaam, 60) || 'Reiziger', versie: 1,
        status: 'actief', heen: heen.id, terug: terug && terug.id, reizigers: [], idem, start, at: nu(), historie: [] };
      /* Besteld als deel van een hele reis: dan staat erbij van welke. Alleen de kern zet dit; de route haalt het uit een verzoek. */
      if (/^heelreis:[\w-]+$/.test(data.bron || '')) o.bron = data.bron;
      const deel = (nr, vb) => ({ boekingen: vb.vluchten.map(v => boeking(l, o, nr, v.id)), prijzen: vb.vluchten.map(v => v.verkoop.prijs) });
      for (let nr = n; nr >= 1; nr--) o.reizigers.unshift({ nr, heen: deel(nr, heen), terug: terug && deel(nr, terug) });
      o.historie.push({ wat: 'Order gemaakt voor ' + n + (n === 1 ? ' reiziger' : ' reizigers') + ' op ' + B.nummer(heen) + (terug ? ', terug met ' + B.nummer(terug) : ''), at: nu(), idem });
      l.orders.unshift(o);
      return { ok: true, order: beeld(l, o) };
    });
    if (uit.error || uit.herhaald) return uit;
    try { await agenda(sess.key, null, uit.order); } catch (e) { /* de order staat er; de visumtaak volgt bij de volgende wijziging */ }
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
  /* `kaal` is voor schermen die geen andere vluchten tonen; zoeken kost tijd. */
  const mijnOrders = (key, kaal) => metOrders(l => ({ ok: true,
    orders: l.orders.filter(o => o.key === key).slice(0, 20).map(o => beeld(l, o, kaal === true)) }));

  /* De gevolgen voor de rest van de reis. Een reiziger minder, of een terugreis
     erbij, verandert geen tijden die al vastlagen; dan is er niets te verschuiven. */
  const raaktHeen = p => p.soort === 'annuleer' || (p.soort === 'verplaats' && p.richting !== 'terug');
  const gevolgVan = (key, o, van, p) => (p.soort !== 'verplaats' && p.soort !== 'annuleer' ? { regels: [], bijkomend: 0, stil: [] }
    : ctx.gevolgen(key, o.id, R.boekingen(o), van, p.naar ? B.tijden(p.naar) : null, o.versie, !raaktHeen(p)));

  async function orderVoorstel(sess, id, wens) {
    let order = null, plan = null, van = null;
    const uit = await metOrders(l => {
      const o = vindOrder(l, id, sess.key);
      if (!o) return { status: 404, error: 'Order niet gevonden.' };
      const r = bereken(l, o, wens);
      if (r.error) return r;
      order = o; plan = r.plan; van = B.tijden(V.verbinding(l, o[raaktHeen(plan) || !o.terug ? 'heen' : 'terug']));
      return { ok: true, voorstel: planBeeld(r.plan) };
    });
    if (uit.ok) uit.voorstel.gevolgen = gevolgVan(sess.key, order, van, plan);
    return uit;
  }
  const { orderWijzig } = require('./order-wijzig')(Object.assign({}, ctx, { metOrders, vindOrder, boeking, agenda, beeld, raaktHeen }));
  /* Een vlucht viel uit of schoof op. Wie er daardoor iets moet kiezen, hoort het
     meteen; het bericht zelf verandert niets. */
  ctx.meldReizigers = async vluchtId => {
    const wie = await metOrders(l => l.orders.filter(o => o.status === 'actief').flatMap(o => R.RICHTINGEN.filter(r => V.ids(o[r]).includes(vluchtId))
      .map(r => [o, R.stand(l, o, r), r]).concat(V.ids(o.heen).includes(vluchtId) && o.terug ? [[o, R.stand(l, o, 'terug'), 'terug']] : [])
      .filter(x => R.probleem(x[1])).filter(([o2, st, r]) => { const k = r + ':' + o2.versie + ':' + (st.vervallen ? 'weg' : 'kort'), al = o2.gemeld || (o2.gemeld = []); if (al.includes(k)) return false; al.push(k); if (al.length > 8) al.shift(); return true; })
      .map(([o2, st]) => ({ key: o2.key, vervallen: st.vervallen }))));
    for (const x of wie) try { meldLid(x.key, x.vervallen ? 'Uw vlucht gaat niet door' : 'Uw overstap wordt te kort', 'Kies bij Mijn reizen een andere vlucht.'); } catch (e) { /* een bericht dat niet lukt, houdt de vluchtleiding niet tegen */ }
  };
  return { orderMaak, mijnOrders, orderVoorstel, orderWijzig };
};
