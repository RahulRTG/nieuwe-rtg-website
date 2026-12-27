/* Gastchat achter de bestaande zaakKanalen-ingang. Voorbereiden mag de bestaande
   gastchatmigratie aanraken; controleren en projecteren lezen uitsluitend een
   reeds bekend gesprek via de communicatie-eigenaar. De volledige bronbinding
   en bevestiging van verzending blijven hier samen. */
'use strict';
const crypto = require('node:crypto');

module.exports = bronnen => {
  const nee = () => ({ status: 409, error: 'Dit gesprek hoort niet meer bij het gelezen voorstel. Lees de chat en bereid opnieuw voor.' });
  function lijnVan(code, id) {
    const comm = bronnen.comm && bronnen.comm(), cg = bronnen.commGast && bronnen.commGast();
    const z = String(code || ''), zaak = 'zaak:' + z;
    if (!comm || !cg || !id) return null;
    const g = comm.gesprekVan(id), meta = g && g.meta;
    const delen = meta && /^gast:([^|]+)\|([^|]+)\|(.+)$/.exec(meta.sleutel || '');
    if (!delen || delen[1] !== z || meta.zaak !== z || meta.bron !== 'Zaak' || g.soort !== 'order' ||
        meta.dept !== delen[3] || !g.op || !Array.isArray(g.deelnemers) || g.deelnemers.length !== 2 ||
        !comm.magErin(g, zaak) || !comm.magErin(g, delen[2]) ||
        comm.gesprekMetSleutel(meta.sleutel) !== g ||
        'gast:' + cg.lijnSleutel(z, delen[2], delen[3]) !== meta.sleutel) return null;
    return { comm, cg, g, meta, z, zaak, lid: delen[2], afdeling: delen[3] };
  }
  function context(code, id) {
    const lijn = lijnVan(code, id);
    if (!lijn) return null;
    const { comm, g, meta, z, zaak, lid, afdeling } = lijn;
    // Een nog niet afgeronde import kan bij stuurZaak extra inhoud invoegen.
    // Controleren en projecteren herstellen dit nooit zelf.
    if (typeof meta.oudBinnen !== 'string' || !Number.isFinite(Date.parse(meta.oudBinnen))) return null;
    const gelezen = comm.gesprek(zaak, g.id, { aantal: 500 });
    if (gelezen.meer || !Array.isArray(gelezen.berichten)) return null;
    const berichten = gelezen.berichten;
    const zichtbaar = berichten.filter(m => !m.weg);
    const laatste = zichtbaar[zichtbaar.length - 1];
    const identiteit = { versie: 1, gesprekId: g.id, sleutel: meta.sleutel, zaak: z, lid, afdeling, oudBinnen: meta.oudBinnen,
      op: g.op, door: g.door || null, codenaam: meta.codename || g.titel || null,
      deelnemers: [...g.deelnemers].sort() };
    /* Hele actuele inhoud, inclusief ingetrokken regels en de laatste grens.
       Geen tweede kopie van de gesprekgeschiedenis op de balie. */
    const inhoud = berichten.map(m => [m.id, m.at, m.vanMij, m.tekst, m.soort, m.gewijzigd, m.weg, m.antwoordOp, m.bijlage, m.lang]);
    const bron = { ...identiteit, berichtenAfdruk: crypto.createHash('sha256').update(JSON.stringify([g.laatst, inhoud])).digest('hex') };
    return { identiteit, bron, zichtbaar, laatste };
  }
  const gelijk = (oud, nu) => !!oud && Object.keys(nu).every(k => JSON.stringify(oud[k]) === JSON.stringify(nu[k]));
  function actueel(code, bron) {
    try { return bron && bron.versie === 1 ? context(code, bron.gesprekId) : null; }
    catch (e) { return null; }
  }
  function gastToegang(code, bron) {
    const nu = actueel(code, bron);
    return !!(nu && gelijk(bron, nu.identiteit));
  }
  function gastControle(code, lijn, tekst) {
    if (typeof tekst !== 'string' || !tekst.trim() || tekst.length > 500 || tekst !== tekst.trim())
      return { status: 422, error: 'Een chatantwoord bevat 1 tot 500 tekens, zonder witruimte aan de randen; er wordt niets afgeknipt.' };
    const bron = lijn && lijn.bron, nu = actueel(code, bron);
    if (!nu || !gelijk(bron, nu.bron) || !nu.laatste || nu.laatste.vanMij || nu.laatste.soort === 'systeem') return nee();
    return null;
  }
  function gastchats(code) {
    const cg = bronnen.commGast && bronnen.commGast();
    if (!cg) return [];
    return cg.voorZaak(code).slice(0, 50).flatMap(l => {
      let c;
      try {
        const lijn = lijnVan(code, l.gesprekId);
        if (!lijn) return [];
        // voorZaak kan een zichtbare kernlijn zonder afgeronde import overslaan.
        // Alleen voorbereiding laat de bestaande eigenaar die import afronden.
        if (!lijn.meta.oudBinnen) cg.bestaand(lijn.z, lijn.lid, lijn.afdeling);
        c = context(code, l.gesprekId);
      } catch (e) { return []; }
      if (!c || !c.laatste || c.laatste.vanMij || c.laatste.soort === 'systeem') return [];
      const vraag = c.zichtbaar.slice(-6).filter(m => !m.vanMij && m.soort !== 'systeem').slice(-3).map(m => m.tekst || '').join('\n');
      return [{ key: c.bron.sleutel, codenaam: c.bron.codenaam, afdeling: c.bron.afdeling, vraag, bron: c.bron }];
    });
  }
  function gastAntwoord(code, lijn, tekst, wie) {
    const fout = gastControle(code, lijn, tekst);
    if (fout) return fout;
    const b = lijn.bron, cg = bronnen.commGast();
    let r;
    try { r = cg.stuurZaak(code, b.lid, b.afdeling, tekst, wie || null); }
    catch (e) { return { status: 503, onzeker: true, error: 'De verzenduitkomst is niet bevestigd. Controleer de chat voordat u opnieuw beslist.' }; }
    if (r && r.error) return { status: r.status || 409, error: r.error };
    const nu = actueel(code, b);
    if (!r || !r.id || r.from !== 'partner' || r.text !== tekst || !nu ||
        !nu.zichtbaar.some(m => m.id === r.id && m.vanMij && m.tekst === tekst))
      return { status: 503, onzeker: true, error: 'De verzenduitkomst is niet bevestigd. Controleer de chat voordat u opnieuw beslist.' };
    const meld = bronnen.notify && bronnen.notify();
    if (meld) try { meld(b.lid, { icon: 'berichten', title: 'Antwoord · ' + b.afdeling, body: tekst.slice(0, 90), scope: 'gchat' }); } catch (e) { /* optionele melding */ }
    return { ok: true, berichtId: r.id };
  }
  return { gastchats, gastControle, gastToegang, gastAntwoord };
};
