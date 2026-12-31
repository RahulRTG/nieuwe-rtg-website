  // Eén leesbudget binnen de bestaande widgetmodule. Mutaties wachten nooit
  // achter previews. Een afgebroken transport houdt zijn plaats tot het echt
  // stopt; een onwillige bron mag geen onbeperkt nieuw achtergrondwerk starten.
  function readBudget() {
    var active = 0, queue = [], limit = 4, waiting = 32;
    function pump() {
      while (active < limit && queue.length) queue.shift().start();
    }
    return function (run, signal) {
      return new Promise(function (resolve, reject) {
        var started = false, settled = false;
        function finish(error, value) {
          if (settled) return; settled = true;
          signal.removeEventListener('abort', abort);
          if (error) reject(error); else resolve(value);
        }
        function abort() {
          var i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1);
          var error = new Error('signed-out'); error.status = 401; finish(error);
        }
        var job = { start: function () {
          if (started || settled) return;
          started = true; active++;
          var result;
          try { result = run(); } catch (e) { result = Promise.reject(e); }
          Promise.resolve(result).then(function (value) { finish(null, value); }, finish)
            .finally(function () { active--; pump(); });
        } };
        if (signal.aborted) { abort(); return; }
        signal.addEventListener('abort', abort, { once: true });
        if (active < limit) job.start();
        else if (queue.length < waiting) queue.push(job);
        else finish(new Error('widget-read-budget-full'));
      });
    };
  }
  function cacheRead(cache, key) {
    var entry = cache.get(key);
    if (!entry || Date.now() - entry.at >= 30000) { cache.delete(key); return null; }
    cache.delete(key); cache.set(key, entry); return entry.data;
  }
  function cacheWrite(cache, key, data) {
    // Maximaal 32 × 64 KiB aan geserialiseerde brondata. Grotere antwoorden
    // worden wel getoond, maar blijven niet nogmaals in een widgetcache hangen.
    cache.delete(key);
    if (JSON.stringify(data).length * 2 > 65536) return;
    cache.set(key, { at: data.widgetReadAt, data: data });
    while (cache.size > 32) cache.delete(cache.keys().next().value);
  }
