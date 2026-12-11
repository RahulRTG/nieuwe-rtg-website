/* Codenaam naar interne sleutel voor sociale handelingen. Alleen opzoeken:
   rechten, lidmaatschap en toestemming blijven bij de aanroepende domeinen.
   Een lege/onbekende codenaam of onbereikbare bron verleent geen identiteit. */
'use strict';

module.exports = ({ keyVanCodenaam }) => {
  async function keyVan(wie) {
    const c = String(wie || '').trim();
    if (!c || !keyVanCodenaam) return null;
    try { const t = await keyVanCodenaam(c); return (t && t.key) || null; } catch (e) { return null; }
  }
  return keyVan;
};
