/* The DS manifest owns the Edge style graph, including imported tokens. */
self.RTGEdgeAssets = function (cache, shell) {
  return fetch('/ds/edge.assets.json', { cache: 'no-cache' }).then(r => {
    if (!r.ok) throw new Error('Edge assets unavailable');
    return r.json();
  }).then(manifest => {
    if (!Array.isArray(manifest.assets) || !manifest.assets.every(p => typeof p === 'string' && /^\/ds\/[a-zA-Z0-9_./-]+$/.test(p) && !p.includes('..'))) throw new Error('Invalid Edge assets');
    return caches.open(cache).then(c => c.addAll(shell.concat(manifest.assets)));
  });
};
