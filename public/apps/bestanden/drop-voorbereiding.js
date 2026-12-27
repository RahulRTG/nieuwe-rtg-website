/* Preparation controls share the existing owner API and confirmation dialog.
   REQUEST is not content delivery; a response always prepares a new intent. */
(function (w) {
  'use strict';
  w.RTGDropVoorbereiding = function (root, request, perform, confirmation, button) {
    var pending = null, reply = null, files = [], enabled = false;
    var text = w.RTGDailyFields.value, form = document.createElement('div'), answer = document.createElement('div');
    form.hidden = true; answer.hidden = true;
    function field(parent, id, key, tag) {
      var label = document.createElement('label'), el = document.createElement(tag);
      label.htmlFor = id; label.textContent = text(key); el.id = id; el.className = 'ds-invoer';
      parent.appendChild(label); parent.appendChild(el); return el;
    }
    var recipient = field(form, 'dropRequestRecipient', 'dropRecipient', 'input'); recipient.maxLength = 100;
    var kind = field(form, 'dropRequestKind', 'dropResponseKind', 'select');
    ['SHARE', 'COPY'].forEach(function (verb) {
      var option = document.createElement('option'); option.value = verb;
      option.textContent = text(verb === 'COPY' ? 'dropCopy' : 'dropShare'); kind.appendChild(option);
    });
    var description = document.createElement('p'); description.textContent = text('dropRequestNoContent'); form.appendChild(description);
    function prepare(body, close) {
      var signature = JSON.stringify(body);
      if (pending && pending.signature !== signature) throw Error(text('dropPending'));
      if (!pending) pending = { signature: signature, body: Object.assign({ operationId: crypto.randomUUID() }, body) };
      return request('prepare', pending.body).then(function (r) {
        pending = null; if (close) close(); return confirmation(r.intent, 'offer');
      });
    }
    var create = button(text('dropRequestPrepare'), function () {
      if (!enabled || !recipient.value.trim()) throw Error(text('dropReplyMissing'));
      return prepare({ verb: 'REQUEST', responseVerb: kind.value, recipient: recipient.value.trim() });
    });
    create.id = 'dropRequestPrepare'; form.appendChild(create);
    var heading = document.createElement('p'); answer.appendChild(heading);
    var selection = field(answer, 'dropReplyFile', 'dropReplyFile', 'select');
    var send = button(text('dropReply'), function () {
      var file = files.find(function (item) { return item.id === selection.value; });
      if (!enabled || !reply || !file) throw Error(text('dropReplyMissing'));
      return prepare({ verb: reply.responseVerb, inReplyTo: reply.intentId, recipient: reply.sender,
        id: file.id, expectedVersion: file.documentVersion }, function () { answer.hidden = true; reply = null; });
    });
    send.id = 'dropReplyPrepare'; answer.appendChild(send);
    answer.appendChild(button(text('dropReplyCancel'), function () { answer.hidden = true; reply = null; files = []; }));
    root.insertBefore(form, document.getElementById('dropRefresh')); root.appendChild(answer);
    document.getElementById('dropPrepare').addEventListener('click', function () {
      perform(function () {
        var file = w.RTGBestandenPaneel.huidig(), target = document.getElementById('dropRecipient').value.trim();
        if (!file || !file.vanMij || file.weg || !target) throw Error(text('dropReplyMissing'));
        return prepare({ id: file.id, expectedVersion: file.documentVersion, recipient: target,
          verb: document.getElementById('dropKind').value }, function () { w.RTGBestandenPaneel.sluit(); });
      });
    });
    document.getElementById('dropPanelPrepare').addEventListener('click', function () {
      document.getElementById('dropRecipient').value = document.getElementById('dropPanelRecipient').value;
      document.getElementById('dropKind').value = document.getElementById('dropPanelKind').value;
      document.getElementById('dropPrepare').click();
    });
    return {
      reset: function () { pending = null; reply = null; files = []; recipient.value = ''; form.hidden = true; answer.hidden = true; },
      update: function (r) {
        enabled = r.enabled === true && r.requestEnabled === true; form.hidden = !enabled;
        kind.querySelector('[value="COPY"]').disabled = r.copyEnabled !== true;
        if (r.copyEnabled !== true) kind.value = 'SHARE';
        if (reply && (!enabled || !r.items.some(function (i) { return i.intentId === reply.intentId && i.status === 'COMPLETED'; }) ||
            (reply.responseVerb === 'COPY' && r.copyEnabled !== true))) { answer.hidden = true; reply = null; files = []; }
      },
      addReply: function (row, item, available) {
        if (!available || item.verb !== 'REQUEST' || item.role !== 'recipient' || item.status !== 'COMPLETED') return;
        row.appendChild(button(text('dropReply'), function () {
          return request('inspect', { intentId: item.intentId }).then(function (fresh) {
            var intent = fresh.intent;
            if (!enabled || intent.verb !== 'REQUEST' || intent.role !== 'recipient' || intent.status !== 'COMPLETED') throw Error(text('dropReplyMissing'));
            return request(null, {}, '/api/bestanden/mijn').then(function (r) {
              reply = intent; files = r.items.filter(function (file) { return file.vanMij && !file.weg; });
              selection.replaceChildren(); var empty = document.createElement('option');
              empty.value = ''; empty.textContent = text('dropReplyChoose'); selection.appendChild(empty);
              files.forEach(function (file) { var option = document.createElement('option'); option.value = file.id;
                option.textContent = file.naam; selection.appendChild(option); });
              heading.textContent = text('dropReplyTo') + ': ' + reply.intentId + ' · ' + reply.sender + ' · ' +
                text(reply.responseVerb === 'COPY' ? 'dropCopy' : 'dropShare');
              answer.hidden = false; selection.focus();
            });
          });
        }));
      }
    };
  };
})(window);
