/* One pilot surface in Bestanden. RTGLinkKaart renders the complete intention;
   the server remains the sole authority. No automatic effect on focus/online. */
(function (w) {
  'use strict';
  var root = document.getElementById('dropPilot');
  if (!root) return;
  var token = localStorage.getItem('rtg_member_token'), dead = false, busy = false, viewedId = null;
  var status = document.getElementById('dropStatus'), rows = document.getElementById('dropRows');
  var codeBox = document.createElement('div'), codeIntent = null, codeTimer = null;
  codeBox.hidden = true; root.appendChild(codeBox);
  function clearCode() { clearTimeout(codeTimer); codeTimer = null; codeIntent = null; codeBox.replaceChildren(); codeBox.hidden = true; }
  function valid() {
    if (!token || dead || localStorage.getItem('rtg_member_token') !== token) {
      dead = true; if (preparation) preparation.reset(); clearContent(); clearCode(); document.getElementById('dropPanel').hidden = true; rows.replaceChildren(); root.hidden = true; return false;
    }
    return true;
  }
  function request(action, body, route) {
    if (!valid()) return Promise.reject(new Error('Uw sessie is veranderd. Open Bestanden opnieuw.'));
    var headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
    if (!route && ['prepare', 'offer', 'accept', 'reject', 'revoke'].includes(action))
      headers['Idempotency-Key'] = body.operationId || body.intentId;
    return fetch(route || '/api/bestanden/drop/' + action, { method: 'POST', cache: 'no-store',
      headers: headers,
      body: JSON.stringify(body || {}) }).then(function (res) {
      return res.json().then(function (data) {
        if (!valid()) throw Error('Uw sessie is veranderd.');
        if (!res.ok) throw Error(data.error || 'De uitkomst is niet bevestigd. Controleer de status.');
        return data;
      });
    });
  }
  function button(label, fn) {
    var el = document.createElement('button'); el.type = 'button'; el.className = 'ds-knop'; el.textContent = label;
    el.addEventListener('click', function () { perform(fn); }); return el;
  }
  function perform(fn) {
    if (busy || !valid()) return;
    busy = true; root.setAttribute('aria-busy', 'true'); status.textContent = 'Bezig…';
    Promise.resolve().then(fn).then(function () { if (valid() && fn !== load) return load(); }).catch(function (e) {
      if (valid()) status.textContent = e.message + ' Gebruik Ververs status of probeer dezelfde handeling opnieuw.';
    }).finally(function () { busy = false; root.removeAttribute('aria-busy'); });
  }
  function confirmation(intent, action) { return w.RTGDropBevestiging(intent, action, request); }
  var preparation = w.RTGDropVoorbereiding(root, request, perform, confirmation, button);
  function available(item, r) {
    return r.enabled === true && (item.verb !== 'COPY' || r.copyEnabled === true) &&
      (item.verb !== 'REQUEST' || (r.requestEnabled === true && (item.responseVerb !== 'COPY' || r.copyEnabled === true))) &&
      (!item.inReplyTo || item.effectStatus === 'COMPLETED' || r.requestEnabled === true);
  }
  function load() {
    return request('list').then(function (r) {
      root.hidden = !r.enabled && !r.items.length;
      preparation.update(r);
      ['dropKind', 'dropPanelKind'].forEach(function (id) {
        var select = document.getElementById(id); select.parentElement.hidden = r.copyEnabled !== true;
        select.querySelector('[value="COPY"]').disabled = r.copyEnabled !== true;
        if (r.copyEnabled !== true) select.value = 'SHARE';
      });
      document.getElementById('dropCreate').hidden = !r.enabled;
      document.getElementById('dropPanel').hidden = !r.enabled;
      if (!r.enabled || (viewedId && !r.items.some(function (i) { return i.intentId === viewedId && i.status === 'COMPLETED'; }))) clearContent();
      if (!r.enabled || (codeIntent && !r.items.some(function (i) { return i.intentId === codeIntent && i.status === 'OFFERED' && available(i, r); }))) clearCode();
      rows.replaceChildren();
      r.items.forEach(function (item) {
        var row = document.createElement('div'), label = document.createElement('p');
        var usable = available(item, r);
        label.textContent = item.object.label + ' · ' + item.sender + ' → ' + item.recipient + ' · ' + w.RTGDailyFields.value(item.verb === 'REQUEST' ? 'dropRequest' : item.verb === 'COPY' ? 'dropCopy' : 'dropShare') + ' · ' + item.status;
        row.appendChild(label);
        if (usable && ((item.role === 'sender' && item.status === 'DRAFT') ||
            (item.role === 'recipient' && item.status === 'OFFERED'))) {
          row.appendChild(button('Bekijken en bevestigen', function () {
            return request('inspect', { intentId: item.intentId }).then(function (fresh) {
              return confirmation(fresh.intent, item.role === 'sender' ? 'offer' : 'accept');
            });
          }));
        }
        if (usable && item.role === 'sender' && item.status === 'OFFERED') row.appendChild(button('Toon RTG-code', function () {
          clearCode();
          return request(null, { handeling: 'bestanden.inspectie', intentId: item.intentId,
            expectedVersion: item.version, confirmationDigest: item.confirmationDigest }, '/api/link/cap/maak').then(function (r) {
            if (!valid()) return;
            var label = document.createElement('p'), field = document.createElement('textarea');
            label.textContent = 'Alleen de geadresseerde ontvanger kan deze code inspecteren. De code vervalt binnen twee minuten.';
            field.readOnly = true; field.value = r.token; field.setAttribute('aria-label', 'RTG-code');
            field.className = 'ds-invoer';
            codeBox.appendChild(label);
            if (w.RTGQRteken) { var qr = w.RTGQRteken.teken(r.token, { schaal: 4 }); qr.setAttribute('aria-label', 'RTG Drop-code'); qr.setAttribute('role', 'img'); codeBox.appendChild(qr); }
            codeBox.appendChild(field); codeBox.appendChild(button('Sluit code', clearCode));
            codeIntent = item.intentId; codeBox.hidden = false;
            codeTimer = setTimeout(clearCode, Math.min(r.ttlMs, 120000)); field.focus(); field.select();
          });
        }));
        if (usable && item.role === 'recipient' && item.status === 'OFFERED') row.appendChild(button('Weigeren', function () {
          return request('reject', { intentId: item.intentId, expectedVersion: item.version });
        }));
        if (usable && item.verb === 'SHARE' && item.role === 'recipient' && item.status === 'COMPLETED') row.appendChild(button('Lezen', function () {
          return request('read', { intentId: item.intentId }).then(function (content) {
            var pre = document.getElementById('dropContent'); pre.textContent = content.text; pre.hidden = false; viewedId = item.intentId;
          });
        }));
        if (item.verb === 'COPY' && item.role === 'recipient' && item.status === 'COMPLETED') row.appendChild(button(w.RTGDailyFields.value('dropOpenCopy'), function () {
          return request('inspect', { intentId: item.intentId }).then(function (fresh) {
            var i = fresh.intent;
            if (i.role !== 'recipient' || i.verb !== 'COPY' || i.status !== 'COMPLETED' || !i.receipt || !i.receipt.object) throw Error(w.RTGDailyFields.value('dropCopyUnavailable'));
            return w.RTGBestanden.laad().then(function (ok) {
              if (!ok) throw Error(w.RTGDailyFields.value('dropCopyUnavailable'));
              if (valid()) w.RTGBestandenPaneel.open(i.receipt.object.id);
            });
          });
        }));
        preparation.addReply(row, item, usable);
        if (item.revocable !== false && !['REVOKED', 'REJECTED', 'EXPIRED'].includes(item.status)) row.appendChild(button(item.verb === 'REQUEST' ? w.RTGDailyFields.value('dropRequestStop') : 'Toegang stoppen', function () {
          return request('revoke', { intentId: item.intentId });
        }));
        rows.appendChild(row);
      });
      status.textContent = r.items.length ? 'Actuele overdrachten opgehaald.' : 'Er zijn geen overdrachten.';
      if (r.omitted) status.textContent += ' Niet getoond: ' + r.omitted + '.';
    });
  }
  document.getElementById('dropRefresh').addEventListener('click', function () { perform(load); });
  function clearContent() { viewedId = null; var p = document.getElementById('dropContent'); p.textContent = ''; p.hidden = true; }
  document.addEventListener('visibilitychange', function () { if (document.hidden) { clearContent(); clearCode(); } });
  w.addEventListener('storage', function () { if (!valid()) clearContent(); });
  ['focus', 'online'].forEach(function (event) { w.addEventListener(event, function () {
    clearContent(); if (valid()) load().catch(function (e) { status.textContent = e.message; });
  }); });
  if (token) load().then(function () {
    document.getElementById('dropPanel').hidden = root.hidden || document.getElementById('dropCreate').hidden;
  }).catch(function () { root.hidden = true; });
}(window));
