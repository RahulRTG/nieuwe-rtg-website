/* Het coachgeheugen hoort bij een eventdienst, niet bij het proces of een
   router. Een beurt bindt lezen en bewaren aan dezelfde zaak en broninhoud.
   Routes krijgen geen Map, dus geen toegang tot andere cachevakken. */
'use strict';
module.exports = ({ crypto }) => {
  const perZaak = new Map();
  const MAX_ZAKEN = 256;
  const kopie = waarde => waarde ? { ...waarde, lines: [...waarde.lines] } : null;

  return function coachBeurt(zaak, bonnen, taal, modelMag) {
    const code = String(zaak.code || '');
    const nu = Date.now();
    // Ook aantallen, stations, spoed, kaart, overschot en bezetting bepalen de
    // regels. Alleen ref/status/tafel hashen liet gewijzigd werk oud advies zien.
    const hash = crypto.createHash('sha256').update(JSON.stringify({
      taal, modelMag: !!modelMag, bonnen, kaart: zaak.menu || [],
      overschot: zaak.overschot || [], bezetting: zaak.lijn || {},
      minuut: Math.floor(nu / 60000),
      leeftijden: bonnen.map(b => Math.round((nu - new Date(b.at)) / 60000))
    })).digest('hex');
    const opgeslagen = code ? perZaak.get(code) : null;
    const hit = opgeslagen?.hash === hash;
    if (hit) { perZaak.delete(code); perZaak.set(code, opgeslagen); }
    return Object.freeze({
      cached: hit ? kopie(opgeslagen.waarde) : null,
      bewaar(waarde) {
        if (!code) return;
        perZaak.delete(code);
        perZaak.set(code, { hash, waarde: { lines: [...waarde.lines], ai: waarde.ai, bron: waarde.bron } });
        while (perZaak.size > MAX_ZAKEN) perZaak.delete(perZaak.keys().next().value);
      }
    });
  };
};
