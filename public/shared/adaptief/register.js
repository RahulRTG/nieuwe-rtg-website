/* RTGAdaptief: declaraties blijven bestaan, context is vluchtig. De balk leest
   beide; het domein bezit de handeling. Ontbrekende vormen zijn gebreken, geen
   verborgen functies. Een bevestiging bindt aan deze context, nooit alleen een id. */
(function (w, d) {
  'use strict';
  if (w.RTGAdaptief) return;
  var leer = w.RTGAdaptiefLeer;
  if (!leer) return;                       // zonder de leer geen register
  /* De grammatica keurt de andere helft: gebaren, gewicht en de verplichte reden
     bij een verhindering. Hij mag ontbreken -- dan blijft een gedeclareerd
     gewicht STAAN (met het gebrek `gewichtloos`) en gaat alles wat niet licht is
     dicht: een zware handeling mag nooit stil als lichte doorgaan. */
  var gram = w.RTGGrammatica || null;
  var V = w.RTGAdaptiefVorm;
  if (!V) return;                          // zonder de vorm geen register
  /* Wat een object is, beslist ../objectverwijzing.js. Zonder poort geen object. */
  var P = w.RTGObjectverwijzing || null;

  var caps = {}, gebrek = [], gemeld = {};
  var luisterCtx = [], versie = 0;
  var nu = { bron: '', titel: '', acties: [], selectie: false, staat: {}, rail: [], sleutel: '' };

  /* De vorm van het apparaat woont in ./vorm.js (afgesplitst op de grens van
     10 KB); het register geeft hem door onder zijn eigen naam. */
  var vorm = V.vorm;

  /* -------------------------------------------------------- declareren --
     Een declaratie mag twee keer binnenkomen (een app die herbouwt); de laatste
     wint, want anders zou een herbouw een oude handeling laten staan die naar
     weggehaalde DOM wijst.

     De keuring draait HIER en niet alleen in de toets, want een app kan zijn
     capabilities ook uitrekenen. Wat eruit komt gaat naar gebreken() en één keer
     per id naar de console -- één keer, want een app die bij elke selectie
     opnieuw declareert zou anders de console vullen en daarmee precies die
     melding onleesbaar maken. */
  function declareer(spec) {
    var c = leer.normaliseer(spec);
    if (!c.id) return null;
    var bevindingen = leer.keur([c]).concat(gram ? gram.keur([c]) : []);
    if (!gram && c.gewicht && c.gewicht !== 'licht') {
      bevindingen.push({ soort: 'gewichtloos', id: c.id,
        wat: 'gewicht "' + c.gewicht + '" gedeclareerd zonder grammatica-laag' });
    }
    if (bevindingen.length) {
      bevindingen.forEach(function (b) {
        gebrek.push(b);
        var s = b.soort + ':' + b.id;
        if (gemeld[s]) return;
        gemeld[s] = 1;
        if (w.console && w.console.warn) w.console.warn('[adaptief] ' + b.id + ': ' + b.wat);
      });
    }
    caps[c.id] = c;
    return c;
  }
  function declareerAlle(lijst) {
    return (Array.isArray(lijst) ? lijst : []).map(declareer).filter(Boolean);
  }

  /* --------------------------------------------------------- de context --
     Wat er NU speelt. `sleutel` is er zodat een luisteraar goedkoop kan zien of
     er iets veranderd is: dezelfde bron met dezelfde acties in dezelfde
     selectiestand hoeft de balk niet opnieuw te tekenen. Zonder dat hertekende
     de balk bij elke `selectionchange` -- en dan verliest een knop die je net
     aanraakt zijn eigen tikgebeurtenis. */
  function sleutelVan(c) {
    /* De STAND van een handeling ("vet staat aan") hoort bij de CONTEXT en niet
       bij de declaratie: dezelfde knop is in het ene document aan en in het
       andere uit. Stond hij in de declaratie, dan was elke cursorbeweging een
       nieuwe declaratie -- en dan is een declaratie geen afspraak meer. Hij telt
       dus mee in de sleutel, anders blijft een knop grijs terwijl hij aan staat. */
    var st = Object.keys(c.staat || {}).sort().map(function (k) {
      try { return k + JSON.stringify(c.staat[k], function (s, v) { return typeof v === 'function' ? 'f' : v; }); }
      catch (e) { return k; }
    }).join(',');
    var rl = (c.rail || []).map(function (x) { return x && (x.sleutel + ':' + x.tekst + ':' + x.staat); }).join(',');
    return [c.bron, c.instanceId || '', c.titel, c.selectie ? 's' : '-', (c.acties || []).join('|'), st, rl,
      JSON.stringify(c.object || null), c.activiteit || ''].join('|~|');
  }
  function context(c) {
    if (c === undefined) return nu;
    var v = { bron: String((c && c.bron) || ''), titel: String((c && c.titel) || ''),
      acties: (c && Array.isArray(c.acties) ? c.acties : []).slice(),
      selectie: !!(c && c.selectie), staat: (c && c.staat) || {},
      rail: (c && Array.isArray(c.rail) ? c.rail : []),
      object: P && c ? P.verwijzing(c.object) : null,
      activiteit: String((c && c.activiteit) || '') };
    if (c && /^[a-z][a-z0-9.-]{0,79}$/.test(c.instanceId || '')) v.instanceId = c.instanceId;
    v.sleutel = sleutelVan(v);
    if (v.sleutel === nu.sleutel) return nu;
    nu = v;
    versie++;
    luisterCtx.slice().forEach(function (f) { try { f(nu); } catch (e) {} });
    return nu;
  }
  /* Een vertrekkend scherm kan alleen zijn eigen context wissen. */
  function wisContext(bron) {
    if (bron && nu.bron && nu.bron !== bron) return nu;   // niet andermans context wissen
    return context({});
  }

  /* Uitvoeren gaat uitsluitend via het id van een capability. */
  /* EEN VERHINDERDE HANDELING WORDT HIER GEWEIGERD EN NIET ALLEEN GRIJS
     GETEKEND. Een knop die er uitgeschakeld uitziet maar bij een toetsaanslag of
     via de orb alsnog draait, is geen beperking maar een lek. */
  function mag(id) {
    var c = caps[id];
    if (!c) return false;
    var st = nu.staat && nu.staat[id];
    return !((st && st.verhinderd) || c.verhinderd);
  }
  /* Alleen in de closure vergelijken, nooit credentials exporteren. Dit is een
     verversingsgrens voor de UI, geen vervanging van serverautorisatie. */
  function sessie() {
    try { return ['rtg_member_token', 'rtg_sup_token', 'rtg_office_token', 'rtg_pda_token', 'rtg_werk_sessie', 'rtf_sessie']
      .map(function (k) { return w.localStorage ? w.localStorage.getItem(k) : ''; }).join('\n'); }
    catch (e) { return null; }
  }
  function binding(id) {
    var c = caps[id], v = versie, sleutel = sleutelVan(nu), actor = sessie();
    return { eigenaarGeldig: function () { return actor === sessie(); }, geldig: function () {
      return !!c && caps[id] === c && v === versie && sleutel === sleutelVan(nu) &&
        actor === sessie() && nu.acties.indexOf(id) !== -1 && mag(id);
    } };
  }
  /* WAT HIER NIET LICHT IS, GAAT LANGS HET GEWICHT (EDGE.md ronde 3). Alleen de
     uitvoerder zelf (gewicht.js) en de brug in een blad (de schil woog al) geven
     `{ gewogen: true }`; test/adaptiefdoe.test.js zakt bij een derde. */
  function doe(id, arg, via) {
    var c = caps[id];
    if (!c || typeof c.doe !== 'function') return false;
    if (!mag(id)) return false;
    if (!(via && via.gewogen === true)) {
      var st = nu.staat && nu.staat[id];
      var terug = !!(st && typeof st.ongedaan === 'function' && c.herstel !== 'compensatie');
      var g = gram && gram.effectief ? gram.effectief(c.gewicht, terug) : (c.gewicht || 'licht');
      if (g !== 'licht') {
        if (w.RTGGewicht && w.RTGGewicht.voerId) {
          var gedaan = w.RTGGewicht.voerId(id);    // true: draait of de lade staat open
          if (!gedaan && w.console) w.console.warn('[adaptief] ' + id + ': speelt nu niet; "' + g + '" draait niet buiten de context');
          return gedaan;
        }
        if (w.console) w.console.warn('[adaptief] ' + id + ': "' + g + '" zonder gewichtlaag gaat dicht');
        return false;
      }
    }
    try { var result = c.doe(arg); return result && typeof result.then === 'function' ? result : result !== false; }
    catch (e) { if (w.console) w.console.error('[adaptief] ' + id, e); return false; }
  }

  /* De capabilities van de huidige context, in de vorm van DIT apparaat, van
     ondiep naar diep. Dit is het enige wat de balk hoeft te vragen. */
  function voorNu(v) {
    var vm = v || vorm();
    return (nu.acties || []).map(function (id) {
      var c = caps[id];
      if (!c) return null;
      var p = leer.presentaties(c, vm);
      if (!p.length) return null;          // geen vorm hier: gebreken() weet ervan
      var st = nu.staat && nu.staat[id];
      var it = { id: c.id, naam: c.naam, label: c.label || c.naam, teken: c.teken,
        groep: c.groep, primair: c.primair, presentaties: p, diepte: leer.diepte(c, vm),
        gewicht: c.gewicht, binding: binding(id) };
      if (st && st.aan !== undefined) it.aan = !!st.aan;
      /* EEN VERHINDERING KOMT UIT DE CONTEXT ALS HIJ ER IS, ANDERS UIT DE
         DECLARATIE. Dat onderscheid is nodig: "extern delen mag niet" kan een
         vaste eigenschap van de handeling zijn (beleid) of van dit ene stuk
         (classificatie). Het tweede weet alleen het scherm, op dit moment. */
      var h = (st && st.verhinderd) || c.verhinderd;
      if (h && gram) it.verhinderd = gram.verhindering(h);
      /* WAT ER IN DE BEVESTIGING KOMT TE STAAN, is net zo goed context: aan wie
         je deelt en om welk bedrag het gaat, hangt van dit moment af en niet van
         de declaratie. Zonder dit zou de lade "Gaat naar" leeg laten -- en dan is
         het weer een "weet u het zeker?" zonder inhoud. */
      if (st && st.bevestiging) it.bevestiging = st.bevestiging;
      if (st && typeof st.ongedaan === 'function') it.ongedaan = st.ongedaan;
      return it;
    }).filter(Boolean);
  }

  w.RTGAdaptief = {
    vorm: vorm,
    raakmaat: leer.RAAK,
    opVorm: V.opVorm,
    declareer: declareer,
    declareerAlle: declareerAlle,
    capability: function (id) { return caps[id] || null; },
    capabilities: function () { return Object.keys(caps).map(function (k) { return caps[k]; }); },
    context: context,
    wisContext: wisContext,
    opContext: function (f) { if (typeof f !== 'function') return function () {};
      luisterCtx.push(f); f(nu); return function () { var i = luisterCtx.indexOf(f); if (i >= 0) luisterCtx.splice(i, 1); }; },
    voorNu: voorNu,
    binding: binding,
    doe: doe,
    mag: mag,
    gebreken: function () { return gebrek.slice(); }
  };
})(window, document);
