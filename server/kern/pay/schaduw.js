/* Schaduw-modus: spiegelt elke boeking van de autoritaire JS-engine naar de
   Rust-motor, zodat die een continu-geverifieerd parallel-grootboek wordt op
   ECHT verkeer. JS blijft de baas; dit is fire-and-forget (nul latentie op het
   geld-pad) en in-order. Aangezet met RTG_MOTOR_SHADOW=<motor-url>.

   Ontwerp: een kleine wachtrij + een achtergrond-flusher die batches naar
   /api/pay/boekbatch stuurt. Valt de motor weg, dan buffert het tot een plafond
   en laat daarna de oudste vallen (best-effort; de drift-detector ziet een gat).
   De motor herspeelt rauw (zonder saldo-guard), dus een spiegeling faalt nooit
   spontaan op volgorde. */
'use strict';
const haal = require('../../lib/haal');

module.exports = function maakSchaduw() {
  const URL = process.env.RTG_RUST_ALLES_UIT === '1' ? null : process.env.RTG_MOTOR_SHADOW;
  if (!URL) return { aan: false, spiegel() {}, async stand() { return null; } };

  /* token van de motor-poortwacht; meesturen als hij daar gezet is */
  const TOKEN = process.env.RTG_MOTOR_TOKEN || '';
  const koppen = () => {
    const h = { 'content-type': 'application/json' };
    if (TOKEN) h['x-rtg-motor-token'] = TOKEN;
    return h;
  };

  const BATCH = 500;
  const WACHT_MS = 10000;   // een hangende motor houdt de rij niet vast tot de netwerklaag opgeeft
  const PER_TIK = 20;       // na een lange storing de motor niet in een keer overspoelen
  const MAX_QUEUE = 100000; // plafond tegen geheugengroei als de motor wegvalt
  const rij = [];
  let bezig = false, verloren = 0;

  async function flush() {
    if (bezig || rij.length === 0) return;
    bezig = true;
    try {
      for (let ronde = 0; rij.length && ronde < PER_TIK; ronde++) {
        const stuk = rij.splice(0, BATCH);
        try {
          const r = await haal.eigenNet(URL.replace(/\/$/, '') + '/api/pay/boekbatch', {
            method: 'POST',
            headers: koppen(),
            body: JSON.stringify({ boekingen: stuk }),
            signal: AbortSignal.timeout(WACHT_MS),
          });
          /* Een antwoord is nog geen aanname. Zegt de motor 500 of "geen toegang", dan is er
             niets gespiegeld en blijft de batch staan. Keurt hij de INHOUD af, dan helpt
             herhalen niet: die telt als verloren en staat op het bord. */
          if (!r.ok) {
            if ([400, 413, 422].includes(r.status)) { verloren += stuk.length; continue; }
            throw new Error('motor antwoordde ' + r.status);
          }
        } catch (e) {
          // motor even weg: terug in de rij (vooraan) en stoppen tot de
          // volgende tik; niet vastlopen
          rij.unshift(...stuk);
          break;
        }
      }
    } finally {
      bezig = false;
    }
  }

  // elke 200 ms een batch wegwerken (coalesced, buiten het geld-pad om)
  const timer = setInterval(() => { flush().catch(() => {}); }, 200);
  if (timer.unref) timer.unref();

  return {
    aan: true,
    // wordt aangeroepen NA een geslaagde lokale boeking; nooit blokkeren/gooien
    spiegel(b) {
      try {
        if (rij.length >= MAX_QUEUE) { rij.shift(); verloren++; } // oudste valt, best-effort
        rij.push({ van: b.van, naar: b.naar, centen: b.centen, soort: b.soort, oms: b.oms, ref: b.ref || null });
      } catch (e) { /* schaduw mag het echte pad nooit raken */ }
    },
    // vergelijk de stand: JS vs motor (drift-detector). Twee lagen:
    //   - `gelijk`  : de totaalsom klopt (grove check, mist wegvallende drift);
    //   - `gelijkAlle`: de vingerafdruk over ALLE saldi klopt (per-rekening).
    // De afdruk kan ontbreken (oudere motor); dan blijft `gelijkAlle` null en
    // valt het statusbord terug op de som. Korte time-out zodat het bord nooit
    // hangt op een trage/dode motor.
    async stand(jsSom, jsVingerafdruk) {
      const af = new AbortController();
      const t = setTimeout(() => af.abort(), 2000);
      try {
        const r = await haal.eigenNet(URL.replace(/\/$/, '') + '/api/motor/status', { method: 'POST', headers: koppen(), body: '{}', signal: af.signal });
        const j = await r.json();
        const motorAfdruk = j.vingerafdruk || null;
        return {
          motorSom: j.som, motorKlopt: j.klopt, jsSom, wacht: rij.length, verloren,
          gelijk: Number(j.som) === Number(jsSom),
          jsVingerafdruk: jsVingerafdruk || null, motorVingerafdruk: motorAfdruk,
          gelijkAlle: (jsVingerafdruk && motorAfdruk) ? (jsVingerafdruk === motorAfdruk) : null,
        };
      } catch (e) { return { fout: e.name === 'AbortError' ? 'time-out (2s)' : e.message, wacht: rij.length, verloren }; }
      finally { clearTimeout(t); }
    },
  };
};
