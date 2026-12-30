/* Functies voor inlog, identiteit en gegevensvragen. Privacyrechten blijven
   buiten deze schakelaars; de volgorde in de hoofdcatalogus blijft gelijk. */
const { DOELGROEPEN } = require('./doelgroepen');
const ALLE = DOELGROEPEN.map(d => d.id).filter(d => d !== 'intern');
module.exports = [
  // ---------- de deuren waar mensen doorheen moeten ----------
  { id: 'tg-inlog', categorie: 'Toegang en identiteit', naam: 'Inloggen en registreren', standaard: true, doelgroepen: ALLE,
    uitleg: 'De voordeur: inloggen, uitloggen, registreren en wachtwoord vergeten -- met een wachtwoord of met een passkey. Uit betekent dat niemand meer binnenkomt; de eigenaar houdt het techniekbord.',
    /* De passkey-INLOG hoort bij de voordeur; registreren en verwijderen blijven
       bij de functie `webauthn` (de langste prefix wint). Waarom dat een besluit
       was en niet een verhuizing, staat in ISOLATIE.md par. 10. */
    paden: ['/api/auth', '/api/login', '/api/logout', '/api/webauthn/login', '/api/webauthn/opties'] },
  { id: 'tg-account', categorie: 'Toegang en identiteit', naam: 'Account en profiel', standaard: true, doelgroepen: ALLE,
    uitleg: 'Het eigen account: rollen, koppelingen en het cv van een lid.', paden: ['/api/account', '/api/cv'] },
  /* SSO EN SCIM ZIJN DE TWEE HELFTEN VAN DEZELFDE DEUR: de identiteitsprovider
     van een klant meldt WIE er binnenkomt (sso) en WIE er bestaat (scim -- de
     enige plek waar een buitenstaand systeem accounts aanmaakt en uitzet zonder
     mens ertussen). SCIM kwam met main mee en hing aan geen enkele functie; dan
     is hij door niemand uit te zetten en telt hij als platformbediening, wat hij
     niet is -- hij is een klantcapability met de sleutel bij de klant.
     Ze delen een schakelaar omdat ze niet los te denken zijn: provisioning
     aanlaten terwijl de inlog uit staat levert accounts op die niemand kan
     gebruiken, en andersom mensen die niet meer uit dienst gaan. */
  { id: 'tg-sso', categorie: 'Toegang en identiteit', naam: 'Inloggen via een andere partij (SSO en SCIM)', standaard: true, doelgroepen: ALLE,
    uitleg: 'De terugkeer van een identiteitsprovider, met de ondertekende state als poort, en de SCIM-deur waarlangs die provider accounts aanmaakt en uitzet.', paden: ['/api/sso', '/api/scim'] },
  { id: 'tg-pin', categorie: 'Toegang en identiteit', naam: 'Pincode en sleutelwoorden', standaard: true, doelgroepen: ALLE,
    uitleg: 'De algemene pin voor prive-apps en de sleutelwoord-inlog met zijn uitdaging.', paden: ['/api/pin', '/api/sleutelwoorden'] },
  { id: 'tg-zegel', categorie: 'Toegang en identiteit', naam: 'Zegel, codes en rechtenbeheer', standaard: true, doelgroepen: ALLE,
    uitleg: 'Het RTG-zegel, dynamische codes, scanbare codes en de rechtenlaag op media.', paden: ['/api/zegel', '/api/code', '/api/drm'] },
  /* RTG Link staat NAAST de codelaag hierboven en niet erin, want het zijn twee
     dingen: daar wordt een code gemaakt en ondertekend, hier wordt hij geduid --
     wat is dit, en wat mag DEZE scanner er nu mee (LINK.md). Uit zetten haalt het
     scannen weg zonder de codes zelf onbruikbaar te maken: een tafelcode blijft
     een tafelcode, alleen het bedoelingsscherm en de capabilities gaan uit.

     Alleen /api/link, en dat is met opzet. De gezinsdeur (/api/rtf/link) en de
     kassadeur (/api/supplier/link) horen bij het oppervlak van die werelden: wie
     de RTFoundation of de partnerkant uitzet, hoort ook hun scanweg mee uit te
     zetten -- en niet andersom. */
  { id: 'tg-link', categorie: 'Toegang en identiteit', naam: 'RTG Link (scannen en capabilities)', standaard: true, doelgroepen: ALLE,
    uitleg: 'De adres- en capabilitylaag: een gescande code duiden, het bedoelingsscherm, tijdelijke capabilities (zoals een vraagcode of een kassacode) en de eigen koppelingenlijst.', paden: ['/api/link'] },
  /* De adresopzoeker hoort bij DE PLEK WAAR EEN ADRES GEVRAAGD MAG WORDEN, en dat
     is deze poort: de intake vraagt er sinds de momenten geen meer. Hij hoort
     dus niet onder Onboarding -- wie daar de schakelaar omzet, zou anders ook de
     adresvraag bij een bezorging stilzetten, en die twee hebben niets met elkaar
     te maken. Staat hij uit, dan typt het lid zijn adres gewoon voluit. */
  { id: 'tg-gegevens', categorie: 'Toegang en identiteit', naam: 'De gegevenspoort', standaard: true, doelgroepen: ALLE,
    uitleg: 'Het gesprek waarin een lid zelf zijn ontbrekende gegevens aanvult, inclusief het opzoeken van een adres bij postcode en huisnummer.',
    paden: ['/api/gegevens', '/api/adres'] },
  { id: 'tg-aanmeld', categorie: 'Toegang en identiteit', naam: 'Aanmelden voor een pas', standaard: true, doelgroepen: ALLE,
    uitleg: 'Nieuwe aanmeldingen en aanbiedingen, en een eigen opzegging intrekken; Business en Lifestyle behouden menselijke toelating.',
    paden: ['/api/aanmeld', '/api/aanmelding', '/api/mijn/aanmelding', '/api/mijn/abonnement/automatisch/aanbod', '/api/mijn/abonnement/automatisch/teken', '/api/mijn/abonnement/opzegging/intrekken'] },
  { id: 'tg-bezwaar', categorie: 'Toegang en identiteit', naam: 'Bezwaar maken', standaard: true, doelgroepen: ALLE,
    uitleg: 'Bezwaar tegen een besluit van RTG over eigen inhoud, en de stand daarvan. Uit zetten neemt de weg terug weg terwijl besluiten doorgaan; zet dan ook het beoordelen stil.',
    paden: ['/api/bezwaar'] },
  /* De wervingslink laat een werkgever iemand zonder RTG-account uitnodigen.
     Misbruik moet af te sluiten zijn; dit is geen recht of infrastructuur en
     hoort dus niet op de BUITEN-lijst. */
  /* HIER STOND 'tg-werving' MET PAD /api/werving, en die deed niets. De functie
     'werving' (cat-partners) claimt datzelfde pad en staat eerder in de
     catalogus; bij een gelijk lange prefix wint de eerste, dus deze schakelaar
     stond wel op het bord en schakelde geen enkele route. Weggehaald: dat
     verandert niets aan het gedrag en scheelt een knop die loog. De fail-fast in
     ./index.js maakt een tweede claim op hetzelfde pad voortaan onmogelijk. */


];
