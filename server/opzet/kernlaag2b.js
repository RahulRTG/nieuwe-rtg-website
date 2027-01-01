/* DE KERN SAMENSTELLEN -- deel 2b: DE INSTELLINGEN EN HUN WERELDEN.

   Uit ./kernlaag2.js geknipt op de 10 kB-grens, en op een echte naad: dit gaat
   niet over nog een dienst in de leden-app maar over de instellingen die de
   wereld zelf vormen -- de gemeente en het rijk -- plus de deur waardoor ze
   binnenkomen. Ze horen bij elkaar en veranderen om dezelfde reden.

   DE VOLGORDE IS DE INHOUD, net als in de andere ophanglijsten: eerst de deur
   (instelling), dan de werelden die erdoorheen komen. Gemount aan het eind van
   kernlaag2, dus alles wat daar hierboven staat bestaat al. */
'use strict';

module.exports = (kern, hulp) => {
  const { accounts, anthropic, crypto, db, findSupplier, notify, notifySupplier, save, sseToCustomer, sseToSupplier } = hulp;

/* DE INSTELLINGSWEG (kern/instelling.js): hoe een echte gemeente, luchthaven of
   vervoerder hier terechtkomt. Acht genres staan op 'intern' en worden dus
   nooit via het partnerformulier aangevraagd -- maar ze kwamen ook alleen uit
   de demo-seed, dus zonder deze deur bleven die werelden op een echte
   installatie voorgoed leeg. De bouwstenen komen van `kern`: dezelfde als bij
   een goedgekeurde partneraanvraag, zodat er geen tweede manier ontstaat om een
   werkplek te maken. */
Object.assign(kern, require('../kern/instelling').maakInstelling({ db, save, accounts,
  ensureSupplierDefaults: kern.ensureSupplierDefaults, makeSupplierCode: kern.makeSupplierCode }));
/* RTG Gemeente (kern/gemeente.js): het civiele systeem als partner-genre.
   Vier pijlers (meldingen openbare ruimte, burgerzaken/afspraken, vergunningen,
   afval/belasting/bestuur) voor inwoners, gemeente-medewerkers en partners. */
Object.assign(kern, require('../kern/gemeente').maakGemeente({ db, save, crypto, anthropic,
  findSupplier, notify, notifySupplier, sseToSupplier, weefsel: kern.weefsel }));
// de gemeente-partner en zijn config bestaan meteen bij het opstarten, zodat een
// medewerker kan inloggen ook zonder dat er eerst een inwoner iets deed
kern.gemeente.seed();
/* De Overheid (kern/overheid/): Berichtenbox, Belastingdienst, RDW, KVK,
   sociale zekerheid en een referendum. */
// de bank gaat LAAT (komt pas in kernlaag4b); zie kern/overheid/naheffing-betalen.js
Object.assign(kern, require('../kern/overheid').maakOverheid({ db, save, crypto, anthropic,
  findSupplier, notify, notifySupplier, sseToSupplier,
  bankLive: () => !!(kern.bank && kern.bankLedenAan && kern.bankLedenAan()),
  bankBoek: o => kern.bank.boekAsync(o), bankSaldo: i => kern.bank.saldoVan(i),
  lidstandVan: require('../kern/betrouwbaarheid').maakLidstand({ accounts }) }));
kern.overheid.seed();
// de RTG-vloot (autoverhuur, tweewielers) meteen in het RDW-register, zodat een
// kenteken-check op een huurauto de APK-status teruggeeft
kern.overheid.registreerVloot();

/* RTG Commerce (kern/commerce/): de verkooplaag boven de domeinen. Deze
   montage stond in de commerce-tak ook in kernlaag2b, maar verdween toen deze
   zelfde laag in de TravelOS-tak voor gemeente en overheid werd gebruikt. De
   twee blokken zijn aanvullend: Commerce leest de Mall en de fiscale tabel;
   zij deelt geen staat met de overheidslaag hierboven. */
Object.assign(kern, require('../kern/commerce').maakCommerce({
  db, save, nu: require('../lib/klok').nu,
  aanbodAlles: () => kern.mall.aanbodAlles(),
  tariefVan: require('../kern/fiscaal/tarief').tariefVan,
  basisCat: require('../kern/fiscaal/tarief').basisCat,
  zaakVan: findSupplier,
  capsVan: (s) => db.capsVan(s),
  bestellingenVan: (key, codenaam) => kern.mall.mallBestellingen.mijn(key, codenaam),
  seinen: { notify, notifySupplier, seinKantoor: () => hulp.sseToOffice('sync', { scope: 'mall' }),
    facturatie: () => kern.facturatie, naGeld: (ref, centen, id, bezorg) => kern.mall.winkelOrders.retourBetaald(ref, centen) || kern.modebezorgLid.mbGeld.retourBetaald(ref, centen, id, bezorg),
    bezorgingVan: (ref, code) => kern.modebezorgLid.mbGeld.bezorgingVan(ref, code), voorraadBij: require('../kern/commerce/retourvoorraad')({ findSupplier, kern }) }
}));
/* Een winkelblok van het webplatform gebruikt dezelfde levende etalage. */
if (kern.webplatform && kern.webplatform.koppelWinkel) {
  kern.webplatform.koppelWinkel((code) => kern.commerce.etalage(code));
}
/* Tussen ja en nee bij een tafelaanvraag: een tegenvoorstel met een termijn,
   en doorzetten naar wie mag beslissen (kern/ervaring/tafeluitzondering.js,
   CONCIERGE.md par. 2.7-2.9). Hier en niet in de ervaring-laag, omdat server.js
   die namen een voor een uitpakt. EEN kernnaam voor de vier: elke naam die een
   route kan aanraken is breedte. */
{
  const uitz = require('../kern/ervaring/tafeluitzondering')({ save, notify, notifySupplier,
    sseToCustomer, sseToSupplier, nu: () => new Date().toISOString(),
    reserveringen: () => db.data.reserveringen || [], naBesluit: r => kern.ervaringLid.tafelHerstel.naBesluit(r),
    geldTerug: (r, reden) => kern.ervaringLid.tafelHerstel.geld.zetTerug(r, reden) });
  kern.reserveringUitzondering = { tegenvoorstel: uitz.tegenvoorstel, antwoord: uitz.tegenvoorstelAntwoord,
    doorzetten: uitz.doorzetten, geld: kern.ervaringLid.tafelHerstel.geld, magBeslissen: uitz.magBeslissen,
    annuleer: (...a) => kern.ervaringLid.tafelHerstel.einde.zaakAnnuleert(...a) }; // kern/ervaring/tafel-einde.js
}
// de werkdag (ochtendkaart) leest de verzuimlaag, die er nu is
require('./kernlaag2c')(kern, hulp);
};
