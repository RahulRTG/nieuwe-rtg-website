/* WAT ANNULEREN OF NIET KOMEN BIJ EEN RIT KOST: dezelfde twee vragen op elk scherm waar
   een lid een rit vraagt of annuleert (RTG Vervoer, RTG Reizen, de ledenapp).

   Bedrag en voorwaarden komen van de server en staan er VOOR het lid ja zegt. Zegt het
   lid nee, dan gebeurt er niets (server/kern/mobiliteit/ritafspraak.js). */
(function (w) {
  'use strict';
  var euro = function (c) { return new Intl.NumberFormat(document.documentElement.lang || 'nl', { style: 'currency', currency: 'EUR' }).format((Number(c) || 0) / 100); };
  var code = function (e) { var d = (e && e.data) || {}; return d.code === 'BEVESTIG_RITKOSTEN' ? d : null; };
  /* `api(pad, body)` van het scherm zelf; een fout draagt het antwoord in `data`. */
  function vraag(api, pad, body) {
    return api(pad, body).catch(function (e) {
      var o = (e && e.data) || {};
      if (o.code === 'RITKOSTEN_OPEN' && o.open) {
        // eerst het oude bedrag; daarna gaat dezelfde aanvraag verder
        if (!w.confirm(e.message + '\n\nWilt u nu ' + euro(o.open.centen) + ' betalen met RTG Pay en daarna deze rit aanvragen?')) throw new Error('U heeft niets betaald en geen rit aangevraagd.');
        return api((pad.indexOf('/api/') === 0 ? '/api' : '') + '/mob/ritkosten/betaal', { ref: o.open.ref, centen: o.open.centen }).then(function () { return vraag(api, pad, body); });
      }
      var d = code(e); if (!d || !d.ritkosten) throw e;
      if (!w.confirm('Deze rit kost ' + euro(d.prijs) + '. ' + e.message + '\n\nWilt u de rit zo aanvragen?')) throw new Error('U heeft geen rit aangevraagd.');
      return api(pad, Object.assign({}, body, { ritkosten: d.ritkosten }));
    });
  }
  function annuleer(api, pad, body) {
    return api(pad, body).catch(function (e) {
      var d = code(e); if (!d || !d.centen) throw e;
      if (!w.confirm(e.message + '\n\nWilt u de rit toch annuleren?')) throw new Error('Uw rit staat nog.');
      return api(pad, Object.assign({}, body, { centen: d.centen }));
    });
  }
  w.RTGRitVooraf = { vraag: vraag, annuleer: annuleer };
})(window);
