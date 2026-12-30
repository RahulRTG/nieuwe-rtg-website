'use strict';
/* De ledenprijsgarantie (server/routes/member/prijsgarantie.js). Elk besluit is
   een overgang in een vaste tabel (kern/commercie/prijsmelding.js OVERGANG). Een
   herhaling staat daar niet in en krijgt 409: de stand, het bedrag en het verloop
   blijven zoals ze waren. Het geld zelf beweegt in de commerciele ronde. */
const besluit = (id, deur, gemeten) => ({
  mutatieId: id, herkomst: 'mens', semantiek: { klasse: 'hooguitEens' },
  toegang: { klasse: 'AUTHENTICATED', deur }, stand: 'PROTECTED',
  bewijs: { op: '2026-12-29', gemeten: 'test/prijsgarantie.e2e.js: ' + gemeten },
  afgetekend: { door: 'Claude, de handler geschreven en over HTTP beproefd; niet door een mens nagelezen', op: '2026-12-29' }
});
module.exports.CONTRACTEN = {
  'POST /api/office/prijsgarantie/erken': besluit('office.prijsgarantie.erken', 'officeAuth',
    'het kantoor geeft een lid gelijk na een betwisting; de tweede keer geeft 409 en verandert de melding niet, een lid krijgt 401')
};
