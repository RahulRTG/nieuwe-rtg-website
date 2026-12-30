/* Proceslokale nonce-opslag. Meerdere instances moeten een gedeelde opslag
   injecteren; dit geheugen levert geen garantie over processen of herstarts. */
'use strict';
const klok = require('../../../lib/klok');
const { houdRij } = require('../../../db/terugdraaien');

function geheugenGezien(nu) {
  const tijd = nu || klok.nu;
  const kaart = new Map();
  return {
    zag(nonce) {
      const t = kaart.get(nonce);
      if (t == null) return false;
      if (t <= tijd()) { kaart.delete(nonce); return false; }
      return true;
    },
    onthoud(nonce, vervalt) {
      houdRij(kaart, nonce);
      kaart.set(nonce, vervalt);
      // Opruimen bij schrijven: geen timer met een eigen levenscyclus.
      if (kaart.size > 5000) for (const [n, t] of kaart) if (t <= tijd()) kaart.delete(n);
    },
    aantal: () => kaart.size
  };
}

module.exports = { geheugenGezien };
