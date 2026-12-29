/* De stand van een economic intent: afgeleid uit zijn claims, settlements en bewijs.

   KIJKEN EN VASTLEGGEN ZIJN TWEE DINGEN. `bekijk` rekent de stand van nu uit en laat de
   opslag met rust; dat gebruikt wie een bewijs leest. `herbereken` legt hem vast, en dat doet
   alleen een handeling die zelf ook bewaart. Voorheen was er alleen het tweede, en zette een
   lid dat zijn bewijzen opende er elke keer een nieuwe tijd op zonder te bewaren. De opslag
   weigert zo'n antwoord op PostgreSQL: wie zijn maandbijdrage had betaald, kreeg daarna op
   zijn eigen beginscherm een fout. */
'use strict';

const { derive } = require('./regels');

module.exports = function intentStand(opslag) {
  const { pak, waarden, tijd } = opslag;

  function bekijk(intentId) {
    const intent = pak('intents', intentId);
    if (!intent) return null;
    const claims = waarden('claims').filter(c => c.intentId === intentId);
    const settlements = waarden('settlements').filter(s => s.intentId === intentId);
    const capture = waarden('evidence').some(e => e.intentId === intentId && e.kind === 'PAYMENT_CAPTURE' && e.authenticity !== 'UNVERIFIED');
    const dynamisch = derive({ claims, settlements, heeftCaptureEvidence: capture,
      recovery: intent.state.recovery || 'NONE' });
    return { ...intent, state: { ...intent.state, ...dynamisch } };
  }

  function herbereken(intentId) {
    const nu = bekijk(intentId), intent = nu && pak('intents', intentId);
    if (!intent) return null;
    intent.state = nu.state;
    intent.updatedAt = tijd();
    opslag.wortel().intents[intentId] = intent;
    return intent;
  }

  return { bekijk, herbereken };
};
