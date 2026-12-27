/* Reisbureau coördineert bewijs; dossier en agenda blijven bronhouder.
   Reconciliatie maakt nooit taken aan en schrijft nooit een dossier. */
'use strict';
module.exports = ({ dossier, visum }) => ({
  plan(key, bestemming) {
    const vt = visum();
    const v = vt && vt.verwachting && vt.verwachting(bestemming);
    if (!v || (/^user-\d+$/.test(key) && !dossier?.bewijsAanvraag))
      throw Object.assign(new Error('De neveneffecten zijn nog niet controleerbaar.'), { status: 503 });
    return { dossier: /^user-\d+$/.test(key), visum: v };
  },
  async verify(a) {
    const plan = a.eap && a.eap.effects;
    if (!plan || plan.dossier !== /^user-\d+$/.test(a.customerKey)) return { verified: false };
    const d = plan.dossier ? dossier && dossier.bewijsAanvraag(a.customerKey, a) : { verified: true, vereist: false };
    const vt = visum();
    const v = vt && vt.bewijs && await vt.bewijs(a.customerKey, a.ref, plan.visum);
    return { verified: d?.verified === true && v?.verified === true, dossier: d, visum: v };
  }
});
