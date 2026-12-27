/* Presentation of the exact server-held intent. Both participants confirm the
   same digest through the existing Link dialog; this module grants nothing. */
(function (w) {
  'use strict';
  w.RTGDropBevestiging = function (intent, action, request) {
    var origin = document.activeElement, copy = intent.verb === 'COPY';
    var text = w.RTGDailyFields.value;
    return w.RTGLinkKaart.toon({ type: 'capability', onderwerp: {
      van: intent.sender, wat: intent.object.label,
      waarom: text('dropPurpose'), tot: intent.offerExpiresAt,
      velden: [{ naam: text('dropRecipient'), waarde: intent.recipient },
        { naam: text('dropKind'), waarde: text(copy ? 'dropCopy' : 'dropShare') },
        { naam: text('dropVersion'), waarde: intent.object.revision },
        { naam: text(copy ? 'dropCopyLifetime' : 'dropAccessUntil'), waarde: copy ? intent.offerExpiresAt : intent.accessExpiresAt },
        { naam: text('dropConsequence'), waarde: intent.consequence }], gegevens: [text('dropSyntheticFile')] },
      intenties: [{ id: action, tekst: text(action === 'offer' ? 'dropSend' : 'dropAccept'),
        weg: '/api/bestanden/drop/' + action, methode: 'POST' }]
    }, { dsDialoog: true }).then(function (choice) {
      if (origin && origin.isConnected) origin.focus();
      if (!choice) return;
      return request(action, { intentId: intent.intentId, expectedVersion: intent.version,
        confirmationDigest: intent.confirmationDigest });
    });
  };
})(window);
