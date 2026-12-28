/* De herstelkanalen van een account: telefoon, e-mail en de naamwijziging
   bij bootstrap. De vervangingspoort en de rijgebonden kluis blijven hier
   samen; deze module maakt geen accounts of sessietokens. */
'use strict';
const S = require('./state');
const kluis = require('./kluis');
const gebonden = require('./gebonden');
const mirror = require('./mirror');
const { DEMO_TELEFOON } = require('../testomgeving');

module.exports = (getUserById) => {
  /* Het telefoonnummer bijzetten. Dat gebeurt niet meer bij de aanmelding maar pas
     wanneer er iets geregeld moet worden waar een derde partij bij komt (zie
     kern/gegevenspoort.js). Het nummer gaat gebonden de kluis in en de zoek-hash
     gaat mee, zodat herstel op telefoonnummer blijft werken. */
  /* HET TELEFOONNUMMER IS EEN HERSTELKANAAL, en daarom is deze functie
     fail-closed op VERVANGEN.

     /api/auth/reset stuurt een sms naar phoneOf(u). Wie dat nummer omzet, verlegt
     de herstelweg naar zichzelf -- dat is de eerste stap van een accountovername,
     en het wachtwoord is pas de tweede. Toch eiste alleen die tweede stap een
     bevestiging (/api/auth/password vraagt het huidige wachtwoord); deze eerste
     deed dat niet.

     Het commentaar in routes/auth/herstel.js redeneert dat een aanvaller "eerst
     het telefoonnummer zou moeten weghalen, en daarvoor moet hij al binnen zijn".
     Die redenering klopt, maar de aanname eronder niet: deze functie kon een
     nummer niet LEEGMAKEN, maar wel VERVANGEN -- en dat komt op hetzelfde neer.

     HET ONDERSCHEID DAT ERTOE DOET is niet "zetten" maar "vervangen":

       nog geen nummer   dan is er ook geen herstelkanaal om te kapen. Gewoon
                         toestaan; iemand die zijn gegevens voor het eerst invult
                         een wachtwoord vragen is wrijving zonder winst.
       zelfde nummer     verandert niets. Toestaan.
       ander nummer      dit VERLEGT het herstelkanaal. Alleen met `vervangenMag`,
                         en die zet een aanroeper pas nadat hij de mens opnieuw
                         heeft gecontroleerd.

     Fail-closed betekent hier: de twee bestaande aanroepers (het gegevensgesprek
     en de onboarding) geven die vlag NIET mee en kunnen dus alleen nog een eerste
     nummer zetten. Dat is de veilige kant, en het is precies de reden dat de
     grendel hier staat en niet op de routes -- op een route dek je de aanroepers
     die je kent, hier ook die van volgend jaar. */
  function setPhone(id, phone, opties) {
    const nummer = String(phone || '').trim().slice(0, 30);
    if (!nummer) return null;
    const bestaand = String(gebonden.phoneOf(getUserById(id)) || '').trim();
    if (bestaand && bestaand !== nummer && !(opties && opties.vervangenMag === true)) {
      return { error: 'herstelkanaal',
        reden: 'Dit account heeft al een telefoonnummer. Het vervangen ervan verlegt de weg waarlangs een wachtwoord hersteld wordt, en vraagt daarom eerst uw wachtwoord.' };
    }
    S.zin('UPDATE users SET enc_phone = ?, phone_hash = ? WHERE id = ?')
      .run(gebonden.zegel('enc_phone', id, nummer), kluis.phoneHash(nummer), id);
    mirror.markUser(id);
    return getUserById(id);
  }

  /* Het verzonnen nummer van de demo weghalen, en alleen dat (kern/initdata/demo-accounts.js). Bleef het
     staan, dan ging de herstelcode van een echte eigenaar naar een vreemde, of zonder sms nergens heen.
     Een nummer dat iemand zelf invulde kan niet leeg: zie setPhone hierboven. */
  function wisDemotelefoon(id) {
    if (gebonden.phoneOf(getUserById(id)) !== DEMO_TELEFOON) return false;
    S.zin('UPDATE users SET enc_phone = NULL, phone_hash = NULL WHERE id = ?').run(id);
    mirror.markUser(id);
    return true;
  }

  /* Naamswijziging door het huis zelf (opstart-seed van het eigenaarsaccount):
     inlognaam en echte naam in een keer, de kluis blijft de bron. Geef je ook een
     e-mailadres mee, dan verhuist het account daarheen: de zoekhash en de
     versleutelde waarde gaan samen mee, anders zou het account onvindbaar worden. */
  /* HET E-MAILADRES IS DE INLOGSLEUTEL EN EEN HERSTELKANAAL TEGELIJK.

     Zelfde grendel als bij setPhone hierboven, en om een zwaardere reden: dit
     adres is waarop findByLogin zoekt (email_hash) EN waar de herstel-link
     heengaat. Wie het vervangt, neemt de voordeur en de achterdeur in een keer
     over.

     Dit deed vandaag geen enkele ledenroute -- renameUser is de enige schrijver en
     wordt alleen door de eigenaars-bootstrap in server.js aangeroepen. Er was dus
     niets te grendelen, maar wel iets te voorkomen: dat de eerste route die dit
     ooit nodig heeft, hem zonder grendel bouwt.

     DRIE DINGEN DIE HIER HARD STAAN:
       1. vervangen alleen met `vervangenMag === true`, net als bij het nummer;
       2. het adres mag niet al van een ander account zijn -- anders kun je een
          bestaand account onbereikbaar maken door zijn adres te claimen;
       3. het nieuwe adres komt binnen als ONBEVESTIGD (email_verified = 0). De
          route die dit aanroept hoort het pas te doen nadat de houder van het
          NIEUWE adres op een link heeft geklikt; deze regel is het vangnet als
          iemand die volgorde ooit omdraait. */
  function setEmail(id, email, opties) {
    const adres = String(email || '').trim().toLowerCase().slice(0, 160);
    if (!adres || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(adres)) return { error: 'adres' };
    const huidig = getUserById(id);
    if (!huidig) return { error: 'onbekend' };
    const bestaand = String(gebonden.emailOf(huidig) || '').trim().toLowerCase();
    if (bestaand === adres) return huidig;                  // niets te doen
    if (bestaand && !(opties && opties.vervangenMag === true)) {
      return { error: 'herstelkanaal',
        reden: 'Dit account heeft al een e-mailadres. Dat is zowel uw inlognaam als de weg waarlangs een wachtwoord hersteld wordt, en het vervangen ervan vraagt eerst uw wachtwoord en een bevestiging op het nieuwe adres.' };
    }
    const ander = S.zin('SELECT id FROM users WHERE email_hash = ?').get(kluis.emailHash(adres));
    if (ander && Number(ander.id) !== Number(id)) return { error: 'inGebruik' };
    S.zin('UPDATE users SET email_hash = ?, enc_email = ?, email_verified = 0 WHERE id = ?')
      .run(kluis.emailHash(adres), gebonden.zegel('enc_email', id, adres), id);
    mirror.markUser(id);
    return getUserById(id);
  }

  function renameUser(id, { username, realName, email }) {
    if (email === undefined) {
      S.zin('UPDATE users SET username = ?, enc_name = ? WHERE id = ?')
        .run(username, gebonden.zegel('enc_name', id, realName), id);
    } else {
      S.zin('UPDATE users SET username = ?, enc_name = ?, email_hash = ?, enc_email = ? WHERE id = ?')
        .run(username, gebonden.zegel('enc_name', id, realName), kluis.emailHash(email), gebonden.zegel('enc_email', id, email), id);
    }
    mirror.markUser(id);
    return getUserById(id);
  }

  return { setPhone, setEmail, renameUser, wisDemotelefoon };
};
