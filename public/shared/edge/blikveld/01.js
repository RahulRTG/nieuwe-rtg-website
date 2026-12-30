  /* Stelt het blikveld samen: context, object, voortzetting en acties met hun herkomst. */
  function contextVan(bij, c, t) {
    if (c && c.bron) {
      var value = { bron: c.bron, titel: c.titel || '', selectie: !!c.selectie };
      if (c.instanceId) value.instanceId = c.instanceId;
      return veld(value, bij, 'ui', contextSleutel === c.sleutel ? contextGezien : null);
    }
    var e = w.RTGEdge && w.RTGEdge.active;
    if (e && e.ctx && e.ctx.title) return veld({ bron: '', titel: String(e.ctx.title), scope: e.ctx.scope || '' }, 'edge-casco', 'ui', t);
    return veld(d.title ? { bron: '', titel: d.title } : null, 'document', 'ui', t, 'geen titel');
  }

  /* Object en activiteit zonder bron: wie niet zegt wie hij is, zegt ook niet
     waar hij in staat. */
  function eigen(c, k, bij, t, waarde) {
    if (!c || !c[k]) return veld(null, 'geen', 'geen', t, 'het scherm publiceert geen ' + k);
    if (!c.bron) return veld(null, 'geen', 'geen', t, 'het scherm zegt niet wie het is (de context heeft geen bron)');
    return veld(waarde, bij, 'ui', contextGezien);
  }

  /* De vorm van het object beslist ../objectverwijzing.js, ook zijn reden. */
  function object(c, bij, t) {
    var P = w.RTGObjectverwijzing, o = c && c.object, v = P && o && P.verwijzing(o);
    if (!o || !c.bron || v) return eigen(c, 'object', bij, t, v);
    return veld(null, 'geen', 'geen', t, P ? P.reden(o) : 'objectverwijzing.js is niet geladen');
  }

  /* De hoofdactie leest ./blikveld-hoofdactie.js: in de schil kijkt die in het
     ACTIEVE blad (EDGE.md par. 2). Zacht: ontbreekt hij, dan staat het veld leeg
     met die reden en loopt de rest door. */
  function hoofdactie(t, gebreken) {
    var H = w.RTGEdgeBlikveldHoofdactie, h = null;
    try { h = H && typeof H.lees === 'function' ? H.lees(w) : null; } catch (e) { h = null; }
    if (!h) return veld(null, 'geen', 'geen', t, 'de hoofdactielezer (edge/blikveld-hoofdactie.js) is niet geladen');
    Array.prototype.push.apply(gebreken, h.gebreken || []);
    return h.label ? veld({ label: h.label }, h.herkomst, 'ui', t) : veld(null, h.herkomst, 'geen', t, h.reden);
  }

  function voortzetting(snap, t) {
    var G = w.RTGCommandGeheugen, g = null;
    if (G && typeof G.lees === 'function' && d.getElementById('rtgCommand')) { try { g = G.lees(); } catch (e) { g = null; } }
    if (g && g.bladen && g.bladen.length) return veld({ bladen: kopie(g.bladen), actief: g.actief }, 'toestel:werktafel', 'afgeleid', t);
    if (snap && snap.continuation) return veld(snap.continuation, 'edge-signaal', 'ui', t);
    return veld(null, 'geen', 'geen', t, 'er is niets om naar terug te keren, of dit scherm meldt het niet');
  }

  /* De handelingen zoals de balk ze rendert, met hun Edge-stand erbij: de acties
     van de context, anders wat de werktafel aanreikt. */
  function items() {
    var A = adaptief(), lijst = A && A.voorNu ? A.voorNu() : [];
    if (!lijst.length && !(A && A.context().acties.length)) {
      var schil = d.getElementById('rtgCommand');
      lijst = schil && schil.rtgEdgeItems ? schil.rtgEdgeItems() : [];
    }
    var S = w.RTGEdgeActiestaat, gram = w.RTGGrammatica || null;
    return lijst.map(function (it) {
      if (!S) return it;
      var cap = A && A.capability ? A.capability(it.id) : null;
      it.edge = S.bepaal({ id: it.id, gewicht: it.gewicht, verhinderd: it.verhinderd,
        ongedaan: typeof it.ongedaan === 'function', herstel: cap && cap.herstel,
        effect: cap && cap.effect }, gram);
      return it;
    });
  }
  function acties() {
    return items().filter(function (it) { return !it.edge || it.edge.staat !== 'AFWEZIG'; });
  }

  function lees() {
    var t = nu(), gebreken = [], A = adaptief();
    haak(A);
    var c = A ? A.context() : null, snap = core();
    /* De brug geeft bladcontext door; een expliciete schermbron blijft scherm. */
    var bij = d.querySelector('#rtgCommand :is(.cmd-pane,.ds-command-pane).actief iframe') ? 'blad' :
      d.body && d.body.getAttribute('data-rtg-context-bron') ? 'scherm' :
      (d.getElementById('rtgCommand') ? 'blad' : 'scherm');
    var trust = (c && c.rail && c.rail.length) ? veld(kopie(c.rail), bij + ':rail', 'ui', contextGezien) :
      veld(null, 'geen', 'geen', t, 'het scherm publiceert geen Trust Rail');
    if (w.navigator && w.navigator.onLine === false) {
      trust = veld([{ sleutel: 'offline', tekst: 'Offline', staat: 'aandacht' }].concat(trust.waarde || []), 'toestel', 'afgeleid', t);
    }
    var gedaan = items().map(function (it) {
      var e = it.edge || {};
      return { id: it.id, naam: it.naam, herkomst: 'RTGAdaptief', staat: e.staat || null, waarom: e.waarom || null,
        gewicht: e.gewicht || it.gewicht || null, bevestiging: e.bevestiging || null, ongedaan: !!e.ongedaan,
        herstel: e.herstel || 'onbekend', gezag: e.gezag || 'onbekend', gevolg: e.gevolg || null, gebreken: e.gebreken || [] };
    });
    /* Het tweede register (registerAction van de balk) is weg (ronde 2, stap 18):
       elke handeling komt uit RTGAdaptief. Een kern die toch acties draagt,
       wordt hier niet gelezen -- test/edgeblikveld.test.js houdt dat vast. */
    var velden = {
      identiteit: snap && snap.identity ? veld(snap.identity, 'edge-signaal', 'ui', t)
        : veld(null, 'geen', 'geen', t, 'deze laag kent geen sessie, en setIdentity heeft geen producent'),
      wereld: wereld(t),
      context: contextVan(bij, c, t),
      object: object(c, bij, t),
      activiteit: eigen(c, 'activiteit', bij, t, c && String(c.activiteit)),
      presence: snap && snap.presence ? veld(snap.presence, 'edge-signaal', 'ui', t)
        : veld(null, 'geen', 'geen', t, 'er loopt niets dat hier wordt gemeld'),
      voortzetting: voortzetting(snap, t),
      hoofdactie: hoofdactie(t, gebreken),
      trust: trust,
      bevoegdheid: veld(null, 'geen', 'geen', t,
        'er is geen route die per principal een oordeel geeft; de Edge verleent zelf niets (EDGE.md)')
    };
    return { versie: 1, op: t, velden: velden, acties: gedaan, gebreken: gebreken };
  }

  /* Voor Rahul (EDGE.md 14.4): van het object alleen soort en id. */
  function voorRahul() {
    var l = lees(), v = l.velden, c = v.context.waarde, o = v.object.waarde, u = { op: l.op };
    if (c && c.titel) u.deel = String(c.titel);
    if (v.wereld.waarde) u.wereld = String(v.wereld.waarde);
    u.verwijzingen = o && o.soort && o.id ? [{ soort: String(o.soort), id: String(o.id) }] : [];
    return u;
  }

  return Object.freeze({ lees: lees, acties: acties, voorRahul: voorRahul });
}));
