/* DE SCHAKELAARS VAN DE EIGENAAR voor de automatische weg van een betaalde pas naar gast.
   Wat elke regel doet staat in ./naargast.js; uitvoeren doet ./naargast-ronde.js. */
'use strict';

const REGELS = Object.freeze({ __proto__: null,
  afgelopen: { standaard: { aan: true } },
  wacht: { standaard: { aan: false, dagen: 30 } },
  onbetaald: { standaard: { aan: false, termijnen: 2 } }
});
const ONBETAALD_REDEN = 'Geen automatische pasverlaging wegens geplande termijnen. Eerst betaalbewijs, herinnering en aangekondigd herstel; alleen nieuwe betaalde diensten mogen daarna worden beperkt.';

module.exports = ({ kijk, kaart, save, klok }) => {
  function naarGastRegels() {
    const k = kijk(), r = k.regels || {};
    const uit = {};
    for (const [id, d] of Object.entries(REGELS)) uit[id] = Object.assign({}, d.standaard, r[id] || {});
    // Ook een eerder opgeslagen aan=true is geen toestemming voor de oude
    // brede sanctie. Bewaar die instelling als historie, niet als uitvoerrecht.
    uit.onbetaald = Object.assign({}, uit.onbetaald, {
      gevraagdAan: uit.onbetaald.aan === true, aan: false, reden: ONBETAALD_REDEN
    });
    return uit;
  }

  /* Alleen de eigenaar, en elke wijziging draagt wie en wanneer. */
  function regelZet(id, patch, door) {
    if (!REGELS[id]) return { status: 400, error: 'Onbekende regel.' };
    if (id === 'onbetaald' && patch && patch.aan === true)
      return { status: 409, error: ONBETAALD_REDEN };
    const p = patch || {}, nieuw = { aan: p.aan === true, door: String(door || '').slice(0, 80), op: new Date(klok()).toISOString() };
    if (id === 'wacht') { const d = Math.round(Number(p.dagen)); if (!(d >= 1 && d <= 365)) return { status: 400, error: 'Een wachttijd van 1 tot 365 dagen.' }; nieuw.dagen = d; }
    if (id === 'onbetaald') { const t = Math.round(Number(p.termijnen)); if (!(t >= 1 && t <= 12)) return { status: 400, error: 'Van 1 tot 12 open termijnen.' }; nieuw.termijnen = t; }
    kaart().regels[id] = nieuw;
    save();
    return { ok: true, regels: naarGastRegels() };
  }

  return { REGELS, naarGastRegels, regelZet };
};
