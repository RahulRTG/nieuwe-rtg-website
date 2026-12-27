/* CONTINUITY client workflow. Confirmation, checkpoint inspection and local
   application are separate calls. The account owner authorizes every request;
   this controller stores no grant, token or checkpoint in browser storage. */
(function (w) {
  'use strict';
  var routes = { review: '/api/ik/workspace/continuity/review', prepare: '/api/ik/workspace/continuity/prepare', offer: '/api/ik/workspace/continuity/offer',
    inspect: '/api/ik/workspace/continuity/inspect', accept: '/api/ik/workspace/continuity/accept',
    read: '/api/ik/workspace/continuity/read', status: '/api/ik/workspace/continuity/status',
    revoke: '/api/ik/workspace/continuity/revoke' };
  var S = w.RTGWorkspaceDropSchema, ID = S.ID, copy = S.copy, fields = S.fields;
  var checkpoint = S.checkpoint, intentValid = S.intentValid;
  function token() { try { return w.localStorage.getItem('rtg_member_token') || ''; } catch (_) { return ''; } }
  function error(code) { return new Error(code); }
  w.RTGWorkspaceDropFlow = function (options) {
    var o = options || {}, session = token(), dead = false, busy = false, generation = 0;
    var pending = null, intent = null, preview = null, baseline = null, stage = 'EMPTY', failure = null;
    function clear() { pending = intent = preview = baseline = null; stage = 'EMPTY'; }
    function valid() {
      if (!dead && session && token() === session) return true;
      dead = true; clear(); return false;
    }
    function view() { return { stage: stage, busy: busy, error: failure, intent: copy(intent), checkpoint: copy(preview) }; }
    function notify() { if (typeof o.onChange === 'function') o.onChange(view()); }
    async function request(url, body, turn) {
      if (!valid() || turn !== generation) throw error('continuity_session_changed');
      var headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session };
      if ([routes.prepare, routes.offer, routes.accept, routes.revoke].includes(url))
        headers['Idempotency-Key'] = body.operationId || body.intentId;
      var response = await w.fetch(url, { method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: headers, body: JSON.stringify(body) });
      var data = await response.json();
      if (!valid() || turn !== generation) throw error('continuity_session_changed');
      if (!response.ok) throw error(data.code || 'continuity_unavailable');
      return data;
    }
    function reference() {
      if (!intent) throw error('continuity_no_intent');
      return { intentId: intent.intentId, expectedVersion: intent.version, confirmationDigest: intent.confirmationDigest };
    }
    function adopt(result, expected) {
      if (!intentValid(result) || (expected && (result.intentId !== expected.intentId ||
        result.confirmationDigest !== expected.confirmationDigest)) ||
        (intent && !S.same(intent, result))) throw error('continuity_response_changed');
      // Metadata is projected separately from the explicitly requested preview.
      intent = {};
      ['protocol', 'verb', 'policy', 'intentId', 'sourceSession', 'targetSession', 'object', 'routeId',
        'expiresAt', 'version', 'epoch', 'status', 'confirmationDigest', 'role', 'receipt'].forEach(function (key) {
        intent[key] = copy(result[key]);
      });
      stage = result.status; preview = baseline = null;
      return result;
    }
    function need(role, status) {
      if (!intent || intent.role !== role || intent.status !== status) throw error('continuity_wrong_step');
    }
    async function run(work) {
      if (busy) throw error('continuity_busy');
      if (!valid()) { notify(); throw error('continuity_session_changed'); }
      busy = true; failure = null; var turn = generation; notify();
      try { return await work(turn); }
      catch (e) {
        if (turn === generation) {
          preview = baseline = null; if (intent) stage = intent.status; failure = e.message;
        }
        throw e;
      } finally { busy = false; valid(); notify(); }
    }
    async function read(turn) {
      need('recipient', 'ACCEPTED'); var ref = reference();
      var r = await request(routes.read, { intentId: ref.intentId }, turn);
      if (!intentValid(r) || r.status !== 'ACCEPTED' || r.role !== 'recipient' || r.epoch !== 0 ||
        r.intentId !== ref.intentId || r.confirmationDigest !== ref.confirmationDigest || !S.same(intent, r) || !checkpoint(r.checkpoint, r))
        throw error('continuity_response_changed');
      return r;
    }
    var api = {
      current: function () { valid(); return view(); },
      prepare: function (targetSession, expectedRevision) { return run(async function (turn) {
        if (intent) throw error('continuity_close_first');
        if (pending && (pending.targetSession !== targetSession || pending.expectedRevision !== expectedRevision))
          throw error('continuity_pending_prepare');
        if (!pending) pending = { operationId: w.crypto.randomUUID(), targetSession: targetSession, expectedRevision: expectedRevision };
        var r = await request(routes.prepare, pending, turn);
        if (r.role !== 'sender' || r.status !== 'DRAFT' || !checkpoint(r.checkpoint, r)) throw error('continuity_response_changed');
        adopt(r); preview = copy(r.checkpoint); pending = null; return view();
      }); },
      review: function () { return run(async function (turn) {
        need('sender', 'DRAFT');
        var r = await request(routes.review, reference(), turn);
        if (r.role !== 'sender' || r.status !== 'DRAFT' || !checkpoint(r.checkpoint, r)) throw error('continuity_response_changed');
        adopt(r, reference()); preview = copy(r.checkpoint); return view();
      }); },
      offer: function () { return run(async function (turn) {
        need('sender', 'DRAFT'); var ref = reference();
        var r = await request(routes.offer, ref, turn);
        if (r.status !== 'OFFERED' || r.role !== 'sender') throw error('continuity_response_changed');
        adopt(r, ref); return view();
      }); },
      code: function () { return run(async function (turn) {
        need('sender', 'OFFERED');
        var r = await request('/api/link/cap/maak', Object.assign({ handeling: 'workspace.inspectie' }, reference()), turn);
        if (typeof r.token !== 'string' || r.token.length > 500 || !r.token.startsWith('RTG1.')) throw error('continuity_invalid_code');
        return { code: r.token, expiresAt: r.exp };
      }); },
      inspect: function (ref) { return run(async function (turn) {
        if (intent || pending) throw error('continuity_close_first');
        if (!fields(ref, ['intentId', 'expectedVersion', 'confirmationDigest']) || !ID.test(ref.intentId) ||
          ref.expectedVersion !== 2 || !ID.test(ref.confirmationDigest)) throw error('continuity_invalid_reference');
        var r = await request(routes.inspect, { intentId: ref.intentId }, turn);
        if (r.role !== 'recipient' || r.status !== 'OFFERED' || r.version !== ref.expectedVersion) throw error('continuity_response_changed');
        adopt(r, ref); return view();
      }); },
      resume: function (ref) { return run(async function (turn) {
        if (intent || pending) throw error('continuity_close_first');
        if (!fields(ref, ['intentId', 'expectedVersion', 'confirmationDigest']) || !ID.test(ref.intentId) ||
          ![1, 2, 3, 4].includes(ref.expectedVersion) || !ID.test(ref.confirmationDigest)) throw error('continuity_invalid_reference');
        var r = await request(routes.status, { intentId: ref.intentId }, turn);
        if (r.version < ref.expectedVersion) throw error('continuity_response_changed');
        adopt(r, ref); return view();
      }); },
      accept: function () { return run(async function (turn) {
        need('recipient', 'OFFERED'); var ref = reference();
        var r = await request(routes.accept, ref, turn);
        if (r.role !== 'recipient' || r.status !== 'ACCEPTED') throw error('continuity_response_changed');
        adopt(r, ref); return view();
      }); },
      preview: function () { return run(async function (turn) {
        var r = await read(turn);
        if (typeof o.snapshot !== 'function') throw error('continuity_workspace_unavailable');
        var local = o.snapshot();
        if (!local || typeof local !== 'object' || Array.isArray(local)) throw error('continuity_workspace_unavailable');
        baseline = JSON.stringify(local); preview = copy(r.checkpoint); stage = 'PREVIEW'; return view();
      }); },
      apply: function () { return run(async function (turn) {
        if (stage !== 'PREVIEW' || !preview || baseline === null) throw error('continuity_preview_required');
        var expected = baseline, shown = JSON.stringify(preview), r = await read(turn);
        if (shown !== JSON.stringify(r.checkpoint)) throw error('continuity_response_changed');
        if (!valid() || turn !== generation) throw error('continuity_session_changed');
        if (JSON.stringify(o.snapshot()) !== expected) throw error('continuity_local_changed');
        if (typeof o.apply !== 'function' || o.apply(copy(r.checkpoint), expected) !== true) throw error('continuity_not_applied');
        preview = baseline = null; stage = 'APPLIED_LOCALLY'; return view();
      }); },
      status: function () { return run(async function (turn) {
        var ref = reference(); adopt(await request(routes.status, { intentId: ref.intentId }, turn), ref); return view();
      }); },
      revoke: function () { return run(async function (turn) {
        var ref = reference(); adopt(await request(routes.revoke, { intentId: ref.intentId }, turn), ref); return view();
      }); },
      conceal: function () { generation += 1; preview = baseline = null; if (intent) stage = intent.status; notify(); },
      close: function () { generation += 1; clear(); failure = null; notify(); },
      destroy: function () { generation += 1; dead = true; clear(); notify(); }
    };
    return api;
  };
})(window);
