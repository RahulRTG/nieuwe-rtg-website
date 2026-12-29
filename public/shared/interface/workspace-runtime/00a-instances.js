    /* Alleen identiteit en appsoort reizen in de bestaande compositie mee.
       Het descriptor verleent geen rechten en bevat nooit formulierinhoud. */
    var nativeKeys = Object.create(null);
    function beschrijf(mid) {
      var m = typeof mid === 'string' && mid.length <= 71 && /^widget-([a-z][a-z0-9]*(?:[.-][a-z0-9]+)*)-([1-9][0-9]{0,5})-([a-f0-9]{32})$/.exec(mid);
      return m ? { type: m[1], label: Number(m[2]), key: m[3] } : null;
    }
    function toegelaten(def) {
      return !dood && (gestartIngelogd ? identity.sameSession() : !identity.authenticated()) && zichtbaar(def) &&
        (!o.moduleAllowed || o.moduleAllowed(def.manifest.id)) && (!o.deviceAllows || o.deviceAllows(surface, def.manifest.id));
    }
    function creation(type) {
      if (!identity.authenticated()) return { allowed: false, reason: 'Log in om werkstukken aan te maken en je indeling te bewaren.' };
      var def = catalog[type];
      if (!def || !def.manifest.multipleInstances || def.manifest.pinned || !toegelaten(def))
        return { allowed: false, reason: 'Deze app staat hier geen nieuw werkstuk toe.' };
      if (type.length > 24 || (counts[type] || 0) >= 999999 || !w.crypto || !w.crypto.randomUUID)
        return { allowed: false, reason: 'Een nieuwe werkstukidentiteit is hier niet beschikbaar.' };
      if (Object.keys(defs).length >= 40 || Object.keys(defs).filter(function (iid) { return defs[iid].manifest.id === type; }).length >= 4)
        return { allowed: false, reason: 'Maximaal vier werkstukken per app en veertig in de werkruimte. Sluit eerst een werkstuk.' };
      return { allowed: true, reason: '' };
    }
    function createInstance(type) {
      var check = creation(type); if (!check.allowed) return { ok: false, reason: check.reason };
      var mid = 'widget-' + type + '-' + ((counts[type] || 0) + 1) + '-' + w.crypto.randomUUID().replace(/-/g, '');
      registreer(catalog[type], { instanceId: mid }); return { ok: true, id: mid };
    }
    /* Een conflictvoorbeeld mag geen hosts aanmaken of lokale invoer sluiten. */
    function available(order) {
      var result = [], perType = Object.create(null), labels = Object.create(null), keys = Object.create(null);
      function add(mid, type, label) {
        if (result.length >= 40 || result.indexOf(mid) >= 0 || (perType[type] || 0) >= 4 || labels[type + ':' + label]) return;
        result.push(mid); perType[type] = (perType[type] || 0) + 1; labels[type + ':' + label] = true;
      }
      Object.keys(defs).forEach(function (mid) {
        if (mid === defs[mid].manifest.id && toegelaten(defs[mid])) add(mid, mid, ordinals[mid].label);
      });
      (Array.isArray(order) ? order : []).slice(0, 40).forEach(function (mid) {
        var descriptor = beschrijf(mid), def = defs[mid] || descriptor && catalog[descriptor.type];
        if (!def || retired[mid] || !toegelaten(def)) return;
        if (mid === def.manifest.id) return;
        if (!def.manifest.multipleInstances || def.manifest.pinned) {
          if (defs[mid]) add(mid, def.manifest.id, ordinals[mid].label); return;
        }
        if (descriptor && (descriptor.type !== def.manifest.id || keys[descriptor.key] ||
          (nativeKeys[descriptor.key] && nativeKeys[descriptor.key] !== mid))) return;
        if (!defs[mid] && !descriptor) return;
        add(mid, def.manifest.id, defs[mid] ? ordinals[mid].label : descriptor.label);
        if (descriptor && result.indexOf(mid) >= 0) keys[descriptor.key] = true;
      });
      return result;
    }
    function restore(order) {
      var ids = available(order);
      Object.keys(defs).forEach(function (mid) {
        if (mid !== defs[mid].manifest.id && ids.indexOf(mid) < 0) removeInstance(mid);
      });
      ids.forEach(function (mid) {
        if (!defs[mid]) { var descriptor = beschrijf(mid); registreer(catalog[descriptor.type], { instanceId: mid }); }
      });
      return ids;
    }
