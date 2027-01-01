'use strict';
// Geheugenbewerkingen van de bestaande Fluister-eigenaar; dezelfde collectie
// en opslagtransactie, zonder tweede geheugenlaag.
module.exports = ({ eigen, van, save, schoon, notify, wisFocus, nu }) => {
  function fluisterOnthoud(key, tekstIn) {
    // alleen een echte tekst kan een weetje worden; een array/object laat
    // schoon() zelf vallen (dus geen "1,2,3" uit een gecoerced array)
    const rauw = typeof tekstIn === 'string' ? tekstIn.replace(/^onthoud\s+(dat\s+|alsjeblieft\s+)?/i, '') : tekstIn;
    const tekst = schoon(rauw, 200);
    if (!tekst) return { status: 400, error: 'Vertel me wat ik moet onthouden.' };
    const p = van(key);
    if (!p.weetjes.some(w => w.tekst.toLowerCase() === tekst.toLowerCase())) {
      p.weetjes.push({ tekst, at: nu() });
      p.weetjes = p.weetjes.slice(-30);
      save();
    }
    return { ok: true, weetjes: p.weetjes };
  }
  function fluisterVergeet(key, wat, wisVersie) {
    // lezen zonder scheppen: van() schept, dus de nummercontrole gaat ervoor
    const i = parseInt(wat, 10);
    if (wat !== 'alles') {
      const bestaand = eigen.kijk('fluister')[key];
      const n = bestaand && Array.isArray(bestaand.weetjes) ? bestaand.weetjes.length : 0;
      if (!(i >= 0) || i >= n) return { status: 404, error: 'Dat weetje ken ik niet.' };
      if (typeof wisVersie !== 'string' || wisVersie !== require('./wisversie')(key, bestaand.weetjes))
        return { status: 409, error: 'Deze lijst is gewijzigd of verouderd. Open het geheugen opnieuw en kies het weetje dat u wilt wissen.' };
    }
    // Een gekoppelde melder moet zijn eigen afgeleide records kunnen wissen.
    // Eerst controleren: een ontbrekende of onleesbare deur wist geen geheugen.
    if (notify) {
      if (typeof notify.wisFluister !== 'function')
        return { status: 503, error: 'Geheugen en meldingen kunnen nu niet samen worden gewist.' };
      const uit = notify.wisFluister(key);
      if (!uit || uit.ok !== true) return uit?.error ? uit : { status: 503, error: 'De meldingen zijn niet bevestigd gewist.' };
    }
    const p = van(key);
    if (wat === 'alles') {
      p.weetjes = [];
      wisFocus(p);
      p.wacht = null;
      p.wachtGeg = null;
      p.concepten = [];
      p.spar = [];
    }
    else p.weetjes = p.weetjes.filter((_, n) => n !== i);
    // Antwoorden kunnen het gewiste weetje herhalen; geen trefwoordfilter.
    p.gesprek = [];
    // De dedupesleutels bevatten volledige afgeleide herinneringsteksten.
    // Zonder bronverwijzing kan ook een los weetje daarin achterblijven.
    p.geseind = {};
    p.wisOntvangst = require('node:crypto').randomUUID();
    save();
    return { ok: true, weetjes: p.weetjes, wisOntvangst: p.wisOntvangst };
  }

  return { fluisterOnthoud, fluisterVergeet };
};
