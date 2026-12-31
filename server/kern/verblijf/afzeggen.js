'use strict';
/* HET EINDE VAN EEN VERBLIJF DAT NIET DOORGAAT, aan de kant van het huis:

   - het hotel zegt een bevestigd verblijf af, met een reden die de gast leest;
   - een no-show hoort de gast ook;
   - een aanvraag waar het hotel niet op reageert, is na een week (of op de dag van
     aankomst) geen aanvraag meer. Dat is hetzelfde als een nee: RTG zoekt dan net zo
     goed door als het huis zelf had geweigerd (./vervang.js).

   GEEN GELD. Een verblijf wordt bij de kassa van het hotel afgerekend, bij het
   inchecken; voor die tijd is er niets betaald en valt er niets terug te geven. */
const REACTIE_DAGEN = 7, DAG = 86400000;

module.exports = (ctx, { noShow }) => {
  const { save, schoon, findSupplier, notify, notifySupplier, sseToSupplier, sseToCustomer, lijst, vandaag } = ctx;
  const huisklok = require('../../lib/klok').nu;
  const wanneer = v => v.roomName + ', ' + v.aankomst + ' tot ' + v.vertrek;
  const aanGast = (v, body) => { if (!v.customerKey) return;
    notify(v.customerKey, { icon: 'hotel', title: v.supplierName, body, scope: 'orders' }); sseToCustomer(v.customerKey, 'sync', { scope: 'verblijf' }); };
  const beeld = v => ({ id: v.id, ref: v.ref, codenaam: v.codenaam, roomName: v.roomName, aankomst: v.aankomst, vertrek: v.vertrek, status: v.status });

  function huisAnnuleert(supplier, vid, reden) {
    const v = lijst().find(x => x.id === vid && x.supplierCode === supplier.code);
    if (!v) return { status: 404, error: 'Verblijf niet gevonden.' };
    if (v.status === 'geannuleerd' && v.doorHuis) return { ok: true, herhaald: true, verblijf: beeld(v) };
    if (v.status !== 'bevestigd') return { status: 409, error: 'Alleen een bevestigd verblijf kunt u annuleren (dit is ' + v.status + ').' };
    const waarom = schoon(reden, 200);
    if (!waarom || waarom.length < 3) return { status: 400, error: 'Schrijf kort waarom; de gast leest dit.' };
    Object.assign(v, { status: 'geannuleerd', doorHuis: true, reden: waarom });
    save();
    ctx.zakelijk.gestopt(v, 'verkoper');
    aanGast(v, supplier.name + ' heeft uw verblijf geannuleerd (' + wanneer(v) + '): ' + waarom + ' Er is niets betaald. Zoek een andere kamer bij Verblijven.');
    sseToSupplier(supplier.code, 'sync', { scope: 'receptie' });
    return { ok: true, verblijf: beeld(v) };
  }

  function metNoShow(supplier, vid) {
    const uit = noShow(supplier, vid);
    if (uit.ok) ctx.zakelijk.gestopt(lijst().find(x => x.id === vid), 'noshow');
    if (uit.ok) aanGast(lijst().find(x => x.id === vid), supplier.name + ' heeft u niet gezien op ' + uit.verblijf.aankomst + ' en het verblijf afgesloten. Klopt dat niet, neem dan contact op met het hotel.');
    return uit;
  }

  function verloopVerblijven() {
    let n = 0;
    for (const v of lijst().slice()) {
      if (v.status !== 'aangevraagd') continue;
      const s = findSupplier(v.supplierCode);
      if (v.aankomst >= vandaag(s) && Date.parse(v.at) > huisklok() - REACTIE_DAGEN * DAG) continue;
      Object.assign(v, { status: 'geweigerd', verlopen: true, reden: 'Het hotel reageerde niet op tijd.' }); n++;
      ctx.zakelijk.gestopt(v, 'verkoper');
      aanGast(v, v.supplierName + ' reageerde niet op uw aanvraag (' + wanneer(v) + '). Die is vervallen; er is niets betaald.');
      notifySupplier(v.supplierCode, { icon: 'hotel', title: 'Verblijfsaanvraag vervallen', body: 'U reageerde niet op tijd op ' + v.codenaam + ': ' + wanneer(v) });
      if (v.customerKey) ctx.naBesluit(v);
    }
    if (n) save();
    return n;
  }

  return { huisAnnuleert, metNoShow, verloopVerblijven };
};
