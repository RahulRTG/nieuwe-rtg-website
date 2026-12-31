/* Bezorging van de meldingenprojectie. De bestemming, voorkeuren en inhoud
   komen uit meldingen.js; deze adapter kent geen database of meldingenbeleid.
   Alleen de bestaande abonnementen-deur kan een verlopen endpoint verwijderen. */
'use strict';
const { gelezen } = require('../lib/meldingsprojectie');
const { doelVan } = require('../lib/meldingsdoel');
const wachtOpCommit = require('../mail-na-commit');

module.exports = function maakPushBezorging({ webpush, gebruikers, passen }) {
  function bezorg(abonnementen, sleutel, subs, note, tag) {
    const oorspronkelijk = note; note = gelezen(note);
    if (note !== oorspronkelijk && tag !== note.id) tag = undefined;
    const payload = JSON.stringify({ title: note.title, body: note.body, icon: '/icon.svg', tag,
      url: doelVan(note) || undefined }); // alleen een intern scherm; public/sw.js toetst het nog eens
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
    if (subs.length) bezorg(gebruikers, userId, subs, note, note.tag);
  });
  const sendPush = wachtOpCommit(function (tier, note) {
    if (webpush) bezorg(passen, tier, passen.lees(tier), note, note.id);
  });
  return { sendPush, sendPushToUser };
};
