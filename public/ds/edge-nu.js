/* RTG Design System: "Nu voor u" in de Edge (EDGE.md par. 15.1).

   Drie soorten: onderweg, betalen en goedkeuren. EDGE.md par. 12, besluit 8:
   er is geen register van wat op iemand wacht; dit leest de bestaande
   leesroutes van de domeinen, en het scherm van het domein handelt af. Een
   regel hier opent dus dat scherm; betalen, akkoord geven of weigeren gebeurt
   daar, met zijn eigen bevestiging, en de server beslist.

   Pas lezen als het lid de Edge opent. Stond er toen iets, dan kijkt de Edge
   op volgende schermen van dit tabblad ook zelf (sessionStorage bewaart alleen
   DAT er iets was, nooit wat). Een bron die niet antwoordt wordt genoemd: niet
   gelezen is iets anders dan niets te doen. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  if (!R || !R.edge || R.edgeNu) return;
  var el = R.hulp.el, SLEUTEL = 'rtg_ds_nu', VERS = 30000;
  var stand = { items: [], stil: [], om: 0, van: null }, bezig = null, luisteraars = [], strook = null;

  function euro(centen, munt) {
    return new Intl.NumberFormat(d.documentElement.lang || 'nl', { style: 'currency', currency: munt || 'EUR' }).format(Number(centen) / 100);
  }
  function plaats(x) { return String((x && (x.label || x.naam || x.adres)) || (typeof x === 'string' ? x : '') || '').slice(0, 60); }
  /* De statusnamen zijn die van het ritscherm (apps/rit-momenten.js). */
  var RIT = { aangevraagd: 'Rit aangevraagd', geprijsd: 'Rit aangevraagd', aangeboden: 'Rit aangeboden', geaccepteerd: 'Rit bevestigd',
    onderweg: 'Chauffeur onderweg naar u', aangekomen: 'Uw chauffeur is er', ingestapt: 'U bent ingestapt', rijdt: 'Samen onderweg',
    incident: 'Incident gemeld', 'vervangend-voertuig': 'Vervangend voertuig onderweg', betaalprobleem: 'Betaling van uw rit mislukt' };

  var BRONNEN = [
    { naam: 'ritten', pad: '/api/mob/mijn', lees: function (x) {
      var r = x.lopend;
      if (!r || !r.ref) return [];
      return [{ soort: 'onderweg', titel: RIT[r.status] || 'Uw rit', klein: plaats(r.naar), knop: 'Volg uw rit',
        naar: '/apps/rit.html?rit=' + encodeURIComponent(r.ref) + '&view=chauffeur' }];
    } },
    { naam: 'RTG Pay', pad: '/api/pay/overzicht', lees: function (x) {
      return (x.aanMij || []).map(function (v) {
        return { soort: 'betalen', titel: euro(v.centen) + ' aan ' + v.van, klein: v.oms || 'Klompje', knop: 'Bekijk het verzoek', naar: '/apps/pay.html' };
      });
    } },
    { naam: 'reiscontracten', pad: '/api/reisbureau/keten', lees: function (x) {
      return (x.reizen || []).map(function (r) {
        var o = r.offerte, prijs = o ? euro(o.totaalCenten, o.valuta) : '';
        if (o && r.status === 'aangeboden' && Date.parse(o.geldigTot) > Date.now()) {
          return { soort: 'goedkeuren', titel: 'Offerte: ' + r.titel, klein: prijs, knop: 'Lees de offerte', naar: '/apps/reisbureau.html' };
        }
        if (o && r.status === 'bevestigd' && (!r.betaling || r.betaling.status !== 'betaald')) {
          return { soort: 'betalen', titel: 'Reis: ' + r.titel, klein: prijs, knop: 'Bekijk de betaling', naar: '/apps/reisbureau.html' };
        }
        return null;
      }).filter(Boolean);
    } }
  ];
  var VOLGORDE = ['onderweg', 'goedkeuren', 'betalen'];
  var NAAM = { onderweg: 'Onderweg', goedkeuren: 'Vraagt uw akkoord', betalen: 'Te betalen' };

  function haal(b, t) {
    return w.fetch(b.pad, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: '{}' })
      .then(function (r) {
        /* 401/403: deze bron is niet voor dit account. Dat is geen storing. */
        if (r.status === 401 || r.status === 403) return [];
        if (!r.ok) throw new Error(String(r.status));
        return r.json().then(b.lees);
      }).then(function (items) { return { items: items }; }, function () { return { items: [], stil: b.naam }; });
  }
  function onthoud(aan) { try { if (aan) w.sessionStorage.setItem(SLEUTEL, '1'); else w.sessionStorage.removeItem(SLEUTEL); } catch (e) { /* zonder opslag kijkt hij alleen bij openen */ } }
  function ververs(nuMeteen) {
    var t = R.token();
    /* Een ander account op dit toestel ziet nooit de regels van het vorige. */
    if (stand.van !== t) { stand = { items: [], stil: [], om: 0, van: t }; bezig = null; meld(); }
    if (!t) return Promise.resolve(stand);
    if (bezig) return bezig;
    if (!nuMeteen && Date.now() - stand.om < VERS) return Promise.resolve(stand);
    var mijn = Promise.all(BRONNEN.map(function (b) { return haal(b, t); })).then(function (uit) {
      if (bezig !== mijn || R.token() !== t) return stand;
      bezig = null;
      var items = [];
      uit.forEach(function (u) { items = items.concat(u.items); });
      items.sort(function (a, b) { return VOLGORDE.indexOf(a.soort) - VOLGORDE.indexOf(b.soort); });
      stand = { items: items, stil: uit.map(function (u) { return u.stil; }).filter(Boolean), om: Date.now(), van: t };
      onthoud(items.length > 0);
      meld();
      return stand;
    });
    bezig = mijn;
    return mijn;
  }
  function meld() { teken(); luisteraars.forEach(function (fn) { fn(stand); }); }

  /* Boven de balk staat een ding tegelijk: de stap van het scherm gaat voor
     (CSS), daarna de eerste regel hier. Een tik opent hem in de Edge. */
  function teken() {
    var balk = R.edge.delen.balk(), eerste = stand.items[0];
    if (!balk) return;
    if (!strook) {
      strook = el('button', 'ds-edge__nu', { type: 'button' });
      strook.hidden = true;
      strook.appendChild(el('span')); strook.appendChild(el('strong'));
      strook.addEventListener('click', function () { if (stand.items[0] && R.edgeApp) R.edgeApp.toon(stand.items[0].naar, NAAM[stand.items[0].soort]); });
      balk.parentNode.insertBefore(strook, balk);
    }
    strook.hidden = !eerste;
    if (!eerste) return;
    strook.setAttribute('data-ds-edge-soort', eerste.soort);
    strook.firstChild.textContent = eerste.titel + (stand.items.length > 1 ? ' (+' + (stand.items.length - 1) + ')' : '');
    strook.lastChild.textContent = eerste.knop;
  }

  /* De regels boven de lijst van Hele app. */
  function vul(houder, open) {
    function schrijf() {
      if (!houder.isConnected) return;
      var focus = houder.contains(d.activeElement);
      houder.textContent = '';
      VOLGORDE.forEach(function (soort) {
        var deze = stand.items.filter(function (x) { return x.soort === soort; });
        if (!deze.length) return;
        var kop = el('p', 'ds-edge__groep'); kop.textContent = NAAM[soort]; houder.appendChild(kop);
        var ul = el('ul', 'ds-edge__rijen');
        deze.forEach(function (x) {
          var li = el('li'), b = el('button', 'ds-edge__rij', { type: 'button', 'data-ds-edge-soort': soort }), s = el('small');
          b.appendChild(d.createTextNode(x.titel)); s.textContent = x.klein; b.appendChild(s);
          b.addEventListener('click', function () { open(x.naar, NAAM[soort]); });
          li.appendChild(b); ul.appendChild(li);
        });
        houder.appendChild(ul);
      });
      if (stand.stil.length) {
        var p = el('p', 'ds-edge__sub', { role: 'status' });
        p.textContent = 'Niet gelezen: ' + stand.stil.join(', ') + '. Daar kan nog iets op u wachten.';
        houder.appendChild(p);
      }
      if (focus) { var k = houder.querySelector('button'); if (k) k.focus(); }
    }
    luisteraars = [schrijf];
    schrijf();
    ververs();
  }

  R.edgeNu = { vul: vul, ververs: ververs, stand: function () { return stand; } };
  var eerder = null;
  try { eerder = w.sessionStorage.getItem(SLEUTEL); } catch (e) { /* zie onthoud */ }
  if (eerder) w.setTimeout(function () { ververs(); }, 1200);
  d.addEventListener('visibilitychange', function () { if (!d.hidden && stand.om) ververs(); });
}(window, document));
