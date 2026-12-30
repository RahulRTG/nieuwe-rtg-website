/* RTFoundation: gratis, open onderwijs en leven-tools voor elk gezin. Draait
   als aparte Express-router mee op de RTG-server, met dezelfde database en
   failover. Dit bestand bevat de gezinslaag (profielen, samen vooruit, buddy,
   zorg, gasten, berichten, sollicitaties, marktplaats); de gedeelde
   primitieven staan in foundation/basis.js en de onderwijslaag (lessen, bord,
   schrift, opgaven, AI-bijles) in foundation/onderwijs.js.

   Alles staat onder db.data.foundation, zodat het meelift op het atomische
   wegschrijven en de dagelijkse back-up van de hoofdserver. */
const ctx = require('./foundation/basis')();
const { db, save, eigenVeld, crypto,
  encS, decS, teVaak, misluktePoging, goedePoging, ipVan, anthropic, tokenUit,
  router, F, nu, rid, schoon, LETTERS, DEMO, TIPS } = ctx;
/* Foundation start vóór de hoofd-postlaag. Dit levende brugobject wordt na de
   bouw van RTMAIL gevuld; de schoolroutes houden dezelfde verwijzing. */
const { schoolMailBrug, bijlageBrug, setOnderwijs, setSchoolMail, setNakijk, onderwijs, leerstof, nakijkStand } = require('./foundation/schoolbrug')();
bijlageBrug.vast = () => require('./db/blijvend').nuVast(ctx.bewerkCollectie, { foundation: 'kaart' });
// de onderwijslaag registreert zijn routes op dezelfde router
require('./foundation/onderwijs')(ctx);

/* De gezins-helpers (gezinnen, profielen, PIN, codenamen, sessiehulpen)
   staan als deelmodule in foundation/gezinshulp.js; hier komen ze terug in
   scope voor de wiring hieronder. */
const hulp = require('./foundation/gezinshulp')(ctx);
const { G, GROEPEN, GROEP_INFO, geboorteInfo, groepVan, magSolliciteren, groepLeeftijd, isBeschermd, isGast, checkPin,
  ensureCodenaam, rtfHandle, socialProfielen, profielInfoVanHandle, gezinVan, profielVan, beheerderVan,
  gezinstoken, gezinscode, gezinsstroom, plicht } = hulp;

/* De gezinsroutes (gezin maken/inloggen, profielen, berichten, de gezinsdeur)
   draaien als submodule op een gedeelde context: de gezins-helpers plus de basis. */
const gctx = Object.assign({ router, F, save, nu, rid, schoon, crypto, eigenVeld, encS, decS, teVaak,
  misluktePoging, goedePoging, ipVan, tokenUit, bewerkCollectie: ctx.bewerkCollectie }, hulp);
// een kind wordt 18: ./foundation/gezinachttien.js, vóór de gezinsroutes die het bewaakt
const achttien = ctx.achttien = require('./foundation/gezinachttien')(gctx, { volwassenAccount: plicht.volwassenAccount,
  aanGezinslid: b => aanGezinslid(b), wisGezin: (g, o) => ctx.wisGezin(g, o) });
ctx.houdZelfstandig = achttien.houd;
achttien.bewaak(router);
plicht.bewaak(router); // vóór de gezinsroutes: ./foundation/accountplicht.js
require('./foundation/gezin')(gctx);
require('./foundation/gezinstoegang')(gctx);
require('./foundation/gezinssessie')(gctx);
require('./foundation/gezinsdeur')(gctx);
// het gezin aan een ouderaccount: zie de kop van ./foundation/gezinseigenaar.js
const eigen = require('./foundation/gezinseigenaar')(gctx, ctx, plicht);
// Gezinsgezag en de hercontrole na de passkeyceremonie hebben één grens.
const { setPasskey, koppelPasskey, sessieVan, familieVan } = require('./foundation/gezinsgezag')({
  G, gctx, save, nu, eigenVeld, gezinVan, profielVan, tokenUit, isGast });

/* Wat dit gezin kost, en wie het betaalt (foundation/kosten.js). Een eigen
   bestandje, want het antwoord draagt een belofte en geen bedrag: de
   RTFoundation betaalt, en er komt nooit een rekening. */
const { setKostenHook } = require('./foundation/kosten')({ router, gezinVan, beheerderVan });


/* ---------- vooruit + buddy + zorg: eigen modules op de context ----------
   De gezins-helpers gaan een keer op de context; de submodules registreren hun
   routes op dezelfde router. De buddy-module zet kiesBuddy/leeftijdInstr op de
   context (voor de les-AI), de zorg-module locatiePubliek/oppasinfoPubliek
   (voor het gastoverzicht). */
Object.assign(ctx, { G, bijlageBrug, gezinVan, profielVan, familieVan, sessieVan,
  isGast, isBeschermd, groepVan, ensureCodenaam, rtfHandle, checkPin, gezinstoken, gezinscode, gezinsstroom });
require('./foundation/vooruit')(ctx);
const { leeftijdInstr } = require('./foundation/buddy')(ctx);
require('./foundation/zorg')(ctx);
/* ---------- gasten + berichten: eigen modules op de context ----------
   Een oppas, opa/oma of familielid (gastprofiel) met een RTG-pas koppelt dit
   gezin in zijn eigen RTG-app (foundation/gasten.js); het chatten en
   (beeld)bellen tussen gezinsleden woont in foundation/berichten.js. De
   gedeelde gezins-helpers gaan hier op de context. */
const { gastProfielen, linkGast, unlinkGast, gekoppeldeGezinnen, gastOverzicht,
  kanaalInfo, setPushHook, bezorgAanGasten, berichtVanGast } = require('./foundation/gasten')(ctx);
ctx.unlinkGast = unlinkGast; // late: vergeetAccount in gezinseigenaar.js
require('./foundation/berichten')(ctx);
/* Een bericht VAN RTG aan een gezinslid. Eigen module omdat het een andere
   vraag is dan chatten tussen gezinsleden: hier is de afzender het huis en de
   ontvanger een persoon, en het mag nooit op 'allen' landen. Zie de kop van
   ./foundation/systeembericht.js voor waarom dit NIET via
   db.data.notifications gaat -- die bak heeft aan deze kant geen enkele lezer. */
const { aanGezinslid } = require('./foundation/systeembericht')(ctx);
gctx.bezorgAanGasten = bezorgAanGasten; // late binding voor de gezinsberichten
gctx.welkomRtf = () => {}; // late binding: het welkom-draaiboek (RTMAIL) komt via setAutomatisering
/* Volwassen gezinsleden en gasten komen niet binnen op alleen de gedeelde
   gezinscode. De beheerder maakt een persoonlijke, eenmalige uitnodiging en
   de ontvanger accepteert die zelf. */
const { accepteerGast } = require('./foundation/gezinsuitnodiging')(gctx);
/* De server bindt hier het welkom-draaiboek in: elk nieuw RTF-profiel krijgt
   een welkom in zijn eigen RTMAIL-postvak (op codenaam). Los te laten (blijft
   de lege functie hierboven) als de automatisering niet meedraait. */
function setAutomatisering(a) {
  gctx.welkomRtf = (codenaam) => { try { if (a && codenaam) a.welkomLid({ codename: codenaam, wereld: 'RTF' }); } catch (e) {} };
}
/* ---------- sollicitaties + marktplaats: eigen modules op de context ----------
   De gezins-helpers gaan op de context; de submodules registreren hun routes
   op dezelfde router en geven hun publieke functies terug. */
const { verifieerProfiel, bewaarSollicitatie, alGesolliciteerd } = require('./foundation/sollicitaties')(ctx);
const { setMarkt } = require('./foundation/markt')(ctx);

/* ALLEEN HET LEVEN-TEKEN, MET DE NAAM VAN DE DIENST: het enige levensteken van
   de rtf-groep in de vloot (test/vloot.test.js), en een kaal {ok:true} is niet
   te onderscheiden van de liegpoort. Wie zegt dat hij leeft, zegt wie. Verder
   niets; de geschiedenis staat in scripts/lib/publiekeroutes.js. */
router.get('/health', (req, res) => res.json({ ok: true, dienst: 'rtfoundation' }));


// RTF School (het schoolkanaal, "slimmer dan Magister"): aparte module op
// dezelfde router en dezelfde gezins-authenticatie. Zie server/school.js.
/* DE PARAMETERS VAN BEIDE KANTEN. De laatste drie van de verzameling
   (onderwijs, leerstof, rtfHandle) stonden er niet, en daardoor gaf
   /school/bewijs/leerling altijd 503 en landde een becijferde toets nooit in het
   leerpaspoort -- als GETTER, om de reden die bij setOnderwijs hierboven staat.
   De tak voegt encS/decS, goedePoging en de schoolmailbrug toe. Een van de twee
   kanten kiezen betekent hier: of het leerpaspoort weer stuk, of de schoolmail
   niet aangesloten. */
const schoolMail = require('./school')({ router, F, G, save, rid, nu, schoon, gezinVan, profielVan, crypto, anthropic,
  encS, decS, teVaak, misluktePoging, goedePoging, ipVan, schoolMailBrug,
  onderwijs, leerstof, nakijkStand, rtfHandle, bijlageBrug,
  // de kluis start na deze router; daarom pas bij het gebruik opgehaald
  merkVoor: (doel, tekst) => require('./accounts').merkVoor(doel, tekst) });
const foundationMail = require('./foundation/leden-mail')({ router, G, save, sessieVan, isGast, schoolMailBrug });

/* De leeftijdsgroepen en wat eruit volgt, wonen in ./foundation/leeftijdsgroepen.js
   -- zie de kop daar. Hier doorgegeven zodat niets buiten dit bestand iets
   van de opsplitsing merkt. */
const { groepen, leerlingPassen } = require('./foundation/leeftijdsgroepen')({ GROEPEN, GROEP_INFO, F, geboorteInfo, groepVan });

// magSolliciteren/groepLeeftijd horen ook naar buiten: de sollicitatieroute moet
// de leeftijdsgrens uit het PROFIEL kunnen halen in plaats van uit het verzoek.
// setKostenHook: de kostenpoort van de RTFoundation (foundation/kostenpoort.js).
/* de gezinsagenda draait op de RTG-agendamotor, die pas na de sociale kern
   bestaat: server.js bindt hem laat, zoals de marktplaats */
const setAgenda = m => ctx.setAgenda(m);
module.exports = { bijlageBrug, gezinAccountPoort: plicht.poort({ G, gezinstoken }), gezinsstroom, setPasskey, koppelPasskey, aanGezinslid, setOnderwijs, setNakijk, setAgenda, router, setKostenHook, gastProfielen, linkGast, unlinkGast, gekoppeldeGezinnen, gastOverzicht, kanaalInfo, setPushHook, setMarkt, setAutomatisering, berichtVanGast, verifieerProfiel, bewaarSollicitatie, alGesolliciteerd, socialProfielen, profielInfoVanHandle, leeftijdInstr, magSolliciteren, groepLeeftijd, groepen, leerlingPassen, setSchoolMail, schoolMailAdresActief:schoolMail && schoolMail.schoolMailAdresActief, foundationMailAdresActief:foundationMail && foundationMail.foundationMailAdresActief, accepteerGast, gezinBewaren: ctx.gezinBewaren, achttien, ...eigen };
