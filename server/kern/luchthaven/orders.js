/* DE VLUCHTORDER: een reis van een lid als één geheel, met een of meer
   reizigers (docs/luchtvaart-systeem.md, module Order Management).

   EEN ORDER BEZIT GEEN PLAATSEN. Hij bundelt echte boekingen uit dezelfde
   collectie, een per reiziger; inchecken, koffers en de boarding pass blijven
   dus van de bestaande keten. Alles loopt door `metLuchthaven`, een
   transactie: of de hele order staat er, of niets.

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
const { dagen } = require('./gevolgen');

module.exports = (ctx) => {
  const { boardingPass, vandaag, nu, schoon, visumtaakVan, vervoerVan, vluchtTijden } = ctx;
  const { beeld, planBeeld } = require('./order-beeld')(ctx);
  const t = boardingPass.toegang;
  const visum = () => (visumtaakVan && visumtaakVan()) || null;
  const vindOrder = (l, id, key) => l.orders.find(o => o.id === String(id || '') && o.key === key);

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
    const uit = await boardingPass.metLuchthaven(l => {
      const eerder = l.orders.find(o => o.key === sess.key && o.idem === idem);
      if (eerder) return eerder.start === d.id + '|' + n ? { ok: true, herhaald: true, order: beeld(l, eerder) }
        : { status: 409, error: 'Deze herhaalsleutel hoort bij een andere order.' };
      const v = l.vluchten.find(x => x.id === String(d.id || ''));
      if (!R.teKoop(v, vandaag())) return { status: 404, error: 'Deze vlucht is niet te koop.' };
      if (R.alOp(l, sess.key, v.id)) return { status: 409, error: 'Je staat al op deze vlucht.' };
      if (Number(d.prijs) !== v.verkoop.prijs) return { status: 409, error: 'De prijs is intussen veranderd. Bekijk de vlucht opnieuw.' };
      if (R.vrij(l, v) < n) return { status: 409, error: 'Op deze vlucht is geen plaats meer voor ' + n + (n === 1 ? ' reiziger.' : ' reizigers.') };
      const o = { id: t.nieuwId('or'), key: sess.key, codenaam: schoon(codenaam, 60) || 'Reiziger', versie: 1,
        status: 'actief', vluchtId: v.id, reizigers: [], idem, start: d.id + '|' + n, at: nu(), historie: [] };
      for (let nr = n; nr >= 1; nr--)
        o.reizigers.unshift({ nr, prijs: v.verkoop.prijs, boekingId: boeking(l, o, nr, v.id) });
      o.historie.push({ wat: 'Order gemaakt voor ' + n + (n === 1 ? ' reiziger' : ' reizigers') + ' op ' + v.nummer, at: nu(), idem });
      l.orders.unshift(o);
      return { ok: true, order: beeld(l, o) };
    });
    if (uit.error || uit.herhaald) return uit;
    await agenda(sess.key, null, uit.order);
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
  const mijnOrders = key => boardingPass.metLuchthaven(l => ({ ok: true,
    orders: l.orders.filter(o => o.key === key).slice(0, 20).map(o => beeld(l, o)) }));

  /* De gevolgen voor de rest van de reis. Een reiziger minder verandert geen
     tijden; dan is er niets te verschuiven. */
  const gevolgVan = (key, o, van, p) => (p.soort === 'reiziger-weg' ? { regels: [], bijkomend: 0, stil: [] }
    : ctx.gevolgen(key, o.id, o.reizigers.map(r => r.boekingId), van, p.naar || null, o.versie));

  async function orderVoorstel(sess, id, wens) {
    let order = null, plan = null, van = null;
    const uit = await boardingPass.metLuchthaven(l => {
      const o = vindOrder(l, id, sess.key);
      if (!o) return { status: 404, error: 'Order niet gevonden.' };
      const r = R.bereken(l, o, wens, vandaag());
      if (r.error) return r;
      order = o; plan = r.plan; van = l.vluchten.find(v => v.id === o.vluchtId);
      return { ok: true, voorstel: planBeeld(r.plan) };
    });
    if (uit.ok) uit.voorstel.gevolgen = gevolgVan(sess.key, order, van, plan);
    return uit;
  }
  async function orderWijzig(sess, id, wens) {
    const w = wens || {}, idem = String(w.idem || '').slice(0, 80);
    if (!idem) return { status: 400, error: 'De herhaalsleutel ontbreekt; laad het scherm opnieuw.' };
    const afdruk = [w.soort, w.vluchtId || '', w.nr || ''].join('|');
    let weg = [], schuif = 0;
    const uit = await boardingPass.metLuchthaven(l => {
      const o = vindOrder(l, id, sess.key);
      if (!o) return { status: 404, error: 'Order niet gevonden.' };
      const eerder = o.historie.find(h => h.idem === idem);
      if (eerder) schuif = eerder.dagen || 0;
      if (eerder) return eerder.afdruk === afdruk ? { ok: true, herhaald: true, order: beeld(l, o) }
        : { status: 409, error: 'Deze herhaalsleutel hoort bij een andere wijziging.' };
      const r = R.bereken(l, o, w, vandaag());
      if (r.error) return r;
      const p = r.plan;
      if (Number(w.versie) !== o.versie || Number(w.verschil) !== p.verschil)
        return { status: 409, error: 'De order of de prijs is intussen veranderd. Er is niets gewijzigd; bekijk het voorstel opnieuw.' };
      /* Het lid keurde ook de kosten van zijn ritten goed; zijn die anders, dan
         gaat er niets door. Lezen mag hier: het wijzigt niets buiten de order. */
      if (p.soort !== 'reiziger-weg' && Number(w.bijkomend || 0) !== ritKosten(sess.key, o.id, p.naar))
        return { status: 409, error: 'De kosten van uw vervoer zijn intussen veranderd. Er is niets gewijzigd; bekijk het voorstel opnieuw.' };
      weg = []; schuif = p.soort === 'verplaats' ? dagen(l.vluchten.find(v => v.id === o.vluchtId), p.naar) : 0;
      for (const regel of R.levend(o).filter(x => p.nrs.includes(x.nr))) {
        const b = l.boekingen.find(x => x.id === regel.boekingId);
        weg.push(regel.boekingId);
        if (b) b.status = 'geannuleerd';
        if (p.soort === 'verplaats') {
          /* Een verse boeking: pas, stoel en koffers van de oude vlucht horen
             niet stilzwijgend bij de nieuwe. */
          regel.boekingId = boeking(l, o, regel.nr, p.naar.id);
          if (b) b.vervangenDoor = regel.boekingId;
          if (!p.vervallen) regel.prijs = p.naar.verkoop.prijs;
        } else regel.weg = true;
      }
      if (p.soort === 'verplaats') o.vluchtId = p.naar.id;
      if (p.soort === 'annuleer') o.status = 'geannuleerd';
      o.versie++;
      o.historie.push({ idem, afdruk, dagen: schuif, at: nu(), wat: p.soort === 'verplaats' ? 'Verplaatst naar ' + p.naar.nummer + ' op ' + p.naar.datum
        : p.soort === 'annuleer' ? 'Order geannuleerd' : 'Reiziger ' + p.nrs[0] + ' afgemeld' });
      return { ok: true, order: beeld(l, o) };
    });
    if (uit.ok && !uit.herhaald) await agenda(sess.key, weg, uit.order);
    /* Pas nu de ritten, en ook bij een herhaling: wat al goed staat, blijft staan.
       Lukt het niet, dan is de vlucht wel gewijzigd en staat dat er eerlijk bij. */
    if (uit.ok && w.soort !== 'reiziger-weg') uit.vervoer = await volg(sess, uit.order);
    if (uit.ok && w.soort === 'verplaats' && schuif) uit.vervangen = ctx.vervang(sess, w.vervang, schuif);
    return uit;
  }
  function ritKosten(key, orderId, naar) {
    try { return vervoerVan().heelGevolg(key, orderId, naar ? vluchtTijden(naar.id) : null).bijkomend; } catch (e) { return 0; }
  }
  async function volg(sess, order) {
    try { return await vervoerVan().heelVolg(sess, order.id, order.status === 'geannuleerd' ? null : vluchtTijden(order.vlucht.id)); }
    catch (e) { return { verzet: 0, mislukt: ['Uw vervoer kon nu niet worden bijgewerkt. Kijk bij Mijn reizen.'] }; }
  }
  return { orderMaak, mijnOrders, orderVoorstel, orderWijzig };
};
