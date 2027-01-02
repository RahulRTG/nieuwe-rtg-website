/* Shared session resolution, member authorization and platform services. */
'use strict';

module.exports = function maakDiensten2(deps) {
  const {
    DATA_DIR, DEMO, PERSONAS, accounts, crypto, db, dirTouch, eigenaarAccount, findSupplier, 
    kernGeef, lidBoardUit, lidPadFunctie, mail, rtf, save, schild, schoon, sendPushToUser, sessionFor
  } = deps;
/* De archiefkast: houdt de levende kast klein door afgeronde tickets ouder
   dan een afgesloten kwartaal naar append-only maandbestanden te verhuizen. */
const archief = require('../archief')({ db, save, DATA_DIR });

const beveilig = require('../beveiliging')({
  db, save,
  notifyOwner: (note) => {
    const o = eigenaarAccount();
    if (!o) return;
    try { sendPushToUser(o.id, { title: note.title, body: note.body, tag: 'beveiliging' }); } catch (e) {}
    try { mail.send(accounts.emailOf(o), note.title,
      'Beste ' + accounts.realNameOf(o) + ',\n\n' + note.body +
      '\n\nOpen de technische pagina (Beveiliging) om te zien wat er speelt.\n\nRahul Travel Group'); } catch (e) {}
  }
});

/* De Wacht (kern/wacht.js): het immuunsysteem + de raadkamer. Leest zijn meters
   uit het schild (verzoeken, bans, actieve IP's, aanvalstreffers) en uit de
   beveiligingsmeldingen; de quarantaine wordt door het schild afgedwongen. Elke
   ~10 s een momentopname voor de grafiek. `wacht` is hierboven al gedeclareerd
   (het schild raadpleegt hem voor de quarantaine). */
const wacht = require('../kern/wacht')({ db, save, beveilig, lees: schild.signalen });
/* Trede 1 van de noodrem-ladder (beveiliging.js): elke brute-force-bron gaat
   individueel in de zelf-dovende quarantaine van De Wacht, voordat er ook
   maar een zekering aan te pas komt. */
beveilig.zetIsoleer((bron, reden) => wacht.isoleer(bron, reden));
const atelierweb = require('../kern/atelierweb')({ db, save, crypto, schoon });
// de persoonlijke naamlaag: eigen etiketten op codenamen, alleen in het eigen account
const naamlaag = require('../kern/naamlaag')({ db, save, schoon, bewerkCollectie: deps.bewerkCollectie });
wacht.start(10000);   // de lus stempelt zich (kern/wacht/index.js)

/* De Ontsmetter (kern/antivirus.js): de platform-malware-scanner. Elk bestand
   dat RTG binnenkomt wordt gescand (handtekeningen + heuristiek + entropie);
   besmette inhoud wordt geweigerd, gemeld op het bord, en de bron wordt via De
   Wacht ter afsnijding voorgesteld. */
const antivirus = require('../kern/antivirus')({ db, save, beveilig, wacht });
/* Onbekende bytes staan eerst in een niet-geserveerde werkmap. In Docker
   keurt daarnaast een losse ClamAV-container de exacte bytes via INSTREAM;
   als die engine niet antwoordt, komt geen upload bij een route terecht. */
const uploadquarantaine = require('../kern/uploadquarantaine').maakUploadquarantaine({ dir: DATA_DIR, antivirus });
// De bestandenkluis gebruikt dezelfde poort ook nadat losse uploadstukken op
// de server tot één bestand zijn samengevoegd.
antivirus.keurDataUrl = uploadquarantaine.keurDataUrl;

/* DE POSTLAAG. Elf modules die samen RTG Mail zijn: bezorgen, adressen, teams,
   postvakken, gesprekken, schrijven, regels, dossiers, klok, rechten en
   bewaarbeleid. Ze staan in ./postlaag.js omdat dit bestand anders over de tien
   kilobyte gaat -- en omdat de BOUWVOLGORDE daar iets betekent: de haak na de
   bezorging kan pas gezet worden als de regels en de klok bestaan.

   STAAT HIER EN NIET HOGEROP omdat de bijlagenlaag De Ontsmetter nodig heeft.
   Dat is geen willekeurige volgorde maar de regel zelf: zonder scanner bewaart
   die laag geen enkele bijlage, en een postlaag die vóór de scanner wordt
   gebouwd zou hem stilzwijgend missen. */
const post = require('./postlaag')({ db, save, bewerkCollectie: deps.bewerkCollectie, crypto, findSupplier, antivirus, DATA_DIR });
const { mailQ, mailIn, mailAuth, mailBijlage, mailSleutel, rtmailAi, rtmail, rtmailTeam, rtmailVak, rtmailDraad, rtmailSchrijf, rtmailRegels,
  rtmailDossier, rtmailSla, rtmailRecht, rtmailBewaar } = post;
// De automatiseringen (draaiboeken) lopen over de RTMAIL-rail
const automatisering = require('../kern/automatisering')({ rtmail, db });
// Werkmail: het zakelijke adresboek per zaak boven op RTMAIL (domein <naam>.rtg,
// eigenaar- en managementadressen, rahul@<domein>, de buitenpost en -poort)
const { werkmail } = require('../kern/werkmail')({ db, save, crypto, rtmail, mail, accounts });
// Foundation bestond al vóór de postlaag; nu krijgt School de levende motor.
try { rtf.setAutomatisering(automatisering); } catch (e) {}
try { rtf.setSchoolMail({ rtmail,
  domeinBezet:d => Object.values((db.data.werkmail && db.data.werkmail.domeinen) || {}).includes(d),
  adresBestaat:a => !!((db.data.werkmail && db.data.werkmail.adressen) || []).find(x => x.adres === rtmail.normAdres(a))
}); } catch (e) {}
/* Post van buiten AANNEMEN, op een plek (kern/mailaanname.js). Twee deuren
   komen hier binnen -- de HTTP-buitenpoort (/api/mail/binnen) en de
   SMTP-ontvanger (server/smtp-in.js) -- en de keten erachter hoort er maar een
   keer te staan. Staat NA werkmail en de teams, want de ontvangertoets vraagt
   die twee of een adres hier een postvak is. */
const { mailAanname } = require('../kern/mailaanname')({ rtmail, mailIn, mailBijlage, mailAuth,
  werkmail, findSupplier, team: rtmailTeam, accounts,
  schoolAdresActief:rtf.schoolMailAdresActief,
  foundationAdresActief:rtf.foundationMailAdresActief });

/* Universeel scan-net: elke schrijf-aanvraag wordt door De Ontsmetter gehaald.
   Zit er een BESMETTE beeld-/PDF-data-URL in de body (waar dan ook, hoe diep
   ook), dan weigeren we hem hier -- zo zijn ALLE upload-plekken (snaps, De Salon,
   markt, clips, en alles wat later bijkomt) in één klap gedekt zonder elke route
   apart aan te raken. Verdacht mag door (staat wel op het bord). /api/verify/*
   scant al expliciet; /api/techniek/* en health blijven ongemoeid.

   Hij wordt hier GEBOUWD maar veel eerder INGEHANGEN (zie het doorgeefluik bij
   app.use(jsonGzip())), want een middleware die na een router staat ziet de
   verzoeken van die router nooit. */
const scanNet = require('../middleware/malwarescan')({ antivirus, uploadquarantaine, log: deps.log });

const { aiPoort, sessieregister, toestellen, bezitsbewijs, tweefactor, commercieel,
  doelpoort, contractStandVoor, resolveSession } = require('./identiteitsdiensten')({
  DEMO, PERSONAS, accounts, db, save, bewerkCollectie: deps.bewerkCollectie, kernGeef, sessionFor
});
const auth = require('./lid-auth')({ DEMO, PERSONAS, accounts, resolveSession, lidBoardUit, lidPadFunctie,
  contractStandVoor, bezitsbewijs, dirTouch, sociaalDicht: require('../kern/sociaal/rust')({ db }) });

/* Schoonmaakhulp voor vrije tekstvelden: knipt op lengte en haalt < en >
   weg, zodat door gebruikers ingevoerde namen en berichten nooit als
   opmaak in andermans scherm kunnen belanden. */

/* De ledengids (dirTouch, ledenAantal, gidsHaal, gidsZoekCodenaam,
   keyVanCodenaam) staat in server/kern/gids.js en is hierboven, direct na de
   live-laag, opgezet. */

  return {
    aiPoort, antivirus, archief, atelierweb, auth, automatisering, beveilig, naamlaag, 
    resolveSession, sessieregister, toestellen, bezitsbewijs, tweefactor, commercieel,
    commercieelStand: (k) => commercieel.standVan(k),
    doelpoort,
    commercieelZet: (k, s2, kan, bron) => commercieel.zet(k, s2, kan, bron), mailQ, mailIn, mailAuth, mailBijlage, mailSleutel, rtmailAi, rtmail, rtmailTeam, rtmailVak, rtmailDraad, rtmailSchrijf, rtmailRegels, rtmailDossier, rtmailSla, rtmailRecht, rtmailBewaar, mailAanname, scanNet, wacht, werkmail
  };
};
