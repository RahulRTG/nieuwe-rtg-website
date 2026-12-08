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
  function edgeResultaten(query) {
    const gids = edgeGids();
    if (gids.status !== 'ready') return [];
    const q = String(query || '').trim().toLocaleLowerCase();
    const rijen = gids.matches.map(m => ({ ...m, url: edgeAdres(m.id) }));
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
    search: edgeResultaten,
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
