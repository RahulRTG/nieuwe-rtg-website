/* HET SPOOR VAN EEN TERUGGAVE BUITEN DE REKENING OM (regel 4 van ./teruggave.js).

   De bank en de bon leggen hun kant zelf vast, voor en na elk gesprek. De rekening gaat pas aan het eind
   van het verzoek mee. Strandt dat einde -- een botsing, een storing, een server die uitvalt -- dan is het
   geld terug en weet de rekening van niets, en de volgende manager betaalt het nog eens. Daarom staat het
   id van de teruggave, met haar correctie, in de reden die de bank en de bon bewaren, en zet elke poging
   eerst op de rekening wat daar al staat.

   VASTGELEGD IS NOG NIET BIJ DE BANK. Zo'n opdracht wacht op het antwoord, of de bank gaf er geen. Loopt het
   gesprek nog, dan is de teruggave `bezig` en blijft iedereen eraf; loopt het niet, dan is zij `mislukt` en
   maakt een volgende tik haar af. Zij heet nooit `bij-provider`: dan zou niemand haar nog oppakken.
   Zag een mens dat het geld niet terug is, en is de controle afgerond, dan is zij ook `mislukt`: de volgende
   tik is dan een nieuwe opdracht (../betaalwaarheid/terug-opdracht.js). */
'use strict';
const REDEN = /^horeca-teruggave (HT-[0-9a-f]+)(?: (\S+))?/;
const herkomst = t => 'horeca-teruggave ' + t.id + ' ' + t.correctieId;

module.exports = ({ betaalWaarheid, bonlaag, nu, lijst, wegVan, rechtKlaar }) => {
  /* De opdracht bij de bank die bij DEZE terugbetaling hoort. */
  function opdrachtVan(t) {
    const r = t.waarheidId && betaalWaarheid && betaalWaarheid.van(t.waarheidId);
    return (r && (r.terugbetaalOpdrachten || []).filter(o => String(o.reden || '').includes(t.id)).pop()) || null;
  }
  const inGesprek = op => !!op && op.status === 'VASTGELEGD' && !!(betaalWaarheid.terugLoopt && betaalWaarheid.terugLoopt(op));
  const vrij = (op, id) => !!(id && betaalWaarheid && betaalWaarheid.terugVrij && betaalWaarheid.terugVrij(id, op));
  const standVan = (op, id) => (!op || inGesprek(op) ? 'bezig' : op.status === 'BEVESTIGD' ? 'uitgevoerd' : vrij(op, id) ? 'mislukt'
    : op.status === 'CONTROLE_NODIG' ? 'controle' : op.status === 'VASTGELEGD' ? 'mislukt' : 'bij-provider');
  /* Vastgelegd, maar de bank gaf geen antwoord: die opdracht wordt hervat en niet vervangen. */
  const hangt = t => t.stand === 'mislukt' && (opdrachtVan(t) || {}).status === 'VASTGELEGD';

  async function elders(b, zaak) {
    const soort = wegVan(b);
    if (soort === 'betaalwaarheid') return ((betaalWaarheid && betaalWaarheid.van(b.waarheidId)) || {}).terugbetaalOpdrachten || [];
    return soort === 'bon' && bonlaag && bonlaag.teruggeboekt ? bonlaag.teruggeboekt({ zaak, id: b.bonId, ref: b.bonRef }) : [];
  }

  async function leesTeruggavenBij(rek, zaak) {
    for (const b of rek.betalingen || []) for (const op of await elders(b, zaak)) {
      const [, id, correctieId] = REDEN.exec(op.reden || '') || [];
      if (!id) continue;
      let t = lijst(rek).find(x => x.id === id);
      if (!t) lijst(rek).push(t = { id, correctieId: correctieId || null, betalingId: b.id, herkomst: 'betaling:' + b.id, wijze: b.wijze,
        soort: wegVan(b), centen: op.centen, reden: 'Teruggevonden: het geld ging terug, maar het verzoek erna strandde.',
        door: null, idem: null, at: op.at || nu(), stand: 'bezig', waarheidId: b.waarheidId });
      t.stand = standVan(op, b.waarheidId);
      if (t.stand === 'mislukt' && !t.fout) t.fout = String(op.laatsteFout || 'De bank gaf geen antwoord.').slice(0, 160);
    }
    for (const c of rek.correcties || []) if (c.teruggave && !c.teruggave.uitgevoerd) rechtKlaar(rek, c);
  }

  return { opdrachtVan, standVan, hangt, loopt: t => inGesprek(opdrachtVan(t)), leesTeruggavenBij, herkomst };
};
