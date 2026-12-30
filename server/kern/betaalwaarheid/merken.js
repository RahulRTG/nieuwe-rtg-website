/* "AFGEHANDELD" LOOPT NIET VOOR HET WERK UIT.

   `vast` legt de betaalwaarheid midden in een verzoek vast, voordat de bank wordt gebeld (./start.js).
   Het merk `afgehandeldAt` zegt iets anders: het domein heeft zijn werk gedaan. Dat werk staat in andere
   collecties en ligt pas vast als het verzoek slaagt. Betaalt een lid twee facturen in een keer en valt de
   bank bij de tweede uit, dan gaat de eerste factuur terug naar open. Stond het merk er dan al, dan pakte
   geen ronde haar ooit nog op: het geld binnen, de factuur voorgoed open.

   Daarom blijft het merk bij zo'n vroege vastlegging achter. Het komt er meteen daarna weer bij en ligt dan
   met het verzoek vast: samen met het werk, of geen van beide. Zonder verzoek (JSON, SQLite) staat alles
   er toch al bij save(), en verandert hier niets. */
'use strict';
const { huidige } = require('../../db/verzoekcontext');
const REGEL = 'DOMEIN_AFGEHANDELD';

module.exports = ({ vast, doos, save, gebeurtenis }) => {
  const perVerzoek = new WeakMap();   // verzoek -> { merken: betaling -> haar merk, bezig: lopende vastleggingen }
  const lopend = () => { const ctx = huidige(); return ctx && ctx.open ? ctx : null; };

  function onthoudAfgehandeld(id, at) {
    const ctx = vast && lopend(); if (!ctx) return;
    if (!perVerzoek.has(ctx)) perVerzoek.set(ctx, { merken: new Map(), bezig: 0 });
    perVerzoek.get(ctx).merken.set(id, { at, regel: null });
  }
  /* Is deze betaling in dit verzoek al afgehandeld? Ook terwijl het merk er even af is. */
  function isGemerkt(id) { const s = lopend() && perVerzoek.get(lopend()); return !!s && s.merken.has(id); }

  function merkEraf(merken) {
    for (const [id, m] of merken) {
      const r = doos()[id]; if (!r || r.afgehandeldAt !== m.at) continue;
      delete r.afgehandeldAt;
      const regels = r.gebeurtenissen || [];
      if (regels.length && regels[regels.length - 1].soort === REGEL) m.regel = JSON.parse(JSON.stringify(regels.pop()));
    }
  }
  function zetTerug(merken) {
    for (const [id, m] of merken) {
      const r = doos()[id]; if (!r || r.afgehandeldAt) continue;
      r.afgehandeldAt = m.at;
      if (!m.regel) continue;
      const laatste = r.gebeurtenissen[r.gebeurtenissen.length - 1];
      if (laatste && laatste.zegel === m.regel.vorig) r.gebeurtenissen.push(m.regel);
      else gebeurtenis(r, REGEL, { bron: m.regel.bron }); // een ander schreef er intussen een regel bij
      m.regel = null;
    }
    save();
  }

  async function zonderMerk(keur, stap) {
    const s = lopend() && perVerzoek.get(lopend());
    if (!s) return vast(keur, stap);
    if (!s.bezig++) merkEraf(s.merken);
    try { return await vast(keur, stap); } finally { if (!--s.bezig) zetTerug(s.merken); }
  }

  return { vast: vast && zonderMerk, onthoudAfgehandeld, isGemerkt };
};
