/* DE VRAAG VERANDERT TERWIJL HET ANTWOORD WACHT (MARKETING.md par. 1.2).

   Een antwoord op een gastchat of een mail en een reactie op een Mall-vraag liggen een uur, of een
   weekend, op de balie. Intussen schrijft de gast door, of past het lid zijn vraag aan.
   Wat bij de eerste vraag klopte, kan onder de volgende gevaarlijk zijn: "ja, dat is
   prima" onder een bericht over een notenallergie. Zo'n voorstel onthoudt daarom waar het
   op antwoordt (`laatste`), en twee plekken leggen dat naast de vraag van nu: de knop van
   de afdeling (./support.js en ./outreach.js) en de uitgang vlak voor het versturen
   (./nogwaar.js).

   Is het een andere vraag, dan gaat er niets uit en komt zij op het voorstel te staan, met
   haar spoedwoorden. Het is dan een versie verder: wie de oude kaart nog open heeft staan
   en nog eens op Goedkeuren drukt, krijgt haar eerst te lezen (./balie-besluit.js).

   DE TEKST BLIJFT VAN DE MANAGER. Die staat er nog zoals hij stond. Alleen een opzet die
   de vraag aanhaalt en die nog niemand aanraakte, wordt de opzet bij de nieuwe vraag.

   Bij een mail is het gesprek de draad, en kan het laatste bericht van een ander zijn dan het
   eerste: wie het schreef en het onderwerp gaan dus mee. Een ticket heeft dit niet nodig, want
   zijn tekst ligt vast zodra het is ingediend. */
'use strict';
const { GRENZEN } = require('./vorm');

const VERANDERD = 'de vraag is veranderd sinds dit voorstel er ligt; lees de tekst na voordat u goedkeurt';

const kaal = (t) => String(t || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
const woorden = (x) => kaal(x.vraag || x.omschrijving);

/* Is `nu` een andere vraag dan die op het voorstel? Een voorstel van voor 27 december 2026
   kent geen `laatste`. Dan beslissen de woorden, en bij een Mall-vraag ook of zij na het
   voorstel nog is gewijzigd (`sinds`): de plaats en de dag stonden er toen niet bij. */
function andereVraag(v, nu) {
  const toen = v.gastlijn || v.aanvraag || {};
  if (toen.laatste && nu.laatste) return toen.laatste !== nu.laatste || woorden(toen) !== woorden(nu);
  return woorden(toen) !== woorden(nu) || Date.parse(nu.sinds) > Date.parse(v.op);
}

module.exports = ({ eigen, save, scho, noteer, treffers }) => {
  const laatste = (x) => (x.laatste ? { laatste: scho(x.laatste, 60) } : {});
  /* Zo staat de vraag van een gast op het voorstel, bij het maken en bij het bijwerken. */
  const gastvraag = (x) => ({ gast: scho(x.gast, 60), afdeling: scho(x.afdeling, 60), vraag: scho(x.vraag, 600), spoed: (x.spoed || []).slice(0, 5), ...laatste(x) });

  /* De nieuwe vraag op een voorstel dat wacht. De aanroeper bewaart. */
  function zetVraag(code, v, nu) {
    if (v.gastlijn) Object.assign(v.gastlijn, gastvraag(nu));
    else Object.assign(v.aanvraag, { omschrijving: scho(nu.omschrijving, 400) }, laatste(nu));
    if (nu.opzet && !v.aangepast) v.concept = scho(nu.opzet, GRENZEN.concept);
    v.versie = (v.versie || 1) + 1;
    v.treffers = treffers(code, v);
    noteer(code, v, 'nieuwe vraag', v.bron.agent);
  }

  /* De knop van de afdeling: het voorstel ligt er al, en de vraag is intussen een andere.
     Er is niets geprobeerd, dus er staat ook geen poging meer op; wel waarom u hem naleest. */
  function nieuweVraag(code, id, nu) {
    const v = (eigen.kijk('marketingbalie')[code] || []).find((x) => x.id === id && x.status === 'wacht');
    if (!v) return false;
    zetVraag(code, v, nu);
    v.uitgangReden = VERANDERD;
    delete v.poging;
    save();
    return true;
  }

  /* Wat een uitgang bij zijn weigering vertelt over de stand van nu: de nieuwe vraag of, bij een
     herinnering en een klusbericht (./nogwaar.js), het bedrag of de dag die de kaart nu noemt.
     Schreef de manager die tekst zelf, dan is ook dat een versie verder. */
  function zetNu(code, v, x) {
    if (x.nieuweVraag) zetVraag(code, v, x.nieuweVraag);
    if (!x.gezien) return;
    const bij = v.factuur || v.klus;
    if (v.aangepast && JSON.stringify(bij.gezien) !== JSON.stringify(x.gezien)) v.versie = (v.versie || 1) + 1;
    bij.gezien = x.gezien;
  }

  return { laatste, gastvraag, zetNu, nieuweVraag };
};
Object.assign(module.exports, { andereVraag, kaal });
