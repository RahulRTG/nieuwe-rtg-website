/* Onderneming-deelmodule "lagen": alle deellagen een keer opbouwen.

   Los van ./index.js omdat dat bestand over de 10 kB van het modulebeleid
   ging. De naad is duidelijk: hier wordt de gereedschapskist SAMENGESTELD,
   daar wordt het ondernemingsobject zelf beheerd.

   De volgorde is niet vrij. `sim` en `plan` leunen op `intake`, `rel` op het
   gedeelde klantenboek, en `dag` op de intake-controle. Wie hier iets
   verplaatst, hoort te weten waarom -- daarom staan ze in blokken bij elkaar
   en niet op alfabet. */
'use strict';

module.exports = (ctx) => {
  const { db, save, schoon, band, ordersVanZaak, boekingenVanZaak, ondernemerpoort, staffLijst, anthropic, magAi, entiteitVind, afwezigOp } = ctx;
  /* Elke laag die over de zaak gaat, vraagt haar hier op (./zaakband.js) en
     leest de koppeling niet zelf. */
  const { zaakVan } = band;

  const intake = require('./intake')({ schoon });
  const kans = require('./kans')({ db, ordersVanZaak, boekingenVanZaak });
  const sim = require('./simulatie')({ intakeOntbreekt: intake.intakeOntbreekt });
  const stress = require('./stress')();
  const plan = require('./plan')({ intakeOntbreekt: intake.intakeOntbreekt, save });
  const dag = require('./dagbeeld')({ boekingenVanZaak, ordersVanZaak,
    intakeOntbreekt: intake.intakeOntbreekt,
    omzetVan: require('./omzetmaand').maakOmzetVan({ db, ordersVanZaak, boekingenVanZaak }) });
  const opr = require('./oprichting')({ save });
  const ek = require('./eersteklant')({ db, zaakVan, ondernemerpoort, boekingenVanZaak, ordersVanZaak });
  const mp = require('./mallprofiel')({ db, zaakVan });
  /* Het gedeelde klantenboek, hetzelfde dat Vakwerk gebruikt. Twee boeken
     naast elkaar lopen uiteen (lat-regel 4). */
  /* `schoon` en niet `scho`: die laatste wordt verderop in dit bestand pas
     verklaard, en een const lezen voor zijn declaratie gooit. Zelfde functie. */
  const boek = require('../klantenboek')({ db, save, scho: schoon, boekingenVanZaak, ordersVanZaak });
  const rel = require('./relaties')({ db, zaakVan, klantenboek: boek.klantenboek, boekingenVanZaak });
  const deb = require('./debiteuren')({ db, zaakVan });
  const cred = require('./crediteuren')({ db, zaakVan });
  const con = require('./contracten')({ db });
  const bel = require('./belasting')({ db, zaakVan });
  const kas = require('./kas')({ save });
  const cap = require('./capaciteit')({ db, zaakVan, boekingenVanZaak });
  const wrv = require('./werving')({ db, zaakVan });
  /* De pijplijn LEEST de bestaande offertestroom (kern/vakwerk/pro.js) en
     schrijft er niets in; vandaar geen save. */
  const pij = require('./pijplijn')({ db, zaakVan });
  /* De voorraad LEEST de vier registers die er al zijn (keuken, retail,
     boerderij, groothandel) en bouwt er geen vijfde bij. Ze staan op de zaak
     zelf, dus meer dan de zaak krijgt hij niet mee. */
  const vrd = require('./voorraad')({ zaakVan });
  /* De klusketen VOLGT de referenties die offerte, boeking en factuur al aan
     elkaar knopen; er komt geen projectenregister bij. */
  const klu = require('./klussen')({ db, zaakVan, boekingenVanZaak });
  /* De toegang LEEST de twee rechtenmodellen die er al zijn -- de zaak
     (supplier_staff) en de werkruimte (bedrijf/rollen.js) -- en zet er geen
     derde bij. `staffLijst` komt van de accountslaag; zonder die lijst blijft
     de zaak-kant leeg in plaats van te gokken. */
  const tgn = require('./toegang')({ db, band, staffLijst, entiteitVind });
  /* De ploeg van vandaag LEEST het vastgestelde rooster en het verzuim. */
  const plg = require('./ploeg')({ zaakVan, staffLijst, afwezigOp });
  const bdg = require('./personeelsbudget')({ save, zaakVan, personeelskosten: ctx.personeelskosten });
  /* De AI-laag: de bedrijfsontwerper en de Mall-bouwer. Hij krijgt de bestaande
     poort (kern/aipoort.js) mee en bouwt die niet na; zonder sleutel valt hij
     terug op een antwoord uit de eigen data. */
  const ontw = require('./ontwerper')({ anthropic, schoon, magAi });
  const regie = require('./regie')({ db, save });
  const gb = require('./grootboek')({ db, band, bankAfschrift: ctx.bankAfschrift });

  return { intake, kans, sim, stress, plan, dag, opr, ek, mp, boek, rel, deb, cred, con, bel, kas, cap, wrv, pij, vrd, klu, tgn, plg, bdg, ontw, regie, gb };
};
