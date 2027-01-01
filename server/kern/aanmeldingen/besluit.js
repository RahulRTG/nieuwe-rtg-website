/* HET MENSELIJKE BESLUIT over een aanmelding: accepteren of afwijzen, en bij
   een akkoord de pas echt toekennen.

   Afgesplitst uit ../aanmeldingen.js omdat dat bestand op 10.189 bytes stond --
   eenenvijftig onder de grens van 10.240 -- en de keuring er al maanden op wees
   dat het er vlak onder zat. Elke toevoeging duwde hem eroverheen. Dit is de
   naad die er toch al lag: alles hieronder gaat over de ENE menselijke handeling
   in een verder volledig geautomatiseerde stroom, en die heeft zijn eigen regels.

   DE REGEL DIE HIER WOONT. Een Lifestyle- of Business Pass ontstaat uitsluitend
   na menselijke goedkeuring; de AI kent ze nooit zelf toe, en de gedeelde
   kantoorcode is geen mens. Wie met die code beslist is achteraf niet aan te
   wijzen, dus voor die twee passen weigeren we. Voor de RTG Pass, die na de
   AI-intake voor iedereen open staat, noteren we eerlijk dat het via de gedeelde
   code ging.

   Tot vandaag droeg ELK besluit de naam 'RTG-personeel', omdat de route
   req.session uitlas terwijl officeAuth die nooit zet. De grendel hieronder
   stond er dus al en werd verslagen door een terugval die altijd slaagde. Zie
   test/aanmeldbesluit.test.js -- en let op dat die toets over de ROUTE gaat: de
   kern-toets geeft de naam met de hand mee en kan deze fout niet zien. */
'use strict';

const ladder = require('../pasladder');

module.exports = ({ vind, beeld, kap, nu, accounts, save, startBetalingen, PASSEN, zelfservice = false, organisatieVoor }) => {
  function beslis(id, besluit, door, notitie, opties) {
    const a = vind(id); if (!a) return { status: 404, error: 'Deze aanmelding bestaat niet.' };
    if (a.status !== 'in behandeling') return { status: 409, error: 'Over deze aanmelding is al beslist (' + a.status + ').' };
    if (!['geaccepteerd', 'afgewezen'].includes(besluit)) return { status: 400, error: 'Kies accepteren of afwijzen.' };
    /* GEEN NAAM? Voor een Lifestyle- of Business Pass is dat een weigering: de
       merkregel zegt dat die uitsluitend na MENSELIJKE goedkeuring ontstaan, en
       de gedeelde kantoorcode is geen mens. Voor de RTG Pass (na de AI-intake
       voor iedereen open) noteren we eerlijk dat het via de gedeelde code ging
       -- beter een spoor dat "we weten het niet" zegt dan een spoor dat een
       persoon verzint. Zie test/aanmeldbesluit.test.js. */
    const anoniem = !door || kap(door, 60).length < 2 || /gedeelde code|RTG-personeel|^AI$|getekend en betaald contract/i.test(String(door).trim());
    if (anoniem && (a.pas === 'lifestyle' || a.pas === 'business'))
      return { status: 403, error: 'Een ' + (a.pas === 'business' ? 'Business' : 'Lifestyle') +
        ' Pass wordt alleen toegekend door een herleidbaar persoon. Log in met je eigen RTG-account (gekoppeld aan de backoffice) in plaats van met de gedeelde kantoorcode.' };
    const wie = anoniem ? 'backoffice (gedeelde code)' : kap(door, 60);
    let organisatie = null;
    if (zelfservice && a.pas === 'business' && besluit === 'geaccepteerd') {
      const code = String((opties || {}).organisatie || '').trim().toUpperCase();
      const t = typeof organisatieVoor === 'function' && organisatieVoor(code);
      if (!/^[A-Z0-9][A-Z0-9-]{1,30}$/.test(code) || !t || t.org !== code || t.actief === false ||
          t.levensloop && t.levensloop.stand !== 'actief')
        return { status: 409, error: 'Kies de bestaande actieve organisatie die bij deze menselijke Business-toelating hoort. Een oude toelating zonder organisatie wordt niet automatisch omgezet.' };
      if (!Number.isSafeInteger(a.accountId) || !accounts || !accounts.getUserById(a.accountId))
        return { status: 409, error: 'Business-toelating moet aan het eigen bestaande account van de aanvrager zijn gebonden.' };
      organisatie = t.org;
    }

    /* DE CONTRACTPRIJS. Business en Lifestyle dragen geen bedrag in de
       prijslijst (kern/pasladder.js): hun hoogte spreek je per klant af. Tot
       hier had niemand een plek voor dat bedrag, en dat had twee gezichten --
       een Business-lid kreeg een betaalschema van twaalf termijnen zonder
       bedrag, en een Lifestyle-lid kreeg de LIJSTPRIJS opgelegd alsof er niets
       te bespreken viel.

       Dus: accepteren van een contractuele pas KAN NIET zonder afgesproken
       bedrag. Dat is hetzelfde principe als bij de ondernemersbijdrage --
       aanzetten vraagt een naam en een percentage -- en om dezelfde reden: een
       lidmaatschap dat loopt zonder afgesproken prijs is geen coulance maar een
       administratie die niemand kan sluiten.

       De bodem wordt hier NIET nog eens uitgerekend; ladder.keurCenten is de
       enige plek die weet wat mag. Een tweede kopie van "minimaal 5.000" is
       precies hoe deze codebase eerder drie verschillende pasprijzen kreeg. */
    let contract = null;
    if (besluit === 'geaccepteerd' && ladder.trede(a.pas) && ladder.trede(a.pas).contractueel &&
        !(zelfservice && a.pas === 'lifestyle')) {
      const euro = Number((opties || {}).contractEuro);
      if (!Number.isFinite(euro))
        return { status: 400, error: 'De ' + (PASSEN[a.pas] || {}).naam + ' heeft geen lijstprijs: noteer het afgesproken maandbedrag (vanaf ' +
          ladder.euro(ladder.bodemCentenVan(a.pas)) + ' ex btw) bij dit besluit.' };
      const centen = Math.round(euro * 100);
      const bodem = zelfservice ? ladder.trede(a.pas).nieuwAanbod.bodemCenten : ladder.bodemCentenVan(a.pas);
      if (centen < bodem)
        return { status: 400, error: (PASSEN[a.pas] || {}).naam + ' kost minimaal ' +
          ladder.euro(bodem) + ' per maand; ' + ladder.euro(centen) + ' kan niet.' };
      contract = { maandCenten: centen, door: wie, at: nu() };
    }

    a.status = besluit;
    a.besluit = { besluit, door: wie, notitie: kap(notitie, 300), at: nu(), ...(organisatie ? { organisatie } : {}) };
    a.bijgewerkt = nu();
    if (besluit === 'geaccepteerd') {
      if (contract) a.contract = contract;
      // na een akkoord loopt de betaling automatisch: 12 maanden, met de 30%-split
      if (!zelfservice) startBetalingen(a);
      // Ook de RTG Pass gaat meteen aan (eigenaarsbesluit 30 december 2026), maar alleen omhoog:
      // wie al een Lifestyle- of Business Pass heeft, houdt die.
      // De poort van het merk: een Lifestyle-/Business Pass ontstaat hier, door dit
      // menselijke besluit, en nergens anders (zelf-registreren geeft ze niet).
      // Is er een account gekoppeld, dan tillen we het nu op via setTier.
      const houder = a.accountId && accounts && accounts.getUserById ? accounts.getUserById(a.accountId) : null;
      const omhoog = a.pas === 'lifestyle' || a.pas === 'business' || (a.pas === 'rtg' && !!houder && houder.tier === 'guest');
      if (!zelfservice && omhoog && a.accountId && accounts && accounts.setTier) {
        const opgetild = accounts.setTier(a.accountId, a.pas);
        a.besluit.optillen = opgetild ? { naar: a.pas } : { mislukt: true };
      }
    }
    save();
    return { ok: true, aanmelding: beeld(a), betaalschema: !zelfservice && besluit === 'geaccepteerd',
      ...(zelfservice && besluit === 'geaccepteerd' ? { volgende: 'Lees en teken het persoonlijke aanbod; toegang volgt pas na de eerste betalingsverplichting.' } : {}) };
  }

  return { beslis };
};
