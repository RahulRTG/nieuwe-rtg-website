/* Presentation of the exact server-held intent. Both participants confirm the
   same digest through the existing Link dialog; this module grants nothing. */
(function (w) {
  'use strict';
  w.RTGDropBevestiging = function (intent, action, request) {
    var origin = document.activeElement, copy = intent.verb === 'COPY', asking = intent.verb === 'REQUEST';
    var text = w.RTGDailyFields.value;
    var fields = [{ naam: text('dropRecipient'), waarde: intent.recipient },
      { naam: text('dropKind'), waarde: text(asking ? 'dropRequest' : copy ? 'dropCopy' : 'dropShare') },
      { naam: text('dropVersion'), waarde: intent.object.revision }];
    if (asking) fields.push({ naam: text('dropResponseKind'), waarde: text(intent.responseVerb === 'COPY' ? 'dropCopy' : 'dropShare') },
      { naam: text('dropResponseUntil'), waarde: intent.responseExpiresAt });
    else fields.push({ naam: text(copy ? 'dropCopyLifetime' : 'dropAccessUntil'), waarde: copy ? intent.offerExpiresAt : intent.accessExpiresAt });
    if (intent.inReplyTo) fields.push({ naam: text('dropReplyTo'), waarde: intent.inReplyTo },
      { naam: text('dropRequestVersion'), waarde: intent.requestDigest });
    fields.push({ naam: text('dropConsequence'), waarde: intent.consequence });
    return w.RTGLinkKaart.toon({ type: 'capability', onderwerp: {
      van: intent.sender, wat: intent.object.label,
      waarom: text('dropPurpose'), tot: intent.offerExpiresAt,
      velden: fields, gegevens: [text(asking ? 'dropRequestNoContent' : 'dropSyntheticFile')] },
      intenties: [{ id: action, tekst: text(asking ? (action === 'offer' ? 'dropRequestSend' : 'dropRequestAccept') : action === 'offer' ? 'dropSend' : 'dropAccept'),
        weg: '/api/bestanden/drop/' + action, methode: 'POST' }]
    }, { dsDialoog: true }).then(function (choice) {
      if (origin && origin.isConnected) origin.focus();
      if (!choice) return;
      return request(action, { intentId: intent.intentId, expectedVersion: intent.version,
        confirmationDigest: intent.confirmationDigest });
    });
  };
})(window);
