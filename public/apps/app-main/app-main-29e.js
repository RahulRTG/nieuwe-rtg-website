  /* Edge presenteert dezelfde accountgebonden gids. Geen tweede register,
     geen vrijbrief: iedere klik leest de huidige sessie en toegang opnieuw. */
  function edgeGids() {
    const D = window.RTGWorkspaceDirectory;
    return D && D.list ? D.list({ catalog: window.RTGWorkspaceWorldCatalog,
      guard: gidsContext(), allow: gidsToegang }) : { status: 'closed', matches: [] };
  }
  function edgeAdres(id) {
    for (const wereld of window.RTGWorkspaceWorldCatalog || []) {
      if ('world:' + wereld.id === id) return wereld.home || null;
      for (const item of wereld.items || []) if (item.id === id) return item.url || null;
    }
    return null;
  }
  let edgeCatalog = [], edgeLoading;
  function edgeReady() {
    if (!edgeLoading) edgeLoading = fetch('/shared/interface/world-widget-catalog.json').then(r => {
      if (!r.ok) throw new Error('Catalogus niet beschikbaar'); return r.json();
    }).then(data => {
      if (!Array.isArray(data.apps)) throw new Error('Catalogus ontbreekt');
      edgeCatalog = data.apps.filter(a => a && /^[a-z0-9][a-z0-9-]*$/.test(a.id) && typeof a.name === 'string' &&
        /^\/apps\/(?:[\w-]+\/)*[\w-]+\.html(?:[?#][^\s]*)?$/.test(a.url));
    }).catch(error => { edgeLoading = null; throw error; });
    return edgeLoading;
  }
  function edgeCatalogRows(rows) {
    const seen = new Set(rows.map(r => r.url).filter(Boolean));
    for (const app of edgeCatalog) {
      const world = (window.RTGWorkspaceWorldCatalog || []).find(w => w.id === app.world + 'os');
      if (!world || seen.has(app.url) || window.RTGAppCatalogusPoort(app.url) === false) continue;
      const key = Object.keys(LINKS).find(k => zonderQuery(LINKS[k].url) === zonderQuery(app.url));
      seen.add(app.url);
      rows.push({ id: key ? 'link:' + key : 'catalog:' + app.id, name: app.name, world: world.name, url: app.url, kind: 'destination' });
    }
  }
  function edgeResultaten(query) {
    const gids = edgeGids();
    if (gids.status !== 'ready') return [];
    const q = String(query || '').trim().toLocaleLowerCase();
    const rijen = gids.matches.map(m => ({ ...m, url: edgeAdres(m.id) }));
    edgeCatalogRows(rijen);
    osActies().forEach(a => rijen.push({ id: 'setting:' + a.naam, name: a.naam, world: 'Instellingen', kind: 'setting' }));
    // Handelingen zijn vindplaatsen, nooit een machtiging tot uitvoeren.
    if (q) for (const h of HANDELINGEN) {
      if (!h.url || !gids.matches.some(m => {
        const url = edgeAdres(m.id);
        return url && url.split(/[?#]/)[0] === h.url.split(/[?#]/)[0];
      })) continue;
      rijen.push({ id: 'handeling:' + h.url + ':' + h.label, name: h.label,
        world: 'In ' + h.app, url: h.url, kind: 'destination' });
    }
    return rijen.filter(m => !q || (m.name + ' ' + m.world + ' ' + m.id).toLocaleLowerCase().includes(q));
  }
  window.RTGEdgeDirectory = Object.freeze({
    search: edgeResultaten, ready: edgeReady,
    open: function (id, target, query) {
      const match = edgeResultaten(query).find(m => m.id === id);
      if (!match) return { ok: false, reason: 'Uw toegang of sessie is gewijzigd. Zoek opnieuw.' };
      if (match.kind === 'setting') {
        const actie = osActies().find(a => 'setting:' + a.naam === id);
        if (!actie) return { ok: false, reason: 'Deze instelling is niet meer beschikbaar.' };
        actie.doe(); return { ok: true };
      }
      if (target === 'edge') {
        if (!match.url) return { ok: false, reason: 'Dit onderdeel gebruikt de centrale app. Open het op het hoofdscherm.' };
        return RTGCommand.openInEdge(match.url, match.name);
      }
      // De permanente host blijft leven: sommige oude openMap/openItem-paden
      // navigeren het hele document. Alleen OS-interne tabs houden die eigenaar.
      if (match.url && !/^\/apps\/(?:app|index|bureau)\.html(?:[?#]|$)/.test(match.url)) {
        RTGCommand.open(match.url, match.name); return { ok: true };
      }
      return { ok: gidsOpen(match) };
    }
  });
