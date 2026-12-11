/* Registratie van de periodieke schenkingsovereenkomst door de bevoegde
   medewerker. Fiscale voorwaarden blijven bij gift-vormen en de actuele ANBI-stand. */
'use strict';
const { JAREN_MIN, anbiZin } = require('./gift-vormen');
module.exports = ({ S, wie, poort, schoon, audit, save, ctx }) => {
  /* De periodieke schenkingsovereenkomst vastleggen. De grendel zit hier: onder
     de vijf jaar is het geen periodieke gift, hoe je het ook noemt. */
  function periodiekVast(req, bronId, b) {
    b = b || {};
    const bron = S().bronnen.find(x => x.id === String(bronId || ''));
    if (!bron) return { status: 404, error: 'Deze bron bestaat niet.' };
    const w = wie(req);
    const g = poort(w, bron.stad, 'geld.beheren', 'donations');
    if (!g.ok) return g;
    const jaren = Math.round(Number(b.jaren) || 0);
    if (jaren < JAREN_MIN) {
      return { status: 400, error: 'Een periodieke gift loopt ten minste ' + JAREN_MIN + ' jaar. Korter kan, maar dan is het een gewone gift ' +
        'met een drempel -- en een bewijs dat iets anders suggereert kost de gever geld bij zijn aangifte.' };
    }
    const kenmerk = schoon(b.kenmerk, 60);
    if (!kenmerk) return { status: 400, error: 'Wat is het kenmerk van de overeenkomst? Zonder vindbare overeenkomst is er niets vastgelegd.' };
    const tot = schoon(b.tot, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tot)) return { status: 400, error: 'Tot wanneer loopt de overeenkomst?' };
    bron.periodiek = { jaren, kenmerk, tot, door: w.key };
    audit(w.key, 'donateur.periodiek', bron.gever, jaren + ' jaar, kenmerk ' + kenmerk);
    save();
    /* Hier stond onvoorwaardelijk "aftrekbaar zonder drempel" -- onwaar zodra de
       stichting geen ANBI is, en juist bij de aangifte. De zin staat nu in
       ./gift-vormen.js en de stand komt uit ./gift.js. */
    const anbi = (ctx.giftAnbi && ctx.giftAnbi()) || 'onbekend';
    return { ok: true, melding: 'Vastgelegd onder kenmerk ' + kenmerk + '. ' +
      anbiZin(anbi, (ctx.giftRsin && ctx.giftRsin()) || '', 'periodiek') };
  }

  return { periodiekVast };
};
