/* ============================================================================
   MUTATIECONTRACT -- de vluchtorder en de reisinformatie
   (kern/luchthaven/orders.js, order-verkoop.js, reisinfo.js).

   Deel van ./mutatiecontracten.js; zie de kop daar voor de vorm. Vier van de
   zeven lezen of rekenen alleen. Maken en wijzigen onthouden de herhaalsleutel
   op de order zelf, binnen dezelfde transactie als de plaatsen: een herhaling
   krijgt de stand van nu terug en neemt geen tweede stoel in. Stoelen en prijs
   zetten VERVANGT een stand.
   ========================================================================== */
'use strict';

const OP = '2026-12-22';
const PROEF = 'test/vluchtorder.test.js en test/vluchtorder.pg.test.js';
const afgetekend = { door: 'Claude, op grond van ' + PROEF + ' en de handlers; niet door een mens nagelezen', op: OP };
const eigen = wat => ({ klasse: 'OBJECT_SCOPED', objectVeld: 'id', uitleg: wat + '; van een ander lid geeft 404' });

const leest = (mutatieId, toegang, waarom) => ({ mutatieId, herkomst: 'mens', toegang, semantiek: { klasse: 'idempotent' },
  stand: 'NOT_APPLICABLE', nagekeken: 'Claude door de handler te lezen, ' + OP + '; geen mens heeft hem nagelezen', afgetekend, waarom,
  bewijs: { gemeten: PROEF, op: OP } });
const beschermd = (mutatieId, toegang, gemeten) => ({ mutatieId, herkomst: 'mens', toegang, semantiek: { klasse: 'idempotent' },
  stand: 'PROTECTED', afgetekend, bewijs: { gemeten: PROEF + ': ' + gemeten, op: OP } });
const IN = { klasse: 'AUTHENTICATED' };

const CONTRACTEN = {
  'POST /api/member/vluchten/orders': leest('member.vluchten.orders', IN, 'Geeft de eigen orders terug; er wordt niets gezet.'),
  'POST /api/member/vluchten/order/voorstel': leest('member.vluchten.order.voorstel', eigen('de order uit `id`'),
    'Rekent een wijziging voor. De toets vergelijkt de hele opslag voor en na het voorstel en vindt geen verschil.'),
  'POST /api/member/vluchten/reisinfo': leest('member.vluchten.reisinfo', eigen('de boeking uit `id`'), 'Stelt zes antwoorden samen uit bestaande bronnen.'),
  'POST /api/lucht/orders': leest('lucht.orders', IN, 'Geeft de verkoopstand en de orders op codenaam terug.'),
  'POST /api/member/vluchten/order/maak': beschermd('member.vluchten.order.maak', IN,
    'dezelfde sleutel geeft dezelfde order, ook tegelijk aan twee servers; dezelfde sleutel met een ander verzoek geeft 409'),
  'POST /api/member/vluchten/order/wijzig': beschermd('member.vluchten.order.wijzig', eigen('de order uit `id`'),
    'een dubbele tik wijzigt een keer (versie 2 en niet 3); een oude versie of prijs geeft 409 zonder wijziging'),
  'POST /api/lucht/verkoop/zet': beschermd('lucht.verkoop.zet', IN,
    'stoelen en prijs worden toegewezen en niet opgeteld; minder stoelen dan er vergeven zijn geeft 409')
};

module.exports = { CONTRACTEN };
