'use strict';
/* De Foundation-eigenaar bindt een gezinsprofiel aan de oorspronkelijke
   aanvraag. Domeinen bepalen hun eigen grens; opslag en sessiecontrole blijven
   bij Foundation. Dit bewaart geen tweede toestemming of profiel. */
module.exports = ({ req, rtf, sess, grens }) => {
    const code = req.body.code, token = req.body.token, eerder = req.aiAuthority;
    const begin = grens(sess); let dicht = !begin;
    const authority = (foundation) => {
      try {
        const g = foundation?.gezinnen?.[String(code || '').toUpperCase()];
        const bron = foundation === undefined ? undefined : { gezinnen: g ? { [g.code]: JSON.parse(JSON.stringify(g)) } : {} };
        const nu = rtf.verifieerProfiel(code, token, bron);
        dicht = dicht || req.aiAuthority !== authority || req.body.code !== code || req.body.token !== token ||
          grens(nu, foundation) !== begin ||
          (eerder !== undefined && (typeof eerder !== 'function' || eerder() !== true));
      } catch (_) { dicht = true; }
      return !dicht;
    };
    const ververs = rtf.verversFoundation, vorigeVervers = eerder?.ververs;
    authority.ververs = async () => {
      if (!authority() || typeof ververs !== 'function' || rtf.verversFoundation !== ververs) return false;
      if (eerder?.ververs !== vorigeVervers) return false;
      if (vorigeVervers !== undefined && (typeof vorigeVervers !== 'function' || await vorigeVervers() !== true)) return false;
      if (await ververs(authority) !== true) return false;
      return rtf.verversFoundation === ververs && eerder?.ververs === vorigeVervers && authority();
    };
    req.aiAuthority = authority;
    return authority;
};
