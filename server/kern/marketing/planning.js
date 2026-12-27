/* DE SCHEDULER (MARKETING.md par. 1.2): wat er gepland staat over alle klokken heen --
   voorstellen die nog op een besluit wachten, de PR-klok van De Salon, de site. Hij leest
   alleen; plannen gebeurt bij goedkeuren en alleen voor De Salon. Deel van ./studio.js.

   ELKE GEPLANDE POST EEN KEER. Wat goedgekeurd is, staat op de PR-klok en komt van daar
   (`campagnes`), met het voorstel erbij als het van de balie kwam; van de balie zelf komt
   alleen wat nog op een besluit wacht en al een moment draagt.

   EN BIJ ELKE POST WAAR HIJ TERUG TE NEMEN IS. Een post uit de PR-kamer heeft op de balie
   geen kaart, en toch stond er onder de hele lijst dat terugnemen daar kan. */
'use strict';
const { PLANBAAR } = require('./uitgangregels');

module.exports = ({ balie, lees }) => function planOverzicht(code) {
  const items = [], voorstellen = balie.lijst(code).voorstellen || [];
  for (const v of voorstellen) {
    if (v.status !== 'wacht' || !v.moment || !PLANBAAR.includes(v.uitgang)) continue;
    items.push({ wanneer: v.moment, kanaal: v.uitgang, wat: String(v.concept || '').slice(0, 90), stand: 'wacht op uw besluit', voorstel: v.id });
  }
  for (const c of lees('campagnes', code) || []) {
    if (!['gepland', 'tegengehouden'].includes(c.status)) continue;
    const waar = voorstellen.some((v) => v.id === c.balie) ? '; terugnemen kan op de balie' : '; weghalen kan in de PR-kamer';
    items.push({ wanneer: c.publiceerOp, kanaal: 'salon', wat: String(c.titel || c.tekst || '').slice(0, 90), voorstel: c.balie || null,
      stand: (c.status === 'gepland' ? 'gaat op dat moment naar De Salon' : 'niet geplaatst: ' + String(c.reden).replace(/\.$/, '')) + waar });
  }
  const site = lees('sitePlan', code);
  if (site) items.push({ wanneer: site, kanaal: 'website', wat: 'de site gaat online met wat er dan klaarstaat', stand: 'gepland in de website-maker' });
  items.sort((x, y) => String(x.wanneer).localeCompare(String(y.wanneer)));
  for (const x of items) x.tijd = lees('moment', code, x.wanneer) || x.wanneer;
  return { ok: true, items,
    grens: 'Een moment kiest u bij het goedkeuren, en dat kan alleen voor De Salon. Zolang een geplande post niet geplaatst is, kunt u hem terugnemen; bij de post staat waar. ' +
      'De PR-kamer opent u met de knop hieronder; uw planning staat daar bij Campagneplanner.' };
};
