/* EEN ORDER WIJZIGEN, na het akkoord van het lid (./orders maakt het voorstel).
   De wijziging rekent binnen de transactie opnieuw en gaat alleen door als de
   versie, het prijsverschil, het kenmerk (de tijden, de voorwaarden en wat er
   vervalt, zie ./order-rekenen) en de vervoerkosten nog zijn wat het lid zag.
   Daarna pas bewegen de agenda, de ritten en de gekozen vervangers mee. */
'use strict';

const R = require('./order-regels');
const V = require('./verbinding');
const B = require('./verbinding-beeld');
const { bereken } = require('./order-rekenen');
const { reistijden, langs } = require('./gevolgen-weeg');

module.exports = (ctx) => {
  const { boardingPass, metBeeld, vindOrder, boeking, agenda, toelichting, vervoerMee, blijven, vandaag, nu, vervoerVan, vluchtTijden } = ctx;

  async function orderWijzig(sess, id, wens) {
    const w = wens || {}, idem = String(w.idem || '').slice(0, 80);
    if (typeof w.soort !== 'string') return { status: 400, error: 'Kies wat u wilt wijzigen.' };
    if (!idem) return { status: 400, error: 'De herhaalsleutel ontbreekt; laad het scherm opnieuw.' };
    const afdruk = [w.soort, w.vluchtId || '', w.nr || ''].join('|') + (w.richting === 'terug' ? '|terug' : ''), vervoer = vervoerMee(w);
    let weg = [];
    const uit = await metBeeld(l => {
      const o = vindOrder(l, id, sess.key);
      if (!o) return { status: 404, error: 'Order niet gevonden.' };
      const eerder = o.historie.find(h => h.idem === idem);
      if (eerder && eerder.afdruk !== afdruk) return { status: 409, error: 'Deze herhaalsleutel hoort bij een andere wijziging.' };
      /* Viel het antwoord de vorige keer weg, dan maakt deze herhaling af wat erna kwam. */
      if (eerder) { weg = l.boekingen.filter(b => b.orderId === o.id && b.status === 'geannuleerd').map(b => b.id); return { ok: true, herhaald: true, o }; }
      const r = bereken(l, o, w);
      if (r.error) return r;
      const p = r.plan;
      if (w.versie !== o.versie || w.verschil !== p.verschil || w.kenmerk !== p.kenmerk)
        return { status: 409, error: 'De order, de prijs of de vlucht is intussen veranderd. Er is niets gewijzigd; bekijk het voorstel opnieuw.' };
      /* Het lid keurde ook de kosten van zijn ritten goed; zijn die anders, dan
         gaat er niets door. Lezen mag hier: het wijzigt niets buiten de order. */
      if (vervoer && (w.bijkomend || 0) !== ritKosten(sess.key, o.id, p.soort === 'annuleer' ? null : p.naar || V.verbinding(l, o.heen), blijven(o, p)))
        return { status: 409, error: 'De kosten van uw vervoer zijn intussen veranderd. Er is niets gewijzigd; bekijk het voorstel opnieuw.' };
      const ri = p.richting, was = (p.soort === 'verplaats' || p.soort === 'terug-weg') && V.verbinding(l, o[ri]);
      weg = [];
      const los = (ids, door) => ids.forEach(bid => { const b = l.boekingen.find(x => x.id === bid); weg.push(bid); if (b) { if (b.toegang) boardingPass.toegang.bearer.intrekken(b.toegang, 'order', 'order gewijzigd'); b.status = 'geannuleerd'; b.vervangenDoor = door || 'geen'; } });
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
      /* Later na te lezen: wat er veranderde, het bedrag ervoor en erna, en de
         uitleg die het lid bij het voorstel zag (wie wat betaalt, wat er terugkomt). */
      const welke = ri === 'terug' ? 'Terugreis v' : 'V';
      o.historie.push({ idem, afdruk, at: nu(), was: p.oudTotaal, wordt: p.nieuwTotaal, vertrek: p.naar ? B.tijden(p.naar).datum : null, nacht: p.naar && ri !== 'terug' ? reistijden(p.naar).slaapt : null, over: was ? langs(was) : [], uitleg: toelichting(p),
        wat: p.soort === 'verplaats' ? welke + 'erplaatst naar ' + B.nummer(p.naar) : p.soort === 'terug-erbij' ? 'Terugreis erbij met ' + B.nummer(p.naar) : p.soort === 'terug-weg' ? 'Terugreis geannuleerd'
          : p.soort === 'annuleer' ? 'Order geannuleerd' : 'Reiziger ' + p.nrs[0] + ' afgemeld' });
      return { ok: true, o };
    });
    if (uit.ok) try { await agenda(sess.key, weg, uit.order); } catch (e) { /* de wijziging staat al vast */ }
    /* Pas nu de ritten, en ook bij een herhaling: wat al goed staat, blijft staan.
       Lukt het niet, dan is de vlucht wel gewijzigd en staat dat er eerlijk bij. */
    if (uit.ok && vervoer) uit.vervoer = await volg(sess, uit.order, w.bijkomend || 0);
    if (uit.ok && w.soort === 'verplaats') uit.vervangen = ctx.vervang(sess, w.vervang);
    if (uit.ok && w.soort === 'verplaats') try { await ctx.polisVan().koos(sess.key, w, uit); } catch (e) { /* de wijziging staat; zijn antwoord heet dan vervallen */ }
    return uit;
  }
  function ritKosten(key, orderId, naar, aantal) {
    try { return vervoerVan().heelGevolg(key, orderId, naar ? B.tijden(naar) : null, aantal).bijkomend; } catch (e) { return 0; }
  }
  /* Nooit duurder dan het lid zag. Konden we zijn ritten eerder niet lezen, dan
     stond er nul bij het voorstel; dan verzetten we ze niet ongevraagd. */
  async function volg(sess, order, hoogstens) {
    try {
      const v = order.status === 'geannuleerd' ? null : vluchtTijden(order.vlucht.id), ritten = vervoerVan(), n = order.reizigers.filter(x => !x.weg).length;
      if (ritten.heelGevolg(sess.key, order.id, v, n).bijkomend > hoogstens) return { verzet: 0, mislukt: ['Uw vervoer verzetten kost meer dan u zag. Er is niets aan veranderd; ' + (v ? 'kijk bij Mijn reizen.' : 'annuleer het bij RTG Vervoer.')] };
      return await ritten.heelVolg(sess, order.id, v, n);
    } catch (e) { return { verzet: 0, mislukt: ['Uw vervoer kon nu niet worden bijgewerkt. Kijk bij Mijn reizen.'] }; }
  }
  return { orderWijzig };
};
