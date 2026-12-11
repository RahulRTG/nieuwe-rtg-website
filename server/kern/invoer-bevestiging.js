/* Alleen na menselijke bevestiging wordt een ingelezen voorstel een
   reisonderdeel. Bewaart de oorspronkelijke lezing naast de correcties. */
'use strict';
/* Welke velden een mens mag zetten bij het bevestigen. De rest komt uit de
   lezer en is niet van buitenaf te schrijven -- zie punt 2 hierboven. */
const MENSVELDEN = ['soort', 'titel', 'bestemming', 'van_datum', 'tot_datum', 'kenmerk'];
module.exports = ({ bak, save, crypto, nu, schoon, SOORTEN, DREMPEL }) => {
  // een document, een foto of niets: dat bepaalt de herkomst en niets anders
  const herkomstVan = (mime) => !mime ? 'handmatig' : /^image\//.test(mime) ? 'beeld' : 'document';

  /* ---- 2. bevestigen: pas hier ontstaat een onderdeel ---- */
  function bevestig(key, id, correcties) {
    const b = bak();
    const v = b.voorstellen.find(x => x.id === String(id || '') && x.key === key);
    if (!v) return { status: 404, error: 'Dit voorstel bestaat niet (meer).' };
    if (v.gebruikt) return { status: 409, error: 'Dit voorstel is al bevestigd.' };

    /* De correcties van de mens komen NAAST de lezing te staan, niet eroverheen:
       `gelezen` bewaart wat de lezer ervan maakte. */
    const velden = {};
    for (const [naam, f] of Object.entries(v.velden || {})) velden[naam] = Object.assign({}, f);
    for (const naam of MENSVELDEN) {
      if (!(correcties || {}).hasOwnProperty(naam)) continue;
      const w = schoon(correcties[naam], 120);
      if (!w) { delete velden[naam]; continue; }
      velden[naam] = { waarde: w, zekerheid: 1, hoe: 'mens', uitleg: 'door u ingevuld',
        gelezen: velden[naam] ? velden[naam].waarde : null };
    }

    const w = (n) => (velden[n] || {}).waarde || null;
    const soort = SOORTEN.includes(w('soort')) ? w('soort') : null;
    if (!soort) return { status: 400, error: 'Kies wat voor onderdeel dit is (' + SOORTEN.join(', ') + ').' };
    const titel = w('titel') || w('vlucht') || w('kenmerk');
    if (!titel) return { status: 400, error: 'Geef dit onderdeel een naam, bijvoorbeeld "Hotel Dubai".' };
    const datum = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? s : null;
    const van = datum(w('van_datum'));
    if (!van) return { status: 400, error: 'Zonder datum kan dit onderdeel bij geen enkele reis horen.' };

    const onzeker = Object.keys(velden).filter(n => velden[n].zekerheid < DREMPEL);
    const item = {
      id: 'I-' + crypto.randomBytes(4).toString('hex'),
      key, soort, titel, bestemming: w('bestemming') || '',
      van, tot: datum(w('tot_datum')), kenmerk: w('kenmerk') || '',
      /* De stand zegt wat het IS: ingelezen uit uw eigen document. Staat er nog
         iets onder de drempel, dan zegt hij dat ook -- en dan vraagt de reis er
         aandacht voor in plaats van hem groen te tonen. */
      status: onzeker.length ? 'tecontroleren' : 'ingelezen',
      herkomst: herkomstVan(v.bewijs && v.bewijs.mime),
      bewijs: v.bewijs, code: v.code, velden, onzeker,
      voorstelId: v.id, at: nu()
    };
    v.gebruikt = item.id;
    b.items.unshift(item);
    b.items = b.items.slice(0, 5000);
    save();
    return { ok: true, onderdeel: item };
  }

  return { bevestig };
};
