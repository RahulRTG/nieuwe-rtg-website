/* HET EDGE BLIKVELD -- wat de Edge op dit moment van de werkelijkheid ziet.

   De Edge bezit de werkelijkheid niet; hij krijgt er een blikveld op. Dit
   bestand is dat blikveld, en het is met opzet een PROJECTIE en geen bron:

   - het leest uit de lagen die dit al weten (RTGAdaptief voor de context en de
     handelingen, RTGWorldIdentity en de schil voor de wereld, de Edge-Core voor
     wat de balk zelf kreeg, het geheugen van de werktafel voor voortzetting);
   - het schrijft NIETS terug: geen attribuut, geen opslag, geen bericht, geen
     context. Wie het blikveld nieuwer vindt dan het scherm, heeft ongelijk --
     de autoritatieve domein- en serverstand wint altijd (EDGE.md, besluit 5);
   - elke waarde draagt waar hij vandaan komt (herkomst), hoe zwaar hij weegt
     (gezag) en wanneer hij gezien is (sinds). `autoritatief` is voorbehouden aan
     de server, en vandaag is er geen server die hier iets over zegt.

   Het is ook het ENE leespad voor de handelingen: shared/rtg-adaptive-edge-
   controls.js vraagt acties() in plaats van zelf RTGAdaptief.voorNu() te lezen.

   Er is geen `op()` en geen setter: een capability zonder aanroeper bestaat niet
   (CONTROLPLANE.md). Wie in een volgende ronde een luisteraar nodig heeft,
   voegt hem toe met die aanroeper erbij. */
(function (root, fabriek) {
  'use strict';
  if (typeof module === 'object' && module.exports) { module.exports = { maak: fabriek }; return; }
  if (root && root.document && !root.RTGEdgeBlikveld) root.RTGEdgeBlikveld = fabriek(root);
}(typeof globalThis !== 'undefined' ? globalThis : this, function (w) {
  'use strict';
  var d = w.document;
  var WERELDEN = ['living', 'travel', 'work', 'foundation'];
  var contextGezien = null, contextSleutel = null, gehaakt = false;

  function nu() { return Date.now(); }
  /* Een veld heeft altijd dezelfde vorm, ook als er niets is. Een leeg vak zonder
     reden wordt gevuld met iemands eigen indruk (SERVICE.md par. 12). */
  function veld(waarde, herkomst, gezag, sinds, reden) {
    var v = { waarde: waarde === undefined ? null : waarde, herkomst: herkomst, gezag: gezag,
      sinds: sinds == null ? null : sinds };
    if (v.waarde === null) v.reden = reden || 'geen bron';
    return v;
  }
  function kopie(x) { try { return x == null ? null : JSON.parse(JSON.stringify(x)); } catch (e) { return null; } }
  function adaptief() { return w.RTGAdaptief && typeof w.RTGAdaptief.context === 'function' ? w.RTGAdaptief : null; }
  /* De contextdatum komt van opContext; de schermbron blijft eigenaar. */
  function haak(A) {
    if (gehaakt || !A || typeof A.opContext !== 'function') return;
    gehaakt = true;
    A.opContext(function (c) { contextSleutel = c && c.sleutel; contextGezien = nu(); });
  }
  function core() {
    var K = w.RTGAdaptiveEdgeCore;
    try { return K && typeof K.momentopname === 'function' ? K.momentopname() : null; } catch (e) { return null; }
  }

  function wereld(t) {
    var schil = d.getElementById('rtgCommand'), blad = d.body && d.body.getAttribute('data-rtg-blad-wereld');
    if (schil && blad) {
      return blad === 'geen' ? veld(null, 'blad', 'afgeleid', t, 'er staat geen blad open; de schil kiest nog geen wereld')
        : veld(blad, 'blad', 'afgeleid', t);
    }
    var id = w.RTGWorldIdentity, gevonden = null;
    if (id && typeof id.classify === 'function') { try { gevonden = id.classify(w.location.pathname); } catch (e) { gevonden = null; } }
    if (WERELDEN.indexOf(gevonden) >= 0) return veld(gevonden, 'route', 'afgeleid', t);
    var attr = d.body && d.body.getAttribute('data-rtg-world');
    if (WERELDEN.indexOf(attr) >= 0) return veld(attr, 'pagina', 'afgeleid', t);
    return veld(null, 'geen', 'geen', t, 'deze route staat niet in de wereldkaart (shared/rtg-world-identity.js)');
  }

