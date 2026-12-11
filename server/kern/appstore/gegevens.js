'use strict';

/* Eigen appgegevens verlaten het platform via het lid, zonder de app opnieuw
   te openen of de uitgever toegang tot het potje te geven. Geen schrijfweg. */
function maakGegevens({ S, eigen, feedback, nu }) {
  function exporteer(key, sleutel) {
    const s = String(sleutel || '');
    if (!/^[a-z][a-z0-9-]{2,39}$/.test(s)) return { status: 400, error: 'Kies een geldige app.' };
    const pot = eigen(S().opslag, s), bakjes = eigen(S().bakjes, key);
    const gegevens = { formaat: 'rtg-appgegevens-1', app: s, op: nu(),
      opslag: pot ? eigen(pot, key) || {} : {}, berichten: bakjes ? eigen(bakjes, s) || [] : [],
      meldingen: feedback.leesLid(key, s).meldingen };
    return { status: 200, gegevens: JSON.parse(JSON.stringify(gegevens)),
      let: 'Alleen jouw bewaarde appinhoud, berichten en productmeldingen. Dit is geen zelfstandig uitvoerbare app.' };
  }
  return { exporteer };
}
module.exports = { maakGegevens };
