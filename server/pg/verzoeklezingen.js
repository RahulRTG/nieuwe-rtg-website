'use strict';
// Ook een bron die niet wordt gewijzigd kan de mutatie ongeldig maken.
// Neem ALLE lees- en schrijfsloten in dezelfde volgorde, vóór enige schrijfactie.
// De rijsloten beschermen ook tegen een directe SQL-update tijdens de commit.
module.exports = async function controleerLezingen(client, lezingen, wijzigingen, schrijver, uitStore, toegepast, blokken) {
  if (!lezingen.length) return;
  const bronnen = schrijver.sorteer(lezingen);
  const sleutels = [...new Set(schrijver.sorteer(bronnen.concat(wijzigingen)).map(w => w.sleutel))];
  for (const sleutel of sleutels)
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', [sleutel]);
  for (const bron of bronnen) {
    const { rows } = await client.query('SELECT val, weg FROM kv WHERE key=$1 FOR UPDATE', [bron.sleutel]);
    const rij = await blokken.open(client, bron.sleutel, rows[0]), bestaat = !!rij && !rij.weg;
    // Alleen hier klaargelegd, en nog door niemand vastgelegd: dan veranderde een ander haar ook niet.
    if (!rij && !toegepast.has(bron.sleutel)) continue;
    if (bestaat !== bron.basisBestaat || (bestaat && uitStore(rij.val) !== bron.basisJson))
      throw Object.assign(new Error('De beslisbron ' + bron.sleutel +
        ' is tijdens dit verzoek gewijzigd; opnieuw beoordelen is vereist.'), { code: 'PG_REQUEST_CONFLICT' });
  }
};
