/* Een app opent ter plekke. Een afzonderlijk tabblad blijft een bewuste keuze. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs, el = R.hulp.el;
  R.edgeToonAppvlak = function (vlak, actief, beheer, wereld, key, fout) {
    Array.prototype.forEach.call(vlak.children, function (x) { x.hidden = x !== actief; });
    beheer.inspect().forEach(function (e) {
      if (e.key.startsWith(wereld + ':') && e.key !== key) beheer.set(e.key, 'ingeklapt').catch(fout);
    });
  };
  R.edgeAppvlak = function (app, wereldnaam, beheer, key, knop) {
    var doel = new URL(app.url, w.location.origin), wrap = el('div', 'ds-edgewereld__app');
    var card = el('div', 'ds-edgewereld__start'), label = el('small'), title = el('h5'), uitleg = el('p');
    label.textContent = wereldnaam; title.textContent = app.name; uitleg.textContent = 'Werk hier verder, met uw werelden en Rahul binnen bereik.';
    var tools = el('div', 'ds-edgewereld__apptools');
    var direct = el('a', '', { href: doel.pathname + doel.search + doel.hash, target: '_blank', rel: 'noopener' }); direct.textContent = 'Apart openen ↗';
    var surface = el('div', 'ds-edgewereld__surface'), adapter = R.edgeAansluitingen && R.edgeAansluitingen[app.id];
    var native = null, dead = false, opening = false;
    function open(actie) {
      if(dead||opening)return;
      if (adapter && adapter.version === 1) {
        opening=true;
        beheer.set(key, 'actief').then(function () {
          if(dead||!beheer.inspect().some(function(e){return e.key===key&&e.state==='actief'&&e.mounted;}))return;
          card.hidden = true; if (adapter.open) adapter.open(surface, actie);
        }).catch(function () { if(!dead)uitleg.textContent = 'Dit onderdeel kan nu niet hervatten. Bewaar of sluit eerst het open werk in uw vorige onderdeel.'; })
          .finally(function(){opening=false;});
        return;
      }
      // Dezelfde native ownerhost als widgets; geen tweede frameimplementatie.
      if (!native) native = w.RTGWidgetOwner.create(app, surface);
      native.open();
      if (native.active()) { wrap.dataset.state = 'actief'; wrap.dataset.lifecycle = 'legacy'; card.hidden = true; }
      else uitleg.textContent = 'Sluit eerst een geopend werkvlak om dit onderdeel te openen.';
    }
    if (adapter && adapter.version === 1) beheer.register(key, { version: 1, create: function (receipt) { return adapter.create(surface, receipt); } });
    var activeer = knop('Werk in ' + app.name, 'Open in Edge', open);
    activeer.classList.add('ds-edgewereld__open');
    card.append(label, title, uitleg, activeer); tools.appendChild(direct); wrap.append(card, tools, surface);
    wrap.edgeOpen = open;
    wrap.edgeDestroy = function () { dead=true; if (native) native.destroy(); };
    return wrap;
  };
})(window, document);
