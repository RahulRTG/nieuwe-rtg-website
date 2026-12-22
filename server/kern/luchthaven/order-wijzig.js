/* EEN ORDER WIJZIGEN, na het akkoord van het lid (./orders maakt het voorstel).
   De wijziging rekent binnen de transactie opnieuw en gaat alleen door als de
   versie, het prijsverschil en de vervoerkosten nog zijn wat het lid zag. Daarna
   pas bewegen de agenda, de ritten en de gekozen vervangers mee. */
'use strict';

const R = require('./order-regels');
const V = require('./verbinding');
const B = require('./verbinding-beeld');
const { bereken } = require('./order-rekenen');
const { dagen } = require('./gevolgen');

module.exports = (ctx) => {
  const { boardingPass, metOrders, vindOrder, boeking, agenda, beeld, raaktHeen, vandaag, nu, vervoerVan, vluchtTijden } = ctx;

  async function orderWijzig(sess, id, wens) {
    const w = wens || {}, idem = String(w.idem || '').slice(0, 80);
    if (typeof w.soort !== 'string') return { status: 400, error: 'Kies wat u wilt wijzigen.' };
    if (!idem) return { status: 400, error: 'De herhaalsleutel ontbreekt; laad het scherm opnieuw.' };
    const afdruk = [w.soort, w.vluchtId || '', w.nr || ''].join('|') + (w.richting === 'terug' ? '|terug' : ''), heen = raaktHeen(w);
    let weg = [], schuif = 0;
    const uit = await metOrders(l => {
      const o = vindOrder(l, id, sess.key);
      if (!o) return { status: 404, error: 'Order niet gevonden.' };
      const eerder = o.historie.find(h => h.idem === idem);
      if (eerder) schuif = eerder.dagen || 0;
      if (eerder) return eerder.afdruk === afdruk ? { ok: true, herhaald: true, order: beeld(l, o) }
        : { status: 409, error: 'Deze herhaalsleutel hoort bij een andere wijziging.' };
      const r = bereken(l, o, w);
      if (r.error) return r;
      const p = r.plan;
      if (w.versie !== o.versie || w.verschil !== p.verschil)
        return { status: 409, error: 'De order of de prijs is intussen veranderd. Er is niets gewijzigd; bekijk het voorstel opnieuw.' };
      /* Het lid keurde ook de kosten van zijn ritten goed; zijn die anders, dan
         gaat er niets door. Lezen mag hier: het wijzigt niets buiten de order. */
      if (heen && (w.bijkomend || 0) !== ritKosten(sess.key, o.id, p.naar))
        return { status: 409, error: 'De kosten van uw vervoer zijn intussen veranderd. Er is niets gewijzigd; bekijk het voorstel opnieuw.' };
      const van = B.tijden(V.verbinding(l, o[p.richting] || o.heen)), ri = p.richting;
      weg = []; schuif = p.soort === 'verplaats' && heen ? dagen(van, B.tijden(p.naar)) : 0;
      const los = (ids, door) => ids.forEach(bid => { const b = l.boekingen.find(x => x.id === bid); weg.push(bid); if (b) { if (b.toegang) boardingPass.toegang.bearer.intrekken(b.toegang, 'order', 'order gewijzigd'); b.status = 'geannuleerd'; if (door) b.vervangenDoor = door; } });
      R.levend(o).filter(x => p.nrs.includes(x.nr)).forEach((regel, i) => {
        if (!p.naar) { los(p.soort === 'terug-weg' ? regel.terug.boekingen : R.boekingen({ reizigers: [regel] })); if (p.soort === 'terug-weg') regel.terug = null; else regel.weg = true; return; }
        /* Een verse boeking: pas, stoel en koffers van de oude vlucht horen niet
           stilzwijgend bij de nieuwe. Een vlucht die blijft, houdt zijn boeking. */
        const oud = regel[ri] ? regel[ri].boekingen : [], op = id => oud.find(bid => (l.boekingen.find(b => b.id === bid) || {}).vluchtId === id);
        const nieuw = p.naar.vluchten.map(v => op(v.id) || boeking(l, o, regel.nr, v.id));
        los(oud.filter(bid => !nieuw.includes(bid)), nieuw.find(bid => !oud.includes(bid)));
        regel[ri] = Object.assign({}, p.delen[i], { boekingen: nieuw });
      });
      if (p.naar) o[ri] = p.naar.id;
      if (p.soort === 'terug-weg') o.terug = null;
      if (p.soort === 'annuleer') o.status = 'geannuleerd';
      o.versie++;
      const welke = ri === 'terug' ? 'Terugreis v' : 'V';
      o.historie.push({ idem, afdruk, dagen: schuif, at: nu(), wat: p.soort === 'verplaats' ? welke + 'erplaatst naar ' + B.nummer(p.naar) + ' op ' + B.tijden(p.naar).datum
        : p.soort === 'terug-erbij' ? 'Terugreis erbij met ' + B.nummer(p.naar) : p.soort === 'terug-weg' ? 'Terugreis geannuleerd'
          : p.soort === 'annuleer' ? 'Order geannuleerd' : 'Reiziger ' + p.nrs[0] + ' afgemeld' });
      return { ok: true, order: beeld(l, o) };
    });
    if (uit.ok && !uit.herhaald) try { await agenda(sess.key, weg, uit.order); } catch (e) { /* de wijziging staat al vast */ }
    /* Pas nu de ritten, en ook bij een herhaling: wat al goed staat, blijft staan.
       Lukt het niet, dan is de vlucht wel gewijzigd en staat dat er eerlijk bij. */
    if (uit.ok && heen) uit.vervoer = await volg(sess, uit.order);
    if (uit.ok && w.soort === 'verplaats' && schuif) uit.vervangen = ctx.vervang(sess, w.vervang, schuif);
    return uit;
  }
  function ritKosten(key, orderId, naar) {
    try { return vervoerVan().heelGevolg(key, orderId, naar ? B.tijden(naar) : null).bijkomend; } catch (e) { return 0; }
  }
  async function volg(sess, order) {
    try { return await vervoerVan().heelVolg(sess, order.id, order.status === 'geannuleerd' ? null : vluchtTijden(order.vlucht.id)); }
    catch (e) { return { verzet: 0, mislukt: ['Uw vervoer kon nu niet worden bijgewerkt. Kijk bij Mijn reizen.'] }; }
  }
  return { orderWijzig };
};
