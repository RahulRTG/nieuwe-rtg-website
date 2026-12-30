/* Expliciete overdracht van een reisconcept. Alleen de bronverwijzing gaat
   naar het Reisboek; de server leest eigenaar en versie opnieuw onder slot. */
(function (w) {
  'use strict';
  function bind(k, auth) {
    if (!k || k.concept().soort !== 'reiswens') return;
    var d = k.element.ownerDocument, bezig = false, bewaard = false;
    var uitleg = d.createElement('p'), knop = d.createElement('button'), status = d.createElement('p');
    uitleg.className = status.className = 'ds-meta';
    uitleg.textContent = 'Bewaar deze versie in uw eigen Reisboek (Lifestyle of Business). Zij blijft daar totdat u haar verwijdert, ook als Rahul dit gesprek vergeet.';
    knop.type = 'button'; knop.className = 'ds-knop ds-knop--stil'; knop.textContent = 'Bewaar in mijn reisboek';
    knop.dataset.reisconceptBewaren = '';
    status.setAttribute('role', 'status');
    k.element.append(uitleg, knop, status);
    function actueel() {
      try { return k.element.isConnected && w.localStorage.getItem('rtg_member_token') === auth; }
      catch (e) { return false; }
    }
    async function post(pad, body) {
      if (!actueel()) throw new Error('sessie');
      var r = await w.fetch(pad, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth }, body: JSON.stringify(body) });
      var b = await r.json();
      if (!actueel()) throw new Error('sessie');
      return { status: r.status, body: b };
    }
    knop.addEventListener('click', async function () {
      if (!actueel() || bezig || bewaard) return;
      if (k.element.getAttribute('aria-busy') === 'true' || k.element.querySelector('[aria-invalid="true"]')) {
        status.textContent = 'Wacht tot uw wijzigingen zijn verwerkt en herstel eventuele ongeldige velden.'; return;
      }
      var c = k.concept(); bezig = true; knop.disabled = true;
      status.textContent = 'Uw voorbereiding wordt bewaard…';
      try {
        var r = await post('/api/member/rechterhand/reis/zet', { concept: { id: c.id, versie: c.versie } });
        if (r.status === 200 && r.body.ok && r.body.reis && r.body.reis.id) {
          bewaard = true;
          status.textContent = 'Versie ' + c.versie + ' staat in uw reisboek. Er is niets aangevraagd, geboekt of betaald. ';
          var link = d.createElement('a'); link.className = 'ds-knop ds-knop--stil';
          link.href = '/apps/reisboek.html'; link.search = '?reis=' + encodeURIComponent(r.body.reis.id);
          link.textContent = 'Open mijn reisvoorbereiding'; status.appendChild(link);
          d.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: 'reisboek' } }));
        } else {
          status.textContent = r.body.error || 'Bewaren is niet bevestigd. Probeer hetzelfde concept opnieuw.';
          if (r.status === 409) {
            var huidig = await post('/api/fluister/concept', { id: c.id, versie: 0, velden: {} });
            if (huidig.status === 200 && huidig.body.concept) k.teken(huidig.body.concept);
          }
        }
      } catch (e) {
        if (actueel()) status.textContent = 'De uitkomst is onbekend. Probeer opnieuw; hetzelfde concept maakt geen tweede reis.';
      } finally { bezig = false; if (actueel()) knop.disabled = bewaard; }
    });
  }
  w.RTGRahulReisbewaren = { bind: bind };
})(window);
