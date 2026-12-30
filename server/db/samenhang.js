/* TWEE MENSEN, EEN RIJ, EN SAMEN KLOPT ZIJ NIET MEER (telt alleen op PostgreSQL; op de andere opslagen gaat een wijziging
   in een tel).

   De een laat een rekening helemaal betalen, en op hetzelfde moment slaat een ander er een toetje op aan. Elk deed het
   goed op wat hij zag. De opslag voegt die twee wijzigingen daarna netjes samen: een gesloten rekening, met een toetje dat
   niemand betaalt. Een domein zegt daarom een keer wanneer zo'n rij klopt:

     samenhang('horeca.rekeningen', rekening => dicht is ook echt betaald);

   Dat geldt voor de rijen in `rekeningen` van elke zaak in de collectie `horeca`. De opslag kijkt het na bij elke rij die
   zij uit twee wijzigingen samenstelt (../pg/verzoekmerge.js). Klopte de rij bij allebei, en samen niet meer, dan botst dit
   verzoek, en kijkt het in zijn tweede kans (./herkans.js) opnieuw. Klopte zij bij een van de twee al niet, dan was dat
   een besluit (een correctie waarvan het geld nog terug moet), en blijft het erbij.

   Telt u over MEER rijen heen (een tafel, een kamer, een tijdslot), dan is ./hoogstens.js de goede vraag. */
'use strict';

const regels = new Map();

function samenhang(plek, klopt) {
  const [collectie, vak] = plek.split('.');
  regels.set(plek, { rij: new RegExp('^' + collectie + '\\.[^.[]+\\.' + vak + '[.[][^.[]+$'), klopt });
}

/* Struikelt een regel op een rij, dan keurt hij haar niet goed. Bij een oude rij was dat al zo voor een van de twee, en
   blijft het er dus bij: een vastlegging valt daar niet over. */
const goed = (klopt, rij) => { try { return !!klopt(rij); } catch (_) { return false; } };

samenhang.breekt = (pad, samen, ons, hun) => [...regels.values()].some(({ rij, klopt }) => rij.test(String(pad)) &&
  !goed(klopt, samen) && goed(klopt, ons) && goed(klopt, hun));

module.exports = samenhang;
