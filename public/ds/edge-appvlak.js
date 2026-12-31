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
    var frame = null;
    function open(actie) {
      if (adapter && adapter.version === 1) {
        beheer.set(key, 'actief').then(function () { card.hidden = true; if (adapter.open) adapter.open(surface, actie); }).catch(function () { uitleg.textContent = 'Dit onderdeel kan nu niet hervatten. Bewaar of sluit eerst het open werk in uw vorige onderdeel.'; });
        return;
      }
      // Legacy app: geen valse suspend-ack. Behoud het document en de invoer.
      // Start uitsluitend op verzoek; de volledige lifecyclekwalificatie blijft open.
      if (!frame) {
        doel.searchParams.set('embed', '1');
        frame = el('iframe', 'ds-edgewereld__frame', { src: doel.pathname + doel.search + doel.hash, title: wereldnaam + ' · ' + app.name, allow: 'microphone; camera; fullscreen' });
        frame.addEventListener('load', function () { if (actie === 'newList' && app.id === 'notities') { var b = frame.contentDocument && frame.contentDocument.getElementById('nieuwLijst'); if (b && !b.disabled) b.click(); } }, { once: true });
        surface.appendChild(frame);
      }
      if (frame && actie === 'newList' && app.id === 'notities') { var b = frame.contentDocument && frame.contentDocument.getElementById('nieuwLijst'); if (b && !b.disabled) b.click(); }
      wrap.dataset.state = 'actief'; wrap.dataset.lifecycle = 'legacy'; card.hidden = true;
    }
    if (adapter && adapter.version === 1) beheer.register(key, { version: 1, create: function (receipt) { return adapter.create(surface, receipt); } });
    var activeer = knop('Werk in ' + app.name, 'Open in Edge', open);
    activeer.classList.add('ds-edgewereld__open');
    card.append(label, title, uitleg, activeer); tools.appendChild(direct); wrap.append(card, tools, surface);
    wrap.edgeOpen = open;
    return wrap;
  };
})(window, document);
