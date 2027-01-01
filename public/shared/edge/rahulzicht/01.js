/* Begrensde contextvelden met hun herkomst projecteren naar het Rahul-zicht. */
  function projecteer(blik, werkruimte, assistent) {
    var v = blik && blik.velden;
    if (!v || typeof v !== 'object') return null;
    var context = {}, herkomst = {}, iets = false;

    var w = v.wereld;
    if (w && WERELDEN.indexOf(w.waarde) >= 0) {
      context.wereld = w.waarde; herkomst.wereld = String(w.herkomst || ''); iets = true;
    }
    var c = v.context, cw = c && c.waarde;
    if (cw && TITELBRON.indexOf(c.herkomst) >= 0 && kort(cw.titel, GRENS.deel)) {
      context.deel = kort(cw.titel, GRENS.deel); herkomst.deel = String(c.herkomst); iets = true;
    }
    var o = v.object, ow = o && o.waarde;
    if (ow && ow.id != null && String(ow.id) !== '') {
      context.verwijzingen = [{ soort: woord(ow.soort, GRENS.soort) || 'onbekend', id: kort(ow.id, GRENS.id) }];
      herkomst.verwijzingen = String(o.herkomst || ''); iets = true;
    }
    if (werkruimte && typeof werkruimte === 'object') {
      var ruimte = {}, wid = sleutel(werkruimte.id, GRENS.werkruimte);
      var modus = MODI.indexOf(werkruimte.modus) >= 0 ? werkruimte.modus : '';
      var module = sleutel(werkruimte.module, GRENS.module);
      if (wid) ruimte.id = wid;
      if (modus) ruimte.modus = modus;
      if (module) ruimte.module = module;
      if (module && instanceId(werkruimte.instanceId)) ruimte.instanceId = werkruimte.instanceId;
      if (Object.keys(ruimte).length) {
        context.werkruimte = ruimte; herkomst.werkruimte = 'workspace-runtime'; iets = true;
      }
    }
    if (assistent && typeof assistent === 'object') {
      var amodule = sleutel(assistent.module, GRENS.module), mogelijkheden = [];
      (Array.isArray(assistent.mogelijkheden) ? assistent.mogelijkheden : []).slice(0, 8).forEach(function (actie) {
        var id = String(actie && actie.id || ''), soort = String(actie && actie.soort || '');
        if (ACTIE.test(id) && ASSISTENTSOORTEN.indexOf(soort) >= 0) mogelijkheden.push({ id: id, soort: soort });
      });
      if (amodule && mogelijkheden.length && context.werkruimte && context.werkruimte.module === amodule &&
          (assistent.instanceId || '') === (context.werkruimte.instanceId || '')) {
        context.assistent = { module: amodule, mogelijkheden: mogelijkheden };
        if (context.werkruimte.instanceId) context.assistent.instanceId = context.werkruimte.instanceId;
        herkomst.assistent = 'workspace-assistant-manifest'; iets = true;
      }
    }
    return iets ? { context: context, herkomst: herkomst } : null;
  }

  /* Leest het blikveld van dit venster. Zacht: zonder blikveld, of als het
     gooit, is er niets gezien -- en dat is geen fout. */
  function lees(w) {
    // Een open werkstuk bezit ook het object, niet alleen zijn runtime.
    // Tijdens laden is leeg expliciet: geen terugval op het achtergrondblad.
    var leeg = { context: { verwijzingen: [] }, herkomst: {} };
    try {
      var home = w && w.RTGDesktopHome && w.RTGDesktopHome.current;
      if (home && home.frame && home.frame.isOpen()) {
        var scope = home.frame.active();
        if (!scope || !scope.win || !scope.win.RTGEdgeBlikveld) return leeg;
        w = scope.win;
      }
    } catch (e) { return leeg; }
    var B = w && w.RTGEdgeBlikveld;
    if (!B || typeof B.lees !== 'function') return null;
    try {
      var blik = B.lees(), werkruimte = werkruimteVan(w, blik);
      var uit = projecteer(blik, werkruimte, assistentVan(w, werkruimte));
      if (uit && Number.isFinite && Number.isFinite(blik.op)) uit.context.op = blik.op;
      return uit;
    } catch (e) { return null; }
  }

  return Object.freeze({ projecteer: projecteer, lees: lees, MEE: MEE, NIET_MEE: NIET_MEE,
    WERKRUIMTE_MEE: WERKRUIMTE_MEE, ASSISTENT_MEE: ASSISTENT_MEE });
}));
