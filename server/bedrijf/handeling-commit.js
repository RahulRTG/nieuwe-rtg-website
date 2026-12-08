'use strict';
// De commandoketen rekent poort, plan, mutatie en bon binnen de bestaande
// opslagbundel. Het HTTP-antwoord mag pas daarna de deur uit, ook bij JSON.
module.exports = ({ bijeen }) => handler => async (req, res, next) => {
  let status = 200, body;
  let ruimte, voor, wijzigingen;
  const onthoud = w => { ruimte = w; voor = JSON.parse(JSON.stringify(w)); };
  const herstel = () => {
    for (const x of wijzigingen || []) {
      if (JSON.stringify(ruimte[x.k]) !== x.na) continue;
      if (x.was === undefined) delete ruimte[x.k];
      else ruimte[x.k] = JSON.parse(x.was);
    }
  };
  // Bewaar echte response-events/headers voor onder andere tenantmetingen.
  const antwoord = new Proxy(res, { get(target, key) {
    if (key === 'status') return code => { status = code; return antwoord; };
    if (key === 'json') return value => { body = value; return antwoord; };
    const waarde = Reflect.get(target, key, target);
    return typeof waarde === 'function' ? waarde.bind(target) : waarde;
  } });
  try {
    await bijeen(() => {
      let uit;
      try {
        try { uit = handler(req, antwoord, onthoud); }
        finally {
          if (ruimte) wijzigingen = [...new Set([...Object.keys(voor), ...Object.keys(ruimte)])]
            .map(k => ({ k, was: JSON.stringify(voor[k]), na: JSON.stringify(ruimte[k]) }))
            .filter(x => x.was !== x.na);
        }
        if (uit && typeof uit.then === 'function') throw new Error('Een commandomutatie moet synchroon zijn.');
        if (body === undefined) throw new Error('De commandoketen gaf geen antwoord.');
      } catch (error) { herstel(); throw error; }
    }, { duurzaam: true });
    res.status(status).json(body);
  } catch (error) {
    // bijeen bundelt de commit, maar draait RAM-mutaties niet zelf terug.
    // Alleen eigen nog ongewijzigde velden herstellen; nooit andermans update.
    // Na een zichtbare snapshot is terugrollen geen herstel: het zou het
    // verbruikte plan in RAM heropenen terwijl effect en bon al op schijf staan.
    // De fout blijft een fout; alleen de opslag mag duurzaamheid bevestigen.
    if (error.snapshotZichtbaar !== true) herstel();
    next(error);
  }
};
