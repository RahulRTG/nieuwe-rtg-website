'use strict';

/* Interne montage, geen publieke route. De domeineigenaar herbindt identiteit,
   rollen en quotum onder de opslaggrendel. Experience bezit alleen de broker. */
module.exports = ({ kern, bewerkCollectie, opslag, contexten, broker, crypto, trustPlane, bewijs }) => {
  const observatie = require('./workos-observatie')({ crypto, opslag, trustPlane });
  async function uitvoeren(req, methode, soort, notities) {
    if (!req || !req.session) return { status: 401, body: { error: 'Een persoonlijk account is vereist.' } };
    if (typeof bewerkCollectie !== 'function' || typeof kern.bedrijf?.maakExperienceCommit !== 'function' ||
        !require('../../config/werkos-vrijgave').open())
      return { status: 503, body: { error: 'De gezamenlijke zakelijke opslagpoort is niet beschikbaar.' } };
    const commit = kern.bedrijf.maakExperienceCommit(bewerkCollectie, opslag);
    const uit = await commit(req, (g, gebonden) =>
      contexten.metWerkruimte(gebonden.session.key, g, () => {
        if (soort === 'evidence') return bewijs.werkruimte(gebonden.session.key, gebonden.body?.limit, gebonden.body?.contextId);
        const resultaat = broker[methode](gebonden.session.key, gebonden.body);
        notities.preview = observatie.onthoud(gebonden.session.key, soort, gebonden.body, resultaat);
        return resultaat;
      }));
    // Poortweigering behoudt haar status; een brokerweigering is nooit HTTP-succes.
    return uit.status === 200 ? { status: uit.body.status || 200, body: uit.body } : uit;
  }
  async function binnen(req, methode, soort) {
    const key = req?.session?.key, timer = key ? observatie.start(key) : null, notities = {};
    let uit;
    try { uit = await uitvoeren(req, methode, soort, notities); }
    catch (e) { observatie.mislukt(timer); throw e; }
    try { observatie.klaar(timer, key, soort, req?.body, uit, notities.preview); }
    catch (e) { /* Observatie verandert nooit een bevestigde opslaguitkomst. */ }
    return uit;
  }
  return {
    evidence: req => uitvoeren(req, null, 'evidence', {}),
    preview: req => binnen(req, 'previewBinnenWerkruimte', 'preview'),
    execute: req => binnen(req, 'executeBinnenWerkruimte', 'execute')
  };
};
