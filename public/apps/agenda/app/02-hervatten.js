  // De lijst vindt de huidige basisdatum; bereik levert het actuele pro-record.
  // Een widgetmoment is nooit zelfstandig de schrijfdatum van een hele reeks.
  var hervatten = false;
  function hervat(id) {
    if (!/^ag[a-f0-9]{8}$/.test(id || '') || paneel.huidig() || hervatten) return Promise.resolve(false);
    var g = paneel.beurt(); hervatten = true;
    function actueel() { return zelfde() && !paneel.huidig() && paneel.beurt() === g; }
    function ontbreekt(r) { meld(r && r.body.error || window.RTGDailyCopy.value('appointmentUnavailable')); return false; }
    return api('mijn-lijst').then(function (r) {
      if (!actueel()) return false;
      if (r.status !== 200) return ontbreekt(r);
      var bron = (r.body.items || []).find(function (x) { return x.id === id; });
      if (!bron) return ontbreekt();
      return api('bereik', { van: bron.datum, tot: bron.datum }).then(function (r) {
        if (!actueel()) return false;
        if (r.status !== 200) return ontbreekt(r);
        var item = (r.body.items || []).find(function (x) { return x.id === id && x.basis === x.datum; });
        if (!item) return ontbreekt();
        stand.anker = item.basis; stand.weergave = 'dag'; laad(); paneel.toon(item); return true;
      });
    }).finally(function () { hervatten = false; });
  }
  window.RTGAgenda = { hervat: hervat, api: api };

