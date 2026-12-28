/* HET BEWIJS HOORT BIJ DE HANDTEKENING.

   Een voornemen dat binnen het beleid valt, krijgt zijn bewijs (../bewijstoken.js) al bij de keuring. Voor
   wie meteen uitvoert is dat goed. Maar vraagt de deur nog een tweede mens (kern/kantoor/tweedehandtekening.js),
   dan is dat bewijs vaak al verlopen als hij tekent: het geldt twee minuten, en de aanvraag staat er tien.
   Een wachtend voornemen heeft dat niet: dat wordt na de handtekening gekeurd en krijgt zijn bewijs dan pas.

   Hier gebeurt hetzelfde voor een voornemen dat al goedgekeurd was. Het beleid weegt op het moment van
   tekenen opnieuw, met die tweede mens erbij, en geeft een nieuw bewijs mee. Hoe lang een bewijs geldt en
   dat het een keer te gebruiken is, blijft zoals het was; alleen het moment van maken schuift op.

   ZEGT HET BELEID INTUSSEN IETS ANDERS DAN JA, dan is het voornemen gestaakt en beweegt er niets. En een
   voornemen dat al begonnen is, krijgt hier geen nieuw bewijs: dat zou een tweede begin zijn. */
'use strict';
const P = require('./plan');
const { UITKOMST } = require('../besluit');

module.exports = ({ vind, zet, publiek, save, weeg }) => function versBewijs(id, { door, context } = {}) {
  const v = vind(id);
  if (!v) return { status: 404, error: 'Dit voornemen bestaat niet.' };
  if (v.stand !== P.STAND.GEKEURD || v.stappen.some(s => s.gedaan))
    return { status: 409, error: 'Alleen een goedgekeurd voornemen dat nog niet begon, krijgt nieuw bewijs; deze staat op ' + v.stand + '.' };
  const wie = String(door || '').slice(0, 80);
  if (!wie) return { status: 400, error: 'Wie tekent er af?' };
  if (wie === v.actor) return { status: 400, error: 'Een tweede handtekening van dezelfde persoon is er geen.' };
  const b = weeg(v, { ...(context || {}), goedgekeurdDoor: wie, bevestigingVers: true });
  if (!b) return { status: 503, error: 'De beslislaag gaf geen uitkomst; er wordt niets uitgevoerd.' };
  if (b.uitkomst !== UITKOMST.TOESTAAN) {
    zet(v, P.STAND.GESTAAKT, { reden: 'Bij de tweede handtekening stond het beleid dit niet meer toe: ' + b.reden });
    return { status: 403, error: v.reden, voornemen: publiek(v) };
  }
  save();
  return { status: 200, ok: true, nieuw: !!b.bewijstoken, voornemen: publiek(v) };
};
