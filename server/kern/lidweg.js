/* IS DIT LID WEG? Een RTG-account heet overal "user-<nummer>". Bestaat dat account niet
   meer ("verwijder mijn gegevens"), dan bewaart niemand nog iets onder die sleutel: een
   zaak die daarna zijn bestelling bijwerkte, zette zo zijn meldingen terug, en een winkel
   met zijn dossier nog open op het scherm het hele klantdossier.

   Elke andere sleutel (een gezinsprofiel, een tafel, een persona van de demo) is geen
   account en dus nooit weg. Lukt de vraag niet, dan geldt het lid als aanwezig: een
   haperend accountregister mag geen meldingen laten verdwijnen. */
'use strict';

const LID = /^user-(\d+)$/;

module.exports = (accounts) => (key) => {
  const m = LID.exec(String(key || ''));
  if (!m || !accounts || typeof accounts.getUserById !== 'function') return false;
  try { return !accounts.getUserById(Number(m[1])); } catch (e) { return false; }
};
