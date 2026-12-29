/* NOTITIES & TAKEN, DE LEESKANT (./notities.js schrijft): hoe een notitie op het scherm komt.
   Wie hem deelde of kreeg staat er op codenaam bij; hier verandert niets. */
'use strict';
module.exports = ({ store, alleVan, naam }) => {
  function publiek(n, kijker, eigenaar) {
    return { id: n.id, revisie: n.revisie || 0, soort: n.soort, titel: n.titel, tekst: n.tekst || '',
      items: (n.items || []).map(x => ({ t: x.t, af: !!x.af })),
      vast: !!n.vast, archief: !!n.archief, gewijzigd: n.gewijzigd,
      herinnerOp: n.herinnerOp || null, herinnerTijd: n.herinnerTijd || null,
      vanMij: eigenaar === kijker, door: eigenaar === kijker ? null : naam(eigenaar),
      gedeeldMet: eigenaar === kijker ? (n.gedeeldMet || []).map(naam) : undefined };
  }

  function lijst(key) {
    const eigen = alleVan(key).map(n => publiek(n, key, key));
    const gedeeld = [];
    for (const [owner, arr] of Object.entries(store())) {
      if (owner === 'lid:' + key) continue;
      for (const n of arr || []) if ((n.gedeeldMet || []).includes(key) && !n.archief)
        gedeeld.push(publiek(n, key, owner.slice(4)));
    }
    const orde = (a, b) => (b.vast - a.vast) || String(b.gewijzigd).localeCompare(String(a.gewijzigd));
    return { status: 200, eigen: eigen.sort(orde), gedeeld: gedeeld.sort(orde) };
  }

  return { lijst };
};
