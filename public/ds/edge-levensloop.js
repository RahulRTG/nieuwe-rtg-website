/* VELOCITY Edge: uitsluitend expliciet aangesloten owners, nooit globale timerpatches. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.RTGDs.edgeLevensloop = factory;
})(typeof window === 'object' ? window : globalThis, function (opties) {
  'use strict';
  var o = opties || {}, entries = new Map(), pending = new Map(), epoch = 0, queue = Promise.resolve();
  var memory = Number(o.memory) || 4, cores = Number(o.cores) || 4;
  var budget = memory <= 4 || cores <= 2 ? 1 : memory <= 8 || cores <= 4 ? 2 : 4;
  var now = o.now || Date.now, idle = o.idleMs || 120000;
  function serial(fn) { var p = queue.then(fn); queue = p.catch(function () {}); return p; }
  function known(key) { var e = entries.get(key); if (!e) throw new Error('Onbekend werkvlak'); return e; }
  function change(e, state) { e.state = state; if (entries.get(e.key) !== e) return; if (o.changed) o.changed(e.key, state); }
  function ack(result) { if (!result || result.ok !== true) throw new Error('App heeft de overgang niet bevestigd'); }
  function current(e) { return entries.get(e.key) === e; }
  async function pause(e) {
    if (!current(e) || !e.instance || e.state === 'ingeklapt') return;
    ack(await e.instance.suspend()); if (!current(e)) return; change(e, 'ingeklapt'); e.since = now();
  }
  async function release(e, closed) {
    if (!current(e)) return;
    if (e.instance) {
      await pause(e); if (!current(e)) return;
      // Een owner schrijft zijn eigen checkpoint. Edge ontvangt slechts een receipt.
      var receipt = await e.instance.checkpoint();
      if (!current(e)) return;
      if (!receipt || receipt.saved !== true || typeof receipt.id !== 'string' || !receipt.id || receipt.id.length > 256) throw new Error('Werkstatus nog niet veilig bewaard');
      ack(await e.instance.dispose()); e.receipt = { saved: true, id: String(receipt.id || '').slice(0, 256) }; e.instance = null;
    }
    change(e, closed ? 'gesloten' : 'inactief');
  }
  async function trim(except) {
    var live = Array.from(entries.values()).filter(function (e) { return e.instance && e.key !== except; });
    live.sort(function (a, b) { return a.since - b.since; });
    while (live.length >= budget && current(live[0])) await release(live.shift(), false);
  }
  return {
    budget: budget,
    register: function (key, owner) {
      if (entries.has(key)) return;
      if (!owner || owner.version !== 1 || typeof owner.create !== 'function') throw new Error('Lifecyclecontract ontbreekt');
      entries.set(key, { key: key, owner: owner, state: 'gesloten', since: now(), instance: null, receipt: null });
    },
    set: function (key, state) { var gen = epoch; return serial(async function () {
      if (gen !== epoch) return;
      var e = known(key);
      if (!['actief', 'zichtbaar', 'ingeklapt', 'inactief', 'gesloten'].includes(state)) throw new Error('Onbekende toestand');
      if ((state === 'inactief' || state === 'gesloten') && e.instance) return release(e, state === 'gesloten');
      if (e.state === state) return;
      if (state === 'inactief' || state === 'gesloten') return release(e, state === 'gesloten');
      if (state === 'ingeklapt') { await pause(e); return; }
      if (state === 'actief') for (var other of entries.values()) if (other !== e && other.state === 'actief') { await pause(other); if (gen !== epoch) return; }
      if (!e.instance) {
        // Zichtbaarheid alleen start geen app: de gebruiker activeert zware inhoud.
        if (state === 'zichtbaar') return;
        await trim(key); if (gen !== epoch) return;
        var instance = await e.owner.create(e.receipt);
        if (gen !== epoch) { if (instance && instance.dispose) await instance.dispose(); return; }
        if (!instance || !['suspend', 'resume', 'checkpoint', 'dispose'].every(function (h) { return typeof instance[h] === 'function'; })) {
          if (instance && instance.dispose) await instance.dispose();
          throw new Error('Onvolledig lifecyclecontract');
        }
        e.instance = instance;
      }
      ack(await e.instance.resume({ mode: state, background: state === 'zichtbaar' ? 'essential-only' : 'interactive' }));
      if (gen !== epoch) return;
      change(e, state); e.since = now();
    }); },
    collect: function () { return serial(async function () {
      for (var e of entries.values()) if (e.instance && e.state === 'ingeklapt' && now() - e.since >= idle) await release(e, false);
    }); },
    // Alleen gelijktijdige leesverzoeken delen; geen cache, geen mutaties of cross-app deling.
    read: function (key, requestId, read) {
      known(key); var id = JSON.stringify([epoch, key, requestId]);
      if (pending.has(id)) return pending.get(id);
      var gen = epoch, controller = new AbortController();
      var p = Promise.resolve().then(function () { if (gen !== epoch) throw new Error('Sessie gewijzigd'); return read(controller.signal); })
        .then(function (value) { if (gen !== epoch) throw new Error('Sessie gewijzigd'); return value; })
        .finally(function () { if (pending.get(id) === p) pending.delete(id); });
      p.abort = function () { controller.abort(); }; pending.set(id, p); return p;
    },
    inspect: function () { return Array.from(entries.values()).map(function (e) { return { key: e.key, state: e.state, mounted: !!e.instance }; }); },
    reset: function () {
      epoch++; pending.forEach(function (p) { p.abort(); }); pending.clear();
      var old = Array.from(entries.values()); entries.clear();
      return serial(async function () {
        var results = await Promise.allSettled(old.map(async function (e) { if (e.instance) { ack(await e.instance.dispose()); e.instance = null; } }));
        if (results.some(function (r) { return r.status === 'rejected'; })) throw new Error('Niet alle owners bevestigden opruimen');
      });
    }
  };
});
