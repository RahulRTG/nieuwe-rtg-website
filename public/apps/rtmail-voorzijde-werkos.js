/* RTMail (scherm): van een bericht naar werk in uw eigen werkruimte (RTG Werk OS).

   TWEE SLEUTELS VAN DEZELFDE MENS: de RTG-sessie voor de post, de werkruimte voor het werk. De
   server vergelijkt ze (server/bedrijf/postbrug.js); dit scherm beslist niets en verstuurt geen
   tekst uit het bericht, alleen zijn nummer. Zonder open werkruimte blijft dit deel weg. */
(function (w) {
  'use strict';
  var d = w.document, bericht = null, klant = null, ronde = 0;
  function $(id) { return d.getElementById(id); }
  function lees(k) { try { return w.localStorage.getItem(k); } catch (e) { return null; } }
  function sessie() { try { return JSON.parse(lees('rtg_werk_sessie') || 'null'); } catch (e) { return null; } }
  function vraag(pad, body) {
    return w.fetch(pad, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + lees('rtg_member_token') },
      body: JSON.stringify(Object.assign({}, body, sessie())) }).then(function (r) { return r.json().catch(function () { return {}; }); });
  }
  function regel(tekst) { var p = d.createElement('p'); p.textContent = tekst; $('rtmWosContext').appendChild(p); }
  function euro(c) { return '€ ' + ((c || 0) / 100).toFixed(2); }
  function knoppen(gekoppeld) {
    $('rtmWosKoppel').hidden = gekoppeld;
    ['rtmWosTaak', 'rtmWosTicket'].forEach(function (id) { $(id).hidden = !gekoppeld; });
    $('rtmWosKans').hidden = !gekoppeld || !klant;
  }
  function context(c, h) {
    $('rtmWosContext').textContent = '';
    if ((h.werk || []).length) regel('Hier is al werk van gemaakt: ' + h.werk.map(function (x) { return x.soort; }).join(', ') + '.');
    if (c.error) return; // geen recht op klanten: dan geen klantgegevens, wel de knoppen
    if (!c.klant) return regel(c.let || 'Deze afzender is geen bekende klant.');
    klant = c.klant;
    regel('Klant: ' + c.klant.naam + (c.klant.eigenaar ? ' · ' + c.klant.eigenaar : ''));
    (c.openKansen || []).slice(0, 3).forEach(function (k) { regel('Kans: ' + k.titel + ' · ' + k.fase + ' · ' + euro(k.bedragCenten)); });
    (c.openTickets || []).slice(0, 3).forEach(function (t) { regel('Ticket: ' + t.onderwerp + ' · ' + t.prioriteit); });
    (c.contracten || []).slice(0, 3).forEach(function (x) { regel('Contract: ' + x.naam + (x.eindigt ? ' · tot ' + x.eindigt : '')); });
  }
  function teken(m) {
    var vak = $('rtmWos'), n = ++ronde;
    if (!vak) return;
    bericht = m; klant = null; vak.hidden = true; $('rtmWosUit').textContent = '';
    if (!m || !sessie() || sessie().beheerToken || !lees('rtg_member_token')) return;
    vraag('/api/bedrijf/koppeling', {}).then(function (k) {
      if (n !== ronde || !k.ok) return;
      return Promise.all([vraag('/api/bedrijf/post/context', { berichtId: m.id }), vraag('/api/bedrijf/post/herkomst', { berichtId: m.id })])
        .then(function (r) { if (n !== ronde) return; context(r[0], r[1]); knoppen(!!k.gekoppeld); vak.hidden = false; });
    }).catch(function () {});
  }
  function zet(soort, knop) {
    var n = ronde, m = bericht;
    knop.disabled = true;
    vraag('/api/bedrijf/post/omzetten', { soort: soort, berichtId: m.id, klantId: klant ? klant.id : undefined }).then(function (r) {
      if (n !== ronde) return;
      if (!r.ok) { $('rtmWosUit').textContent = r.error || 'Dat is niet gelukt.'; return; }
      teken(m);
      $('rtmWosUit').textContent = 'Er is een ' + soort + ' gemaakt in uw werkruimte. ' + (r.eerderGemaakt ? r.let : 'Het bericht blijft in uw post staan.');
    }).catch(function () { $('rtmWosUit').textContent = 'Er is geen verbinding. Probeer het opnieuw.'; })
      .then(function () { knop.disabled = false; });
  }
  d.addEventListener('click', function (e) {
    var knop = e.target.closest && e.target.closest('#rtmWos button'); if (!knop || !bericht) return;
    if (knop.dataset.wos) return zet(knop.dataset.wos, knop);
    vraag('/api/bedrijf/lid/koppel', {}).then(function (r) {
      if (r.ok) teken(bericht);
      $('rtmWosUit').textContent = r.ok ? 'Uw RTG-account is gekoppeld. De werkruimte leest uw post niet.' : r.error || 'Koppelen is niet gelukt.';
    });
  });
  w.RTGMailWerkOS = Object.freeze({ teken: teken });
}(window));
