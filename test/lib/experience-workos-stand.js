'use strict';
const crypto = require('node:crypto');

// Dezelfde echte kernelmontage voor alle opslagvarianten. Alleen de
// opslagdriver en gecontroleerde foutinjectie komen uit de toetsopstelling.
module.exports = h => {
  const niet = () => { throw Error('Geen cache of losse commit in zakelijke broker'); };
  const sctx = { ...h.deps, kern: h.kern, werkPoort: h.rollen.werkPoort,
    app: { post() {} }, crypto, schoon: (v, n) => String(v || '').trim().slice(0, n), save: niet,
    RECHTEN: require('../../server/bedrijf/rollen-register').RECHTEN,
    eigenVeld: require('../../server/kern/util').eigenVeld };
  Object.assign(sctx, require('../../server/bedrijf/regels')(sctx));
  sctx.werkCommand = require('../../server/bedrijf/handeling')(sctx);
  sctx.maakExperienceCommit = (bewerk, opslag) =>
    require('../../server/bedrijf/experience-commit')(sctx, h.identiteit, bewerk, opslag);
  h.kern.bedrijf = sctx;
  let binnen = false;
  const fouten = { naBroker: false };
  const db = { get data() { return binnen ? niet() : h.data; } };
  const experience = require('../../server/kern/experience').maakExperience({ kern: h.kern, db,
    crypto, save: niet, bijeen: niet, bewerkCollectie: (vorm, fn, opties) =>
      h.bewerk(vorm, waarden => {
        binnen = true;
        try {
          const uit = fn(waarden);
          if (fouten.naBroker) throw Error('Testfout na brokerafronding');
          return uit;
        } finally { binnen = false; }
      }, opties) }).experience;
  const req = body => ({ body: { werkruimte: 'W', ...body },
    documentAuthority: () => true, session: { key: 'user-42', account: { actief: 1 } } });
  const ruweOpslag = require('../../server/kern/experience/opslag')({ db, save: niet, crypto });
  return Object.assign(h, { experience, fouten,
    leesRuwBewijs: () => ({ evidence: ruweOpslag.bewijsVoor('user-42'), integrity: ruweOpslag.bewijsIntegriteitVoor('user-42') }),
    bewijs: body => experience.evidenceWerkruimte(req(body)),
    preview: body => experience.previewWerkruimte(req({ intent: 'workos.command.execute',
      version: 1, world: 'work', parameters: { bedoeling: 'maak taak Controle' }, ...body })),
    execute: body => experience.executeWerkruimte(req(body)) });
};
