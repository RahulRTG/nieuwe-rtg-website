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
/* De hele reis heeft zijn eigen proef. */
const REIS = 'test/heelreis.test.js en test/bestemmingsaanbod.test.js';
const hr = c => JSON.parse(JSON.stringify(c).split(PROEF).join(REIS));
const POLIS = 'test/reispolis.test.js';
const rp = c => JSON.parse(JSON.stringify(c).split(PROEF).join(POLIS));
const OVER = 'test/reis-overstap.test.js';
const ov = c => JSON.parse(JSON.stringify(c).split(PROEF).join(OVER));
const ZOEK = 'test/reis-zoeken.test.js';
const zk = c => JSON.parse(JSON.stringify(c).split(PROEF).join(ZOEK));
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
    'stoelen en prijs worden toegewezen en niet opgeteld; minder stoelen dan er vergeven zijn geeft 409'),
  'POST /api/member/vluchten/zoek': zk(leest('member.vluchten.zoek', IN, 'Zoekt verbindingen in wat te koop staat. De toets vergelijkt de hele opslag voor en na het zoeken en vindt geen verschil.')),
  'POST /api/lucht/elders/maak': ov(beschermd('lucht.elders.maak', IN, 'hetzelfde nummer op dezelfde dag geeft een tweede keer 409')),
  'POST /api/mob/heelreis/plan': hr(leest('mob.heelreis.plan', IN, 'Rekent een hele reis voor; er wordt niets gezet.')),
  'POST /api/mob/heelreis/aanbod': hr(leest('mob.heelreis.aanbod', IN, 'Leest wat zaken op de bestemming vrij hebben; er wordt niets gezet.')),
  'POST /api/mob/heelreis/mijn': hr(leest('mob.heelreis.mijn', IN, 'Geeft de eigen reizen terug; er wordt niets gezet.')),
  'POST /api/mob/heelreis/boek': hr(beschermd('mob.heelreis.boek', IN, 'twintig keer dezelfde tik tegelijk boekt een reis; een breuk op elk onderdeel laat niets staan')),
  'POST /api/mob/heelreis/loslaten': hr(beschermd('mob.heelreis.loslaten', eigen('de reis uit `id`'), 'een tweede keer geeft hetzelfde antwoord en betaalt niets dubbel terug')),
  'POST /api/mob/heelreis/bijwerken': hr(beschermd('mob.heelreis.bijwerken', eigen('de reis uit `id`'), 'nog een keer bijwerken verzet niets; andere kosten dan getoond geven 409')),
  'POST /api/member/reisoverzicht': rp(leest('member.reisoverzicht', IN, 'Stelt het overzicht per reis samen; er wordt niets gezet.')),
  'POST /api/member/reispolis': rp(leest('member.reispolis', IN, 'Geeft de eigen polissen en vragen terug; er wordt niets gezet.')),
  'POST /api/supplier/reispolis': rp(leest('supplier.reispolis', IN, 'Geeft de polissen en vragen van de eigen zaak terug; er wordt niets gezet.')),
  'POST /api/member/reispolis/koppel': rp(beschermd('member.reispolis.koppel', eigen('de polis uit `id`'), 'zet een stand; losgekoppeld opnieuw koppelen geeft 409')),
  'POST /api/member/reispolis/vraag': rp(beschermd('member.reispolis.vraag', { klasse: 'OBJECT_SCOPED', objectVeld: 'orderId', uitleg: 'de order uit `orderId`; van een ander lid geeft 404' }, 'twee keer tegelijk akkoord geeft een en dezelfde vraag; bekijken verandert niets aan de opslag')),
  'POST /api/supplier/reispolis/uitnodigen': rp(beschermd('supplier.reispolis.uitnodigen', IN, 'een tweede uitnodiging voor hetzelfde lid en dezelfde dagen geeft 409')),
  'POST /api/supplier/reispolis/antwoord': rp(beschermd('supplier.reispolis.antwoord', { klasse: 'OBJECT_SCOPED', objectVeld: 'id', uitleg: 'de vraag uit `id`; van een andere verzekeraar geeft 404' }, 'hetzelfde antwoord nog eens verandert niets, een ander antwoord geeft 409 en een andere verzekeraar 404'))
};

module.exports = { CONTRACTEN };
