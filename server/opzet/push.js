/* Bezorging van de meldingenprojectie. De bestemming, voorkeuren en inhoud
   komen uit meldingen.js; deze adapter kent geen database of meldingenbeleid.
   Alleen de bestaande abonnementen-deur kan een verlopen endpoint verwijderen. */
'use strict';
const { push } = require('../lib/meldingsprojectie');
const wachtOpCommit = require('../mail-na-commit');

module.exports = function maakPushBezorging({ webpush, gebruikers, passen }) {
  function bezorg(abonnementen, sleutel, subs) {
    const payload = JSON.stringify(push());
    for (const sub of subs.slice()) {
      webpush.sendNotification(sub, payload).catch(err => {
        if (err && (err.statusCode === 404 || err.statusCode === 410))
          abonnementen.verwijder(sleutel, sub.endpoint);
      });
    }
  }

  /* Net als mail en SSE wacht push op de bestaande request-/achtergrondcommit.
     De meldingenbak blijft onderdeel van de mutatie; alleen het externe signaal
     wacht. Deze projectie is best-effort: na uitval leest de app de opgeslagen
     melding opnieuw. Dit is geen duurzame afleverbelofte of tweede outbox. */
  const sendPushToUser = wachtOpCommit(function (userId, note) {
    if (!webpush || userId == null) return;
    const subs = gebruikers.lees(userId);
    if (subs.length) bezorg(gebruikers, userId, subs);
  });
  const sendPush = wachtOpCommit(function (tier, note) {
    if (webpush) bezorg(passen, tier, passen.lees(tier));
  });
  return { sendPush, sendPushToUser };
};
